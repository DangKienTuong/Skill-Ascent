---
name: Server-side code-runner sandbox
description: Security constraints for executing user-submitted code in subprocesses (coding-challenge grading).
---

# Server-side code-runner sandbox

User-submitted code is graded by running it in subprocesses with a hard wall-clock timeout and an output cap. There is no container/VM isolation — Replit's environment does not support it — so harden within process constraints. Only `python3` and `javascript` are supported; **bash/shell execution is intentionally removed** (an unrestricted shell on the API host is an unacceptable RCE surface). Code review will reject `bash -c` of user input as a blocking finding.

## Layered hardening that passed review (no container available)
- **unshare network namespace (the key isolation win, both runtimes):** wrap with `/usr/bin/unshare --user --map-root-user --net -- <cmd>`. This works UNPRIVILEGED and gives each run a fresh network namespace with no interfaces, so **network exfiltration is fully blocked** — closing the biggest hole (Python could otherwise `socket` out). `bwrap`/`nsjail`/`firejail` are NOT installed in this env; only `unshare` is. Some hosts ship unshare but disable unprivileged userns, so **probe once at startup** (`spawnSync unshare ... -- true`, check status===0) and only apply the layer if the probe passes; the runner still works without it.
- **Node:** spawn with `--permission` (Node's permission model denies fs, child_process, and worker by default). Verified it blocks `require('fs')`/`require('child_process')` with `ERR_ACCESS_DENIED` — and it STILL denies them under the unshare `--map-root-user` mapping. NOTE: merely `require('child_process')` does NOT throw; only the *call* (execSync/spawn) throws — when testing, call the dangerous op, don't just import it.
- **Python:** `-I -S` (isolated mode, no site). Cannot truly sandbox os/socket at the interpreter level, BUT the unshare net namespace removes the exfiltration path, which was the main concern.
- **prlimit caps (both):** wrap the interpreter in `/usr/bin/prlimit --cpu=10 --fsize=10485760 --nofile=256 -- <cmd>`. **Do NOT use `--as` (address space)** — V8 and CPython reserve huge virtual memory at startup and crash under it (`Fatal process out of memory` / `failed to reserve page summary memory`). `--nproc` is also risky (per-uid, shared with the API server) — avoid.
- **Layer order:** `unshare ... -- prlimit ... -- <interpreter>` (unshare outermost, then prlimit, then interpreter). Apply each layer only if available so the runner degrades gracefully.
- **Throwaway cwd:** `mkdtempSync` a temp dir per run, use it as both `cwd` and `HOME` in the scrubbed env (PATH/HOME/LANG only), `rmSync` in a finally. Note: absolute-path reads of host files are still possible for Python, but they can no longer be exfiltrated over the network.

## Language handling must be strict — no silent fallback
`resolveLanguage()` returns the canonical lang or `null`; it must NEVER default an unknown language to python. **Why:** silently running bash-as-python (or any unknown lang) is both a correctness bug and a trust/RCE-adjacent surface; review rejects it as blocking.
**How to apply:** route handlers (`/coding/run`, `/coding/challenges/:id/submit`) validate with `isSupportedLanguage()` and return **400** for anything outside `SUPPORTED_LANGUAGES` (`python`, `javascript`). `runCode` also throws on null as defense-in-depth.

## Hidden test cases must be redacted in the runner, not the UI
The runner produces per-test results that flow into BOTH the submit response AND the stored submission history (which has its own GET endpoint). Hiding expected/actual output only in the frontend leaks answers via the API/devtools.
**How to apply:** For any test marked `hidden`, blank `expectedOutput`/`actualOutput` and suppress stderr details at the point results are built (in the runner), so every consumer — live response and history — is clean. Keep only pass/fail + runtime (+ generic timeout message).
**Why:** Leaking hidden expected outputs lets users reverse-engineer grading and defeats hint progression.

## Timeouts must kill the whole process group
A subprocess can spawn descendants; `child.kill()` only reaps the immediate child, leaving orphans burning resources.
**How to apply:** spawn with `detached: true`, then on timeout `process.kill(-child.pid, "SIGKILL")` (negative pid = process group); fall back to `child.kill()` in a try/catch.

## The stdin harness must restore sys.stdin, not just input()
The Python harness reads all of stdin once (`sys.stdin.read()`) to feed a custom `input()`. Challenges that read `sys.stdin` directly (e.g. `for line in sys.stdin`) then get EOF and silently fail.
**How to apply:** after capturing the input, also re-expose it: `sys.stdin = io.StringIO(_USER_INPUT)`. Keep the custom `input()` reading from the split lines independently.
**Why:** seed challenges mix both stdin styles; without this, ~1/3 of them are unsolvable even with a correct solution.

## Always verify seed challenges with reference solutions against ALL test cases
Hand-authored coding challenges ship with internally inconsistent test data. A real example: "hot if > 3x average" with cases that only hold for "2x average" — every reference solution failed the hidden case.
**How to apply:** before completing, run a correct reference solution for each seeded challenge through `runCode` against its full `testCases` (including `hidden`). Fix the description/threshold or the expected output until status === "passed".
