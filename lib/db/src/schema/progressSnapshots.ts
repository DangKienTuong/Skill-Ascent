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

export const progressSnapshotsTable = pgTable("progress_snapshots", {
  id: serial("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => usersTable.id),
  certificationId: integer("certification_id")
    .notNull()
    .references(() => certificationsTable.id),
  readinessScore: integer("readiness_score").notNull().default(0),
  weakTopics: jsonb("weak_topics").$type<string[]>().notNull().default([]),
  strongTopics: jsonb("strong_topics").$type<string[]>().notNull().default([]),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type ProgressSnapshot = typeof progressSnapshotsTable.$inferSelect;
export type InsertProgressSnapshot =
  typeof progressSnapshotsTable.$inferInsert;
