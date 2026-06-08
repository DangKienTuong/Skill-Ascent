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
import { examSessionsTable } from "./examSessions";

export const recommendationsTable = pgTable("recommendations", {
  id: serial("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => usersTable.id),
  certificationId: integer("certification_id").references(
    () => certificationsTable.id,
  ),
  sessionId: integer("session_id").references(() => examSessionsTable.id),
  type: text("type").notNull().default("focus"),
  title: text("title").notNull(),
  body: text("body").notNull(),
  topics: jsonb("topics").$type<string[]>().notNull().default([]),
  priority: integer("priority").notNull().default(0),
  status: text("status").notNull().default("active"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type Recommendation = typeof recommendationsTable.$inferSelect;
export type InsertRecommendation = typeof recommendationsTable.$inferInsert;
