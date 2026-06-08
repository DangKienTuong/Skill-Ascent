import {
  pgTable,
  serial,
  text,
  integer,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";
import { usersTable } from "./users";
import { certificationsTable } from "./certifications";

export const learningPlansTable = pgTable(
  "learning_plans",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => usersTable.id),
    certificationId: integer("certification_id")
      .notNull()
      .references(() => certificationsTable.id),
    targetExamDate: timestamp("target_exam_date"),
    status: text("status").notNull().default("active"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    userCertUnique: unique("learning_plans_user_cert_unique").on(
      t.userId,
      t.certificationId,
    ),
  }),
);

export type LearningPlan = typeof learningPlansTable.$inferSelect;
export type InsertLearningPlan = typeof learningPlansTable.$inferInsert;
