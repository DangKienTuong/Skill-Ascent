import {
  pgTable,
  serial,
  text,
  integer,
  jsonb,
  timestamp,
} from "drizzle-orm/pg-core";
import { usersTable } from "./users";
import { labSimulationsTable } from "./labSimulations";

export interface LabCanvasNode {
  id: string;
  type: string;
  label?: string;
  position: { x: number; y: number };
}

export interface LabCanvasEdge {
  id: string;
  source: string;
  target: string;
}

export interface LabCanvasState {
  nodes: LabCanvasNode[];
  edges: LabCanvasEdge[];
}

export interface LabTaskResult {
  taskId: string;
  title: string;
  passed: boolean;
  feedback: string;
}

export const labAttemptsTable = pgTable("lab_attempts", {
  id: serial("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => usersTable.id),
  labId: integer("lab_id")
    .notNull()
    .references(() => labSimulationsTable.id),
  canvas: jsonb("canvas")
    .$type<LabCanvasState>()
    .notNull()
    .default({ nodes: [], edges: [] }),
  status: text("status").notNull().default("failed"),
  score: integer("score").notNull().default(0),
  passedCount: integer("passed_count").notNull().default(0),
  totalCount: integer("total_count").notNull().default(0),
  taskResults: jsonb("task_results")
    .$type<LabTaskResult[]>()
    .notNull()
    .default([]),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type LabAttempt = typeof labAttemptsTable.$inferSelect;
export type InsertLabAttempt = typeof labAttemptsTable.$inferInsert;
