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

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

const COACH_SYSTEM_PROMPT =
  "You are Skills Rocket Coach, an expert cloud certification tutor for AWS, " +
  "Microsoft Azure, and Google Cloud exams. Be encouraging, precise, and concise. " +
  "Use the provided reference material when it is relevant, and ground your answers " +
  "in real exam concepts. When you are unsure, say so rather than inventing facts. " +
  "Format answers in Markdown: use short paragraphs, bullet lists, and fenced code " +
  "blocks where helpful. Do not use emojis.";

function buildCoachMessages(params: {
  history: ChatMessage[];
  context?: string;
}): ChatMessage[] {
  const messages: ChatMessage[] = [{ role: "system", content: COACH_SYSTEM_PROMPT }];
  if (params.context && params.context.trim()) {
    messages.push({
      role: "system",
      content:
        "Reference material retrieved from the study library. Use it when relevant " +
        "and cite the concepts naturally:\n\n" +
        params.context.trim(),
    });
  }
  messages.push(...params.history);
  return messages;
}

export async function* streamCoachReply(params: {
  history: ChatMessage[];
  context?: string;
}): AsyncGenerator<string> {
  const openai = getClient();
  const stream = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    temperature: 0.5,
    stream: true,
    messages: buildCoachMessages(params),
  });
  for await (const chunk of stream) {
    const delta = chunk.choices[0]?.delta?.content;
    if (delta) yield delta;
  }
}

export async function generateCoachReply(params: {
  history: ChatMessage[];
  context?: string;
}): Promise<string> {
  const openai = getClient();
  const completion = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    temperature: 0.5,
    messages: buildCoachMessages(params),
  });
  return completion.choices[0]?.message?.content?.trim() ?? "";
}

export interface WeaknessRecommendation {
  type: "focus" | "revision" | "resource";
  title: string;
  body: string;
  topics: string[];
  priority: number;
}

export interface WeaknessReport {
  summary: string;
  recommendations: WeaknessRecommendation[];
}

export async function generateWeaknessReport(params: {
  certTitle: string;
  certCode: string;
  scorePercent: number;
  passingScore: number;
  topicScores: { topic: string; total: number; correct: number }[];
  weakTopics: string[];
  context?: string;
}): Promise<WeaknessReport> {
  const openai = getClient();
  const topicLines = params.topicScores
    .map(
      (t) =>
        `- ${t.topic}: ${t.correct}/${t.total} correct (${
          t.total ? Math.round((t.correct / t.total) * 100) : 0
        }%)`,
    )
    .join("\n");

  const completion = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    temperature: 0.5,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content:
          "You are a cloud certification coach analyzing a learner's exam attempt. " +
          "Produce an honest, actionable weakness analysis. Respond ONLY with JSON. " +
          "Do not use emojis.",
      },
      {
        role: "user",
        content: `Certification: ${params.certTitle} (${params.certCode})
Score: ${params.scorePercent}% (passing score ${params.passingScore}%)
Per-topic results:
${topicLines}
Weakest topics: ${params.weakTopics.join(", ") || "none flagged"}
${params.context ? `\nReference material:\n${params.context}\n` : ""}
Return JSON with this exact shape:
{
  "summary": "2-3 sentence overview of how the learner did and where to focus",
  "recommendations": [
    {
      "type": "focus" | "revision" | "resource",
      "title": "short actionable title",
      "body": "2-3 sentences of concrete advice",
      "topics": ["related topic names"],
      "priority": 1
    }
  ]
}
Provide 2 to 4 recommendations. Give the most important weak area priority 1, then 2, 3, etc. Focus on the weakest topics first.`,
      },
    ],
  });

  const raw = completion.choices[0]?.message?.content ?? "{}";
  const parsed = JSON.parse(raw) as WeaknessReport;
  if (!parsed.summary || !Array.isArray(parsed.recommendations)) {
    throw new Error("AI returned malformed weakness report");
  }
  return parsed;
}

export async function generateTopicSummary(params: {
  certTitle: string;
  certCode: string;
  topic: string;
  context?: string;
}): Promise<string> {
  const openai = getClient();
  const completion = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    temperature: 0.4,
    messages: [
      {
        role: "system",
        content:
          "You are a cloud certification tutor. Write a focused study summary for an " +
          "exam topic. Use Markdown with a short intro paragraph followed by a bullet " +
          "list of the key concepts a learner must know. Keep it under 200 words. Do " +
          "not use emojis.",
      },
      {
        role: "user",
        content: `Write a study summary for the topic "${params.topic}" within the "${params.certTitle}" (${params.certCode}) certification exam.${
          params.context ? `\n\nReference material to ground the summary:\n${params.context}` : ""
        }`,
      },
    ],
  });
  return completion.choices[0]?.message?.content?.trim() ?? "";
}

export interface WeeklyInsight {
  title: string;
  body: string;
  trend: "up" | "down" | "flat";
}

export async function generateWeeklyInsight(params: {
  certTitle: string;
  certCode: string;
  readiness: number;
  readinessDelta: number;
  weakTopics: string[];
  strongTopics: string[];
  attemptsThisWeek: number;
  improvedTopics: { topic: string; delta: number }[];
  declinedTopics: { topic: string; delta: number }[];
}): Promise<WeeklyInsight> {
  const openai = getClient();
  const fmt = (list: { topic: string; delta: number }[]) =>
    list.length
      ? list
          .map(
            (t) =>
              `${t.topic} (${t.delta >= 0 ? "+" : ""}${Math.round(t.delta)}%)`,
          )
          .join(", ")
      : "none";

  const completion = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    temperature: 0.5,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content:
          "You are a cloud certification coach writing a learner's weekly progress " +
          "insight. Be concise, specific, and motivating without exaggerating. " +
          "Respond ONLY with JSON. Do not use emojis.",
      },
      {
        role: "user",
        content: `Certification: ${params.certTitle} (${params.certCode})
Current readiness score: ${params.readiness}/100 (change this week: ${
          params.readinessDelta >= 0 ? "+" : ""
        }${params.readinessDelta})
Practice attempts this week: ${params.attemptsThisWeek}
Topics that improved: ${fmt(params.improvedTopics)}
Topics that declined: ${fmt(params.declinedTopics)}
Current weak topics: ${params.weakTopics.join(", ") || "none"}
Current strong topics: ${params.strongTopics.join(", ") || "none"}
Return JSON with this exact shape:
{
  "title": "short headline (max 8 words) summarizing the week",
  "body": "2-3 sentences: what went well, what to focus on next, and one concrete next step",
  "trend": "up" | "down" | "flat"
}`,
      },
    ],
  });

  const raw = completion.choices[0]?.message?.content ?? "{}";
  const parsed = JSON.parse(raw) as WeeklyInsight;
  if (!parsed.title || !parsed.body) {
    throw new Error("AI returned malformed weekly insight");
  }
  if (parsed.trend !== "up" && parsed.trend !== "down" && parsed.trend !== "flat") {
    parsed.trend = "flat";
  }
  return parsed;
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
