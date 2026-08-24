import { Router, type IRouter } from "express";
import {
  db,
  certificationsTable,
  questionsTable,
  examSessionsTable,
} from "@workspace/db";
import { and, eq, ilike, or, sql, desc } from "drizzle-orm";
import { requireAuth, getUserId } from "../middlewares/auth";
import {
  serializeCertification,
  serializeSession,
} from "../lib/serialize";

const router: IRouter = Router();

async function questionCounts(): Promise<Map<number, number>> {
  const rows = await db
    .select({
      certificationId: questionsTable.certificationId,
      count: sql<number>`count(*)::int`,
    })
    .from(questionsTable)
    .groupBy(questionsTable.certificationId);
  return new Map(rows.map((r) => [r.certificationId, r.count]));
}

router.get("/certifications", requireAuth, async (req, res) => {
  const { provider, level, search } = req.query;
  const conds = [];
  if (provider) conds.push(eq(certificationsTable.provider, String(provider)));
  if (level)
    conds.push(
      ilike(certificationsTable.level, String(level)),
    );
  if (search) {
    const term = `%${String(search)}%`;
    conds.push(
      or(
        ilike(certificationsTable.title, term),
        ilike(certificationsTable.code, term),
        ilike(certificationsTable.description, term),
      ),
    );
  }

  const certs = await db
    .select()
    .from(certificationsTable)
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(certificationsTable.provider, certificationsTable.code);

  const counts = await questionCounts();
  res.json(certs.map((c) => serializeCertification(c, counts.get(c.id) ?? 0)));
});

router.get("/certifications/:id", requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: "Invalid id" });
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

  const counts = await questionCounts();

  const topicRows = await db
    .select({
      topic: questionsTable.topic,
      count: sql<number>`count(*)::int`,
    })
    .from(questionsTable)
    .where(eq(questionsTable.certificationId, id))
    .groupBy(questionsTable.topic)
    .orderBy(questionsTable.topic);

  const userId = getUserId(res);
  const sessions = await db
    .select()
    .from(examSessionsTable)
    .where(
      and(
        eq(examSessionsTable.userId, userId),
        eq(examSessionsTable.certificationId, id),
      ),
    )
    .orderBy(desc(examSessionsTable.startedAt));

  const completed = sessions.filter((s) => s.status === "completed");
  const bestScore = completed.length
    ? Math.max(...completed.map((s) => s.scorePercent ?? 0))
    : null;

  res.json({
    ...serializeCertification(cert, counts.get(cert.id) ?? 0),
    bestScore,
    attempts: completed.length,
    topicBreakdown: topicRows,
    recentSessions: sessions.slice(0, 5).map((s) => serializeSession(s, cert)),
  });
});

export default router;
