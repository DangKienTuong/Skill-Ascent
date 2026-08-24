import React from "react";
import { Link } from "wouter";
import { 
  useGetDashboardSummary, 
  useGetMe,
  useListRecommendations,
  useDismissRecommendation,
  useGetLearningOverview,
  getGetDashboardSummaryQueryKey,
  getListRecommendationsQueryKey,
  getGetLearningOverviewQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { 
  Rocket, 
  Target, 
  CheckCircle2, 
  Clock, 
  Activity, 
  ArrowRight,
  BookOpen,
  Shield,
  Bot,
  X,
  Lightbulb,
  Map,
  Flag,
  TrendingUp,
  TrendingDown,
  Minus,
  CalendarClock
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { FocusAreaList, type FocusTopicItem } from "@/components/FocusAreaList";

export default function Dashboard() {
  const queryClient = useQueryClient();
  const { data: user } = useGetMe();
  const { data: summary, isLoading } = useGetDashboardSummary({
    query: {
      queryKey: getGetDashboardSummaryQueryKey()
    }
  });
  const { data: recommendations } = useListRecommendations({
    query: {
      queryKey: getListRecommendationsQueryKey()
    }
  });
  const { data: learning } = useGetLearningOverview({
    query: {
      queryKey: getGetLearningOverviewQueryKey()
    }
  });
  const dismissRecommendation = useDismissRecommendation();

  const trendIcon = (trend: string) => {
    if (trend === "up") return <TrendingUp className="w-4 h-4 text-green-600" />;
    if (trend === "down") return <TrendingDown className="w-4 h-4 text-red-600" />;
    return <Minus className="w-4 h-4 text-slate-400" />;
  };

  const handleDismiss = async (id: number) => {
    try {
      await dismissRecommendation.mutateAsync({ id });
      await queryClient.invalidateQueries({
        queryKey: getListRecommendationsQueryKey()
      });
    } catch (err) {
      console.error("Failed to dismiss recommendation", err);
    }
  };

  if (isLoading) {
    return (
      <div className="p-8 max-w-7xl mx-auto space-y-8">
        <div className="space-y-2">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-5 w-96" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-32 rounded-xl" />)}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            <Skeleton className="h-64 rounded-xl" />
          </div>
          <div className="space-y-6">
            <Skeleton className="h-64 rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  if (!summary) return null;

  // Match each weak topic to the AI recommendation body that most directly
  // targets it (matching topic name, preferring the same certification), so
  // Focus Areas can show a real suggested action rather than a generic one.
  const analysisByTopicKey = new globalThis.Map<string, string>();
  for (const rec of recommendations ?? []) {
    for (const t of rec.topics) {
      const key = `${rec.certificationId ?? ""}::${t}`;
      if (!analysisByTopicKey.has(key)) analysisByTopicKey.set(key, rec.body);
      if (!analysisByTopicKey.has(`::${t}`)) analysisByTopicKey.set(`::${t}`, rec.body);
    }
  }
  const dashboardFocusTopics: FocusTopicItem[] = (summary.weakTopics ?? []).map((wt) => ({
    topic: wt.topic,
    certificationId: wt.certificationId,
    analysis:
      analysisByTopicKey.get(`${wt.certificationId}::${wt.topic}`) ??
      analysisByTopicKey.get(`::${wt.topic}`) ??
      null,
  }));

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <div className="mb-10">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 mb-2">
          Welcome back, {user?.name?.split(' ')[0] || 'Commander'}
        </h1>
        <p className="text-slate-500">Here's your readiness status across all active missions.</p>
      </div>

      {/* Top Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-10">
        <Card className="shadow-sm">
          <CardContent className="p-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center text-blue-600">
                <Target className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-medium text-slate-500">Active Certs</p>
                <p className="text-3xl font-bold text-slate-900 dark:text-slate-50">{summary.certsStarted}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card className="shadow-sm">
          <CardContent className="p-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-indigo-100 dark:bg-indigo-900/30 flex items-center justify-center text-indigo-600">
                <Activity className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-medium text-slate-500">Avg Score</p>
                <p className="text-3xl font-bold text-slate-900 dark:text-slate-50">{Math.round(summary.averageScore)}%</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardContent className="p-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center text-green-600">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-medium text-slate-500">Sessions</p>
                <p className="text-3xl font-bold text-slate-900 dark:text-slate-50">{summary.sessionsCompleted}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardContent className="p-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-sky-100 dark:bg-sky-900/30 flex items-center justify-center text-sky-600">
                <BookOpen className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-medium text-slate-500">Questions</p>
                <p className="text-3xl font-bold text-slate-900 dark:text-slate-50">{summary.questionsAnswered}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Learning Journey */}
      {learning && (
        <div className="mb-10">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50">Learning Journey</h2>
            <Link href="/journey">
              <Button variant="ghost" className="text-blue-600 hover:text-blue-700">
                Open Journey <ArrowRight className="w-4 h-4 ml-1" />
              </Button>
            </Link>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Overall readiness + next action */}
            <Card className="shadow-sm bg-gradient-to-br from-blue-600 to-indigo-700 text-white border-0">
              <CardContent className="p-6">
                <div className="flex items-center gap-4 mb-4">
                  <div className="w-12 h-12 rounded-full bg-white/15 flex items-center justify-center">
                    <Target className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-blue-100">Overall Readiness</p>
                    <p className="text-3xl font-bold">{learning.overallReadiness}%</p>
                  </div>
                </div>
                {learning.nextAction && (
                  <div className="rounded-lg bg-white/10 p-3">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-blue-100 mb-1">
                      <Flag className="w-3.5 h-3.5" /> Next Action
                    </div>
                    <p className="text-sm font-semibold leading-snug">{learning.nextAction.title}</p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Roadmap quick-view */}
            <Card className="shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Map className="w-4 h-4 text-blue-600" /> Active Goals
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {learning.plans.length > 0 ? (
                  learning.plans.slice(0, 3).map((plan) => (
                    <Link key={plan.certificationId} href={`/journey/${plan.certificationId}`}>
                      <div className="group cursor-pointer">
                        <div className="flex justify-between text-sm mb-1">
                          <span className="font-medium text-slate-700 dark:text-slate-300 group-hover:text-blue-600 line-clamp-1">
                            {plan.certificationCode}
                          </span>
                          <span className="text-slate-500 flex items-center gap-2">
                            {plan.daysRemaining != null && (
                              <span className="flex items-center gap-0.5 text-xs">
                                <CalendarClock className="w-3 h-3" />
                                {plan.daysRemaining < 0 ? "Overdue" : `${plan.daysRemaining}d`}
                              </span>
                            )}
                            {plan.readiness}%
                          </span>
                        </div>
                        <Progress value={plan.readiness} className="h-1.5" />
                      </div>
                    </Link>
                  ))
                ) : (
                  <div className="text-center py-4">
                    <p className="text-sm text-slate-500 mb-3">No goals set yet.</p>
                    <Link href="/journey">
                      <Button size="sm" variant="outline">Set a Goal</Button>
                    </Link>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Top insights */}
            <Card className="shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Lightbulb className="w-4 h-4 text-amber-500" /> Weekly Insights
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5">
                {learning.insights.length > 0 ? (
                  learning.insights.slice(0, 3).map((insight) => (
                    <div
                      key={insight.id}
                      className="flex items-center gap-2 py-1.5"
                    >
                      {trendIcon(insight.trend)}
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 line-clamp-1">
                          {insight.title}
                        </p>
                        <p className="text-xs text-slate-500 line-clamp-1">{insight.body}</p>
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
                  ))
                ) : (
                  <p className="text-sm text-slate-500 py-4 text-center">
                    Complete sessions to unlock weekly insights.
                  </p>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Main Column */}
        <div className="lg:col-span-2 space-y-8">
          
          {/* Active Certifications */}
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50">Active Certifications</h2>
              <Link href="/certifications">
                <Button variant="ghost" className="text-blue-600 hover:text-blue-700">
                  Browse All <ArrowRight className="w-4 h-4 ml-1" />
                </Button>
              </Link>
            </div>
            
            {summary.certProgress.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {summary.certProgress.map(cert => (
                  <Card key={cert.certificationId} className="shadow-sm hover:shadow-md transition-shadow">
                    <CardHeader className="pb-3">
                      <div className="flex justify-between items-start">
                        <div>
                          <p className="text-xs font-semibold text-blue-600 mb-1">{cert.certificationCode}</p>
                          <CardTitle className="text-lg line-clamp-1">{cert.certificationTitle}</CardTitle>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="pb-3">
                      <div className="space-y-4">
                        <div>
                          <div className="flex justify-between text-sm mb-1">
                            <span className="text-slate-500">Readiness</span>
                            <span className="font-medium">{cert.readiness || 0}%</span>
                          </div>
                          <Progress value={cert.readiness || 0} className="h-2" />
                        </div>
                        <div className="flex gap-4 text-sm text-slate-500">
                          <div><span className="font-medium text-slate-700 dark:text-slate-300">{cert.attempts}</span> sessions</div>
                          <div><span className="font-medium text-slate-700 dark:text-slate-300">{cert.bestScore || 0}%</span> best</div>
                        </div>
                      </div>
                    </CardContent>
                    <CardFooter className="pt-2 border-t bg-slate-50/50 dark:bg-slate-800/50">
                      <Link href={`/certifications/${cert.certificationId}`} className="w-full">
                        <Button variant="ghost" className="w-full justify-between font-medium">
                          Resume Practice <Rocket className="w-4 h-4 ml-2" />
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
                  <h3 className="text-lg font-medium text-slate-900 mb-2">No active missions</h3>
                  <p className="text-slate-500 max-w-md mb-6">You haven't started practicing for any certifications yet. Browse the catalog to start your first mission.</p>
                  <Link href="/certifications">
                    <Button>Browse Catalog</Button>
                  </Link>
                </CardContent>
              </Card>
            )}
          </div>

          {/* Recent Sessions */}
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50 mb-4">Recent Sessions</h2>
            <Card className="shadow-sm overflow-hidden">
              {summary.recentSessions.length > 0 ? (
                <div className="divide-y divide-border">
                  {summary.recentSessions.map(session => (
                    <div key={session.id} className="p-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                          session.mode === 'certification' ? 'bg-indigo-100 text-indigo-600' : 'bg-blue-100 text-blue-600'
                        }`}>
                          {session.mode === 'certification' ? <Shield className="w-5 h-5" /> : <Target className="w-5 h-5" />}
                        </div>
                        <div>
                          <p className="font-medium text-slate-900 dark:text-slate-50 line-clamp-1">{session.certificationTitle}</p>
                          <p className="text-xs text-slate-500 capitalize">{session.mode} • {new Date(session.startedAt).toLocaleDateString()}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        {session.status === 'completed' ? (
                          <>
                            <p className={`font-bold ${session.passed ? 'text-green-600' : 'text-red-600'}`}>
                              {session.scorePercent}%
                            </p>
                            <Link href={`/results/${session.id}`} className="text-xs text-blue-600 hover:underline">View Results</Link>
                          </>
                        ) : (
                          <Link href={`/${session.mode === 'certification' ? 'exam' : 'practice'}/${session.id}`}>
                            <Button size="sm" variant="outline">Resume</Button>
                          </Link>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-8 text-center text-slate-500">No recent sessions found.</div>
              )}
            </Card>
          </div>
        </div>

        {/* Sidebar Column */}
        <div className="space-y-8">
          {/* AI Recommendations */}
          {recommendations && recommendations.length > 0 && (
            <Card className="shadow-sm border-blue-100">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center">
                    <Bot className="w-5 h-5 text-blue-600" />
                  </div>
                  <div>
                    <CardTitle className="text-base">Coach Recommendations</CardTitle>
                    <CardDescription>Personalized next steps</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-1">
                {recommendations.slice(0, 4).map((rec) => (
                  <div
                    key={rec.id}
                    className="group flex items-center gap-2 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 px-3 py-2"
                  >
                    <Lightbulb className="w-4 h-4 text-amber-500 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 line-clamp-1">
                        {rec.title}
                      </p>
                      <p className="text-xs text-slate-500 line-clamp-1">
                        {rec.body}
                      </p>
                    </div>
                    {rec.certificationId && rec.topics[0] && (
                      <Link
                        href={`/certifications/${rec.certificationId}?topic=${encodeURIComponent(rec.topics[0])}`}
                        className="shrink-0 text-slate-400 hover:text-blue-600"
                        aria-label={`Practice ${rec.topics[0]}`}
                      >
                        <ArrowRight className="w-4 h-4" />
                      </Link>
                    )}
                    <button
                      onClick={() => handleDismiss(rec.id)}
                      className="shrink-0 text-slate-300 hover:text-slate-500 transition-colors"
                      aria-label="Dismiss"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                <Link href="/coach">
                  <Button variant="ghost" className="w-full justify-between text-blue-600 hover:text-blue-700 mt-1">
                    Ask the Coach <ArrowRight className="w-4 h-4 ml-1" />
                  </Button>
                </Link>
              </CardContent>
            </Card>
          )}

          {/* Weak Topics */}
          <Card className="shadow-sm">
            <CardHeader>
              <CardTitle>Focus Areas</CardTitle>
              <CardDescription>Topics needing improvement</CardDescription>
            </CardHeader>
            <CardContent>
              <FocusAreaList
                topics={dashboardFocusTopics}
                emptyTitle="You're doing great!"
                emptyBody="Keep practicing to identify weak spots."
              />
            </CardContent>
          </Card>

          {/* Quick Actions */}
          <Card className="shadow-sm bg-gradient-to-br from-blue-600 to-indigo-700 text-white border-0">
            <CardContent className="p-8 text-center">
              <Rocket className="w-12 h-12 text-blue-200 mx-auto mb-4 opacity-80" />
              <h3 className="text-xl font-bold mb-2">Ready for a challenge?</h3>
              <p className="text-blue-100 text-sm mb-6">Take a timed mock exam to test your true readiness.</p>
              <Link href="/certifications">
                <Button className="w-full bg-white text-blue-600 hover:bg-slate-50 shadow-md">
                  Find an Exam
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
