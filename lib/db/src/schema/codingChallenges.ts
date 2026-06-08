import {
  pgTable,
  serial,
  text,
  integer,
  jsonb,
  timestamp,
} from "drizzle-orm/pg-core";
import { certificationsTable } from "./certifications";

export interface CodingTestCase {
  name: string;
  input: string;
  expectedOutput: string;
  hidden?: boolean;
}

export const codingChallengesTable = pgTable("coding_challenges", {
  id: serial("id").primaryKey(),
  certificationId: integer("certification_id").references(
    () => certificationsTable.id,
  ),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  language: text("language").notNull().default("python"),
  difficulty: text("difficulty").notNull().default("Easy"),
  topic: text("topic"),
  starterCode: text("starter_code").notNull().default(""),
  examples: jsonb("examples").$type<string[]>().notNull().default([]),
  constraints: jsonb("constraints").$type<string[]>().notNull().default([]),
  testCases: jsonb("test_cases")
    .$type<CodingTestCase[]>()
    .notNull()
    .default([]),
  hints: jsonb("hints").$type<string[]>().notNull().default([]),
  timeLimitSeconds: integer("time_limit_seconds").notNull().default(0),
  orderIndex: integer("order_index").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type CodingChallenge = typeof codingChallengesTable.$inferSelect;
export type InsertCodingChallenge =
  typeof codingChallengesTable.$inferInsert;
