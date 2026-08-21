// -----------------------------------------------------------------------------
// Content Polling Agent job runner.
//
// This is the *only* place that writes AI-authored questions and topic
// summaries into the database. It runs in two ways, both outside any
// learner-facing request:
//   1. On a schedule (see `index.ts` for the interval wiring, mirroring the
//      existing daily-snapshot job pattern in `routes/learning.ts`).
//   2. On request, when a manager clicks "Refresh content" for a
//      certification (`routes/contentAgent.ts`).
//
// Learner routes (`routes/questions.ts`, `routes/examSessions.ts`) only ever
// read questions/summaries that a previous run of this job already
// persisted — they never call the Content Agent inline.
// -----------------------------------------------------------------------------
import {
  db,
  certificationsTable,
  questionsTable,
  questionOptionsTable,
  aiTopicSummariesTable,
  type Certification,
} from "@workspace/db";
import { and, eq, sql } from "drizzle-orm";
import { aiEnabled, generateQuestion, generateTopicSummary } from "./contentAgent";
import { retrieveContext } from "../lib/rag";
import { logger } from "../lib/logger";
import {
  withGenerationLock,
  topicLockKey,
  LOCK_NAMESPACE,
} from "./generationLock";

const DIFFICULTIES = ["Easy", "Medium", "Hard"] as const;
const MIN_QUESTIONS_PER_BUCKET = 3;

export type ContentRefreshStatus = "idle" | "running" | "done" | "error";

export interface ContentRefreshState {
  status: ContentRefreshStatus;
  startedAt: string | null;
  finishedAt: string | null;
  topicsProcessed: number;
  questionsGenerated: number;
  summariesGenerated: number;
  error: string | null;
}

const stateByCert = new Map<number, ContentRefreshState>();
const running = new Set<number>();

function defaultState(): ContentRefreshState {
  return {
    status: "idle",
    startedAt: null,
    finishedAt: null,
    topicsProcessed: 0,
    questionsGenerated: 0,
    summariesGenerated: 0,
    error: null,
  };
}

export function getContentRefreshStatus(
  certificationId: number,
): ContentRefreshState {
  return stateByCert.get(certificationId) ?? defaultState();
}

/**
 * Cache-check-then-generate for a single topic summary, guarded by a
 * Postgres advisory lock keyed on (certificationId, topic). This is the only
 * function that ever calls `generateTopicSummary` — the scheduled sweep, the
 * manager-triggered refresh, and the learner-facing "cold" fallback in
 * `routes/ai.ts` all funnel through here, so the lock protects against all
 * three racing each other for the same topic. Returns `true` only if this
 * call actually generated a new summary.
 */
export async function ensureTopicSummary(
  cert: Certification,
  topic: string,
): Promise<boolean> {
  const [cached] = await db
    .select({ id: aiTopicSummariesTable.id })
    .from(aiTopicSummariesTable)
    .where(
      and(
        eq(aiTopicSummariesTable.certificationId, cert.id),
        eq(aiTopicSummariesTable.topic, topic),
      ),
    )
    .limit(1);
  if (cached) return false;

  const key = await topicLockKey(cert.id, topic);
  const result = await withGenerationLock(
    LOCK_NAMESPACE.TOPIC_SUMMARY,
    key,
    async () => {
      // Re-check under the lock: another caller may have generated and
      // committed the summary between our first cache check and acquiring
      // the lock.
      const [stillMissing] = await db
        .select({ id: aiTopicSummariesTable.id })
        .from(aiTopicSummariesTable)
        .where(
          and(
            eq(aiTopicSummariesTable.certificationId, cert.id),
            eq(aiTopicSummariesTable.topic, topic),
          ),
        )
        .limit(1);
      if (stillMissing) return false;

      let context = "";
      try {
        context = await retrieveContext({
          query: `${topic} ${cert.title}`,
          certificationId: cert.id,
          limit: 4,
        });
      } catch (err) {
        logger.warn(
          { err },
          "content agent: RAG retrieval failed for topic summary",
        );
      }

      const summary = await generateTopicSummary({
        certTitle: cert.title,
        certCode: cert.code,
        topic,
        context,
      });
      await db
        .insert(aiTopicSummariesTable)
        .values({ certificationId: cert.id, topic, summary })
        .onConflictDoNothing();
      return true;
    },
  );
  // `result === null` means another process holds the lock and is already
  // generating this summary; treat that the same as "nothing generated here".
  return result ?? false;
}

async function topUpQuestionBucket(
  cert: Certification,
  topic: string,
  difficulty: string,
): Promise<number> {
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(questionsTable)
    .where(
      and(
        eq(questionsTable.certificationId, cert.id),
        eq(questionsTable.topic, topic),
        eq(questionsTable.difficulty, difficulty),
      ),
    );
  const deficit = MIN_QUESTIONS_PER_BUCKET - count;
  if (deficit <= 0) return 0;

  let context = "";
  try {
    context = await retrieveContext({
      query: `${topic} ${cert.title}`,
      certificationId: cert.id,
      limit: 4,
    });
  } catch (err) {
    logger.warn(
      { err },
      "content agent: RAG retrieval failed for question generation",
    );
  }

  let generated = 0;
  for (let i = 0; i < deficit; i++) {
    try {
      const authored = await generateQuestion({
        certTitle: cert.title,
        certCode: cert.code,
        topic,
        difficulty,
        context,
      });
      const [question] = await db
        .insert(questionsTable)
        .values({
          certificationId: cert.id,
          topic,
          difficulty,
          type: authored.type,
          prompt: authored.prompt,
          explanation: authored.explanation,
          source: "ai",
        })
        .returning();
      await db.insert(questionOptionsTable).values(
        authored.options.map((o, idx) => ({
          questionId: question.id,
          label: o.label,
          isCorrect: o.isCorrect,
          orderIndex: idx,
        })),
      );
      generated++;
    } catch (err) {
      logger.warn(
        { err, certId: cert.id, topic, difficulty },
        "content agent: question generation failed, skipping",
      );
    }
  }
  return generated;
}

/**
 * Refresh one certification's content: ensure every topic has a cached study
 * summary, and top up the question bank so each (topic, difficulty) bucket
 * meets the minimum size. Safe to call concurrently for different
 * certifications; a second call for the same certification while one is
 * already running is a no-op.
 */
export async function refreshCertificationContent(
  certificationId: number,
): Promise<ContentRefreshState> {
  if (!aiEnabled()) {
    const state: ContentRefreshState = {
      ...defaultState(),
      status: "error",
      error: "AI is not configured (missing OPENAI_API_KEY)",
    };
    stateByCert.set(certificationId, state);
    return state;
  }
  if (running.has(certificationId)) {
    return getContentRefreshStatus(certificationId);
  }

  running.add(certificationId);
  const state: ContentRefreshState = {
    ...defaultState(),
    status: "running",
    startedAt: new Date().toISOString(),
  };
  stateByCert.set(certificationId, state);

  try {
    const [cert] = await db
      .select()
      .from(certificationsTable)
      .where(eq(certificationsTable.id, certificationId))
      .limit(1);
    if (!cert) {
      throw new Error(`Certification ${certificationId} not found`);
    }

    const topics = (cert.topics as string[]) ?? [];
    for (const topic of topics) {
      if (await ensureTopicSummary(cert, topic)) state.summariesGenerated++;
      for (const difficulty of DIFFICULTIES) {
        state.questionsGenerated += await topUpQuestionBucket(
          cert,
          topic,
          difficulty,
        );
      }
      state.topicsProcessed++;
    }

    state.status = "done";
    state.finishedAt = new Date().toISOString();
  } catch (err) {
    state.status = "error";
    state.error = err instanceof Error ? err.message : String(err);
    state.finishedAt = new Date().toISOString();
    logger.error({ err, certificationId }, "content agent refresh failed");
  } finally {
    running.delete(certificationId);
    stateByCert.set(certificationId, state);
  }
  return state;
}

/** Scheduled sweep: refresh every certification's content, one at a time. */
export async function runScheduledContentRefresh(): Promise<{
  certificationsProcessed: number;
}> {
  if (!aiEnabled()) return { certificationsProcessed: 0 };
  const certs = await db
    .select({ id: certificationsTable.id })
    .from(certificationsTable);
  for (const c of certs) {
    await refreshCertificationContent(c.id);
  }
  return { certificationsProcessed: certs.length };
}
