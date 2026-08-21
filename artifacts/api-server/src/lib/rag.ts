import { db, contentChunksTable, learningSourcesTable } from "@workspace/db";
import { and, eq, ilike, or, sql, desc } from "drizzle-orm";
import { tryEmbedText } from "../ai-service";

export interface RetrievedChunk {
  id: number;
  title: string;
  content: string;
  topic: string;
  sourceName: string;
  certificationId: number | null;
  similarity: number | null;
}

/**
 * Retrieve the most relevant study-library chunks for a query. Uses pgvector
 * cosine similarity when embeddings are available, otherwise falls back to a
 * keyword (ilike) search so the coach still works without AI configured.
 */
export async function retrieveChunks(params: {
  query: string;
  certificationId?: number | null;
  limit?: number;
}): Promise<RetrievedChunk[]> {
  const query = params.query.trim();
  if (!query) return [];
  const limit = Math.min(params.limit ?? 5, 12);

  const sourceNames = new Map(
    (await db.select().from(learningSourcesTable)).map((s) => [s.id, s.name]),
  );

  const embedding = await tryEmbedText(query);

  if (embedding) {
    const vectorLiteral = `[${embedding.join(",")}]`;
    const conds = [sql`${contentChunksTable.embedding} is not null`];
    if (params.certificationId) {
      conds.push(eq(contentChunksTable.certificationId, params.certificationId));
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
      .orderBy(sql`${contentChunksTable.embedding} <=> ${vectorLiteral}::vector`)
      .limit(limit);

    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      content: r.content,
      topic: r.topic,
      sourceName: sourceNames.get(r.sourceId) ?? "Unknown",
      certificationId: r.certificationId,
      similarity: Math.max(0, 1 - Number(r.distance)),
    }));
  }

  const term = `%${query}%`;
  const conds = [
    or(
      ilike(contentChunksTable.title, term),
      ilike(contentChunksTable.content, term),
      ilike(contentChunksTable.topic, term),
    ),
  ];
  if (params.certificationId) {
    conds.push(eq(contentChunksTable.certificationId, params.certificationId));
  }
  const rows = await db
    .select()
    .from(contentChunksTable)
    .where(and(...conds))
    .orderBy(desc(contentChunksTable.id))
    .limit(limit);

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    content: r.content,
    topic: r.topic,
    sourceName: sourceNames.get(r.sourceId) ?? "Unknown",
    certificationId: r.certificationId,
    similarity: null,
  }));
}

/**
 * Retrieve relevant chunks and format them as a single context string suitable
 * for injecting into an LLM prompt.
 */
export async function retrieveContext(params: {
  query: string;
  certificationId?: number | null;
  limit?: number;
}): Promise<string> {
  const chunks = await retrieveChunks(params);
  if (chunks.length === 0) return "";
  return chunks
    .map(
      (c) =>
        `[${c.sourceName} - ${c.topic}] ${c.title}\n${c.content}`,
    )
    .join("\n\n---\n\n");
}
