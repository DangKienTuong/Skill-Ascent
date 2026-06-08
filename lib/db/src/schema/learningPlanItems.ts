import {
  pgTable,
  serial,
  text,
  integer,
  timestamp,
} from "drizzle-orm/pg-core";
import { learningPlansTable } from "./learningPlans";

export const learningPlanItemsTable = pgTable("learning_plan_items", {
  id: serial("id").primaryKey(),
  planId: integer("plan_id")
    .notNull()
    .references(() => learningPlansTable.id),
  type: text("type").notNull().default("topic"),
  title: text("title").notNull(),
  topic: text("topic"),
  orderIndex: integer("order_index").notNull().default(0),
  dueDate: timestamp("due_date"),
  status: text("status").notNull().default("pending"),
  completedAt: timestamp("completed_at"),
});

export type LearningPlanItem = typeof learningPlanItemsTable.$inferSelect;
export type InsertLearningPlanItem =
  typeof learningPlanItemsTable.$inferInsert;
