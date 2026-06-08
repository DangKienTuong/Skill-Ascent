import { db, examSessionsTable } from "@workspace/db";
import { and, eq, desc, sql } from "drizzle-orm";

export interface ReadinessBreakdown {
  baseScore: number;
  weakTopicPenalty: number;
  recencyAdjustment: number;
  frequencyBonus: number;
  attempts: number;
}

export interface ReadinessResult {
  readiness: number;
  weakTopics: string[];
  strongTopics: string[];
  breakdown: ReadinessBreakdown;
}

export interface ReadinessSessionInput {
  scorePercent: number | null;
  completedAt: Date | null;
  startedAt: Date;
}

export interface TopicAccuracy {
  topic: string;
  total: number;
  correct: number;
}

const clamp = (n: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, n));

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Composite readiness score (0-100) for one learner on one certification.
 *
 * It blends four signals so a single lucky run does not look like mastery:
 *  - a recency-weighted average of recent completed scores (the base),
 *  - a penalty for the number of currently weak topics,
 *  - an adjustment for how recently the learner last practiced, and
 *  - a small bonus for sustained practice frequency.
 */
export function computeReadiness(
  sessions: ReadinessSessionInput[],
  topics: TopicAccuracy[],
  now: Date = new Date(),
): ReadinessResult {
  const completed = sessions
    .filter((s) => s.scorePercent != null)
    .sort((a, b) => {
      const at = (a.completedAt ?? a.startedAt).getTime();
      const bt = (b.completedAt ?? b.startedAt).getTime();
      return bt - at;
    });

  const weakTopics = topics
    .filter((t) => t.total >= 2 && t.correct / t.total < 0.6)
    .sort((a, b) => a.correct / a.total - b.correct / b.total)
    .map((t) => t.topic);
  const strongTopics = topics
    .filter((t) => t.total >= 2 && t.correct / t.total >= 0.85)
    .sort((a, b) => b.correct / b.total - a.correct / a.total)
    .map((t) => t.topic);

  if (completed.length === 0) {
    return {
      readiness: 0,
      weakTopics,
      strongTopics,
      breakdown: {
        baseScore: 0,
        weakTopicPenalty: 0,
        recencyAdjustment: 0,
        frequencyBonus: 0,
        attempts: 0,
      },
    };
  }

  // Recency-weighted average over the last five attempts (newest weighted most).
  const recent = completed.slice(0, 5);
  let weightedSum = 0;
  let weightTotal = 0;
  recent.forEach((s, idx) => {
    const weight = recent.length - idx;
    weightedSum += (s.scorePercent ?? 0) * weight;
    weightTotal += weight;
  });
  const baseScore = weightTotal ? weightedSum / weightTotal : 0;

  const weakTopicPenalty = Math.min(weakTopics.length * 5, 20);

  const lastDate = completed[0].completedAt ?? completed[0].startedAt;
  const daysSince = (now.getTime() - lastDate.getTime()) / DAY_MS;
  let recencyAdjustment = 0;
  if (daysSince <= 7) recencyAdjustment = 5;
  else if (daysSince <= 14) recencyAdjustment = 0;
  else if (daysSince <= 30) recencyAdjustment = -5;
  else recencyAdjustment = -10;

  const sessionsLast30 = completed.filter(
    (s) =>
      (now.getTime() - (s.completedAt ?? s.startedAt).getTime()) / DAY_MS <= 30,
  ).length;
  const frequencyBonus = Math.min(sessionsLast30 * 2, 10);

  const readiness = clamp(
    Math.round(
      baseScore - weakTopicPenalty + recencyAdjustment + frequencyBonus,
    ),
    0,
    100,
  );

  return {
    readiness,
    weakTopics,
    strongTopics,
    breakdown: {
      baseScore: Math.round(baseScore),
      weakTopicPenalty,
      recencyAdjustment,
      frequencyBonus,
      attempts: completed.length,
    },
  };
}

/** Fetch the inputs for one learner/cert and compute their readiness. */
export async function getReadiness(
  userId: string,
  certificationId: number,
  now: Date = new Date(),
): Promise<ReadinessResult> {
  const sessions = await db
    .select({
      scorePercent: examSessionsTable.scorePercent,
      completedAt: examSessionsTable.completedAt,
      startedAt: examSessionsTable.startedAt,
    })
    .from(examSessionsTable)
    .where(
      and(
        eq(examSessionsTable.userId, userId),
        eq(examSessionsTable.certificationId, certificationId),
        eq(examSessionsTable.status, "completed"),
      ),
    )
    .orderBy(desc(examSessionsTable.completedAt));

  const topics = await getTopicAccuracy(userId, certificationId);
  return computeReadiness(sessions, topics, now);
}

/** Per-topic correct/total for a learner across all their sessions on a cert. */
export async function getTopicAccuracy(
  userId: string,
  certificationId: number,
): Promise<TopicAccuracy[]> {
  const rows = await db.execute<{
    topic: string;
    total: number;
    correct: number;
  }>(sql`
    SELECT q.topic AS topic,
           count(*)::int AS total,
           count(*) FILTER (WHERE a.is_correct)::int AS correct
    FROM exam_answers a
    JOIN questions q ON q.id = a.question_id
    JOIN exam_sessions s ON s.id = a.session_id
    WHERE s.user_id = ${userId}
      AND s.certification_id = ${certificationId}
      AND s.status = 'completed'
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
