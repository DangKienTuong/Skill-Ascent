import React from "react";
import { Link } from "wouter";
import { 
  useGetExamSummary,
  getGetExamSummaryQueryKey
} from "@workspace/api-client-react";
import { 
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Clock,
  Target,
  Trophy,
  Activity,
  AlertCircle
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

export default function Results({ params }: { params: { sessionId: string } }) {
  const sessionId = parseInt(params.sessionId);

  const { data: summary, isLoading } = useGetExamSummary(sessionId, {
    query: {
      enabled: !!sessionId,
      queryKey: getGetExamSummaryQueryKey(sessionId)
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
            <div className="space-y-5">
              {topicScores.map((ts, i) => {
                const percent = Math.round((ts.correct / ts.total) * 100) || 0;
                return (
                  <div key={i}>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="font-medium text-slate-700">{ts.topic}</span>
                      <span className="text-slate-500">{ts.correct}/{ts.total} ({percent}%)</span>
                    </div>
                    <Progress value={percent} className="h-2" />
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
            {weakTopics && weakTopics.length > 0 ? (
              <ul className="space-y-3">
                {weakTopics.map((topic, i) => (
                  <li key={i} className="flex items-start gap-3 p-3 bg-red-50 rounded-lg border border-red-100">
                    <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-medium text-red-900">{topic}</p>
                      <p className="text-xs text-red-700 mt-1">Review this section in the library</p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="text-center py-8">
                <Trophy className="w-12 h-12 text-yellow-400 mx-auto mb-3" />
                <p className="text-slate-900 font-medium">Excellent balance!</p>
                <p className="text-sm text-slate-500">You don't have any major weak areas.</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <h2 className="text-2xl font-bold text-slate-900 mb-6">Question Review</h2>
      <div className="space-y-4">
        <Accordion type="single" collapsible className="w-full">
          {review.map((item, index) => (
            <AccordionItem key={item.question.id} value={`item-${index}`} className="bg-white border rounded-xl mb-4 overflow-hidden shadow-sm px-2">
              <AccordionTrigger className="hover:no-underline px-4 py-4">
                <div className="flex items-start gap-4 text-left w-full pr-4">
                  <div className="shrink-0 mt-1">
                    {item.isCorrect ? (
                      <CheckCircle2 className="w-6 h-6 text-green-500" />
                    ) : (
                      <XCircle className="w-6 h-6 text-red-500" />
                    )}
                  </div>
                  <div className="flex-1">
                    <p className="font-medium text-slate-900 line-clamp-2">{item.question.prompt}</p>
                    <p className="text-xs text-slate-500 mt-1 uppercase tracking-wider">{item.question.topic}</p>
                  </div>
                </div>
              </AccordionTrigger>
              <AccordionContent className="px-4 pb-6 pt-2 border-t border-slate-100">
                <div className="space-y-3 mt-4">
                  {item.question.options.map(opt => {
                    const isSelected = item.selectedOptionIds.includes(opt.id);
                    const isCorrect = item.correctOptionIds.includes(opt.id);
                    
                    let style = "border-slate-200 bg-slate-50 opacity-60";
                    let icon = null;
                    
                    if (isCorrect) {
                      style = "border-green-500 bg-green-50 font-medium text-green-900";
                      icon = <CheckCircle2 className="w-5 h-5 text-green-600 ml-auto shrink-0" />;
                    } else if (isSelected && !isCorrect) {
                      style = "border-red-300 bg-red-50 text-red-900";
                      icon = <XCircle className="w-5 h-5 text-red-500 ml-auto shrink-0" />;
                    }

                    return (
                      <div key={opt.id} className={`flex items-center p-3 rounded-lg border-2 ${style}`}>
                        <span className="text-sm">{opt.label}</span>
                        {icon}
                      </div>
                    );
                  })}
                </div>
                {item.explanation && (
                  <div className="mt-6 p-4 bg-blue-50 rounded-lg border border-blue-100">
                    <h4 className="font-bold text-blue-900 mb-2 flex items-center gap-2">
                      <Target className="w-4 h-4" /> Explanation
                    </h4>
                    <p className="text-sm text-blue-800 leading-relaxed">{item.explanation}</p>
                  </div>
                )}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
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
