---
name: DB package TS project references
description: Why a schema change can typecheck-fail in api-server until db declarations are rebuilt
---

`lib/db` (`@workspace/db`) is a TypeScript composite project (`composite: true`,
`emitDeclarationOnly: true`, `outDir: dist`). Its `package.json` `exports` point at
`src/*.ts`, but consumer packages (e.g. `artifacts/api-server`) reference it through
TS project `references`, so `tsc` resolves it against the emitted `dist/*.d.ts`, NOT
the live source.

**Symptom:** after adding a column to a schema table, `pnpm --filter @workspace/db run push`
applies it to the DB and the source is correct, but `pnpm --filter @workspace/api-server run typecheck`
fails with "Property '<col>' does not exist on type 'PgTableWithColumns<...>'". Deleting
`*.tsbuildinfo` does NOT fix it.

**Why:** the stale `dist/*.d.ts` declarations don't include the new column.

**How to apply:** after any `lib/db` schema change, rebuild its declarations before
typechecking consumers:
`cd lib/db && npx tsc -p tsconfig.json` (the db package has no `build` script).
The root `pnpm run build` also does this via `tsc -b` references.
