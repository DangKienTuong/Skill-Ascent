import type { Request, Response, NextFunction } from "express";
import { getAuth, clerkClient } from "@clerk/express";
import { db, usersTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";

const BOOTSTRAP_LOCK_KEY = 528471;

const AVATAR_COLORS = [
  "#2563eb",
  "#7c3aed",
  "#0ea5e9",
  "#f59e0b",
  "#10b981",
  "#ef4444",
  "#ec4899",
  "#14b8a6",
];

function colorForId(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

export function getUserId(res: Response): string {
  return res.locals.userId as string;
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const { userId } = getAuth(req);
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  try {
    const existing = await db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .limit(1);

    if (existing.length === 0) {
      let email: string | null = null;
      let name: string | null = null;
      try {
        const clerkUser = await clerkClient.users.getUser(userId);
        email =
          clerkUser.emailAddresses.find(
            (e) => e.id === clerkUser.primaryEmailAddressId,
          )?.emailAddress ??
          clerkUser.emailAddresses[0]?.emailAddress ??
          null;
        name =
          [clerkUser.firstName, clerkUser.lastName]
            .filter(Boolean)
            .join(" ") ||
          clerkUser.username ||
          null;
      } catch {
        // Clerk lookup failed; provision with minimal info.
      }

      // Serialize concurrent first-time provisioning so the "first user becomes
      // manager" bootstrap cannot race into two managers.
      await db.transaction(async (tx) => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(${BOOTSTRAP_LOCK_KEY})`);
        const [{ count: userCount }] = await tx
          .select({ count: sql<number>`count(*)::int` })
          .from(usersTable);
        const role = userCount === 0 ? "manager" : "learner";
        await tx
          .insert(usersTable)
          .values({
            id: userId,
            email,
            name,
            role,
            avatarColor: colorForId(userId),
          })
          .onConflictDoNothing();
      });
    }

    res.locals.userId = userId;
    next();
  } catch (err) {
    next(err);
  }
}

export async function requireManager(
  _req: Request,
  res: Response,
  next: NextFunction,
) {
  const userId = res.locals.userId as string | undefined;
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const [user] = await db
    .select({ role: usersTable.role })
    .from(usersTable)
    .where(eq(usersTable.id, userId))
    .limit(1);
  if (!user || (user.role !== "manager" && user.role !== "admin")) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  next();
}
