import React, { useState } from "react";
import { Link } from "wouter";
import {
  useGetLearningPlan,
  getGetLearningPlanQueryKey,
  useGetLearningAnalytics,
  getGetLearningAnalyticsQueryKey,
  useUpdateLearningPlan,
  useToggleLearningPlanItem,
  useLaunchLearningPlanItem,
  useListRecommendations,
  getListRecommendationsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Circle,
  AlertTriangle,
  BookOpen,
  Target,
  ClipboardCheck,
  Activity,
  TrendingUp,
  Code2,
  Network,
  ArrowRight,
  PlayCircle,
  Loader2,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FocusAreaList } from "@/components/FocusAreaList";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import {
  Line,
  LineChart,
  CartesianGrid,
  XAxis,
  YAxis,
  ResponsiveContainer,
} from "recharts";
import { useToast } from "@/hooks/use-toast";

interface JourneyDetailProps {
  params: { certId: string };
}

const itemIcon: Record<string, React.ComponentType<{ className?: string }>> = {
  topic: BookOpen,
  practice: Target,
  mock_exam: ClipboardCheck,
};

function heatTone(accuracy: number) {
  if (accuracy >= 80) return "bg-green-100 text-green-800 border-green-200";
  if (accuracy >= 60) return "bg-lime-100 text-lime-800 border-lime-200";
  if (accuracy >= 40) return "bg-amber-100 text-amber-800 border-amber-200";
  return "bg-red-100 text-red-800 border-red-200";
}

function RoadmapTab({ certId }: { certId: number }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const { data: detail, isLoading } = useGetLearningPlan(certId, {
    query: { queryKey: getGetLearningPlanQueryKey(certId) },
  });
  const { data: recommendations } = useListRecommendations({
    query: { queryKey: getListRecommendationsQueryKey() },
  });
  const updatePlan = useUpdateLearningPlan();
  const toggleItem = useToggleLearningPlanItem();
  const launchItem = useLaunchLearningPlanItem();
  const [dateEdit, setDateEdit] = useState<string | null>(null);
  const [launchingId, setLaunchingId] = useState<number | null>(null);

  const invalidate = () =>
    queryClient.invalidateQueries({
      queryKey: getGetLearningPlanQueryKey(certId),
    });

  if (isLoading) {
    return <Skeleton className="h-96 rounded-xl" />;
  }
  if (!detail) {
    return (
      <Card className="bg-slate-50 border-dashed shadow-none">
        <CardContent className="p-12 text-center">
          <p className="text-slate-500">
            No plan found for this certification yet.
          </p>
        </CardContent>
      </Card>
    );
  }

  const currentTarget = detail.plan.targetExamDate
    ? detail.plan.targetExamDate.slice(0, 10)
    : "";

  const effectiveDate = dateEdit !== null ? dateEdit : currentTarget;

  const handleSaveDate = async () => {
    try {
      await updatePlan.mutateAsync({
        certificationId: certId,
        data: { targetExamDate: effectiveDate || null },
      });
      await invalidate();
      toast({ title: "Target date updated" });
    } catch (err) {
      toast({
        title: "Could not update date",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleToggle = async (id: number) => {
    try {
      await toggleItem.mutateAsync({ id });
      await invalidate();
    } catch (err) {
      toast({
        title: "Could not update milestone",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleLaunch = async (id: number) => {
    setLaunchingId(id);
    try {
      const result = await launchItem.mutateAsync({ id });
      await invalidate();
      setLocation(
        `/${result.mode === "certification" ? "exam" : "practice"}/${result.sessionId}`,
      );
    } catch (err) {
      toast({
        title: "Could not start session",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setLaunchingId(null);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
      <div className="lg:col-span-2 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50">
            Milestones
          </h2>
          <span className="text-sm text-slate-500">
            {detail.completedItems}/{detail.totalItems} complete
          </span>
        </div>
        <Progress value={detail.progressPercent} className="h-2" />

        {detail.studyPaceWarning && (
          <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <p className="text-sm text-amber-800">{detail.studyPaceWarning}</p>
          </div>
        )}

        <Card className="shadow-sm overflow-hidden">
          <div className="divide-y divide-border">
            {detail.items.map((item) => {
              const Icon = itemIcon[item.type] ?? Circle;
              const done = item.status === "completed";
              const isLaunchable =
                item.type === "practice" || item.type === "mock_exam";
              const isLaunching = launchingId === item.id;
              const isResume = item.linkedSessionStatus === "in_progress";

              const rowContent = (
                <>
                  <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-900/20 flex items-center justify-center text-blue-600 shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm font-medium ${
                        done
                          ? "line-through text-slate-400"
                          : "text-slate-900 dark:text-slate-100"
                      }`}
                    >
                      {item.title}
                    </p>
                    {item.dueDate && (
                      <p className="text-xs text-slate-500">
                        Due {new Date(item.dueDate).toLocaleDateString()}
                      </p>
                    )}
                  </div>
                  <Badge variant="outline" className="text-[10px] capitalize">
                    {item.type.replace("_", " ")}
                  </Badge>
                </>
              );

              if (isLaunchable) {
                return (
                  <div
                    key={item.id}
                    className="w-full flex items-center gap-4 p-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => handleToggle(item.id)}
                      title={done ? "Mark incomplete" : "Mark complete"}
                      className="shrink-0"
                    >
                      {done ? (
                        <CheckCircle2 className="w-5 h-5 text-green-600" />
                      ) : (
                        <Circle className="w-5 h-5 text-slate-300 hover:text-slate-400" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLaunch(item.id)}
                      disabled={isLaunching}
                      className="flex items-center gap-4 flex-1 min-w-0 text-left disabled:opacity-60"
                    >
                      {rowContent}
                    </button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleLaunch(item.id)}
                      disabled={isLaunching}
                      className="shrink-0 gap-1.5"
                    >
                      {isLaunching ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <PlayCircle className="w-3.5 h-3.5" />
                      )}
                      {isResume ? "Resume" : "Start"}
                    </Button>
                  </div>
                );
              }

              return (
                <button
                  key={item.id}
                  onClick={() => handleToggle(item.id)}
                  className="w-full flex items-center gap-4 p-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                >
                  {done ? (
                    <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0" />
                  ) : (
                    <Circle className="w-5 h-5 text-slate-300 shrink-0" />
                  )}
                  {rowContent}
                </button>
              );
            })}
          </div>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Hands-on Practice</CardTitle>
            <CardDescription>
              Reinforce theory with live coding and architecture labs for this
              certification.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Link href={`/coding?certificationId=${certId}`}>
              <button className="w-full flex items-center gap-3 rounded-lg border p-3 text-left hover:border-blue-300 hover:bg-blue-50/50 transition-colors group">
                <div className="w-9 h-9 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600 shrink-0">
                  <Code2 className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Coding Challenges
                  </p>
                  <p className="text-xs text-slate-500">Live sandbox</p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-blue-600 transition-colors" />
              </button>
            </Link>
            <Link href={`/labs?certificationId=${certId}`}>
              <button className="w-full flex items-center gap-3 rounded-lg border p-3 text-left hover:border-blue-300 hover:bg-blue-50/50 transition-colors group">
                <div className="w-9 h-9 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600 shrink-0">
                  <Network className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Lab Simulations
                  </p>
                  <p className="text-xs text-slate-500">Architecture canvas</p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-blue-600 transition-colors" />
              </button>
            </Link>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-6">
        <Card className="shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Readiness</CardTitle>
            <CardDescription>Composite of your practice history</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="text-center">
              <p className="text-4xl font-bold text-slate-900 dark:text-slate-50">
                {detail.readiness}%
              </p>
            </div>
            {detail.readinessBreakdown && (
              <div className="space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-500">Base score</span>
                  <span className="font-medium">
                    {detail.readinessBreakdown.baseScore}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Weak-topic penalty</span>
                  <span className="font-medium text-red-600">
                    -{detail.readinessBreakdown.weakTopicPenalty}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Recency adj.</span>
                  <span className="font-medium">
                    {detail.readinessBreakdown.recencyAdjustment}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Frequency bonus</span>
                  <span className="font-medium text-green-600">
                    +{detail.readinessBreakdown.frequencyBonus}
                  </span>
                </div>
                <div className="flex justify-between pt-1 border-t">
                  <span className="text-slate-500">Attempts</span>
                  <span className="font-medium">
                    {detail.readinessBreakdown.attempts}
                  </span>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-blue-600" /> Target Exam Date
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {detail.daysRemaining != null && (
              <p
                className={`text-sm font-medium ${
                  detail.daysRemaining < 0 ? "text-red-600" : "text-slate-700"
                }`}
              >
                {detail.daysRemaining < 0
                  ? "Target date has passed"
                  : `${detail.daysRemaining} days remaining`}
              </p>
            )}
            <Input
              type="date"
              value={effectiveDate}
              onChange={(e) => setDateEdit(e.target.value)}
            />
            <Button
              size="sm"
              className="w-full"
              onClick={handleSaveDate}
              disabled={updatePlan.isPending}
            >
              {updatePlan.isPending ? "Saving..." : "Save Date"}
            </Button>
          </CardContent>
        </Card>

        {detail.weakTopics.length > 0 && (
          <Card className="shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Focus Areas</CardTitle>
            </CardHeader>
            <CardContent>
              <FocusAreaList
                topics={detail.weakTopics.map((t) => {
                  const rec = (recommendations ?? []).find(
                    (r) =>
                      r.certificationId === certId && r.topics.includes(t),
                  );
                  return {
                    topic: t,
                    certificationId: certId,
                    analysis: rec?.body ?? null,
                  };
                })}
              />
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

function AnalyticsTab({ certId }: { certId: number }) {
  const { data: analytics, isLoading } = useGetLearningAnalytics(certId, {
    query: { queryKey: getGetLearningAnalyticsQueryKey(certId) },
  });

  if (isLoading) {
    return <Skeleton className="h-96 rounded-xl" />;
  }
  if (!analytics) return null;

  const scoreConfig = {
    scorePercent: { label: "Score", color: "hsl(221, 83%, 53%)" },
  } satisfies ChartConfig;

  const readinessConfig = {
    readinessScore: { label: "Readiness", color: "hsl(239, 84%, 67%)" },
  } satisfies ChartConfig;

  const scoreData = analytics.scoreOverTime.map((p) => ({
    ...p,
    label: new Date(p.date).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    }),
  }));

  const trajectoryData = analytics.readinessTrajectory.map((p) => ({
    ...p,
    label: new Date(p.createdAt).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    }),
  }));

  const timeData = analytics.timePerQuestionTrend.map((p) => ({
    ...p,
    label: new Date(p.date).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    }),
  }));

  const timeConfig = {
    secondsPerQuestion: { label: "Sec / question", color: "hsl(38, 92%, 50%)" },
  } satisfies ChartConfig;

  const { totalQuestionsAnswered, totalCorrect, totalIncorrect } =
    analytics.totals;
  const correctPct = totalQuestionsAnswered
    ? Math.round((totalCorrect / totalQuestionsAnswered) * 100)
    : 0;

  return (
    <div className="space-y-8">
      {/* Totals */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <Card className="shadow-sm">
          <CardContent className="p-6 flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center">
              <Activity className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm text-slate-500">Attempts</p>
              <p className="text-3xl font-bold">{analytics.totals.attempts}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="shadow-sm">
          <CardContent className="p-6 flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center">
              <TrendingUp className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm text-slate-500">Average Score</p>
              <p className="text-3xl font-bold">
                {analytics.totals.averageScore}%
              </p>
            </div>
          </CardContent>
        </Card>
        <Card className="shadow-sm">
          <CardContent className="p-6 flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-green-100 text-green-600 flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm text-slate-500">Best Score</p>
              <p className="text-3xl font-bold">{analytics.totals.bestScore}%</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Question volume + correct/incorrect breakdown */}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Question Breakdown</CardTitle>
          <CardDescription>
            {totalQuestionsAnswered} questions answered across all sessions
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-3 gap-4 text-center">
            <div>
              <p className="text-2xl font-bold text-slate-900">
                {totalQuestionsAnswered}
              </p>
              <p className="text-xs text-slate-500">Answered</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-green-600">{totalCorrect}</p>
              <p className="text-xs text-slate-500">Correct</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-red-600">
                {totalIncorrect}
              </p>
              <p className="text-xs text-slate-500">Incorrect</p>
            </div>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-red-100">
            <div
              className="h-full rounded-full bg-green-500"
              style={{ width: `${correctPct}%` }}
            />
          </div>
          <p className="text-xs text-slate-500 text-center">
            {correctPct}% correct overall
          </p>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Score over time */}
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">Score Over Time</CardTitle>
            <CardDescription>Your scores across every session</CardDescription>
          </CardHeader>
          <CardContent>
            {scoreData.length > 0 ? (
              <ChartContainer config={scoreConfig} className="h-64 w-full">
                <LineChart data={scoreData} margin={{ left: -10, right: 10 }}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" />
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    fontSize={12}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tickLine={false}
                    axisLine={false}
                    fontSize={12}
                  />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Line
                    type="monotone"
                    dataKey="scorePercent"
                    stroke="var(--color-scorePercent)"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ChartContainer>
            ) : (
              <p className="text-sm text-slate-500 py-12 text-center">
                No completed sessions yet.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Readiness trajectory */}
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">Readiness Trajectory</CardTitle>
            <CardDescription>How your readiness has trended</CardDescription>
          </CardHeader>
          <CardContent>
            {trajectoryData.length > 0 ? (
              <ChartContainer config={readinessConfig} className="h-64 w-full">
                <LineChart
                  data={trajectoryData}
                  margin={{ left: -10, right: 10 }}
                >
                  <CartesianGrid vertical={false} strokeDasharray="3 3" />
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    fontSize={12}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tickLine={false}
                    axisLine={false}
                    fontSize={12}
                  />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Line
                    type="monotone"
                    dataKey="readinessScore"
                    stroke="var(--color-readinessScore)"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ChartContainer>
            ) : (
              <p className="text-sm text-slate-500 py-12 text-center">
                Readiness snapshots appear after you complete sessions.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Time per question */}
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">Time Per Question</CardTitle>
            <CardDescription>
              Average seconds spent on each question per session
            </CardDescription>
          </CardHeader>
          <CardContent>
            {timeData.length > 0 ? (
              <ChartContainer config={timeConfig} className="h-64 w-full">
                <LineChart data={timeData} margin={{ left: -10, right: 10 }}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" />
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    fontSize={12}
                  />
                  <YAxis tickLine={false} axisLine={false} fontSize={12} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Line
                    type="monotone"
                    dataKey="secondsPerQuestion"
                    stroke="var(--color-secondsPerQuestion)"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ChartContainer>
            ) : (
              <p className="text-sm text-slate-500 py-12 text-center">
                Timing data appears after you complete timed sessions.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Topic accuracy heatmap */}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Topic Accuracy</CardTitle>
          <CardDescription>
            Per-topic accuracy across all your answers
          </CardDescription>
        </CardHeader>
        <CardContent>
          {analytics.topicAccuracy.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {analytics.topicAccuracy.map((t) => (
                <div
                  key={t.topic}
                  className={`rounded-lg border p-4 ${heatTone(t.accuracy)}`}
                >
                  <p className="text-sm font-semibold line-clamp-1">{t.topic}</p>
                  <p className="text-2xl font-bold mt-1">{t.accuracy}%</p>
                  <p className="text-xs opacity-80">
                    {t.correct}/{t.total} correct
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500 py-8 text-center">
              Answer some questions to see your topic accuracy.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Session comparison */}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Session Comparison</CardTitle>
          <CardDescription>Your most recent sessions</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {analytics.sessions.length > 0 ? (
            <div className="divide-y divide-border">
              {analytics.sessions.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between p-4"
                >
                  <div>
                    <p className="text-sm font-medium capitalize text-slate-900 dark:text-slate-100">
                      {s.mode} session
                    </p>
                    <p className="text-xs text-slate-500">
                      {s.completedAt
                        ? new Date(s.completedAt).toLocaleDateString()
                        : "In progress"}{" "}
                      • {s.correctCount}/{s.totalQuestions} correct
                    </p>
                  </div>
                  {s.scorePercent != null && (
                    <Badge
                      className={
                        s.scorePercent >= 70
                          ? "bg-green-100 text-green-800"
                          : s.scorePercent >= 50
                            ? "bg-amber-100 text-amber-800"
                            : "bg-red-100 text-red-800"
                      }
                    >
                      {s.scorePercent}%
                    </Badge>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500 py-8 text-center">
              No sessions to compare yet.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function JourneyDetail({ params }: JourneyDetailProps) {
  const certId = Number(params.certId);
  const { data: detail } = useGetLearningPlan(certId, {
    query: { queryKey: getGetLearningPlanQueryKey(certId) },
  });

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <Link href="/journey">
        <Button variant="ghost" className="mb-4 -ml-3 text-slate-500">
          <ArrowLeft className="w-4 h-4 mr-1" /> Back to Journey
        </Button>
      </Link>

      <div className="mb-8">
        {detail?.plan.certificationCode && (
          <p
            className="text-sm font-semibold mb-1"
            style={{ color: detail.plan.accentColor ?? "#2563eb" }}
          >
            {detail.plan.certificationCode}
          </p>
        )}
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          {detail?.plan.certificationTitle ?? "Learning Plan"}
        </h1>
      </div>

      <Tabs defaultValue="roadmap">
        <TabsList className="mb-6">
          <TabsTrigger value="roadmap">Roadmap</TabsTrigger>
          <TabsTrigger value="analytics">Analytics</TabsTrigger>
        </TabsList>
        <TabsContent value="roadmap">
          <RoadmapTab certId={certId} />
        </TabsContent>
        <TabsContent value="analytics">
          <AnalyticsTab certId={certId} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
