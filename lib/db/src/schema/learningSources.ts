import {
  pgTable,
  serial,
  text,
  integer,
  timestamp,
} from "drizzle-orm/pg-core";
import { certificationsTable } from "./certifications";

// `status` tracks the ingestion pipeline for manager-uploaded/linked sources:
//   "processing" -> text is being extracted/chunked/embedded
//   "ready"      -> at least one content chunk was persisted
//   "failed"     -> extraction/ingestion errored out (see `error`)
// Seeded/legacy sources are inserted directly as "ready".
export const learningSourcesTable = pgTable("learning_sources", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  provider: text("provider").notNull(),
  url: text("url"),
  description: text("description"),
  certificationId: integer("certification_id").references(
    () => certificationsTable.id,
  ),
  topic: text("topic"),
  objectPath: text("object_path"),
  status: text("status").notNull().default("ready"),
  error: text("error"),
  uploadedBy: text("uploaded_by"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type LearningSource = typeof learningSourcesTable.$inferSelect;
export type InsertLearningSource = typeof learningSourcesTable.$inferInsert;
