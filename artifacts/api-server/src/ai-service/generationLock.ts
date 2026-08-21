// -----------------------------------------------------------------------------
// Postgres advisory locks used as a per-resource "claim" so that concurrent
// requests/jobs racing to generate the same AI content (a question
// explanation, a topic summary) never both call the model. Whoever acquires
// the lock does the generation and persists it; everyone else skips straight
// to reading whatever is (or isn't yet) in the database.
//
// Session-level advisory locks (`pg_try_advisory_lock` /
// `pg_advisory_unlock`) are tied to one physical connection, not "the
// database" as a whole — acquiring and releasing through a pooled
// `db.execute()` can silently run on two different connections, which never
// actually unlocks anything and lets a reused connection reacquire its own
// lock. To avoid that, we check out a single client from the pool with
// `pool.connect()` and run acquire → work → release on that same client for
// the whole critical section, releasing the client back to the pool only
// once we're done.
//
// Two independent namespaces keep keys from colliding across resource types:
//   1 = question explanation, keyed by question id
//   2 = topic summary, keyed by hashtext(certificationId || topic)
// -----------------------------------------------------------------------------
import { db, pool } from "@workspace/db";
import { sql } from "drizzle-orm";

export const LOCK_NAMESPACE = {
  QUESTION_EXPLANATION: 1,
  TOPIC_SUMMARY: 2,
} as const;

/** Deterministic 32-bit-ish key for a (certificationId, topic) pair. */
export async function topicLockKey(
  certificationId: number,
  topic: string,
): Promise<number> {
  const result = await db.execute(
    sql`select hashtext(${`${certificationId}::${topic}`}) as key`,
  );
  const row = result.rows?.[0] as { key: number } | undefined;
  return row?.key ?? 0;
}

/**
 * Run `fn` only if the (namespace, key) advisory lock is free; otherwise
 * return `null` immediately without calling `fn`. The lock is held on a
 * single checked-out connection for the entire duration of `fn`, and is
 * always released (and the connection always returned to the pool) before
 * this resolves — including when `fn` throws, in which case the error
 * propagates to the caller after cleanup.
 */
export async function withGenerationLock<T>(
  namespace: number,
  key: number,
  fn: () => Promise<T>,
): Promise<T | null> {
  const client = await pool.connect();
  try {
    const { rows } = await client.query(
      "select pg_try_advisory_lock($1, $2) as acquired",
      [namespace, key],
    );
    const acquired = Boolean(rows[0]?.acquired);
    if (!acquired) return null;

    try {
      return await fn();
    } finally {
      await client.query("select pg_advisory_unlock($1, $2)", [
        namespace,
        key,
      ]);
    }
  } finally {
    client.release();
  }
}
