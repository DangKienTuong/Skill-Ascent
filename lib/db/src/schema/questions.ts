import {
  pgTable,
  serial,
  text,
  integer,
  timestamp,
} from "drizzle-orm/pg-core";
import { certificationsTable } from "./certifications";

export const questionsTable = pgTable("questions", {
  id: serial("id").primaryKey(),
  certificationId: integer("certification_id")
    .notNull()
    .references(() => certificationsTable.id),
  topic: text("topic").notNull(),
  difficulty: text("difficulty").notNull(),
  type: text("type").notNull().default("multiple_choice"),
  prompt: text("prompt").notNull(),
  explanation: text("explanation"),
  source: text("source").notNull().default("seed"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type Question = typeof questionsTable.$inferSelect;
export type InsertQuestion = typeof questionsTable.$inferInsert;
