import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CodingTestCase, CodingTestResult } from "@workspace/db";

const HARD_TIMEOUT_MS = 5000;
const OUTPUT_CAP = 64 * 1024;

// Defense-in-depth resource caps applied via prlimit(1) on every spawned
// interpreter: bound CPU seconds, max file size a process may create, and
// open file descriptors. We intentionally omit an address-space (--as) cap
// because V8 and CPython reserve large virtual memory at startup and crash
// under it. The hard wall-clock timeout and output cap bound the rest.
const PRLIMIT_FLAGS = ["--cpu=10", "--fsize=10485760", "--nofile=256"];
const PRLIMIT_BIN = "/usr/bin/prlimit";
const HAS_PRLIMIT = existsSync(PRLIMIT_BIN);

// Strongest isolation available without a container: run each submission in a
// fresh user + network namespace via unprivileged unshare(1). The network
// namespace has no interfaces (loopback down), which removes the data
// exfiltration path entirely — the single biggest risk of running untrusted
// code on a shared host. We probe once at startup because some hosts ship
// unshare(1) but disable unprivileged user namespaces.
const UNSHARE_BIN = "/usr/bin/unshare";
const UNSHARE_FLAGS = ["--user", "--map-root-user", "--net"];
function probeUnshare(): boolean {
  if (!existsSync(UNSHARE_BIN)) return false;
  try {
    const r = spawnSync(UNSHARE_BIN, [...UNSHARE_FLAGS, "--", "true"], {
      timeout: 4000,
      stdio: "ignore",
    });
    return r.status === 0;
  } catch {
    return false;
  }
}
const HAS_UNSHARE = probeUnshare();

// Surface the active sandbox posture at startup so the security mode is
// observable per environment. If unshare is unavailable, network isolation is
// off and submitted code can reach the network — visible here for operators.
// eslint-disable-next-line no-console
console.log(
  `[codeRunner] sandbox: netns(unshare)=${HAS_UNSHARE ? "on" : "OFF"} prlimit=${HAS_PRLIMIT ? "on" : "off"}`,
);

export type RunLanguage = "python" | "javascript";

export const SUPPORTED_LANGUAGES: readonly RunLanguage[] = [
  "python",
  "javascript",
];

// Returns the canonical language, or null for anything we do not execute.
// Callers must reject null rather than guessing a default — silently running,
// say, Bash as Python is a correctness and trust bug.
export function resolveLanguage(language: string): RunLanguage | null {
  const l = language.trim().toLowerCase();
  if (l === "js" || l === "javascript" || l === "node") return "javascript";
  if (l === "py" || l === "python" || l === "python3") return "python";
  return null;
}

export function isSupportedLanguage(language: string): boolean {
  return resolveLanguage(language) !== null;
}

export interface RunOutcome {
  status: "passed" | "failed" | "error";
  passedCount: number;
  totalCount: number;
  score: number;
  runtimeMs: number;
  results: CodingTestResult[];
}

interface ProcResult {
  stdout: string;
  stderr: string;
  timedOut: boolean;
  exitCode: number | null;
}

// Wrap the interpreter invocation with the available isolation layers:
// unshare (user + network namespace) on the outside, then prlimit (kernel
// resource caps), then the interpreter itself. Each layer is applied only if
// present/usable so the runner still works in constrained environments.
function withSandbox(
  command: string,
  args: string[],
): { command: string; args: string[] } {
  let cmd = command;
  let cmdArgs = args;
  if (HAS_PRLIMIT) {
    cmdArgs = [...PRLIMIT_FLAGS, "--", cmd, ...cmdArgs];
    cmd = PRLIMIT_BIN;
  }
  if (HAS_UNSHARE) {
    cmdArgs = [...UNSHARE_FLAGS, "--", cmd, ...cmdArgs];
    cmd = UNSHARE_BIN;
  }
  return { command: cmd, args: cmdArgs };
}

function runProcess(
  command: string,
  args: string[],
  input: string,
  cwd: string,
): Promise<ProcResult> {
  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let settled = false;

    const spawned = withSandbox(command, args);
    const child = spawn(spawned.command, spawned.args, {
      stdio: ["pipe", "pipe", "pipe"],
      // Run in its own process group so a timeout can reap the whole tree,
      // not just the immediate child (which may have spawned descendants).
      detached: true,
      // Throwaway working directory; HOME points here too so any config or
      // scratch files the interpreter writes never touch the app's files.
      cwd,
      env: {
        PATH: process.env.PATH,
        HOME: cwd,
        LANG: "C.UTF-8",
      },
    });

    const killTree = () => {
      try {
        // Negative pid targets the entire process group.
        if (child.pid != null) process.kill(-child.pid, "SIGKILL");
        else child.kill("SIGKILL");
      } catch {
        // Group may already be gone; fall back to direct kill.
        try {
          child.kill("SIGKILL");
        } catch {
          // ignore
        }
      }
    };

    const timer = setTimeout(() => {
      timedOut = true;
      killTree();
    }, HARD_TIMEOUT_MS);

    child.stdout.on("data", (chunk: Buffer) => {
      if (stdout.length < OUTPUT_CAP) stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk: Buffer) => {
      if (stderr.length < OUTPUT_CAP) stderr += chunk.toString();
    });

    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ stdout, stderr: stderr + String(err), timedOut, exitCode: 1 });
    });

    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ stdout, stderr, timedOut, exitCode: code });
    });

    try {
      child.stdin.write(input);
      child.stdin.end();
    } catch {
      // ignore broken pipe; process likely already exited
    }
  });
}

function buildPythonHarness(userCode: string): string {
  return [
    "import sys, io",
    "_USER_INPUT = sys.stdin.read()",
    // Re-expose the consumed input as a fresh stream so user code that reads
    // sys.stdin directly (e.g. `for line in sys.stdin`) still works.
    "sys.stdin = io.StringIO(_USER_INPUT)",
    "import builtins as _b",
    "_orig_input = _b.input",
    "_lines = _USER_INPUT.split(chr(10))",
    "_idx = [0]",
    "def input(prompt=''):",
    "    if _idx[0] < len(_lines):",
    "        v = _lines[_idx[0]]",
    "        _idx[0] += 1",
    "        return v",
    "    return ''",
    "_b.input = input",
    "# ---- user code ----",
    userCode,
  ].join("\n");
}

function buildNodeHarness(userCode: string): string {
  return [
    "const _chunks = [];",
    "process.stdin.on('data', (c) => _chunks.push(c));",
    "process.stdin.on('end', () => {",
    "  const _input = _chunks.join('');",
    "  const _lines = _input.split('\\n');",
    "  let _idx = 0;",
    "  globalThis.readLine = () => (_idx < _lines.length ? _lines[_idx++] : '');",
    "  globalThis.readInput = () => _input;",
    "  try {",
    userCode,
    "  } catch (e) {",
    "    console.error(e && e.stack ? e.stack : String(e));",
    "    process.exit(1);",
    "  }",
    "});",
  ].join("\n");
}

function normalizeOutput(s: string): string {
  return s.replace(/\r\n/g, "\n").replace(/\s+$/g, "").trim();
}

async function runSingle(
  language: RunLanguage,
  code: string,
  input: string,
): Promise<ProcResult> {
  // Each run gets a fresh throwaway directory used as cwd and HOME.
  const cwd = mkdtempSync(join(tmpdir(), "coderun-"));
  try {
    if (language === "javascript") {
      // --permission enables Node's permission model, which denies filesystem
      // access, child_process, and worker threads by default. Combined with the
      // restricted env and prlimit caps, this blocks the obvious exfiltration
      // and shell-out paths from user JS.
      return await runProcess(
        "node",
        ["--permission", "--no-warnings", "-e", buildNodeHarness(code)],
        input,
        cwd,
      );
    }
    // Python isolated mode: ignore env vars (-I), don't import site (-S).
    return await runProcess(
      "python3",
      ["-I", "-S", "-c", buildPythonHarness(code)],
      input,
      cwd,
    );
  } finally {
    try {
      rmSync(cwd, { recursive: true, force: true });
    } catch {
      // best-effort cleanup
    }
  }
}

export async function runCode(
  language: string,
  code: string,
  testCases: CodingTestCase[],
): Promise<RunOutcome> {
  const lang = resolveLanguage(language);
  if (lang === null) {
    // Defense in depth: callers should reject unsupported languages with a
    // 400 before reaching here, but never silently run them as a default.
    throw new Error(`Unsupported language: ${language}`);
  }
  const cases =
    testCases.length > 0
      ? testCases
      : [{ name: "Run", input: "", expectedOutput: "" }];

  const results: CodingTestResult[] = [];
  let passedCount = 0;
  let totalRuntime = 0;

  for (const tc of cases) {
    const start = Date.now();
    const proc = await runSingle(lang, code, tc.input ?? "");
    const runtimeMs = Date.now() - start;
    totalRuntime += runtimeMs;

    const actual = normalizeOutput(proc.stdout);
    const expected = normalizeOutput(tc.expectedOutput ?? "");
    const hasError = proc.timedOut || (proc.exitCode !== 0 && !!proc.stderr);
    const expectsOutput = (tc.expectedOutput ?? "").trim().length > 0;
    const passed = expectsOutput ? !hasError && actual === expected : !hasError;

    if (passed) passedCount++;

    const isHidden = tc.hidden === true;
    const rawError = proc.timedOut
      ? `Time limit exceeded (${HARD_TIMEOUT_MS}ms)`
      : proc.stderr
        ? proc.stderr.slice(0, 2000)
        : undefined;

    // Never disclose expected/actual output (or stderr details) for hidden
    // cases — that would let a user reverse-engineer the grading.
    results.push({
      name: tc.name,
      passed,
      expectedOutput: isHidden ? "" : tc.expectedOutput ?? "",
      actualOutput: isHidden ? "" : proc.stdout.slice(0, 4000),
      runtimeMs,
      hidden: tc.hidden,
      error: isHidden
        ? proc.timedOut
          ? `Time limit exceeded (${HARD_TIMEOUT_MS}ms)`
          : undefined
        : rawError,
    });
  }

  const totalCount = cases.length;
  const score = Math.round((passedCount / totalCount) * 100);
  const anyError = results.some((r) => r.error);
  const status: RunOutcome["status"] =
    passedCount === totalCount ? "passed" : anyError ? "error" : "failed";

  return {
    status,
    passedCount,
    totalCount,
    score,
    runtimeMs: totalRuntime,
    results,
  };
}
