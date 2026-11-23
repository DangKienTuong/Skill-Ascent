#!/bin/sh
# Container entrypoint: prepare the database, then start the server.
# Every step is safe to repeat, so it runs on each boot and redeploy.
set -e

cd /app/lib/db

echo "[start] enabling pgvector"
./node_modules/.bin/tsx src/prepare.ts extension

# Not forced: if a schema change would drop data, drizzle-kit asks for
# confirmation, gets none (stdin is closed) and this boot fails instead of
# silently deleting columns. Apply such a change by hand with `push-force`.
echo "[start] syncing database schema"
timeout 300 ./node_modules/.bin/drizzle-kit push --config ./drizzle.config.ts < /dev/null

echo "[start] checking seed data"
./node_modules/.bin/tsx src/prepare.ts seed-if-empty

# Only embeds chunks that have no embedding yet. A failure here (bad key, no
# quota) must not keep the site down: the coach just has less context.
if [ -n "$OPENAI_API_KEY" ]; then
  echo "[start] embedding content chunks"
  ./node_modules/.bin/tsx src/embed.ts \
    || echo "[start] WARNING: embedding failed; AI coach answers will lack course context"
else
  echo "[start] OPENAI_API_KEY not set: AI features are disabled"
fi

cd /app
echo "[start] starting server on port ${PORT}"
exec node --enable-source-maps artifacts/api-server/dist/index.mjs
