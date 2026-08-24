import React, { useState } from "react";
import { Link } from "wouter";
import { 
  useGetExamSummary,
  getGetExamSummaryQueryKey,
  useGetWeaknessReport,
  getGetWeaknessReportQueryKey
} from "@workspace/api-client-react";
import { FocusAreaList, type FocusTopicItem } from "@/components/FocusAreaList";
import { 
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Clock,
  Target,
  Trophy,
  Activity,
  AlertCircle,
  ChevronDown
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";

export default function Results({ params }: { params: { sessionId: string } }) {
  const sessionId = parseInt(params.sessionId);
  const [expandedTopics, setExpandedTopics] = useState<Set<string>>(new Set());

  const toggleTopic = (topic: string) => {
    setExpandedTopics(prev => {
      const next = new Set(prev);
      if (next.has(topic)) next.delete(topic);
      else next.add(topic);
      return next;
    });
  };

  const { data: summary, isLoading } = useGetExamSummary(sessionId, {
    query: {
      enabled: !!sessionId,
      queryKey: getGetExamSummaryQueryKey(sessionId)
    }
  });

  // AI weakness analysis (short overview + a suggested action per weak
  // topic) is generated in the background right after submission; poll
  // briefly in case it hasn't landed yet.
  const { data: weakness } = useGetWeaknessReport(sessionId, {
    query: {
      enabled: !!sessionId,
      queryKey: getGetWeaknessReportQueryKey(sessionId),
      refetchInterval: (query) => (query.state.data?.available ? false : 3000),
    }
  });

  if (isLoading) {
    return (
      <div className="p-8 max-w-5xl mx-auto space-y-6">
        <Skeleton className="h-10 w-64 mb-8" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <Skeleton className="h-40 rounded-xl" />
          <Skeleton className="h-40 rounded-xl" />
          <Skeleton className="h-40 rounded-xl" />
        </div>
        <Skeleton className="h-64 rounded-xl" />
      </div>
    );
  }

  if (!summary) return <div className="p-8 text-center text-slate-500">Results not found</div>;

  const { session, topicScores, weakTopics, review } = summary;
  const passed = session.passed;
  const score = session.scorePercent || 0;
  const isExam = session.mode === 'certification';

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}m ${s}s`;
  };

  const reviewByTopic = new Map<string, typeof review>();
  for (const item of review) {
    const list = reviewByTopic.get(item.question.topic) ?? [];
    list.push(item);
    reviewByTopic.set(item.question.topic, list);
  }

  const recommendationByTopic = new Map<string, string>();
  for (const rec of weakness?.recommendations ?? []) {
    for (const t of rec.topics) {
      if (!recommendationByTopic.has(t)) recommendationByTopic.set(t, rec.body);
    }
  }
  const focusTopics: FocusTopicItem[] = (weakTopics ?? []).map((topic) => ({
    topic,
    certificationId: session.certificationId,
    analysis: recommendationByTopic.get(topic) ?? null,
  }));

  return (
    <div className="p-4 sm:p-8 max-w-5xl mx-auto">
      <Link href="/dashboard" className="inline-flex items-center text-sm font-medium text-slate-500 hover:text-slate-900 mb-8 transition-colors">
        <ArrowLeft className="w-4 h-4 mr-1" /> Back to Dashboard
      </Link>

      <div className="text-center mb-12">
        <div className={`inline-flex items-center justify-center w-20 h-20 rounded-full mb-6 ${
          passed ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600'
        }`}>
          {passed ? <Trophy className="w-10 h-10" /> : <AlertCircle className="w-10 h-10" />}
        </div>
        <h1 className="text-4xl font-extrabold tracking-tight text-slate-900 mb-2">
          {passed ? "Mission Accomplished!" : "Mission Incomplete"}
        </h1>
        <p className="text-xl text-slate-600">
          You scored <span className={`font-bold ${passed ? 'text-green-600' : 'text-red-600'}`}>{score}%</span> on {session.certificationTitle}
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-10">
        <Card className="bg-slate-50 shadow-none border-0">
          <CardContent className="p-6 text-center">
            <Target className="w-5 h-5 text-slate-400 mx-auto mb-2" />
            <p className="text-xs text-slate-500 uppercase font-semibold">Mode</p>
            <p className="text-lg font-bold text-slate-900 capitalize">{session.mode}</p>
          </CardContent>
        </Card>
        <Card className="bg-slate-50 shadow-none border-0">
          <CardContent className="p-6 text-center">
            <CheckCircle2 className="w-5 h-5 text-slate-400 mx-auto mb-2" />
            <p className="text-xs text-slate-500 uppercase font-semibold">Correct</p>
            <p className="text-lg font-bold text-slate-900">{session.correctCount} / {session.totalQuestions}</p>
          </CardContent>
        </Card>
        <Card className="bg-slate-50 shadow-none border-0">
          <CardContent className="p-6 text-center">
            <Clock className="w-5 h-5 text-slate-400 mx-auto mb-2" />
            <p className="text-xs text-slate-500 uppercase font-semibold">Time Spent</p>
            <p className="text-lg font-bold text-slate-900">{formatTime(session.timeSpentSeconds || 0)}</p>
          </CardContent>
        </Card>
        <Card className={`shadow-none border-0 ${passed ? 'bg-green-50' : 'bg-red-50'}`}>
          <CardContent className="p-6 text-center">
            <Activity className={`w-5 h-5 mx-auto mb-2 ${passed ? 'text-green-500' : 'text-red-500'}`} />
            <p className={`text-xs uppercase font-semibold ${passed ? 'text-green-600' : 'text-red-600'}`}>Status</p>
            <p className={`text-lg font-bold ${passed ? 'text-green-700' : 'text-red-700'}`}>{passed ? 'PASS' : 'FAIL'}</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-12">
        <Card>
          <CardHeader>
            <CardTitle>Topic Breakdown</CardTitle>
            <CardDescription>How you performed in each area</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {topicScores.map((ts, i) => {
                const percent = Math.round((ts.correct / ts.total) * 100) || 0;
                const isOpen = expandedTopics.has(ts.topic);
                const items = reviewByTopic.get(ts.topic) ?? [];
                return (
                  <div key={i} className="rounded-lg border border-transparent hover:border-slate-100">
                    <button
                      type="button"
                      onClick={() => toggleTopic(ts.topic)}
                      className="w-full text-left py-2 group"
                      aria-expanded={isOpen}
                    >
                      <div className="flex justify-between items-center text-sm mb-1">
                        <span className="font-medium text-slate-700 flex items-center gap-1.5">
                          <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                          {ts.topic}
                        </span>
                        <span className="text-slate-500">{ts.correct}/{ts.total} ({percent}%)</span>
                      </div>
                      <Progress value={percent} className="h-2" />
                    </button>
                    {isOpen && (
                      <div className="pl-5 pb-3 pt-1 space-y-2">
                        {items.length === 0 ? (
                          <p className="text-xs text-slate-400">No question detail available for this topic.</p>
                        ) : (
                          items.map((item) => (
                            <div
                              key={item.question.id}
                              className="flex items-start gap-2 text-xs bg-slate-50 rounded-md px-3 py-2 border border-slate-100"
                            >
                              {item.isCorrect ? (
                                <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0 mt-0.5" />
                              ) : (
                                <XCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                              )}
                              <span className="text-slate-600 line-clamp-2">{item.question.prompt}</span>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Focus Areas</CardTitle>
            <CardDescription>Topics to review before your real exam</CardDescription>
          </CardHeader>
          <CardContent>
            <FocusAreaList
              topics={focusTopics}
              summary={weakness?.summary}
            />
          </CardContent>
        </Card>
      </div>

      <div className="mt-8 flex justify-center">
        <Link href={`/certifications/${session.certificationId}`}>
          <Button size="lg" className="bg-blue-600 hover:bg-blue-700 shadow-md">
            Start Another Mission
          </Button>
        </Link>
      </div>
    </div>
  );
}
