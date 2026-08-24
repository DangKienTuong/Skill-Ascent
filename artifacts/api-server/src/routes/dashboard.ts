import { Router, type IRouter } from "express";
import {
  db,
  certificationsTable,
  questionsTable,
  examSessionsTable,
  examAnswersTable,
  usersTable,
} from "@workspace/db";
import { and, eq, desc, inArray } from "drizzle-orm";
import { requireAuth, requireManager, getUserId } from "../middlewares/auth";
import { serializeCertification, serializeSession } from "../lib/serialize";

const router: IRouter = Router();

function bestPerCert(
  sessions: { certificationId: number; scorePercent: number | null }[],
) {
  const map = new Map<number, number>();
  for (const s of sessions) {
    if (s.scorePercent == null) continue;
    map.set(
      s.certificationId,
      Math.max(map.get(s.certificationId) ?? 0, s.scorePercent),
    );
  }
  return map;
}

router.get("/dashboard/summary", requireAuth, async (_req, res) => {
  const userId = getUserId(res);

  const certs = await db.select().from(certificationsTable);
  const certById = new Map(certs.map((c) => [c.id, c]));

  const sessions = await db
    .select()
    .from(examSessionsTable)
    .where(eq(examSessionsTable.userId, userId))
    .orderBy(desc(examSessionsTable.startedAt));

  const completed = sessions.filter((s) => s.status === "completed");
  const startedCertIds = new Set(sessions.map((s) => s.certificationId));

  const averageScore = completed.length
    ? Math.round(
        completed.reduce((acc, s) => acc + (s.scorePercent ?? 0), 0) /
          completed.length,
      )
    : 0;

  const sessionIds = sessions.map((s) => s.id);
  const certIdBySessionId = new Map(sessions.map((s) => [s.id, s.certificationId]));
  let questionsAnswered = 0;
  const wrongByTopic = new Map<string, { wrong: number; total: number }>();
  // For linking each weak topic back into practice content, track which
  // certification most of its wrong answers came from.
  const certCountByTopic = new Map<string, Map<number, number>>();
  if (sessionIds.length) {
    const answers = await db
      .select({
        isCorrect: examAnswersTable.isCorrect,
        topic: questionsTable.topic,
        sessionId: examAnswersTable.sessionId,
      })
      .from(examAnswersTable)
      .innerJoin(
        questionsTable,
        eq(examAnswersTable.questionId, questionsTable.id),
      )
      .where(inArray(examAnswersTable.sessionId, sessionIds));
    questionsAnswered = answers.length;
    for (const a of answers) {
      const agg = wrongByTopic.get(a.topic) ?? { wrong: 0, total: 0 };
      agg.total += 1;
      if (!a.isCorrect) agg.wrong += 1;
      wrongByTopic.set(a.topic, agg);

      const certId = certIdBySessionId.get(a.sessionId);
      if (certId != null) {
        const counts = certCountByTopic.get(a.topic) ?? new Map<number, number>();
        counts.set(certId, (counts.get(certId) ?? 0) + 1);
        certCountByTopic.set(a.topic, counts);
      }
    }
  }

  const best = bestPerCert(completed);
  const lastByCert = new Map<number, number | null>();
  for (const s of completed) {
    if (!lastByCert.has(s.certificationId)) {
      lastByCert.set(s.certificationId, s.scorePercent);
    }
  }

  const certProgress = [...startedCertIds]
    .map((cid) => {
      const cert = certById.get(cid);
      if (!cert) return null;
      const attempts = completed.filter(
        (s) => s.certificationId === cid,
      ).length;
      const bestScore = best.has(cid) ? best.get(cid)! : null;
      return {
        certificationId: cid,
        certificationTitle: cert.title,
        certificationCode: cert.code,
        provider: cert.provider,
        attempts,
        bestScore,
        lastScore: lastByCert.get(cid) ?? null,
        readiness: bestScore ?? 0,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const weakTopics = [...wrongByTopic.entries()]
    .filter(([, v]) => v.wrong / v.total >= 0.4)
    .map(([topic]) => {
      const counts = certCountByTopic.get(topic);
      const certificationId = counts
        ? [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0]
        : null;
      return { topic, certificationId };
    })
    .filter((t): t is { topic: string; certificationId: number } => t.certificationId != null)
    .slice(0, 5);

  res.json({
    certsStarted: startedCertIds.size,
    sessionsCompleted: completed.length,
    averageScore,
    questionsAnswered,
    certProgress,
    recentSessions: sessions
      .slice(0, 5)
      .map((s) => serializeSession(s, certById.get(s.certificationId)!)),
    weakTopics,
  });
});

router.get("/dashboard/team", requireAuth, requireManager, async (_req, res) => {
  const certs = await db.select().from(certificationsTable);
  const certById = new Map(certs.map((c) => [c.id, c]));

  const users = await db.select().from(usersTable);
  const sessions = await db
    .select()
    .from(examSessionsTable)
    .where(eq(examSessionsTable.status, "completed"));

  const sessionsByUser = new Map<number | string, typeof sessions>();
  for (const s of sessions) {
    const arr = sessionsByUser.get(s.userId) ?? [];
    arr.push(s);
    sessionsByUser.set(s.userId, arr);
  }

  const members = users.map((u) => {
    const userSessions = sessionsByUser.get(u.id) ?? [];
    const best = bestPerCert(userSessions);
    const certScores = [...best.entries()].map(([cid, score]) => ({
      certificationId: cid,
      certificationCode: certById.get(cid)?.code ?? "",
      score,
    }));
    const averageReadiness = certScores.length
      ? Math.round(
          certScores.reduce((a, c) => a + c.score, 0) / certScores.length,
        )
      : 0;
    return {
      id: u.id,
      name: u.name ?? u.email ?? "Learner",
      email: u.email,
      role: u.role,
      avatarColor: u.avatarColor,
      averageReadiness,
      sessionsCompleted: userSessions.length,
      certScores,
    };
  });

  const withScores = members.filter((m) => m.certScores.length > 0);
  const averageReadiness = withScores.length
    ? Math.round(
        withScores.reduce((a, m) => a + m.averageReadiness, 0) /
          withScores.length,
      )
    : 0;

  const counts = new Map<number, number>();
  res.json({
    members,
    certifications: certs.map((c) =>
      serializeCertification(c, counts.get(c.id) ?? 0),
    ),
    averageReadiness,
  });
});

export default router;
