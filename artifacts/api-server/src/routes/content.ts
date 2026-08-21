import { Router, type IRouter } from "express";
import {
  db,
  learningSourcesTable,
  contentChunksTable,
} from "@workspace/db";
import { and, eq, ilike, or, sql, desc } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";
import { tryEmbedText } from "../ai-service";

const router: IRouter = Router();

router.get("/learning-sources", requireAuth, async (_req, res) => {
  const sources = await db.select().from(learningSourcesTable);
  const counts = await db
    .select({
      sourceId: contentChunksTable.sourceId,
      count: sql<number>`count(*)::int`,
    })
    .from(contentChunksTable)
    .groupBy(contentChunksTable.sourceId);
  const countMap = new Map(counts.map((c) => [c.sourceId, c.count]));

  res.json(
    sources.map((s) => ({
      id: s.id,
      name: s.name,
      provider: s.provider,
      url: s.url,
      description: s.description,
      chunkCount: countMap.get(s.id) ?? 0,
    })),
  );
});

router.post("/content/search", requireAuth, async (req, res) => {
  const query = String(req.body?.query ?? "").trim();
  if (!query) {
    res.status(400).json({ error: "query is required" });
    return;
  }
  const certificationId = req.body?.certificationId
    ? Number(req.body.certificationId)
    : undefined;
  const limit = req.body?.limit ? Math.min(Number(req.body.limit), 25) : 8;

  const sourceNames = new Map(
    (await db.select().from(learningSourcesTable)).map((s) => [s.id, s.name]),
  );

  const embedding = await tryEmbedText(query);

  if (embedding) {
    const vectorLiteral = `[${embedding.join(",")}]`;
    const conds = [sql`${contentChunksTable.embedding} is not null`];
    if (certificationId) {
      conds.push(eq(contentChunksTable.certificationId, certificationId));
    }
    const rows = await db
      .select({
        id: contentChunksTable.id,
        title: contentChunksTable.title,
        content: contentChunksTable.content,
        topic: contentChunksTable.topic,
        sourceId: contentChunksTable.sourceId,
        certificationId: contentChunksTable.certificationId,
        distance: sql<number>`${contentChunksTable.embedding} <=> ${vectorLiteral}::vector`,
      })
      .from(contentChunksTable)
      .where(and(...conds))
      .orderBy(
        sql`${contentChunksTable.embedding} <=> ${vectorLiteral}::vector`,
      )
      .limit(limit);

    res.json(
      rows.map((r) => ({
        id: r.id,
        title: r.title,
        content: r.content,
        topic: r.topic,
        sourceName: sourceNames.get(r.sourceId) ?? "Unknown",
        certificationId: r.certificationId,
        similarity: Math.max(0, 1 - Number(r.distance)),
      })),
    );
    return;
  }

  const term = `%${query}%`;
  const conds = [
    or(
      ilike(contentChunksTable.title, term),
      ilike(contentChunksTable.content, term),
      ilike(contentChunksTable.topic, term),
    ),
  ];
  if (certificationId) {
    conds.push(eq(contentChunksTable.certificationId, certificationId));
  }
  const rows = await db
    .select()
    .from(contentChunksTable)
    .where(and(...conds))
    .orderBy(desc(contentChunksTable.id))
    .limit(limit);

  res.json(
    rows.map((r) => ({
      id: r.id,
      title: r.title,
      content: r.content,
      topic: r.topic,
      sourceName: sourceNames.get(r.sourceId) ?? "Unknown",
      certificationId: r.certificationId,
      similarity: null,
    })),
  );
});

export default router;
