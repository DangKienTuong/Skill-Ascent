import React, { useState } from "react";
import { Link } from "wouter";
import {
  useGetLearningOverview,
  getGetLearningOverviewQueryKey,
  useListCertifications,
  getListCertificationsQueryKey,
  useUpsertLearningPlan,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Rocket,
  Target,
  CalendarClock,
  ArrowRight,
  Plus,
  TrendingUp,
  TrendingDown,
  Minus,
  Lightbulb,
  Flag,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";

function TrendIcon({ trend }: { trend: string }) {
  if (trend === "up") return <TrendingUp className="w-4 h-4 text-green-600" />;
  if (trend === "down") return <TrendingDown className="w-4 h-4 text-red-600" />;
  return <Minus className="w-4 h-4 text-slate-400" />;
}

function readinessTone(value: number, passing = 70) {
  if (value >= passing) return "text-green-600";
  if (value >= 50) return "text-amber-600";
  return "text-red-600";
}

function CreateGoalDialog() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data: certs } = useListCertifications(undefined, {
    query: { queryKey: getListCertificationsQueryKey() },
  });
  const upsert = useUpsertLearningPlan();
  const [open, setOpen] = useState(false);
  const [certId, setCertId] = useState<string>("");
  const [targetDate, setTargetDate] = useState<string>("");

  const handleCreate = async () => {
    if (!certId) return;
    try {
      await upsert.mutateAsync({
        data: {
          certificationId: Number(certId),
          targetExamDate: targetDate || null,
        },
      });
      await queryClient.invalidateQueries({
        queryKey: getGetLearningOverviewQueryKey(),
      });
      setOpen(false);
      setCertId("");
      setTargetDate("");
      toast({ title: "Goal created", description: "Your roadmap is ready." });
    } catch (err) {
      toast({
        title: "Could not create goal",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "destructive",
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="w-4 h-4 mr-2" /> New Goal
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Set a certification goal</DialogTitle>
          <DialogDescription>
            Choose a certification and an optional target exam date. We'll build
            a personalized roadmap to get you mission-ready.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label>Certification</Label>
            <Select value={certId} onValueChange={setCertId}>
              <SelectTrigger>
                <SelectValue placeholder="Select a certification" />
              </SelectTrigger>
              <SelectContent>
                {(certs ?? []).map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>
                    {c.code} — {c.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Target exam date (optional)</Label>
            <Input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button
            onClick={handleCreate}
            disabled={!certId || upsert.isPending}
          >
            {upsert.isPending ? "Creating..." : "Create Goal"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function Journey() {
  const { data: overview, isLoading } = useGetLearningOverview({
    query: { queryKey: getGetLearningOverviewQueryKey() },
  });

  if (isLoading) {
    return (
      <div className="p-8 max-w-7xl mx-auto space-y-8">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-48 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  if (!overview) return null;

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <div className="mb-10 flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 mb-2">
            Learning Journey
          </h1>
          <p className="text-slate-500">
            Track your readiness, follow your roadmap, and reach every
            certification goal on schedule.
          </p>
        </div>
        <CreateGoalDialog />
      </div>

      {/* Overall readiness + next action */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-10">
        <Card className="shadow-sm bg-gradient-to-br from-blue-600 to-indigo-700 text-white border-0">
          <CardContent className="p-6">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-full bg-white/15 flex items-center justify-center">
                <Target className="w-7 h-7" />
              </div>
              <div>
                <p className="text-sm font-medium text-blue-100">
                  Overall Readiness
                </p>
                <p className="text-4xl font-bold">{overview.overallReadiness}%</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-sm lg:col-span-2">
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              <Flag className="w-5 h-5 text-blue-600" />
              <CardTitle className="text-base">Recommended Next Action</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            {overview.nextAction ? (
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    {overview.nextAction.title}
                  </p>
                  <p className="text-sm text-slate-500 mt-1">
                    {overview.nextAction.description}
                  </p>
                </div>
                {overview.nextAction.certificationId != null && (
                  <Link
                    href={`/journey/${overview.nextAction.certificationId}`}
                  >
                    <Button variant="outline">
                      Go <ArrowRight className="w-4 h-4 ml-1" />
                    </Button>
                  </Link>
                )}
              </div>
            ) : (
              <p className="text-sm text-slate-500">
                Set your first goal to get a personalized recommendation.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Plan cards */}
        <div className="lg:col-span-2">
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50 mb-4">
            Your Goals
          </h2>
          {overview.plans.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {overview.plans.map((plan) => (
                <Card
                  key={plan.certificationId}
                  className="shadow-sm hover:shadow-md transition-shadow"
                >
                  <CardHeader className="pb-3">
                    <div className="flex justify-between items-start">
                      <div>
                        <p
                          className="text-xs font-semibold mb-1"
                          style={{ color: plan.accentColor ?? "#2563eb" }}
                        >
                          {plan.certificationCode}
                        </p>
                        <CardTitle className="text-lg line-clamp-1">
                          {plan.certificationTitle}
                        </CardTitle>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="pb-3 space-y-4">
                    <div>
                      <div className="flex justify-between text-sm mb-1">
                        <span className="text-slate-500">Readiness</span>
                        <span
                          className={`font-medium ${readinessTone(plan.readiness)}`}
                        >
                          {plan.readiness}%
                        </span>
                      </div>
                      <Progress value={plan.readiness} className="h-2" />
                    </div>
                    <div className="flex items-center gap-4 text-sm text-slate-500">
                      <span>
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {plan.completedItems}/{plan.totalItems}
                        </span>{" "}
                        milestones
                      </span>
                      {plan.daysRemaining != null && (
                        <span className="flex items-center gap-1">
                          <CalendarClock className="w-3.5 h-3.5" />
                          <span
                            className={
                              plan.daysRemaining < 0
                                ? "text-red-600 font-medium"
                                : "text-slate-700 dark:text-slate-300 font-medium"
                            }
                          >
                            {plan.daysRemaining < 0
                              ? "Overdue"
                              : `${plan.daysRemaining}d left`}
                          </span>
                        </span>
                      )}
                    </div>
                  </CardContent>
                  <CardFooter className="pt-2 border-t bg-slate-50/50 dark:bg-slate-800/50">
                    <Link
                      href={`/journey/${plan.certificationId}`}
                      className="w-full"
                    >
                      <Button
                        variant="ghost"
                        className="w-full justify-between font-medium"
                      >
                        View Roadmap <ArrowRight className="w-4 h-4 ml-2" />
                      </Button>
                    </Link>
                  </CardFooter>
                </Card>
              ))}
            </div>
          ) : (
            <Card className="bg-slate-50 border-dashed shadow-none">
              <CardContent className="flex flex-col items-center justify-center p-12 text-center">
                <Rocket className="w-12 h-12 text-slate-300 mb-4" />
                <h3 className="text-lg font-medium text-slate-900 mb-2">
                  No goals yet
                </h3>
                <p className="text-slate-500 max-w-md mb-6">
                  Set a certification goal to generate a personalized roadmap and
                  start tracking your readiness over time.
                </p>
                <CreateGoalDialog />
              </CardContent>
            </Card>
          )}
        </div>

        {/* Weekly insights */}
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50 mb-4">
            Weekly Insights
          </h2>
          {overview.insights.length > 0 ? (
            <Card className="shadow-sm divide-y divide-border overflow-hidden">
              {overview.insights.map((insight) => (
                <div
                  key={insight.id}
                  className="flex items-center gap-2 px-4 py-3"
                >
                  <TrendIcon trend={insight.trend} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 line-clamp-1">
                      {insight.title}
                    </p>
                    <p className="text-xs text-slate-500 line-clamp-1">
                      {insight.body}
                    </p>
                  </div>
                  {insight.certificationId && insight.topic && (
                    <Link
                      href={`/certifications/${insight.certificationId}?topic=${encodeURIComponent(insight.topic)}`}
                      className="shrink-0 text-slate-400 hover:text-blue-600"
                      aria-label={`Practice ${insight.topic}`}
                    >
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  )}
                </div>
              ))}
            </Card>
          ) : (
            <Card className="shadow-sm">
              <CardContent className="p-6 text-center">
                <Lightbulb className="w-10 h-10 text-slate-200 mx-auto mb-2" />
                <p className="text-sm text-slate-500">
                  Complete practice sessions to unlock weekly AI insights on your
                  progress.
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
