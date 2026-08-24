import { db, examSessionsTable, certificationsTable } from "@workspace/db";
import { eq, desc } from "drizzle-orm";
import { getReadiness } from "./readiness";

export interface LearnerContextParams {
  userId: string;
  /** Certification the learner is currently asking about, if known. */
  certificationId?: number | null;
}

/**
 * Build a compact summary of the asking learner's own progress (readiness,
 * weak/strong topics, recent scores, in-progress work) so coach replies can
 * be personalized instead of generic. This is the learner's own data only —
 * never another user's — and is cheap enough to compute on every chat turn.
 */
export async function buildLearnerContext(
  params: LearnerContextParams,
): Promise<string> {
  const { userId } = params;

  const sessions = await db
    .select()
    .from(examSessionsTable)
    .where(eq(examSessionsTable.userId, userId))
    .orderBy(desc(examSessionsTable.startedAt));

  if (sessions.length === 0) {
    return (
      "Learner profile: this learner has not completed any practice sessions " +
      "yet. Encourage them to start practicing rather than assuming any prior " +
      "knowledge level."
    );
  }

  const startedCertIds = [...new Set(sessions.map((s) => s.certificationId))];
  // Focus on the certification the learner is currently asking about (if the
  // conversation is scoped to one); otherwise summarize everything they've
  // started so the coach still has some grounding.
  const focusCertIds = params.certificationId
    ? [params.certificationId]
    : startedCertIds;

  const certs = await db.select().from(certificationsTable);
  const certById = new Map(certs.map((c) => [c.id, c]));

  const lines: string[] = [];
  for (const certId of focusCertIds) {
    const cert = certById.get(certId);
    if (!cert) continue;

    const readiness = await getReadiness(userId, certId);
    const certSessions = sessions.filter((s) => s.certificationId === certId);
    const completed = certSessions.filter((s) => s.status === "completed");
    const hasInProgress = certSessions.some((s) => s.status === "in_progress");
    const lastScore = completed[0]?.scorePercent ?? null;

    const parts = [
      `readiness ${readiness.readiness}/100`,
      `${completed.length} completed attempt(s)`,
    ];
    if (lastScore != null) parts.push(`most recent score ${lastScore}%`);
    if (hasInProgress) parts.push("has a session in progress right now");
    if (readiness.weakTopics.length) {
      parts.push(`weak topics: ${readiness.weakTopics.join(", ")}`);
    }
    if (readiness.strongTopics.length) {
      parts.push(`strong topics: ${readiness.strongTopics.join(", ")}`);
    }

    lines.push(`- ${cert.title} (${cert.code}): ${parts.join("; ")}.`);
  }

  if (lines.length === 0) return "";

  return (
    "Learner profile — this is the asking learner's own progress. Use it to " +
    "personalize your answer (e.g. connect the question to their weak topics, " +
    "match the depth to their level, be more encouraging if they're new). Do " +
    "not recite these stats back verbatim unless asked:\n" +
    lines.join("\n")
  );
}
