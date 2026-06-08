import {
  pgTable,
  serial,
  text,
  integer,
  jsonb,
  timestamp,
} from "drizzle-orm/pg-core";
import { certificationsTable } from "./certifications";

export type LabRuleType =
  | "component_exists"
  | "component_count"
  | "edge_exists"
  | "component_connected";

export interface LabTaskRule {
  type: LabRuleType;
  componentType?: string;
  fromType?: string;
  toType?: string;
  count?: number;
}

export interface LabTask {
  id: string;
  title: string;
  description: string;
  hint?: string;
  rules: LabTaskRule[];
}

export const labSimulationsTable = pgTable("lab_simulations", {
  id: serial("id").primaryKey(),
  certificationId: integer("certification_id").references(
    () => certificationsTable.id,
  ),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  provider: text("provider").notNull().default("AWS"),
  difficulty: text("difficulty").notNull().default("Easy"),
  goal: text("goal").notNull(),
  requiredComponents: jsonb("required_components")
    .$type<string[]>()
    .notNull()
    .default([]),
  tasks: jsonb("tasks").$type<LabTask[]>().notNull().default([]),
  guideUrl: text("guide_url"),
  orderIndex: integer("order_index").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type LabSimulation = typeof labSimulationsTable.$inferSelect;
export type InsertLabSimulation = typeof labSimulationsTable.$inferInsert;
