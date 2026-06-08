---
name: CSV export and weekly-job idempotency patterns
description: Security/correctness rules for CSV exports and once-per-period background work in api-server.
---

# CSV export and idempotency patterns

## CSV formula injection
Any CSV export that includes user-controlled text (names, emails, free text)
must neutralize spreadsheet formula injection in addition to CSV quoting.
Prefix a `'` when a cell value starts with `= + - @ tab CR`, then apply normal
CSV quote-escaping.

**Why:** Excel/Sheets execute cells beginning with those characters; quoting
alone (`"..."`) does not stop execution.

**How to apply:** Do it inside the per-cell escape helper so every column is
covered. See `artifacts/api-server/src/routes/learning.ts` team CSV export.

## Once-per-period idempotency (weekly insight, daily snapshot, etc.)
Fire-and-forget jobs that should run at most once per (entity, period) must put
the guarantee in the DB, not in a read-then-write check:

- A read-then-insert existence check is NOT idempotent — two concurrent triggers
  (e.g. exam-submit hook + scheduled run, or rapid repeated POSTs) both pass the
  SELECT and both insert. This holds even for a single in-process lock acquired
  *after* the first await.
- Authoritative layer: a DB unique index on the period key, written via a single
  upsert path. Use `onConflictDoNothing()` when later runs must not overwrite the
  first; use `onConflictDoUpdate(...)` when the row should be *refreshed* to the
  latest value (e.g. a daily readiness snapshot that should reflect the most
  recent session of the day). Route BOTH the event hook and the periodic job
  through that same upsert helper so behavior is unified.
- The period key must be a stored column, not a `createdAt >= startOfDay` range
  filter — derive e.g. `snapshotDate = today (YYYY-MM-DD)` and index on it.
- In-process locks (a `Set` of keys, or a boolean for a singleton job) are an
  optional optimization to skip redundant overlapping work; they do NOT replace
  the DB constraint and do nothing across multiple instances.

**Why:** Concurrent exam submits produced duplicate weekly insights / duplicate
daily snapshots with lock-after-check ordering and no DB constraint.

**Caveat:** `onConflictDoUpdate` that bumps `createdAt` on refresh means
`createdAt` is "last refreshed", not "day identity" — order trajectories by the
period column when day identity matters.
