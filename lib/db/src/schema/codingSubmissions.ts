import {
  pgTable,
  serial,
  text,
  integer,
  jsonb,
  timestamp,
} from "drizzle-orm/pg-core";
import { usersTable } from "./users";
import { codingChallengesTable } from "./codingChallenges";

export interface CodingTestResult {
  name: string;
  passed: boolean;
  expectedOutput: string;
  actualOutput: string;
  runtimeMs: number;
  error?: string;
  hidden?: boolean;
}

export const codingSubmissionsTable = pgTable("coding_submissions", {
  id: serial("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => usersTable.id),
  challengeId: integer("challenge_id")
    .notNull()
    .references(() => codingChallengesTable.id),
  language: text("language").notNull(),
  code: text("code").notNull(),
  status: text("status").notNull().default("failed"),
  score: integer("score").notNull().default(0),
  passedCount: integer("passed_count").notNull().default(0),
  totalCount: integer("total_count").notNull().default(0),
  runtimeMs: integer("runtime_ms").notNull().default(0),
  results: jsonb("results").$type<CodingTestResult[]>().notNull().default([]),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type CodingSubmission = typeof codingSubmissionsTable.$inferSelect;
export type InsertCodingSubmission =
  typeof codingSubmissionsTable.$inferInsert;
