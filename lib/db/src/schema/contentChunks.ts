import {
  pgTable,
  serial,
  text,
  integer,
  timestamp,
  vector,
} from "drizzle-orm/pg-core";
import { learningSourcesTable } from "./learningSources";
import { certificationsTable } from "./certifications";

export const contentChunksTable = pgTable("content_chunks", {
  id: serial("id").primaryKey(),
  sourceId: integer("source_id")
    .notNull()
    .references(() => learningSourcesTable.id),
  certificationId: integer("certification_id").references(
    () => certificationsTable.id,
  ),
  topic: text("topic").notNull(),
  title: text("title").notNull(),
  content: text("content").notNull(),
  embedding: vector("embedding", { dimensions: 1536 }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type ContentChunk = typeof contentChunksTable.$inferSelect;
export type InsertContentChunk = typeof contentChunksTable.$inferInsert;
