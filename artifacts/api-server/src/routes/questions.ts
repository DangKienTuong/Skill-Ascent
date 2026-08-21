import { Router, type IRouter } from "express";
import {
  db,
  questionsTable,
  questionOptionsTable,
  examSessionsTable,
} from "@workspace/db";
import { and, eq, asc } from "drizzle-orm";
import { requireAuth, getUserId } from "../middlewares/auth";
import {
  serializeQuestion,
  loadQuestionsWithOptions,
} from "../lib/serialize";
import { aiEnabled } from "../ai-service";
import { explainQuestion } from "../ai-service/coachAgent";
import {
  withGenerationLock,
  LOCK_NAMESPACE,
} from "../ai-service/generationLock";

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

// Note: live, per-request AI question generation used to live here
// (`POST /certifications/:id/generate-question`). It has been retired from
// the learner-facing flow — question authoring is now the Content Agent's
// job, run on a schedule or via a manager-triggered refresh
// (see `ai-service/contentPollingJob.ts` and `routes/contentAgent.ts`).
// Learner requests only ever read questions already persisted by that job.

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

  // User action/input, but cached forever once generated: the explanation
  // text is the same for every learner and every attempt, so once it exists
  // on the question row we always serve that instead of calling AI again.
  if (question.explanation) {
    res.json({ explanation: question.explanation });
    return;
  }

  if (!aiEnabled()) {
    res.json({
      explanation: "An explanation is not available for this question yet.",
    });
    return;
  }

  // Guard against two concurrent cold requests for the same question both
  // calling the model: whoever wins the advisory lock generates and persists
  // the explanation (only if it's still missing once the lock is held —
  // another request may have finished first while we were waiting); everyone
  // else just re-reads whatever ends up on the row. Failures inside the lock
  // (model error, DB error) are caught here so they surface as a normal
  // fallback response instead of a 500.
  let generated: string | null = null;
  try {
    generated = await withGenerationLock(
      LOCK_NAMESPACE.QUESTION_EXPLANATION,
      id,
      async () => {
        const [current] = await db
          .select({ explanation: questionsTable.explanation })
          .from(questionsTable)
          .where(eq(questionsTable.id, id))
          .limit(1);
        if (current?.explanation) return current.explanation;

        const options = await db
          .select()
          .from(questionOptionsTable)
          .where(eq(questionOptionsTable.questionId, id))
          .orderBy(asc(questionOptionsTable.orderIndex));

        const explanation = await explainQuestion({
          prompt: question.prompt,
          options: options.map((o) => ({
            label: o.label,
            isCorrect: o.isCorrect,
          })),
        });
        if (explanation) {
          await db
            .update(questionsTable)
            .set({ explanation })
            .where(eq(questionsTable.id, id));
        }
        return explanation;
      },
    );
  } catch (err) {
    req.log.error({ err }, "explain generation failed");
  }

  if (generated) {
    res.json({ explanation: generated });
    return;
  }

  // Either another request is already generating this (lock held elsewhere),
  // generation failed inside the lock, or the model returned nothing. Re-read
  // once in case a concurrent request finished in the meantime; otherwise
  // report that it isn't ready yet.
  const [latest] = await db
    .select({ explanation: questionsTable.explanation })
    .from(questionsTable)
    .where(eq(questionsTable.id, id))
    .limit(1);
  res.json({
    explanation:
      latest?.explanation ??
      "An explanation is being generated — please try again shortly.",
  });
});

export default router;
