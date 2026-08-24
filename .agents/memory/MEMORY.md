# Project Memory Index

- [DB package TS project references](db-project-references.md) — `@workspace/db` emits `.d.ts` to `dist/`; after schema edits, rebuild declarations or consumers' typecheck won't see new columns.
- [Create-then-send stale id](coach-stale-conversation-id.md) — hooks bound to a just-set state id are stale within the same event handler; pass the fresh id explicitly.
- [Orval hook signatures](orval-hook-signatures.md) — params-taking hooks are `useX(params|undefined, options)`; param-less hooks are `useX(options)`.
- [CSV export & idempotency patterns](export-and-idempotency-patterns.md) — neutralize CSV formula injection; once-per-period jobs need a stored period-key column + DB unique index + upsert (doNothing/doUpdate) routed through one helper, not read-then-insert.
- [Server-side code-runner sandbox](code-runner-sandbox.md) — running untrusted code with no container: never allow shell; layer process-level hardening; redact hidden outputs in the runner; always verify seed challenges are solvable before shipping.
- [Readiness score needs an activity fallback](readiness-baseline-scoring.md) — aggregate readiness must not depend solely on a learning-plan row existing; derive from session activity too, with a small baseline for unscored-but-started certs.
- [Coach personalization via learner context](coach-personalization-context.md) — coach chat is grounded with a per-user learner-profile system message alongside RAG; per-question explanations are already static, don't re-add live generation.
- [Topic-filtered links & static topic overview](topic-filtered-links-and-static-overview.md) — practice links use `/certifications/:id?topic=&mode=`; weak-topic analysis reuses the weakness report; Topic Overview is a client template, not authored content yet.
