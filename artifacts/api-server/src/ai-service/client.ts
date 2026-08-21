// -----------------------------------------------------------------------------
// AI service: low-level model client.
//
// This is the only place that talks to OpenAI directly. `coachAgent.ts` and
// `contentAgent.ts` build on top of it; route handlers should never import
// `openai` directly.
// -----------------------------------------------------------------------------
import OpenAI from "openai";
import { logger } from "../lib/logger";

let client: OpenAI | null = null;

export function aiEnabled(): boolean {
  return !!process.env.OPENAI_API_KEY;
}

export function getClient(): OpenAI {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY is not configured");
  }
  if (!client) {
    client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  return client;
}

/**
 * Shared embedding primitive used by both agents for RAG retrieval
 * (Coaching Agent chat context) and content search. Not itself an
 * "agent" call — it never generates learner-facing text.
 */
export async function embedText(text: string): Promise<number[]> {
  const openai = getClient();
  const res = await openai.embeddings.create({
    model: "text-embedding-3-small",
    input: text,
  });
  return res.data[0].embedding;
}

export async function tryEmbedText(text: string): Promise<number[] | null> {
  if (!aiEnabled()) return null;
  try {
    return await embedText(text);
  } catch (err) {
    logger.warn({ err }, "embedding failed");
    return null;
  }
}
