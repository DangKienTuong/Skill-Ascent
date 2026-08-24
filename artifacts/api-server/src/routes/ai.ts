import { Router, type IRouter } from "express";
import {
  db,
  aiConversationsTable,
  aiMessagesTable,
  recommendationsTable,
  aiTopicSummariesTable,
  certificationsTable,
  examSessionsTable,
} from "@workspace/db";
import { and, eq, desc, asc, sql } from "drizzle-orm";
import { requireAuth, getUserId } from "../middlewares/auth";
import { aiEnabled } from "../ai-service";
import {
  streamCoachReply,
  generateWeaknessReport,
  type ChatMessage,
} from "../ai-service/coachAgent";
import { ensureTopicSummary } from "../ai-service/contentPollingJob";
import { retrieveContext } from "../lib/rag";
import { buildLearnerContext } from "../lib/learnerContext";
import { logger } from "../lib/logger";

const router: IRouter = Router();

const MAX_HISTORY = 16;

function serializeConversation(
  c: typeof aiConversationsTable.$inferSelect,
  certTitle?: string | null,
) {
  return {
    id: c.id,
    title: c.title,
    certificationId: c.certificationId,
    certificationTitle: certTitle ?? null,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  };
}

function serializeMessage(m: typeof aiMessagesTable.$inferSelect) {
  return {
    id: m.id,
    role: m.role,
    content: m.content,
    createdAt: m.createdAt.toISOString(),
  };
}

async function loadOwnedConversation(userId: string, id: number) {
  const [conversation] = await db
    .select()
    .from(aiConversationsTable)
    .where(
      and(
        eq(aiConversationsTable.id, id),
        eq(aiConversationsTable.userId, userId),
      ),
    )
    .limit(1);
  return conversation;
}

async function certTitleMap() {
  const certs = await db
    .select({ id: certificationsTable.id, title: certificationsTable.title })
    .from(certificationsTable);
  return new Map(certs.map((c) => [c.id, c.title]));
}

// List conversations
router.get("/ai/conversations", requireAuth, async (_req, res) => {
  const userId = getUserId(res);
  const conversations = await db
    .select()
    .from(aiConversationsTable)
    .where(eq(aiConversationsTable.userId, userId))
    .orderBy(desc(aiConversationsTable.updatedAt));
  const titles = await certTitleMap();
  res.json(
    conversations.map((c) =>
      serializeConversation(
        c,
        c.certificationId ? titles.get(c.certificationId) : null,
      ),
    ),
  );
});

// Create conversation
router.post("/ai/conversations", requireAuth, async (req, res) => {
  const userId = getUserId(res);
  const certificationId = req.body?.certificationId
    ? Number(req.body.certificationId)
    : null;
  const title =
    typeof req.body?.title === "string" && req.body.title.trim()
      ? req.body.title.trim().slice(0, 120)
      : "New conversation";

  let certTitle: string | null = null;
  if (certificationId) {
    const [cert] = await db
      .select({ title: certificationsTable.title })
      .from(certificationsTable)
      .where(eq(certificationsTable.id, certificationId))
      .limit(1);
    if (!cert) {
      res.status(400).json({ error: "Certification not found" });
      return;
    }
    certTitle = cert.title;
  }

  const [conversation] = await db
    .insert(aiConversationsTable)
    .values({ userId, certificationId, title })
    .returning();

  res.status(201).json(serializeConversation(conversation, certTitle));
});

// Get conversation with messages
router.get("/ai/conversations/:id", requireAuth, async (req, res) => {
  const userId = getUserId(res);
  const id = Number(req.params.id);
  const conversation = await loadOwnedConversation(userId, id);
  if (!conversation) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  const messages = await db
    .select()
    .from(aiMessagesTable)
    .where(eq(aiMessagesTable.conversationId, id))
    .orderBy(asc(aiMessagesTable.id));
  let certTitle: string | null = null;
  if (conversation.certificationId) {
    const titles = await certTitleMap();
    certTitle = titles.get(conversation.certificationId) ?? null;
  }
  res.json({
    conversation: serializeConversation(conversation, certTitle),
    messages: messages.map(serializeMessage),
  });
});

// Delete conversation
router.delete("/ai/conversations/:id", requireAuth, async (req, res) => {
  const userId = getUserId(res);
  const id = Number(req.params.id);
  const conversation = await loadOwnedConversation(userId, id);
  if (!conversation) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  await db.delete(aiMessagesTable).where(eq(aiMessagesTable.conversationId, id));
  await db.delete(aiConversationsTable).where(eq(aiConversationsTable.id, id));
  res.status(204).end();
});

// Stream a coach reply (Server-Sent Events). Not part of the generated client;
// the frontend consumes this with a raw fetch + ReadableStream.
router.post("/ai/conversations/:id/stream", requireAuth, async (req, res) => {
  const userId = getUserId(res);
  const id = Number(req.params.id);
  const conversation = await loadOwnedConversation(userId, id);
  if (!conversation) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  const userMessage = String(req.body?.message ?? "").trim();
  if (!userMessage) {
    res.status(400).json({ error: "message is required" });
    return;
  }
  if (!aiEnabled()) {
    res
      .status(503)
      .json({ error: "AI coach is not configured (missing OPENAI_API_KEY)" });
    return;
  }
  const questionContext =
    typeof req.body?.questionContext === "string"
      ? req.body.questionContext.trim().slice(0, 2000)
      : "";

  // Persist the user's message immediately.
  await db.insert(aiMessagesTable).values({
    conversationId: id,
    role: "user",
    content: userMessage,
  });

  // First user message: derive a concise title from it.
  const priorCount = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(aiMessagesTable)
    .where(eq(aiMessagesTable.conversationId, id));
  if ((priorCount[0]?.count ?? 0) <= 1 && conversation.title === "New conversation") {
    const derived = userMessage.slice(0, 60) + (userMessage.length > 60 ? "..." : "");
    await db
      .update(aiConversationsTable)
      .set({ title: derived })
      .where(eq(aiConversationsTable.id, id));
  }

  // Build history (recent messages, capped).
  const allMessages = await db
    .select()
    .from(aiMessagesTable)
    .where(eq(aiMessagesTable.conversationId, id))
    .orderBy(asc(aiMessagesTable.id));
  const history: ChatMessage[] = allMessages
    .slice(-MAX_HISTORY)
    .map((m) => ({
      role: m.role === "assistant" ? "assistant" : "user",
      content: m.content,
    }));

  // Retrieve RAG context from the study library.
  let context = "";
  try {
    const ragQuery = questionContext
      ? `${questionContext}\n\n${userMessage}`
      : userMessage;
    context = await retrieveContext({
      query: ragQuery,
      certificationId: conversation.certificationId,
      limit: 5,
    });
  } catch (err) {
    logger.warn({ err }, "RAG retrieval failed; continuing without context");
  }
  if (questionContext) {
    context = `Current practice question the learner is asking about:\n${questionContext}\n\n${context}`;
  }

  // Personalize the reply with the asking learner's own progress (readiness,
  // weak/strong topics, recent scores) alongside the study-library context.
  let learnerContext = "";
  try {
    learnerContext = await buildLearnerContext({
      userId,
      certificationId: conversation.certificationId,
    });
  } catch (err) {
    logger.warn(
      { err },
      "learner context build failed; continuing without personalization",
    );
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  let full = "";
  try {
    for await (const token of streamCoachReply({
      history,
      context,
      learnerContext,
    })) {
      full += token;
      res.write(`data: ${JSON.stringify({ token })}\n\n`);
    }
  } catch (err) {
    logger.error({ err }, "coach streaming failed");
    res.write(
      `data: ${JSON.stringify({ error: "The coach ran into a problem. Please try again." })}\n\n`,
    );
  }

  // Persist the assistant's full reply.
  if (full.trim()) {
    await db.insert(aiMessagesTable).values({
      conversationId: id,
      role: "assistant",
      content: full,
    });
  }
  await db
    .update(aiConversationsTable)
    .set({ updatedAt: new Date() })
    .where(eq(aiConversationsTable.id, id));

  res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
  res.end();
});

// List active recommendations
router.get("/ai/recommendations", requireAuth, async (_req, res) => {
  const userId = getUserId(res);
  const rows = await db
    .select()
    .from(recommendationsTable)
    .where(
      and(
        eq(recommendationsTable.userId, userId),
        eq(recommendationsTable.status, "active"),
      ),
    )
    .orderBy(
      asc(recommendationsTable.priority),
      desc(recommendationsTable.createdAt),
    );
  const titles = await certTitleMap();
  const certs = await db
    .select({ id: certificationsTable.id, code: certificationsTable.code })
    .from(certificationsTable);
  const codeById = new Map(certs.map((c) => [c.id, c.code]));
  res.json(rows.map((r) => serializeRecommendation(r, titles, codeById)));
});

function serializeRecommendation(
  r: typeof recommendationsTable.$inferSelect,
  titles: Map<number, string>,
  codes: Map<number, string>,
) {
  return {
    id: r.id,
    type: r.type,
    title: r.title,
    body: r.body,
    topics: r.topics ?? [],
    priority: r.priority,
    status: r.status,
    certificationId: r.certificationId,
    certificationTitle: r.certificationId
      ? titles.get(r.certificationId) ?? null
      : null,
    certificationCode: r.certificationId
      ? codes.get(r.certificationId) ?? null
      : null,
    sessionId: r.sessionId,
    createdAt: r.createdAt.toISOString(),
  };
}

// Dismiss a recommendation
router.post(
  "/ai/recommendations/:id/dismiss",
  requireAuth,
  async (req, res) => {
    const userId = getUserId(res);
    const id = Number(req.params.id);
    const [updated] = await db
      .update(recommendationsTable)
      .set({ status: "dismissed" })
      .where(
        and(
          eq(recommendationsTable.id, id),
          eq(recommendationsTable.userId, userId),
        ),
      )
      .returning();
    if (!updated) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    const titles = await certTitleMap();
    const certs = await db
      .select({ id: certificationsTable.id, code: certificationsTable.code })
      .from(certificationsTable);
    const codeById = new Map(certs.map((c) => [c.id, c.code]));
    res.json(serializeRecommendation(updated, titles, codeById));
  },
);

// Weakness report for a session
router.get(
  "/ai/exam-sessions/:id/weakness",
  requireAuth,
  async (req, res) => {
    const userId = getUserId(res);
    const id = Number(req.params.id);
    const [session] = await db
      .select()
      .from(examSessionsTable)
      .where(
        and(
          eq(examSessionsTable.id, id),
          eq(examSessionsTable.userId, userId),
        ),
      )
      .limit(1);
    if (!session) {
      res.status(404).json({ error: "Not found" });
      return;
    }

    await ensureWeaknessReport(id).catch((err) =>
      logger.warn({ err }, "ensureWeaknessReport failed on demand"),
    );

    // Re-read so a summary generated just now is reflected.
    const [refreshed] = await db
      .select({ weaknessSummary: examSessionsTable.weaknessSummary })
      .from(examSessionsTable)
      .where(eq(examSessionsTable.id, id))
      .limit(1);

    const rows = await db
      .select()
      .from(recommendationsTable)
      .where(
        and(
          eq(recommendationsTable.userId, userId),
          eq(recommendationsTable.sessionId, id),
        ),
      )
      .orderBy(asc(recommendationsTable.priority));

    const titles = await certTitleMap();
    const certs = await db
      .select({ id: certificationsTable.id, code: certificationsTable.code })
      .from(certificationsTable);
    const codeById = new Map(certs.map((c) => [c.id, c.code]));

    res.json({
      available: rows.length > 0,
      summary: refreshed?.weaknessSummary ?? null,
      recommendations: rows.map((r) =>
        serializeRecommendation(r, titles, codeById),
      ),
    });
  },
);

// Read-only from the learner's perspective: this route never calls the
// Content Agent inline. It only ever reads `ai_topic_summaries`, which is
// populated exclusively by `ai-service/contentPollingJob.ts` (the scheduled
// sweep or a manager-triggered refresh). On a cache miss we kick off that
// same job in the background (fire-and-forget, after responding) so the
// topic gets warmed for next time, guarded by its per-topic advisory lock so
// concurrent learners hitting the same cold topic never cause more than one
// generation. The response itself carries a `status` so the frontend can
// show "not ready yet" instead of a fake wait.
router.get("/ai/topic-summary", requireAuth, async (req, res) => {
  const certificationId = Number(req.query.certificationId);
  const topic = String(req.query.topic ?? "").trim();
  if (!Number.isInteger(certificationId) || !topic) {
    res
      .status(400)
      .json({ error: "certificationId and topic are required" });
    return;
  }

  const [cert] = await db
    .select()
    .from(certificationsTable)
    .where(eq(certificationsTable.id, certificationId))
    .limit(1);
  if (!cert) {
    res.status(404).json({ error: "Certification not found" });
    return;
  }

  const [cached] = await db
    .select()
    .from(aiTopicSummariesTable)
    .where(
      and(
        eq(aiTopicSummariesTable.certificationId, certificationId),
        eq(aiTopicSummariesTable.topic, topic),
      ),
    )
    .limit(1);
  if (cached) {
    res.json({
      topic,
      certificationId,
      summary: cached.summary,
      status: "ready",
    });
    return;
  }

  if (!aiEnabled()) {
    res.json({
      topic,
      certificationId,
      summary: null,
      status: "unavailable",
    });
    return;
  }

  res.json({ topic, certificationId, summary: null, status: "pending" });

  void ensureTopicSummary(cert, topic).catch((err) =>
    logger.warn({ err, certificationId, topic }, "topic summary warm-up failed"),
  );
});

// ---------------------------------------------------------------------------
// Weakness report generation (shared by exam submit hook + on-demand endpoint)
// ---------------------------------------------------------------------------

// In-process guard against duplicate concurrent generation for the same session.
const generating = new Set<number>();

export async function ensureWeaknessReport(sessionId: number): Promise<void> {
  if (!aiEnabled()) return;
  if (generating.has(sessionId)) return;

  // Skip if recommendations already exist for this session.
  const existing = await db
    .select({ id: recommendationsTable.id })
    .from(recommendationsTable)
    .where(eq(recommendationsTable.sessionId, sessionId))
    .limit(1);
  if (existing.length > 0) return;

  generating.add(sessionId);
  try {
    const [session] = await db
      .select()
      .from(examSessionsTable)
      .where(eq(examSessionsTable.id, sessionId))
      .limit(1);
    if (!session || session.status !== "completed") return;

    const [cert] = await db
      .select()
      .from(certificationsTable)
      .where(eq(certificationsTable.id, session.certificationId))
      .limit(1);
    if (!cert) return;

    const topicScores = await computeTopicScores(sessionId, session.questionIds);
    if (topicScores.length === 0) return;
    const weakTopics = topicScores
      .filter((t) => t.total > 0 && t.correct / t.total < 0.6)
      .map((t) => t.topic);

    let context = "";
    if (weakTopics.length > 0) {
      try {
        context = await retrieveContext({
          query: `${cert.title} ${weakTopics.join(" ")}`,
          certificationId: cert.id,
          limit: 4,
        });
      } catch (err) {
        logger.warn({ err }, "RAG retrieval failed for weakness report");
      }
    }

    const report = await generateWeaknessReport({
      certTitle: cert.title,
      certCode: cert.code,
      scorePercent: session.scorePercent ?? 0,
      passingScore: cert.passingScore,
      topicScores,
      weakTopics,
      context,
    });

    await db
      .update(examSessionsTable)
      .set({ weaknessSummary: report.summary })
      .where(eq(examSessionsTable.id, sessionId));

    if (report.recommendations.length > 0) {
      await db.insert(recommendationsTable).values(
        report.recommendations.map((r) => ({
          userId: session.userId,
          certificationId: cert.id,
          sessionId,
          type: r.type ?? "focus",
          title: r.title,
          body: r.body,
          topics: Array.isArray(r.topics) ? r.topics : [],
          priority: r.priority ?? 1,
          status: "active",
        })),
      );
    }
  } catch (err) {
    logger.error({ err }, "weakness report generation failed");
  } finally {
    generating.delete(sessionId);
  }
}

async function computeTopicScores(
  sessionId: number,
  questionIds: number[],
): Promise<{ topic: string; total: number; correct: number }[]> {
  if (questionIds.length === 0) return [];
  const rows = await db.execute<{
    topic: string;
    total: number;
    correct: number;
  }>(sql`
    SELECT q.topic AS topic,
           count(*)::int AS total,
           count(*) FILTER (WHERE a.is_correct)::int AS correct
    FROM questions q
    JOIN exam_answers a ON a.question_id = q.id
    WHERE a.session_id = ${sessionId}
    GROUP BY q.topic
  `);
  const list = (rows.rows ?? rows) as unknown as {
    topic: string;
    total: number;
    correct: number;
  }[];
  return list.map((r) => ({
    topic: r.topic,
    total: Number(r.total),
    correct: Number(r.correct),
  }));
}

export default router;
