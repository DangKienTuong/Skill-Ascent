import { pgTable, serial, text } from "drizzle-orm/pg-core";

export const learningSourcesTable = pgTable("learning_sources", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  provider: text("provider").notNull(),
  url: text("url"),
  description: text("description"),
});

export type LearningSource = typeof learningSourcesTable.$inferSelect;
export type InsertLearningSource = typeof learningSourcesTable.$inferInsert;
