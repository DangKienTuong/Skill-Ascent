import OpenAI from "openai";
import { logger } from "./logger";

let client: OpenAI | null = null;

export function aiEnabled(): boolean {
  return !!process.env.OPENAI_API_KEY;
}

function getClient(): OpenAI {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY is not configured");
  }
  if (!client) {
    client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  return client;
}

export interface GeneratedOption {
  label: string;
  isCorrect: boolean;
}

export interface GeneratedQuestion {
  prompt: string;
  type: "multiple_choice" | "multi_select";
  options: GeneratedOption[];
  explanation: string;
}

export async function generateQuestion(params: {
  certTitle: string;
  certCode: string;
  topic: string;
  difficulty: string;
  type?: string;
}): Promise<GeneratedQuestion> {
  const openai = getClient();
  const wantMulti = params.type === "multi_select";
  const completion = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    temperature: 0.8,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content:
          "You are an expert author of IT certification exam questions. " +
          "Write realistic, exam-grade questions. Respond ONLY with JSON.",
      },
      {
        role: "user",
        content: `Write one ${params.difficulty} difficulty ${
          wantMulti ? "multiple-response (select all that apply)" : "single-answer multiple-choice"
        } question for the "${params.certTitle}" (${params.certCode}) certification exam, on the topic "${params.topic}".
Return JSON with this exact shape:
{
  "prompt": "the question text",
  "type": "${wantMulti ? "multi_select" : "multiple_choice"}",
  "options": [{ "label": "option text", "isCorrect": true|false }, ... 4 options],
  "explanation": "a concise explanation of why the correct answer(s) are right"
}
${wantMulti ? "Mark two or more options as correct." : "Exactly one option must be correct."}`,
      },
    ],
  });

  const raw = completion.choices[0]?.message?.content ?? "{}";
  const parsed = JSON.parse(raw) as GeneratedQuestion;
  if (!parsed.prompt || !Array.isArray(parsed.options)) {
    throw new Error("AI returned malformed question");
  }
  parsed.type = wantMulti ? "multi_select" : "multiple_choice";
  return parsed;
}

export async function explainQuestion(params: {
  prompt: string;
  options: { label: string; isCorrect: boolean }[];
  selectedLabels: string[];
}): Promise<string> {
  const openai = getClient();
  const correct = params.options
    .filter((o) => o.isCorrect)
    .map((o) => o.label)
    .join("; ");
  const completion = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    temperature: 0.4,
    messages: [
      {
        role: "system",
        content:
          "You are a patient certification tutor. Explain clearly and concisely in 2-4 sentences.",
      },
      {
        role: "user",
        content: `Question: ${params.prompt}
Options: ${params.options.map((o) => o.label).join(" | ")}
Correct answer(s): ${correct}
The learner selected: ${params.selectedLabels.join("; ") || "(nothing)"}
Explain why the correct answer is right and, if the learner was wrong, why their choice is not.`,
      },
    ],
  });
  return completion.choices[0]?.message?.content?.trim() ?? "";
}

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
