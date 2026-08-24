import {
  pgTable,
  serial,
  text,
  integer,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { usersTable } from "./users";
import { certificationsTable } from "./certifications";

export const learningInsightsTable = pgTable(
  "learning_insights",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => usersTable.id),
    certificationId: integer("certification_id").references(
      () => certificationsTable.id,
    ),
    weekKey: text("week_key").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    topic: text("topic"),
    trend: text("trend").notNull().default("flat"),
    status: text("status").notNull().default("active"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => ({
    userCertWeekUnique: uniqueIndex("learning_insights_user_cert_week_uniq").on(
      table.userId,
      table.certificationId,
      table.weekKey,
    ),
  }),
);

export type LearningInsight = typeof learningInsightsTable.$inferSelect;
export type InsertLearningInsight =
  typeof learningInsightsTable.$inferInsert;
