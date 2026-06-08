import { Router, type IRouter } from "express";
import {
  db,
  certificationsTable,
  questionsTable,
  questionOptionsTable,
  examSessionsTable,
} from "@workspace/db";
import { and, eq, sql, asc } from "drizzle-orm";
import { requireAuth, getUserId } from "../middlewares/auth";
import {
  serializeQuestion,
  loadQuestionsWithOptions,
} from "../lib/serialize";
import { aiEnabled, generateQuestion, explainQuestion } from "../lib/ai";

const router: IRouter = Router();

router.get("/questions", requireAuth, async (req, res) => {
  const certificationId = Number(req.query.certificationId);
  if (!Number.isInteger(certificationId)) {
    res.status(400).json({ error: "certificationId is required" });
    return;
  }
  const { topic, difficulty, limit } = req.query;
  const conds = [eq(questionsTable.certificationId, certificationId)];
  if (topic) conds.push(eq(questionsTable.topic, String(topic)));
  if (difficulty) conds.push(eq(questionsTable.difficulty, String(difficulty)));

  const max = limit ? Math.min(Number(limit), 100) : 50;
  const rows = await db
    .select()
    .from(questionsTable)
    .where(and(...conds))
    .limit(max);

  const map = await loadQuestionsWithOptions(rows.map((r) => r.id));
  res.json(
    rows.map((q) => serializeQuestion(q, map.get(q.id)?.options ?? [])),
  );
});

router.post(
  "/certifications/:id/generate-question",
  requireAuth,
  async (req, res) => {
    if (!aiEnabled()) {
      res.status(503).json({ error: "AI question generation is not configured" });
      return;
    }
    const id = Number(req.params.id);
    const { topic, difficulty, type } = req.body ?? {};
    if (!topic || !difficulty) {
      res.status(400).json({ error: "topic and difficulty are required" });
      return;
    }

    const [cert] = await db
      .select()
      .from(certificationsTable)
      .where(eq(certificationsTable.id, id))
      .limit(1);
    if (!cert) {
      res.status(404).json({ error: "Not found" });
      return;
    }

    try {
      const generated = await generateQuestion({
        certTitle: cert.title,
        certCode: cert.code,
        topic: String(topic),
        difficulty: String(difficulty),
        type: type ? String(type) : undefined,
      });

      const [question] = await db
        .insert(questionsTable)
        .values({
          certificationId: id,
          topic: String(topic),
          difficulty: String(difficulty),
          type: generated.type,
          prompt: generated.prompt,
          explanation: generated.explanation,
          source: "ai",
        })
        .returning();

      const optionRows = await db
        .insert(questionOptionsTable)
        .values(
          generated.options.map((o, idx) => ({
            questionId: question.id,
            label: o.label,
            isCorrect: o.isCorrect,
            orderIndex: idx,
          })),
        )
        .returning();

      res.status(201).json(serializeQuestion(question, optionRows));
    } catch (err) {
      req.log.error({ err }, "generate-question failed");
      res.status(502).json({ error: "Failed to generate question" });
    }
  },
);

router.post("/questions/:id/explain", requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  const [question] = await db
    .select()
    .from(questionsTable)
    .where(eq(questionsTable.id, id))
    .limit(1);
  if (!question) {
    res.status(404).json({ error: "Not found" });
    return;
  }

  // Exam integrity: never reveal explanations for a question that belongs to one
  // of the requesting user's in-progress certification sessions.
  const userId = getUserId(res);
  const activeCertSessions = await db
    .select({ questionIds: examSessionsTable.questionIds })
    .from(examSessionsTable)
    .where(
      and(
        eq(examSessionsTable.userId, userId),
        eq(examSessionsTable.mode, "certification"),
        eq(examSessionsTable.status, "in_progress"),
      ),
    );
  if (activeCertSessions.some((s) => s.questionIds.includes(id))) {
    res
      .status(409)
      .json({ error: "Explanations are unavailable during an active exam" });
    return;
  }

  const options = await db
    .select()
    .from(questionOptionsTable)
    .where(eq(questionOptionsTable.questionId, id))
    .orderBy(asc(questionOptionsTable.orderIndex));

  const selectedOptionIds: number[] = Array.isArray(req.body?.selectedOptionIds)
    ? req.body.selectedOptionIds
    : [];

  if (!aiEnabled()) {
    res.json({
      explanation:
        question.explanation ??
        "An explanation is not available for this question yet.",
    });
    return;
  }

  try {
    const explanation = await explainQuestion({
      prompt: question.prompt,
      options: options.map((o) => ({ label: o.label, isCorrect: o.isCorrect })),
      selectedLabels: options
        .filter((o) => selectedOptionIds.includes(o.id))
        .map((o) => o.label),
    });
    res.json({ explanation: explanation || question.explanation || "" });
  } catch (err) {
    req.log.error({ err }, "explain failed");
    res.json({
      explanation:
        question.explanation ??
        "An explanation could not be generated right now.",
    });
  }
});

export default router;
