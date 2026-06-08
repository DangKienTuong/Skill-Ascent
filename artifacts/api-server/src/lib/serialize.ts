import {
  db,
  questionsTable,
  questionOptionsTable,
  type Certification,
  type Question,
  type QuestionOption,
  type ExamSession,
} from "@workspace/db";
import { inArray, asc } from "drizzle-orm";

export function serializeCertification(
  cert: Certification,
  questionCount: number,
) {
  return {
    id: cert.id,
    slug: cert.slug,
    provider: cert.provider,
    code: cert.code,
    title: cert.title,
    description: cert.description,
    level: cert.level,
    topics: cert.topics,
    examDurationMinutes: cert.examDurationMinutes,
    passingScore: cert.passingScore,
    accentColor: cert.accentColor,
    questionCount,
  };
}

export function serializeQuestion(q: Question, opts: QuestionOption[]) {
  return {
    id: q.id,
    certificationId: q.certificationId,
    topic: q.topic,
    difficulty: q.difficulty,
    type: q.type,
    prompt: q.prompt,
    source: q.source,
    options: opts
      .slice()
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map((o) => ({ id: o.id, label: o.label, orderIndex: o.orderIndex })),
  };
}

export function serializeSession(
  session: ExamSession,
  cert: Pick<
    Certification,
    "title" | "code" | "passingScore" | "examDurationMinutes"
  >,
) {
  return {
    id: session.id,
    certificationId: session.certificationId,
    certificationTitle: cert.title,
    certificationCode: cert.code,
    mode: session.mode,
    topic: session.topic,
    difficulty: session.difficulty,
    status: session.status,
    totalQuestions: session.totalQuestions,
    examDurationMinutes: cert.examDurationMinutes,
    correctCount: session.correctCount,
    scorePercent: session.scorePercent,
    timeSpentSeconds: session.timeSpentSeconds,
    passed:
      session.scorePercent == null
        ? null
        : session.scorePercent >= cert.passingScore,
    startedAt: session.startedAt.toISOString(),
    completedAt: session.completedAt
      ? session.completedAt.toISOString()
      : null,
  };
}

export async function loadQuestionsWithOptions(
  ids: number[],
): Promise<Map<number, { question: Question; options: QuestionOption[] }>> {
  const map = new Map<
    number,
    { question: Question; options: QuestionOption[] }
  >();
  if (ids.length === 0) return map;

  const questions = await db
    .select()
    .from(questionsTable)
    .where(inArray(questionsTable.id, ids));
  const options = await db
    .select()
    .from(questionOptionsTable)
    .where(inArray(questionOptionsTable.questionId, ids))
    .orderBy(asc(questionOptionsTable.orderIndex));

  for (const q of questions) {
    map.set(q.id, { question: q, options: [] });
  }
  for (const o of options) {
    map.get(o.questionId)?.options.push(o);
  }
  return map;
}

export function serializeQuestionsInOrder(
  ids: number[],
  map: Map<number, { question: Question; options: QuestionOption[] }>,
) {
  return ids
    .filter((id) => map.has(id))
    .map((id) => {
      const entry = map.get(id)!;
      return serializeQuestion(entry.question, entry.options);
    });
}
