# Skills Rocket as one container: the Express API also serves the built web app.
#
# The base image must be Debian (glibc) on x86-64. pnpm-workspace.yaml drops the
# native binaries of every other platform (esbuild, rollup, lightningcss,
# tailwind), so Alpine or ARM images cannot build this workspace.
FROM --platform=linux/amd64 node:24-bookworm-slim

# python3 grades Python submissions in the Live Coding workspace.
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && npm install -g pnpm@10

WORKDIR /app

# Download dependencies from the lockfile alone so this layer stays cached
# until the lockfile changes.
COPY pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN pnpm fetch

COPY . .
RUN pnpm install --frozen-lockfile --offline

# Vite bakes the Clerk publishable key into the web bundle, so it is needed at
# build time. It is a public value by design. Hosts that pass environment
# variables as build args (Render, Railway) fill it in automatically.
ARG CLERK_PUBLISHABLE_KEY
ARG VITE_CLERK_PUBLISHABLE_KEY
RUN export VITE_CLERK_PUBLISHABLE_KEY="${VITE_CLERK_PUBLISHABLE_KEY:-$CLERK_PUBLISHABLE_KEY}" \
  && if [ -z "$VITE_CLERK_PUBLISHABLE_KEY" ]; then \
       echo "ERROR: set CLERK_PUBLISHABLE_KEY (build arg / environment variable) before building." >&2; \
       exit 1; \
     fi \
  && export NODE_ENV=production PORT=8080 BASE_PATH=/ \
  && pnpm --filter @workspace/skill-rocket run build \
  && pnpm --filter @workspace/api-server run build

ENV NODE_ENV=production \
    PORT=8080 \
    STATIC_DIR=/app/artifacts/skill-rocket/dist/public

# The server executes learner-submitted code, so it does not run as root.
USER node

EXPOSE 8080
CMD ["sh", "docker/start.sh"]
