---
name: Server-side code-runner sandbox
description: Security constraints for executing user-submitted code in subprocesses (coding-challenge grading).
---

# Server-side code-runner sandbox

User-submitted code is graded by running it in subprocesses (`python3 -I -c`, `node -e`, `bash -c`) with a hard timeout and an output cap. There is no container/VM isolation — Replit's environment does not support it — so harden within process constraints.

## Hidden test cases must be redacted in the runner, not the UI
The runner produces per-test results that flow into BOTH the submit response AND the stored submission history (which has its own GET endpoint). Hiding expected/actual output only in the frontend leaks answers via the API/devtools.
**How to apply:** For any test marked `hidden`, blank `expectedOutput`/`actualOutput` and suppress stderr details at the point results are built (in the runner), so every consumer — live response and history — is clean. Keep only pass/fail + runtime (+ generic timeout message).
**Why:** Leaking hidden expected outputs lets users reverse-engineer grading and defeats hint progression.

## Timeouts must kill the whole process group
A subprocess can spawn descendants; `child.kill()` only reaps the immediate child, leaving orphans burning resources.
**How to apply:** spawn with `detached: true`, then on timeout `process.kill(-child.pid, "SIGKILL")` (negative pid = process group); fall back to `child.kill()` in a try/catch.
