// -----------------------------------------------------------------------------
// Content Agent
//
// Authors and refreshes the static content learners read: exam/practice
// questions and topic study summaries. Every function here is only ever
// invoked from `contentPollingJob.ts` (scheduled sweep or manager-triggered
// on-request refresh) — never synchronously inside a learner-facing request.
// Learner-facing routes only ever read what this agent has already written to
// the database.
// -----------------------------------------------------------------------------
import { getClient } from "./client";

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
  context?: string;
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
        } question for the "${params.certTitle}" (${params.certCode}) certification exam, on the topic "${params.topic}".${
          params.context
            ? `\n\nGround the question in this reference material where relevant:\n${params.context}`
            : ""
        }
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

// On-request/combine: generates a topic study summary from reference material
// gathered elsewhere (RAG context). The caller is responsible for caching the
// result so this never runs twice for the same (certification, topic) pair.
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

export { aiEnabled } from "./client";
