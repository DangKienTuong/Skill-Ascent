import { Router, type IRouter } from "express";
import {
  db,
  certificationsTable,
  questionsTable,
  questionOptionsTable,
  examSessionsTable,
  examAnswersTable,
} from "@workspace/db";
import { and, eq, sql, inArray } from "drizzle-orm";
import { requireAuth, getUserId } from "../middlewares/auth";
import {
  serializeSession,
  loadQuestionsWithOptions,
  serializeQuestionsInOrder,
  serializeQuestion,
} from "../lib/serialize";
import { ensureWeaknessReport } from "./ai";
import { recordProgressSnapshot, ensureWeeklyInsight } from "./learning";
import { logger } from "../lib/logger";

const router: IRouter = Router();

function sameSet(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  const setB = new Set(b);
  return a.every((x) => setB.has(x));
}

async function correctOptionMap(
  questionIds: number[],
): Promise<Map<number, number[]>> {
  const map = new Map<number, number[]>();
  if (questionIds.length === 0) return map;
  const opts = await db
    .select({
      id: questionOptionsTable.id,
      questionId: questionOptionsTable.questionId,
      isCorrect: questionOptionsTable.isCorrect,
    })
    .from(questionOptionsTable)
    .where(inArray(questionOptionsTable.questionId, questionIds));
  for (const o of opts) {
    if (o.isCorrect) {
      const arr = map.get(o.questionId) ?? [];
      arr.push(o.id);
      map.set(o.questionId, arr);
    }
  }
  return map;
}

router.get("/exam-sessions", requireAuth, async (req, res) => {
  const userId = getUserId(res);
  const conds = [eq(examSessionsTable.userId, userId)];
  if (req.query.certificationId) {
    conds.push(
      eq(examSessionsTable.certificationId, Number(req.query.certificationId)),
    );
  }
  if (req.query.status) {
    conds.push(eq(examSessionsTable.status, String(req.query.status)));
  }
  const sessions = await db
    .select()
    .from(examSessionsTable)
    .where(and(...conds))
    .orderBy(sql`${examSessionsTable.startedAt} desc`);

  const certs = await db.select().from(certificationsTable);
  const certById = new Map(certs.map((c) => [c.id, c]));
  res.json(
    sessions
      .filter((s) => certById.has(s.certificationId))
      .map((s) => serializeSession(s, certById.get(s.certificationId)!)),
  );
});

router.post("/exam-sessions", requireAuth, async (req, res) => {
  const userId = getUserId(res);
  const { certificationId, mode, topic, difficulty, questionCount } =
    req.body ?? {};

  if (!certificationId || !mode) {
    res.status(400).json({ error: "certificationId and mode are required" });
    return;
  }
  if (mode !== "practice" && mode !== "certification") {
    res.status(400).json({ error: "mode must be 'practice' or 'certification'" });
    return;
  }

  const [cert] = await db
    .select()
    .from(certificationsTable)
    .where(eq(certificationsTable.id, Number(certificationId)))
    .limit(1);
  if (!cert) {
    res.status(404).json({ error: "Certification not found" });
    return;
  }

  // Adaptive practice: practice mode with no fixed difficulty selected. The
  // session starts with a single question and grows one question at a time via
  // the /next-question endpoint, with difficulty driven by recent performance.
  const isAdaptive = mode === "practice" && !difficulty;

  const baseConds = [eq(questionsTable.certificationId, Number(certificationId))];
  if (topic) baseConds.push(eq(questionsTable.topic, String(topic)));

  const target = questionCount ? Math.min(Number(questionCount), 50) : 10;

  let questionIds: number[];
  let totalQuestions: number;

  if (isAdaptive) {
    // Confirm a pool exists, then seed with one Medium question (fallback any).
    const pool = await db
      .select({ id: questionsTable.id })
      .from(questionsTable)
      .where(and(...baseConds))
      .limit(1);
    if (pool.length === 0) {
      res
        .status(400)
        .json({ error: "No questions available for this selection" });
      return;
    }
    const [first] = await db
      .select({ id: questionsTable.id })
      .from(questionsTable)
      .where(and(...baseConds, eq(questionsTable.difficulty, "Medium")))
      .orderBy(sql`random()`)
      .limit(1);
    let startId = first?.id;
    if (startId == null) {
      const [anyQ] = await db
        .select({ id: questionsTable.id })
        .from(questionsTable)
        .where(and(...baseConds))
        .orderBy(sql`random()`)
        .limit(1);
      startId = anyQ!.id;
    }
    questionIds = [startId];
    totalQuestions = target;
  } else {
    const conds = [...baseConds];
    if (difficulty)
      conds.push(eq(questionsTable.difficulty, String(difficulty)));
    const picked = await db
      .select({ id: questionsTable.id })
      .from(questionsTable)
      .where(and(...conds))
      .orderBy(sql`random()`)
      .limit(
        mode === "certification"
          ? target
          : Math.min(target, 50),
      );

    if (picked.length === 0) {
      res
        .status(400)
        .json({ error: "No questions available for this selection" });
      return;
    }
    questionIds = picked.map((p) => p.id);
    totalQuestions = questionIds.length;
  }

  const [session] = await db
    .insert(examSessionsTable)
    .values({
      userId,
      certificationId: Number(certificationId),
      mode: String(mode),
      topic: topic ? String(topic) : null,
      difficulty: difficulty ? String(difficulty) : null,
      status: "in_progress",
      questionIds,
      totalQuestions,
    })
    .returning();

  const map = await loadQuestionsWithOptions(questionIds);
  res.status(201).json({
    session: serializeSession(session, cert),
    questions: serializeQuestionsInOrder(questionIds, map),
  });
});

async function loadOwnedSession(userId: string, id: number) {
  const [session] = await db
    .select()
    .from(examSessionsTable)
    .where(and(eq(examSessionsTable.id, id), eq(examSessionsTable.userId, userId)))
    .limit(1);
  return session;
}

router.get("/exam-sessions/:id", requireAuth, async (req, res) => {
  const userId = getUserId(res);
  const id = Number(req.params.id);
  const session = await loadOwnedSession(userId, id);
  if (!session) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  const [cert] = await db
    .select()
    .from(certificationsTable)
    .where(eq(certificationsTable.id, session.certificationId))
    .limit(1);
  const map = await loadQuestionsWithOptions(session.questionIds);
  res.json({
    session: serializeSession(session, cert),
    questions: serializeQuestionsInOrder(session.questionIds, map),
  });
});

const DIFFICULTY_LEVELS = ["Easy", "Medium", "Hard"] as const;

router.post("/exam-sessions/:id/next-question", requireAuth, async (req, res) => {
  const userId = getUserId(res);
  const id = Number(req.params.id);
  const session = await loadOwnedSession(userId, id);
  if (!session) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  if (session.mode !== "practice" || session.difficulty) {
    res
      .status(409)
      .json({ error: "This session is not an adaptive practice session" });
    return;
  }
  if (session.status !== "in_progress") {
    res.status(409).json({ error: "This session is no longer active" });
    return;
  }

  // Target reached: the session has grown to its requested length.
  if (session.questionIds.length >= session.totalQuestions) {
    res.json({ done: true, difficulty: null, question: null });
    return;
  }

  // Determine the next difficulty from recent performance. Walk the answered
  // questions in order, using the most recent question's difficulty as the
  // baseline: 2 trailing correct -> step up, 2 trailing wrong -> step down.
  const answers = await db
    .select({
      questionId: examAnswersTable.questionId,
      isCorrect: examAnswersTable.isCorrect,
      difficulty: questionsTable.difficulty,
      answeredAt: examAnswersTable.answeredAt,
    })
    .from(examAnswersTable)
    .innerJoin(
      questionsTable,
      eq(examAnswersTable.questionId, questionsTable.id),
    )
    .where(eq(examAnswersTable.sessionId, id))
    .orderBy(sql`${examAnswersTable.answeredAt} asc`);

  let baselineIdx = 1; // Medium
  if (answers.length > 0) {
    const last = answers[answers.length - 1];
    const li = DIFFICULTY_LEVELS.indexOf(last.difficulty as any);
    if (li >= 0) baselineIdx = li;
  }

  let trailingCorrect = 0;
  let trailingWrong = 0;
  for (let i = answers.length - 1; i >= 0; i--) {
    if (answers[i].isCorrect) {
      if (trailingWrong > 0) break;
      trailingCorrect++;
    } else {
      if (trailingCorrect > 0) break;
      trailingWrong++;
    }
  }

  let targetIdx = baselineIdx;
  if (trailingCorrect >= 2) targetIdx = Math.min(baselineIdx + 1, 2);
  else if (trailingWrong >= 2) targetIdx = Math.max(baselineIdx - 1, 0);

  const baseConds = [eq(questionsTable.certificationId, session.certificationId)];
  if (session.topic) baseConds.push(eq(questionsTable.topic, session.topic));

  // Search the target difficulty first, then progressively nearby difficulties.
  const order: number[] = [targetIdx];
  for (let d = 1; d < DIFFICULTY_LEVELS.length; d++) {
    if (targetIdx - d >= 0) order.push(targetIdx - d);
    if (targetIdx + d <= 2) order.push(targetIdx + d);
  }

  let nextId: number | undefined;
  let nextDifficulty: string | null = null;
  for (const idx of order) {
    const conds = [
      ...baseConds,
      eq(questionsTable.difficulty, DIFFICULTY_LEVELS[idx]),
    ];
    if (session.questionIds.length > 0) {
      conds.push(sql`${questionsTable.id} NOT IN (${sql.join(
        session.questionIds.map((qid) => sql`${qid}`),
        sql`, `,
      )})`);
    }
    const [q] = await db
      .select({ id: questionsTable.id })
      .from(questionsTable)
      .where(and(...conds))
      .orderBy(sql`random()`)
      .limit(1);
    if (q) {
      nextId = q.id;
      nextDifficulty = DIFFICULTY_LEVELS[idx];
      break;
    }
  }

  if (nextId == null) {
    // Pool exhausted before reaching the target. End the session early and
    // shrink the target to the number actually delivered so the final score
    // denominator reflects the questions the user was actually given.
    await db
      .update(examSessionsTable)
      .set({ totalQuestions: session.questionIds.length })
      .where(
        and(
          eq(examSessionsTable.id, id),
          eq(examSessionsTable.status, "in_progress"),
        ),
      );
    res.json({ done: true, difficulty: null, question: null });
    return;
  }

  // Append the selected question atomically. questionIds is a jsonb array, so
  // we concatenate against the live column value (under the row lock Postgres
  // takes during UPDATE) to prevent lost updates from concurrent calls. The
  // length-equality guard is a compare-and-swap on the state we read above: if
  // a concurrent request already advanced the session, the length no longer
  // matches and this update affects zero rows, so only one requester wins per
  // logical step. (The top-of-handler check guarantees the pre-read length is
  // below totalQuestions, so this also enforces the cap.) The containment guard
  // additionally rejects appending a duplicate id.
  const [appended] = await db
    .update(examSessionsTable)
    .set({
      questionIds: sql`${examSessionsTable.questionIds} || to_jsonb(${nextId}::int)`,
    })
    .where(
      and(
        eq(examSessionsTable.id, id),
        eq(examSessionsTable.status, "in_progress"),
        sql`NOT (${examSessionsTable.questionIds} @> to_jsonb(${nextId}::int))`,
        sql`jsonb_array_length(${examSessionsTable.questionIds}) = ${session.questionIds.length}`,
      ),
    )
    .returning({ questionIds: examSessionsTable.questionIds });

  if (!appended) {
    // A concurrent request advanced the session (added a question or reached
    // the target). Ask the client to retry rather than risk a desynced
    // session whose question was never persisted.
    res
      .status(409)
      .json({ error: "Session was updated concurrently; please retry" });
    return;
  }

  const map = await loadQuestionsWithOptions([nextId]);
  const entry = map.get(nextId);
  res.json({
    done: false,
    difficulty: nextDifficulty,
    question: entry ? serializeQuestion(entry.question, entry.options) : null,
  });
});

router.post("/exam-sessions/:id/answers", requireAuth, async (req, res) => {
  const userId = getUserId(res);
  const id = Number(req.params.id);
  const session = await loadOwnedSession(userId, id);
  if (!session) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  if (session.status !== "in_progress") {
    res.status(409).json({ error: "This session is no longer accepting answers" });
    return;
  }
  // Timed mock exam: reject answers submitted after the allotted exam time.
  if (session.mode === "certification") {
    const [cert] = await db
      .select({ examDurationMinutes: certificationsTable.examDurationMinutes })
      .from(certificationsTable)
      .where(eq(certificationsTable.id, session.certificationId))
      .limit(1);
    if (cert) {
      const deadlineMs =
        session.startedAt.getTime() + cert.examDurationMinutes * 60_000;
      // Small grace window to absorb clock skew / in-flight requests.
      if (Date.now() > deadlineMs + 5_000) {
        res.status(409).json({ error: "Exam time has expired" });
        return;
      }
    }
  }
  const questionId = Number(req.body?.questionId);
  const selectedOptionIds: number[] = Array.isArray(req.body?.selectedOptionIds)
    ? req.body.selectedOptionIds.map((n: unknown) => Number(n))
    : [];
  if (!Number.isInteger(questionId)) {
    res.status(400).json({ error: "questionId is required" });
    return;
  }
  if (!session.questionIds.includes(questionId)) {
    res.status(400).json({ error: "Question is not part of this session" });
    return;
  }

  const options = await db
    .select({
      id: questionOptionsTable.id,
      isCorrect: questionOptionsTable.isCorrect,
    })
    .from(questionOptionsTable)
    .where(eq(questionOptionsTable.questionId, questionId));
  const validOptionIds = new Set(options.map((o) => o.id));
  if (selectedOptionIds.some((oid) => !validOptionIds.has(oid))) {
    res
      .status(400)
      .json({ error: "Selected option does not belong to this question" });
    return;
  }
  const correctOptionIds = options.filter((o) => o.isCorrect).map((o) => o.id);
  const isCorrect = sameSet(selectedOptionIds, correctOptionIds);

  const existing = await db
    .select({ id: examAnswersTable.id })
    .from(examAnswersTable)
    .where(
      and(
        eq(examAnswersTable.sessionId, id),
        eq(examAnswersTable.questionId, questionId),
      ),
    )
    .limit(1);

  if (existing.length) {
    await db
      .update(examAnswersTable)
      .set({ selectedOptionIds, isCorrect, answeredAt: new Date() })
      .where(eq(examAnswersTable.id, existing[0].id));
  } else {
    await db.insert(examAnswersTable).values({
      sessionId: id,
      questionId,
      selectedOptionIds,
      isCorrect,
    });
  }

  if (session.mode === "certification") {
    // Mock-exam mode: never reveal correctness or answers until submission.
    res.json({ isCorrect: false, correctOptionIds: [], explanation: null });
    return;
  }

  const [question] = await db
    .select()
    .from(questionsTable)
    .where(eq(questionsTable.id, questionId))
    .limit(1);

  res.json({
    isCorrect,
    correctOptionIds,
    explanation: question?.explanation ?? null,
  });
});

async function buildSummary(
  session: typeof examSessionsTable.$inferSelect,
  cert: typeof certificationsTable.$inferSelect,
) {
  const questionIds = session.questionIds;
  const qMap = await loadQuestionsWithOptions(questionIds);
  const correctMap = await correctOptionMap(questionIds);

  const answers = await db
    .select()
    .from(examAnswersTable)
    .where(eq(examAnswersTable.sessionId, session.id));
  const answerByQ = new Map(answers.map((a) => [a.questionId, a]));

  const topicAgg = new Map<string, { total: number; correct: number }>();
  const review = questionIds
    .filter((qid) => qMap.has(qid))
    .map((qid) => {
      const entry = qMap.get(qid)!;
      const answer = answerByQ.get(qid);
      const correctOptionIds = correctMap.get(qid) ?? [];
      const isCorrect = answer?.isCorrect ?? false;
      const topic = entry.question.topic;
      const agg = topicAgg.get(topic) ?? { total: 0, correct: 0 };
      agg.total += 1;
      if (isCorrect) agg.correct += 1;
      topicAgg.set(topic, agg);
      return {
        question: serializeQuestion(entry.question, entry.options),
        selectedOptionIds: answer?.selectedOptionIds ?? [],
        correctOptionIds,
        isCorrect,
        explanation: entry.question.explanation ?? null,
      };
    });

  const topicScores = [...topicAgg.entries()].map(([topic, v]) => ({
    topic,
    total: v.total,
    correct: v.correct,
  }));
  const weakTopics = topicScores
    .filter((t) => t.correct / t.total < 0.6)
    .map((t) => t.topic);

  return {
    session: serializeSession(session, cert),
    topicScores,
    weakTopics,
    review,
  };
}

router.post("/exam-sessions/:id/submit", requireAuth, async (req, res) => {
  const userId = getUserId(res);
  const id = Number(req.params.id);
  const session = await loadOwnedSession(userId, id);
  if (!session) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  if (session.status !== "in_progress") {
    res.status(409).json({ error: "This session has already been submitted" });
    return;
  }
  const [cert] = await db
    .select()
    .from(certificationsTable)
    .where(eq(certificationsTable.id, session.certificationId))
    .limit(1);

  const inSession = new Set(session.questionIds);
  const answers = await db
    .select()
    .from(examAnswersTable)
    .where(eq(examAnswersTable.sessionId, id));
  const correctCount = answers.filter(
    (a) => inSession.has(a.questionId) && a.isCorrect,
  ).length;
  const total = session.totalQuestions || session.questionIds.length;
  const scorePercent = total ? Math.round((correctCount / total) * 100) : 0;

  const summaryForWeak = await buildSummary(session, cert);

  const timeSpentSeconds =
    req.body?.timeSpentSeconds != null
      ? Number(req.body.timeSpentSeconds)
      : null;

  const [updated] = await db
    .update(examSessionsTable)
    .set({
      status: "completed",
      correctCount,
      scorePercent,
      timeSpentSeconds,
      weakTopics: summaryForWeak.weakTopics,
      completedAt: new Date(),
    })
    .where(
      and(
        eq(examSessionsTable.id, id),
        eq(examSessionsTable.status, "in_progress"),
      ),
    )
    .returning();

  if (!updated) {
    res.status(409).json({ error: "This session has already been submitted" });
    return;
  }

  res.json(await buildSummary(updated, cert));

  // Auto-generate an AI weakness report + study recommendations in the
  // background. Fire-and-forget so submission stays fast; the report endpoint
  // is idempotent and will also generate on demand if this has not finished.
  void ensureWeaknessReport(updated.id).catch((err) =>
    logger.warn({ err }, "background weakness report generation failed"),
  );

  // Record a readiness snapshot, then (after the snapshot exists so the weekly
  // insight can compute a delta) generate this week's AI insight. Both are
  // fire-and-forget and non-fatal.
  void recordProgressSnapshot(updated.userId, updated.certificationId)
    .then(() =>
      ensureWeeklyInsight(updated.userId, updated.certificationId),
    )
    .catch((err) =>
      logger.warn({ err }, "background readiness/insight update failed"),
    );
});

router.get("/exam-sessions/:id/summary", requireAuth, async (req, res) => {
  const userId = getUserId(res);
  const id = Number(req.params.id);
  const session = await loadOwnedSession(userId, id);
  if (!session) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  if (session.mode === "certification" && session.status !== "completed") {
    res.status(409).json({
      error: "Summary is unavailable until the exam is submitted",
    });
    return;
  }
  const [cert] = await db
    .select()
    .from(certificationsTable)
    .where(eq(certificationsTable.id, session.certificationId))
    .limit(1);
  res.json(await buildSummary(session, cert));
});

export default router;
