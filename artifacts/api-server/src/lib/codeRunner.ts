import { spawn } from "node:child_process";
import type { CodingTestCase, CodingTestResult } from "@workspace/db";

const HARD_TIMEOUT_MS = 5000;
const OUTPUT_CAP = 64 * 1024;

export type RunLanguage = "python" | "javascript" | "bash";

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

function normalizeLanguage(language: string): RunLanguage {
  const l = language.toLowerCase();
  if (l === "js" || l === "javascript" || l === "node") return "javascript";
  if (l === "bash" || l === "sh" || l === "shell") return "bash";
  return "python";
}

function runProcess(
  command: string,
  args: string[],
  input: string,
): Promise<ProcResult> {
  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let settled = false;

    const child = spawn(command, args, {
      stdio: ["pipe", "pipe", "pipe"],
      // Run in its own process group so a timeout can reap the whole tree,
      // not just the immediate child (which may have spawned descendants).
      detached: true,
      env: {
        PATH: process.env.PATH,
        HOME: process.env.HOME,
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
    "import sys",
    "_USER_INPUT = sys.stdin.read()",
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
  if (language === "python") {
    return runProcess("python3", ["-I", "-c", buildPythonHarness(code)], input);
  }
  if (language === "javascript") {
    return runProcess(
      "node",
      ["--no-warnings", "-e", buildNodeHarness(code)],
      input,
    );
  }
  return runProcess("bash", ["-c", code], input);
}

export async function runCode(
  language: string,
  code: string,
  testCases: CodingTestCase[],
): Promise<RunOutcome> {
  const lang = normalizeLanguage(language);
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
