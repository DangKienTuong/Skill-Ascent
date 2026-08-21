// -----------------------------------------------------------------------------
// Manager content ingestion pipeline.
//
// Turns a manager-uploaded file or a pasted document link into the same
// content_chunks rows that already power semantic search
// (routes/content.ts, lib/rag.ts) and the Content Agent (ai-service/*). This
// module never talks to the chat/authoring model — it only extracts text,
// chunks it, and embeds each chunk with the shared embedding primitive.
//
// Called exclusively from routes/contentSources.ts, fire-and-forget, right
// after a manager creates a source. Never runs inline with a learner request.
// -----------------------------------------------------------------------------
import { db, learningSourcesTable, contentChunksTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import * as cheerio from "cheerio";
import { tryEmbedText } from "../ai-service";
import { ObjectStorageService } from "./objectStorage";
import { safeFetchBytes } from "./safeFetch";
import { logger } from "./logger";

const objectStorageService = new ObjectStorageService();

const CHUNK_SIZE = 1200;
const CHUNK_OVERLAP = 150;
const MAX_SOURCE_CHARS = 200_000;

/** Split plain text into overlapping ~CHUNK_SIZE-character chunks on paragraph/sentence boundaries where possible. */
export function chunkText(text: string): string[] {
  const normalized = text.replace(/\r\n/g, "\n").replace(/[ \t]+\n/g, "\n").trim();
  if (!normalized) return [];

  const chunks: string[] = [];
  let start = 0;
  while (start < normalized.length) {
    let end = Math.min(start + CHUNK_SIZE, normalized.length);
    if (end < normalized.length) {
      const boundary = normalized.lastIndexOf("\n\n", end);
      if (boundary > start + CHUNK_SIZE / 2) {
        end = boundary;
      }
    }
    const chunk = normalized.slice(start, end).trim();
    if (chunk) chunks.push(chunk);
    if (end >= normalized.length) break;
    start = Math.max(end - CHUNK_OVERLAP, start + 1);
  }
  return chunks;
}

async function bufferFromObject(objectPath: string): Promise<Buffer> {
  const file = await objectStorageService.getObjectEntityFile(objectPath);
  const [buffer] = await file.download();
  return buffer;
}

/** PDFs start with the "%PDF-" magic bytes regardless of how the source labeled the content type; sniff bytes instead of trusting metadata. */
function looksLikePdf(buffer: Buffer): boolean {
  return buffer.subarray(0, 5).toString("latin1") === "%PDF-";
}

async function extractTextFromPdf(buffer: Buffer): Promise<string> {
  const { PDFParse } = await import("pdf-parse");
  const parser = new PDFParse({ data: buffer });
  try {
    const result = await parser.getText();
    return result.text;
  } finally {
    await parser.destroy();
  }
}

/** Extract plain text from an arbitrary byte buffer, dispatching on the sniffed/declared content type. Shared by both upload and link ingestion so a linked PDF is parsed the same way an uploaded one is. */
async function extractTextFromBuffer(
  buffer: Buffer,
  contentType: string,
): Promise<string> {
  if (looksLikePdf(buffer) || contentType.includes("application/pdf")) {
    return extractTextFromPdf(buffer);
  }

  const body = buffer.toString("utf-8");
  if (contentType.includes("text/html") || /<html[\s>]/i.test(body.slice(0, 1000))) {
    const $ = cheerio.load(body);
    $("script, style, nav, footer, header, noscript").remove();
    return $("body").text().replace(/\s+/g, " ").trim();
  }
  return body;
}

async function extractTextFromUpload(objectPath: string): Promise<string> {
  const buffer = await bufferFromObject(objectPath);
  return extractTextFromBuffer(buffer, "");
}

async function extractTextFromLink(url: string): Promise<string> {
  const { buffer, contentType } = await safeFetchBytes(url);
  return extractTextFromBuffer(buffer, contentType);
}

/**
 * Extract, chunk, embed, and persist content chunks for a source, then mark
 * it ready or failed. Safe to call once per source (routes/contentSources.ts
 * only calls this right after insert); re-running would duplicate chunks.
 */
export async function ingestSource(sourceId: number): Promise<void> {
  const [source] = await db
    .select()
    .from(learningSourcesTable)
    .where(eq(learningSourcesTable.id, sourceId))
    .limit(1);
  if (!source) return;

  try {
    let rawText: string;
    if (source.provider === "upload") {
      if (!source.objectPath) throw new Error("Upload source is missing objectPath");
      rawText = await extractTextFromUpload(source.objectPath);
    } else if (source.provider === "link") {
      if (!source.url) throw new Error("Link source is missing url");
      rawText = await extractTextFromLink(source.url);
    } else {
      throw new Error(`Unsupported provider: ${source.provider}`);
    }

    rawText = rawText.slice(0, MAX_SOURCE_CHARS);
    const chunks = chunkText(rawText);
    if (chunks.length === 0) {
      throw new Error("No extractable text found in this source");
    }

    const topic = source.topic?.trim() || source.name;
    for (const [idx, content] of chunks.entries()) {
      const embedding = await tryEmbedText(`${source.name}\n\n${content}`);
      await db.insert(contentChunksTable).values({
        sourceId: source.id,
        certificationId: source.certificationId ?? null,
        topic,
        title: chunks.length > 1 ? `${source.name} (part ${idx + 1})` : source.name,
        content,
        embedding,
      });
    }

    await db
      .update(learningSourcesTable)
      .set({ status: "ready", error: null })
      .where(eq(learningSourcesTable.id, sourceId));
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.error({ err, sourceId }, "content ingestion failed");
    await db
      .update(learningSourcesTable)
      .set({ status: "failed", error: message })
      .where(eq(learningSourcesTable.id, sourceId));
  }
}
