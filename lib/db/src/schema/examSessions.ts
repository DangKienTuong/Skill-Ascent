import {
  pgTable,
  serial,
  text,
  integer,
  jsonb,
  timestamp,
} from "drizzle-orm/pg-core";
import { usersTable } from "./users";
import { certificationsTable } from "./certifications";

export const examSessionsTable = pgTable("exam_sessions", {
  id: serial("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => usersTable.id),
  certificationId: integer("certification_id")
    .notNull()
    .references(() => certificationsTable.id),
  mode: text("mode").notNull().default("practice"),
  topic: text("topic"),
  difficulty: text("difficulty"),
  status: text("status").notNull().default("in_progress"),
  questionIds: jsonb("question_ids").$type<number[]>().notNull().default([]),
  totalQuestions: integer("total_questions").notNull().default(0),
  correctCount: integer("correct_count"),
  scorePercent: integer("score_percent"),
  timeSpentSeconds: integer("time_spent_seconds"),
  weakTopics: jsonb("weak_topics").$type<string[]>(),
  weaknessSummary: text("weakness_summary"),
  startedAt: timestamp("started_at").notNull().defaultNow(),
  completedAt: timestamp("completed_at"),
});

export type ExamSession = typeof examSessionsTable.$inferSelect;
export type InsertExamSession = typeof examSessionsTable.$inferInsert;
