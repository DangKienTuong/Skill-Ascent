import {
  pgTable,
  serial,
  text,
  integer,
  timestamp,
} from "drizzle-orm/pg-core";
import { usersTable } from "./users";
import { certificationsTable } from "./certifications";

export const aiConversationsTable = pgTable("ai_conversations", {
  id: serial("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => usersTable.id),
  certificationId: integer("certification_id").references(
    () => certificationsTable.id,
  ),
  title: text("title").notNull().default("New conversation"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export type AiConversation = typeof aiConversationsTable.$inferSelect;
export type InsertAiConversation = typeof aiConversationsTable.$inferInsert;
