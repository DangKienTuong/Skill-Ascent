# Project Memory Index

- [DB package TS project references](db-project-references.md) — `@workspace/db` emits `.d.ts` to `dist/`; after schema edits, rebuild declarations or consumers' typecheck won't see new columns.
- [Create-then-send stale id](coach-stale-conversation-id.md) — hooks bound to a just-set state id are stale within the same event handler; pass the fresh id explicitly.
