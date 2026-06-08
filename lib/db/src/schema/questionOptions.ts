import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
} from "drizzle-orm/pg-core";
import { questionsTable } from "./questions";

export const questionOptionsTable = pgTable("question_options", {
  id: serial("id").primaryKey(),
  questionId: integer("question_id")
    .notNull()
    .references(() => questionsTable.id),
  label: text("label").notNull(),
  isCorrect: boolean("is_correct").notNull().default(false),
  orderIndex: integer("order_index").notNull().default(0),
});

export type QuestionOption = typeof questionOptionsTable.$inferSelect;
export type InsertQuestionOption = typeof questionOptionsTable.$inferInsert;
