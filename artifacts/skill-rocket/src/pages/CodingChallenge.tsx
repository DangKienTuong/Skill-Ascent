import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import Editor from "@monaco-editor/react";
import {
  useGetCodingChallenge,
  getGetCodingChallengeQueryKey,
  useRunCode,
  useSubmitCode,
  useListCodingSubmissions,
  getListCodingSubmissionsQueryKey,
  type CodingTestResult,
  type CodeRunResult,
  type CodingSubmission,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Play,
  Send,
  Clock,
  CheckCircle2,
  XCircle,
  Lightbulb,
  History,
  FileText,
  RotateCcw,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const MONACO_LANG: Record<string, string> = {
  python: "python",
  javascript: "javascript",
  bash: "shell",
};

const DIFFICULTY_TONE: Record<string, string> = {
  easy: "bg-green-100 text-green-700 border-green-200",
  medium: "bg-amber-100 text-amber-700 border-amber-200",
  hard: "bg-red-100 text-red-700 border-red-200",
};

function formatClock(seconds: number) {
  const m = Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0");
  const s = Math.floor(seconds % 60)
    .toString()
    .padStart(2, "0");
  return `${m}:${s}`;
}

function TestResultRow({ result }: { result: CodingTestResult }) {
  const [open, setOpen] = useState(false);
  return (
    <div
      className={cn(
        "rounded-lg border text-sm overflow-hidden",
        result.passed
          ? "border-green-200 bg-green-50/50"
          : "border-red-200 bg-red-50/50",
      )}
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left"
      >
        <span className="flex items-center gap-2 min-w-0">
          {result.passed ? (
            <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0" />
          ) : (
            <XCircle className="w-4 h-4 text-red-600 shrink-0" />
          )}
          <span className="font-medium truncate">
            {result.hidden ? "Hidden test" : result.name}
          </span>
        </span>
        <span className="text-xs text-slate-400 shrink-0">
          {result.runtimeMs}ms
        </span>
      </button>
      {open && !result.hidden && (
        <div className="px-3 pb-3 space-y-2 text-xs font-mono">
          {result.error ? (
            <div>
              <p className="text-slate-400 mb-1">Error</p>
              <pre className="bg-slate-900 text-red-300 rounded p-2 overflow-x-auto whitespace-pre-wrap">
                {result.error}
              </pre>
            </div>
          ) : (
            <>
              <div>
                <p className="text-slate-400 mb-1">Expected</p>
                <pre className="bg-slate-900 text-slate-200 rounded p-2 overflow-x-auto whitespace-pre-wrap">
                  {result.expectedOutput}
                </pre>
              </div>
              <div>
                <p className="text-slate-400 mb-1">Got</p>
                <pre className="bg-slate-900 text-slate-200 rounded p-2 overflow-x-auto whitespace-pre-wrap">
                  {result.actualOutput || "(empty)"}
                </pre>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function ResultsSummary({
  result,
}: {
  result: CodeRunResult | CodingSubmission;
}) {
  const allPassed = result.passedCount === result.totalCount;
  return (
    <div className="space-y-3">
      <div
        className={cn(
          "rounded-lg p-4 flex items-center justify-between",
          allPassed ? "bg-green-50 border border-green-200" : "bg-slate-50 border",
        )}
      >
        <div className="flex items-center gap-3">
          {allPassed ? (
            <CheckCircle2 className="w-6 h-6 text-green-600" />
          ) : (
            <AlertTriangle className="w-6 h-6 text-amber-500" />
          )}
          <div>
            <p className="font-semibold text-slate-900">
              {allPassed ? "All tests passed" : "Some tests failed"}
            </p>
            <p className="text-sm text-slate-500">
              {result.passedCount} of {result.totalCount} passing
            </p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-2xl font-bold text-slate-900">{result.score}%</p>
          <p className="text-xs text-slate-400">{result.runtimeMs}ms total</p>
        </div>
      </div>
      <div className="space-y-2">
        {result.results.map((r, i) => (
          <TestResultRow key={i} result={r} />
        ))}
      </div>
    </div>
  );
}

export default function CodingChallenge({
  params,
}: {
  params: { id: string };
}) {
  const id = Number(params.id);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: challenge, isLoading } = useGetCodingChallenge(id, {
    query: { queryKey: getGetCodingChallengeQueryKey(id) },
  });
  const { data: submissions } = useListCodingSubmissions(id, {
    query: { queryKey: getListCodingSubmissionsQueryKey(id) },
  });

  const runMutation = useRunCode();
  const submitMutation = useSubmitCode();

  const [code, setCode] = useState<string>("");
  const [runResult, setRunResult] = useState<CodeRunResult | null>(null);
  const [submitResult, setSubmitResult] = useState<CodingSubmission | null>(
    null,
  );
  const [activePanel, setActivePanel] = useState<"results" | "history">(
    "results",
  );
  const [failCount, setFailCount] = useState(0);
  const [revealedHints, setRevealedHints] = useState(0);

  // Timed mode
  const [timerActive, setTimerActive] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [lockedByTimer, setLockedByTimer] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const autoSubmittedRef = useRef(false);

  // Initialize editor with starter code once the challenge loads.
  useEffect(() => {
    if (challenge && code === "") {
      setCode(challenge.starterCode);
    }
  }, [challenge]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (timerActive) {
      intervalRef.current = setInterval(() => {
        setElapsed((e) => e + 1);
      }, 1000);
    } else if (intervalRef.current) {
      clearInterval(intervalRef.current);
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [timerActive]);

  const timeLimit = challenge?.timeLimitSeconds ?? 0;
  const overLimit = timeLimit > 0 && elapsed > timeLimit;

  const hintsAvailable = useMemo(
    () => (failCount >= 2 ? (challenge?.hints?.length ?? 0) : 0),
    [failCount, challenge],
  );

  const handleRun = async () => {
    setActivePanel("results");
    try {
      const result = await runMutation.mutateAsync({
        data: { challengeId: id, code },
      });
      setRunResult(result);
      setSubmitResult(null);
    } catch (err) {
      toast({
        title: "Run failed",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleSubmit = async () => {
    setActivePanel("results");
    try {
      const result = await submitMutation.mutateAsync({
        id,
        data: { code },
      });
      setSubmitResult(result);
      setRunResult(null);
      if (timerActive) setTimerActive(false);
      await queryClient.invalidateQueries({
        queryKey: getListCodingSubmissionsQueryKey(id),
      });
      await queryClient.invalidateQueries({
        queryKey: getGetCodingChallengeQueryKey(id),
      });
      if (result.status === "passed") {
        toast({
          title: "Challenge solved",
          description: `All tests passed with a score of ${result.score}%.`,
        });
      } else {
        setFailCount((c) => c + 1);
        toast({
          title: "Not quite",
          description: `${result.passedCount}/${result.totalCount} tests passed. Keep going.`,
          variant: "destructive",
        });
      }
    } catch (err) {
      toast({
        title: "Submission failed",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleReset = () => {
    if (challenge) setCode(challenge.starterCode);
  };

  const startTimer = () => {
    setElapsed(0);
    setLockedByTimer(false);
    autoSubmittedRef.current = false;
    setTimerActive(true);
  };

  // Timed mode: when the limit is reached, auto-submit the current code once
  // and lock further editing/running so the attempt is final.
  useEffect(() => {
    if (
      timerActive &&
      timeLimit > 0 &&
      elapsed >= timeLimit &&
      !autoSubmittedRef.current
    ) {
      autoSubmittedRef.current = true;
      setTimerActive(false);
      setLockedByTimer(true);
      toast({
        title: "Time's up",
        description: "Your latest code was submitted automatically.",
        variant: "destructive",
      });
      void handleSubmit();
    }
  }, [elapsed, timeLimit, timerActive]); // eslint-disable-line react-hooks/exhaustive-deps

  if (isLoading) {
    return (
      <div className="p-8 max-w-7xl mx-auto space-y-4">
        <Skeleton className="h-8 w-48" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Skeleton className="h-[600px] rounded-xl" />
          <Skeleton className="h-[600px] rounded-xl" />
        </div>
      </div>
    );
  }

  if (!challenge) {
    return (
      <div className="p-8 max-w-3xl mx-auto text-center">
        <p className="text-slate-500">Challenge not found.</p>
        <Link href="/coding">
          <Button variant="outline" className="mt-4">
            <ArrowLeft className="w-4 h-4 mr-2" /> Back to challenges
          </Button>
        </Link>
      </div>
    );
  }

  const busy = runMutation.isPending || submitMutation.isPending;

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="border-b bg-card px-6 py-3 flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3 min-w-0">
          <Link href="/coding">
            <Button variant="ghost" size="icon" className="shrink-0">
              <ArrowLeft className="w-5 h-5" />
            </Button>
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-bold text-lg truncate text-slate-900 dark:text-slate-50">
                {challenge.title}
              </h1>
              {challenge.solved && (
                <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0" />
              )}
            </div>
            <div className="flex items-center gap-2 mt-0.5">
              <Badge
                variant="outline"
                className={cn("capitalize text-xs", DIFFICULTY_TONE[challenge.difficulty])}
              >
                {challenge.difficulty}
              </Badge>
              {challenge.certificationCode && (
                <Badge variant="secondary" className="text-xs">
                  {challenge.certificationCode}
                </Badge>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {timeLimit > 0 && (
            <div className="flex items-center gap-2">
              {timerActive || elapsed > 0 ? (
                <div
                  className={cn(
                    "flex items-center gap-1.5 font-mono text-sm px-3 py-1.5 rounded-md border",
                    overLimit
                      ? "bg-red-50 border-red-200 text-red-600"
                      : "bg-slate-50 border-slate-200 text-slate-700",
                  )}
                >
                  <Clock className="w-4 h-4" />
                  {formatClock(elapsed)}
                  <span className="text-slate-400">
                    / {formatClock(timeLimit)}
                  </span>
                </div>
              ) : (
                <Button variant="outline" size="sm" onClick={startTimer}>
                  <Clock className="w-4 h-4 mr-2" /> Start timed mode
                </Button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Body: split panel */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 min-h-0 overflow-hidden">
        {/* Left: prompt + results */}
        <div className="border-r overflow-y-auto p-6 space-y-6">
          <div>
            <div className="flex items-center gap-2 mb-2 text-slate-400 text-sm">
              <FileText className="w-4 h-4" /> Problem
            </div>
            <p className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
              {challenge.description}
            </p>
          </div>

          {challenge.examples.length > 0 && (
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2">
                Examples
              </p>
              <div className="space-y-2">
                {challenge.examples.map((ex, i) => (
                  <pre
                    key={i}
                    className="bg-slate-900 text-slate-200 rounded-lg p-3 text-xs overflow-x-auto whitespace-pre-wrap"
                  >
                    {ex}
                  </pre>
                ))}
              </div>
            </div>
          )}

          {challenge.constraints.length > 0 && (
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2">
                Constraints
              </p>
              <ul className="list-disc list-inside space-y-1 text-sm text-slate-600 dark:text-slate-400">
                {challenge.constraints.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Hints (unlocked after 2 failed submissions) */}
          {(challenge.hints?.length ?? 0) > 0 && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Lightbulb className="w-4 h-4 text-amber-500" /> Hints
                </p>
              </div>
              {hintsAvailable === 0 ? (
                <p className="text-xs text-slate-400 bg-slate-50 border border-dashed rounded-lg p-3">
                  Hints unlock after 2 submission attempts. Give it a try first.
                </p>
              ) : (
                <div className="space-y-2">
                  {challenge.hints
                    .slice(0, revealedHints)
                    .map((hint, i) => (
                      <div
                        key={i}
                        className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-3"
                      >
                        {hint}
                      </div>
                    ))}
                  {revealedHints < hintsAvailable && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setRevealedHints((n) => n + 1)}
                    >
                      <Lightbulb className="w-4 h-4 mr-2" />
                      Reveal hint {revealedHints + 1} of {hintsAvailable}
                    </Button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Results / History */}
          <div className="pt-2">
            <Tabs
              value={activePanel}
              onValueChange={(v) => setActivePanel(v as "results" | "history")}
            >
              <TabsList>
                <TabsTrigger value="results">Results</TabsTrigger>
                <TabsTrigger value="history">
                  <History className="w-4 h-4 mr-1.5" />
                  History
                  {(submissions?.length ?? 0) > 0 && (
                    <span className="ml-1.5 text-xs text-slate-400">
                      ({submissions?.length})
                    </span>
                  )}
                </TabsTrigger>
              </TabsList>
              <TabsContent value="results" className="mt-4">
                {submitResult ? (
                  <ResultsSummary result={submitResult} />
                ) : runResult ? (
                  <ResultsSummary result={runResult} />
                ) : (
                  <div className="text-center text-sm text-slate-400 py-8 border border-dashed rounded-lg">
                    Run your code to see test results here.
                  </div>
                )}
              </TabsContent>
              <TabsContent value="history" className="mt-4">
                {(submissions?.length ?? 0) === 0 ? (
                  <div className="text-center text-sm text-slate-400 py-8 border border-dashed rounded-lg">
                    No submissions yet.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {submissions?.map((s) => (
                      <Card key={s.id} className="shadow-none">
                        <CardContent className="p-3 flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            {s.status === "passed" ? (
                              <CheckCircle2 className="w-4 h-4 text-green-600" />
                            ) : (
                              <XCircle className="w-4 h-4 text-red-500" />
                            )}
                            <span className="text-sm font-medium capitalize">
                              {s.status}
                            </span>
                            <span className="text-xs text-slate-400">
                              {s.passedCount}/{s.totalCount} tests
                            </span>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="text-sm font-semibold">
                              {s.score}%
                            </span>
                            <span className="text-xs text-slate-400">
                              {new Date(s.createdAt).toLocaleString()}
                            </span>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </div>
        </div>

        {/* Right: editor */}
        <div className="flex flex-col min-h-0 bg-[#1e1e1e]">
          <div className="flex items-center justify-between px-4 py-2 border-b border-slate-700">
            <span className="text-xs text-slate-400 font-mono">
              solution.{challenge.language === "python" ? "py" : challenge.language === "javascript" ? "js" : "sh"}
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleReset}
              className="text-slate-400 hover:text-white hover:bg-slate-700 h-7"
            >
              <RotateCcw className="w-3.5 h-3.5 mr-1.5" /> Reset
            </Button>
          </div>
          <div className="flex-1 min-h-[300px]">
            <Editor
              height="100%"
              language={MONACO_LANG[challenge.language] ?? "plaintext"}
              theme="vs-dark"
              value={code}
              onChange={(v) => setCode(v ?? "")}
              options={{
                minimap: { enabled: false },
                fontSize: 14,
                scrollBeyondLastLine: false,
                automaticLayout: true,
                tabSize: 2,
                padding: { top: 12 },
                readOnly: lockedByTimer,
              }}
            />
          </div>
          <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-slate-700 bg-[#252526]">
            <Button
              variant="outline"
              onClick={handleRun}
              disabled={busy || lockedByTimer}
              className="bg-transparent text-white border-slate-600 hover:bg-slate-700 hover:text-white"
            >
              {runMutation.isPending ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Play className="w-4 h-4 mr-2" />
              )}
              Run
            </Button>
            <Button onClick={handleSubmit} disabled={busy || lockedByTimer}>
              {submitMutation.isPending ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Send className="w-4 h-4 mr-2" />
              )}
              Submit
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
