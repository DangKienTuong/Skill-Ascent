import { pgTable, serial, text, integer, jsonb } from "drizzle-orm/pg-core";

export const certificationsTable = pgTable("certifications", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  provider: text("provider").notNull(),
  code: text("code").notNull(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  level: text("level").notNull(),
  topics: jsonb("topics").$type<string[]>().notNull().default([]),
  examDurationMinutes: integer("exam_duration_minutes").notNull().default(60),
  passingScore: integer("passing_score").notNull().default(70),
  accentColor: text("accent_color"),
});

export type Certification = typeof certificationsTable.$inferSelect;
export type InsertCertification = typeof certificationsTable.$inferInsert;
