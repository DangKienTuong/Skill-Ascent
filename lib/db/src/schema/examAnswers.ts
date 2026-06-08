import {
  pgTable,
  serial,
  integer,
  jsonb,
  boolean,
  timestamp,
} from "drizzle-orm/pg-core";
import { examSessionsTable } from "./examSessions";
import { questionsTable } from "./questions";

export const examAnswersTable = pgTable("exam_answers", {
  id: serial("id").primaryKey(),
  sessionId: integer("session_id")
    .notNull()
    .references(() => examSessionsTable.id),
  questionId: integer("question_id")
    .notNull()
    .references(() => questionsTable.id),
  selectedOptionIds: jsonb("selected_option_ids")
    .$type<number[]>()
    .notNull()
    .default([]),
  isCorrect: boolean("is_correct").notNull().default(false),
  answeredAt: timestamp("answered_at").notNull().defaultNow(),
});

export type ExamAnswer = typeof examAnswersTable.$inferSelect;
export type InsertExamAnswer = typeof examAnswersTable.$inferInsert;
