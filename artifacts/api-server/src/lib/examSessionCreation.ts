import {
  db,
  certificationsTable,
  questionsTable,
  examSessionsTable,
  type ExamSession,
} from "@workspace/db";
import { and, eq, sql } from "drizzle-orm";

export type CreateExamSessionParams = {
  userId: string;
  certificationId: number;
  mode: string;
  topic?: string;
  difficulty?: string;
  questionCount?: number;
};

export type CreateExamSessionResult =
  | { ok: true; session: ExamSession }
  | { ok: false; status: number; error: string };

/**
 * Shared session-creation logic used by both the direct "start a session"
 * route and the roadmap "launch this milestone" route, so question
 * selection (including adaptive practice seeding) stays in one place.
 */
export async function createExamSessionRecord(
  params: CreateExamSessionParams,
): Promise<CreateExamSessionResult> {
  const { userId, certificationId, mode, topic, difficulty, questionCount } =
    params;

  if (mode !== "practice" && mode !== "certification") {
    return {
      ok: false,
      status: 400,
      error: "mode must be 'practice' or 'certification'",
    };
  }

  const [cert] = await db
    .select()
    .from(certificationsTable)
    .where(eq(certificationsTable.id, certificationId))
    .limit(1);
  if (!cert) {
    return { ok: false, status: 404, error: "Certification not found" };
  }

  // Adaptive practice: practice mode with no fixed difficulty selected. The
  // session starts with a single question and grows one question at a time
  // via the /next-question endpoint, with difficulty driven by recent
  // performance.
  const isAdaptive = mode === "practice" && !difficulty;

  const baseConds = [eq(questionsTable.certificationId, certificationId)];
  if (topic) baseConds.push(eq(questionsTable.topic, topic));

  const target = questionCount ? Math.min(questionCount, 50) : 10;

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
      return {
        ok: false,
        status: 400,
        error: "No questions available for this selection",
      };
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
    if (difficulty) conds.push(eq(questionsTable.difficulty, difficulty));
    const picked = await db
      .select({ id: questionsTable.id })
      .from(questionsTable)
      .where(and(...conds))
      .orderBy(sql`random()`)
      .limit(mode === "certification" ? target : Math.min(target, 50));

    if (picked.length === 0) {
      return {
        ok: false,
        status: 400,
        error: "No questions available for this selection",
      };
    }
    questionIds = picked.map((p) => p.id);
    totalQuestions = questionIds.length;
  }

  const [session] = await db
    .insert(examSessionsTable)
    .values({
      userId,
      certificationId,
      mode,
      topic: topic ?? null,
      difficulty: difficulty ?? null,
      status: "in_progress",
      questionIds,
      totalQuestions,
    })
    .returning();

  return { ok: true, session };
}
