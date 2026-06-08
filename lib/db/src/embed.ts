import OpenAI from "openai";
import { db, pool } from "./index";
import { contentChunksTable } from "./schema";
import { isNull, eq } from "drizzle-orm";

async function main() {
  if (!process.env.OPENAI_API_KEY) {
    console.error("OPENAI_API_KEY is not set; cannot generate embeddings.");
    process.exit(1);
  }
  const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

  const chunks = await db
    .select()
    .from(contentChunksTable)
    .where(isNull(contentChunksTable.embedding));

  console.log(`Embedding ${chunks.length} content chunks...`);
  for (const chunk of chunks) {
    const res = await openai.embeddings.create({
      model: "text-embedding-3-small",
      input: `${chunk.title}\n\n${chunk.content}`,
    });
    await db
      .update(contentChunksTable)
      .set({ embedding: res.data[0].embedding })
      .where(eq(contentChunksTable.id, chunk.id));
  }

  console.log("Done embedding content chunks.");
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
