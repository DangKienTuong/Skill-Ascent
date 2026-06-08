import {
  pgTable,
  serial,
  text,
  integer,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";
import { certificationsTable } from "./certifications";

export const aiTopicSummariesTable = pgTable(
  "ai_topic_summaries",
  {
    id: serial("id").primaryKey(),
    certificationId: integer("certification_id")
      .notNull()
      .references(() => certificationsTable.id),
    topic: text("topic").notNull(),
    summary: text("summary").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    certTopicUnique: unique().on(t.certificationId, t.topic),
  }),
);

export type AiTopicSummary = typeof aiTopicSummariesTable.$inferSelect;
export type InsertAiTopicSummary = typeof aiTopicSummariesTable.$inferInsert;
