import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

// Server-side record of an object path that was minted for a specific
// manager via POST /storage/uploads/request-url, before the file is
// actually uploaded to it. POST /content-sources consumes (deletes) the
// matching row for the calling user before it will attach an "upload"
// provider source to that object path — this is what stops one manager
// from claiming/reading an object path that was minted for, or already
// belongs to, a different manager (object paths are otherwise just
// strings the client freely sends back).
export const pendingUploadsTable = pgTable("pending_uploads", {
  id: serial("id").primaryKey(),
  objectPath: text("object_path").notNull().unique(),
  ownerId: text("owner_id").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type PendingUpload = typeof pendingUploadsTable.$inferSelect;
export type InsertPendingUpload = typeof pendingUploadsTable.$inferInsert;
