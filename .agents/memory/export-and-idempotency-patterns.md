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

## Once-per-period (e.g. weekly) idempotency
Fire-and-forget jobs that should run at most once per (user, cert, ISO week)
need BOTH layers:
1. In-process lock (a `Set` of `userId:certId:weekKey`) acquired **before any
   await** — acquiring it after the existence SELECT leaves a race where two
   concurrent requests both pass the check.
2. A DB unique index on the period key + `insert ... onConflictDoNothing()` —
   the in-process lock does not protect across multiple server instances.

**Why:** Concurrent exam submits triggered duplicate weekly insights with the
lock-after-check ordering and no DB constraint.

**How to apply:** See `ensureWeeklyInsight` in
`artifacts/api-server/src/routes/learning.ts` and the unique index on
`learning_insights(user_id, certification_id, week_key)`.
