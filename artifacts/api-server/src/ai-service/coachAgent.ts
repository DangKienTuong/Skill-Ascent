// -----------------------------------------------------------------------------
// Coaching Agent
//
// Everything here is either:
//   (a) a direct user-action/input flow that waits for a live response
//       (chat streaming, one-shot question hints), or
//   (b) a "pure AI, always runs once" personalization flow triggered by a
//       concrete event (an exam session finishing, a new study week starting)
//       whose output is persisted immediately so it is never regenerated.
//
// Nothing in this file ever runs on a schedule and nothing here authors new
// exam/practice content — that is the Content Agent's job (see
// `contentAgent.ts` and `contentPollingJob.ts`).
// -----------------------------------------------------------------------------
import { getClient } from "./client";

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
  learnerContext?: string;
}): ChatMessage[] {
  const messages: ChatMessage[] = [{ role: "system", content: COACH_SYSTEM_PROMPT }];
  if (params.learnerContext && params.learnerContext.trim()) {
    messages.push({ role: "system", content: params.learnerContext.trim() });
  }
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

// User action/input: the learner is actively chatting and waiting for tokens
// to stream back in real time.
export async function* streamCoachReply(params: {
  history: ChatMessage[];
  context?: string;
  learnerContext?: string;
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

// User action/input: same as above without streaming (used where SSE isn't
// available).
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

// User action/input, but the result is cached forever once generated: the
// learner asks "why is this the answer" and the explanation never changes
// after the first generation, so it is written back onto the question row by
// the caller and never regenerated.
export async function explainQuestion(params: {
  prompt: string;
  options: { label: string; isCorrect: boolean }[];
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
Explain why the correct answer is right, and briefly why the other options are wrong. This explanation will be shown to every learner regardless of what they selected, so do not reference a specific learner's choice.`,
      },
    ],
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

// Pure AI, always runs exactly once: triggered right after an exam session
// completes. The caller (`ensureWeaknessReport`) guards this so it is never
// regenerated for the same session.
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
  "summary": "1-2 sentence analysis of why these topics are weak, grounded in the scores above",
  "recommendations": [
    {
      "type": "focus" | "revision" | "resource",
      "title": "short actionable title naming the topic",
      "body": "ONE concise sentence: the specific learning action to take next",
      "topics": ["related topic names"],
      "priority": 1
    }
  ]
}
You MUST include exactly one "focus" recommendation for EVERY topic listed in "Weakest topics" above, each with "topics" set to a single-element array containing just that topic name. You may add up to 2 additional general "revision" or "resource" recommendations after those. Order by priority, most important weak area first.`,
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

export interface WeeklyInsight {
  title: string;
  body: string;
  trend: "up" | "down" | "flat";
  topic: string | null;
}

// Pure AI, always runs exactly once per learner per ISO week: the caller
// (`ensureWeeklyInsight`) keys generation off a unique (user, cert, week)
// index so this never runs twice for the same week.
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
  "body": "ONE short, scannable sentence (max ~16 words): the single most useful next step",
  "trend": "up" | "down" | "flat",
  "topic": "the one topic this insight is most about (a declined, weak, or improved topic name), or null if none applies"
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
  if (typeof parsed.topic !== "string" || !parsed.topic.trim()) {
    parsed.topic = null;
  }
  return parsed;
}

export { aiEnabled } from "./client";
