import React, { useState, useEffect, useRef } from "react";
import { useLocation } from "wouter";
import { 
  useGetExamSession, 
  useSubmitAnswer, 
  useSubmitExamSession,
  getGetExamSessionQueryKey,
  useExplainQuestion,
  useNextQuestion
} from "@workspace/api-client-react";
import { 
  ArrowLeft,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Lightbulb,
  ChevronRight,
  Loader2,
  Sparkles
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import type { AnswerResult } from "@workspace/api-client-react";
import CoachPanel from "@/components/CoachPanel";
import { Bot } from "lucide-react";

export default function PracticeSession({ params }: { params: { sessionId: string } }) {
  const sessionId = parseInt(params.sessionId);
  const [, setLocation] = useLocation();
  const startTime = useRef(Date.now());
  
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOptions, setSelectedOptions] = useState<number[]>([]);
  const [results, setResults] = useState<Record<number, AnswerResult>>({});
  const [aiExplanations, setAiExplanations] = useState<Record<number, string>>({});
  const [isLoadingNext, setIsLoadingNext] = useState(false);
  const [coachOpen, setCoachOpen] = useState(false);
  const explainRequested = useRef<Set<number>>(new Set());
  
  const { data: sessionData, isLoading, refetch } = useGetExamSession(sessionId, {
    query: {
      enabled: !!sessionId,
      queryKey: getGetExamSessionQueryKey(sessionId)
    }
  });

  const submitAnswer = useSubmitAnswer();
  const submitExam = useSubmitExamSession();
  const explainQuestion = useExplainQuestion();
  const nextQuestion = useNextQuestion();

  const questions = sessionData?.questions || [];
  const currentQuestion = questions[currentIndex];
  const totalQuestions = sessionData?.session.totalQuestions || 0;
  // Adaptive practice sessions have no fixed difficulty and grow one question
  // at a time; fixed-difficulty sessions are fully pre-loaded.
  const isAdaptive = !!sessionData && !sessionData.session.difficulty;
  const isLastQuestion = currentIndex === totalQuestions - 1;
  const currentResult = currentQuestion ? results[currentQuestion.id] : null;

  useEffect(() => {
    // If we moved to a question that already has a result, restore the selection
    if (currentQuestion && results[currentQuestion.id]) {
      // Actually we don't store selected options historically in local state, 
      // but if we did we could populate it. We will just disable the UI.
    } else {
      setSelectedOptions([]);
    }
  }, [currentIndex, currentQuestion, results]);

  const handleOptionToggle = (optionId: number) => {
    if (currentResult) return; // Locked
    
    if (currentQuestion?.type === "multi_select") {
      setSelectedOptions(prev => 
        prev.includes(optionId) 
          ? prev.filter(id => id !== optionId)
          : [...prev, optionId]
      );
    } else {
      setSelectedOptions([optionId]);
    }
  };

  const handleSubmitAnswer = async () => {
    if (!currentQuestion || selectedOptions.length === 0) return;
    
    try {
      const result = await submitAnswer.mutateAsync({
        id: sessionId,
        data: {
          questionId: currentQuestion.id,
          selectedOptionIds: selectedOptions
        }
      });
      setResults(prev => ({ ...prev, [currentQuestion.id]: result }));
    } catch (error) {
      console.error("Failed to submit answer:", error);
    }
  };

  // Explanations are authored once per question and cached on the server, so
  // this is a plain per-question fetch (no per-selection payload needed).
  const requestAiExplanation = async (questionId: number) => {
    if (aiExplanations[questionId] || explainRequested.current.has(questionId)) return;
    explainRequested.current.add(questionId);
    try {
      const result = await explainQuestion.mutateAsync({ id: questionId });
      setAiExplanations(prev => ({ ...prev, [questionId]: result.explanation }));
    } catch (error) {
      explainRequested.current.delete(questionId);
      console.error("Failed to get AI explanation:", error);
    }
  };

  // Instant AI explanation: as soon as a practice answer is graded, fetch the
  // cached (or first-time-generated) explanation for the current question.
  useEffect(() => {
    if (currentResult && currentQuestion && !aiExplanations[currentQuestion.id]) {
      void requestAiExplanation(currentQuestion.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentResult, currentQuestion?.id]);

  const handleNext = async () => {
    if (isLastQuestion) {
      handleFinish();
      return;
    }
    const nextIdx = currentIndex + 1;
    // Adaptive sessions fetch the next question on demand based on performance.
    if (isAdaptive && nextIdx >= questions.length) {
      setIsLoadingNext(true);
      try {
        const result = await nextQuestion.mutateAsync({ id: sessionId });
        if (result.done || !result.question) {
          setIsLoadingNext(false);
          handleFinish();
          return;
        }
        await refetch();
      } catch (error) {
        console.error("Failed to load next question:", error);
        setIsLoadingNext(false);
        return;
      }
      setIsLoadingNext(false);
    }
    setCurrentIndex(nextIdx);
  };

  const handleFinish = async () => {
    const timeSpentSeconds = Math.floor((Date.now() - startTime.current) / 1000);
    try {
      await submitExam.mutateAsync({
        id: sessionId,
        data: { timeSpentSeconds }
      });
      setLocation(`/results/${sessionId}`);
    } catch (error) {
      console.error("Failed to finish session:", error);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-[calc(100vh-4rem)] flex flex-col items-center justify-center p-8">
        <Loader2 className="w-10 h-10 text-blue-600 animate-spin mb-4" />
        <p className="text-slate-500 font-medium">Loading practice session...</p>
      </div>
    );
  }

  if (!sessionData || !currentQuestion) {
    return <div className="p-8 text-center text-slate-500">Session not found or empty</div>;
  }

  const progress = ((currentIndex) / sessionData.session.totalQuestions) * 100;

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{sessionData.session.certificationTitle}</h1>
          <p className="text-sm text-slate-500">Practice Session • Topic: {sessionData.session.topic || "All"}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            className="border-blue-200 text-blue-700 hover:bg-blue-50"
            onClick={() => setCoachOpen(true)}
          >
            <Bot className="w-4 h-4 mr-2" /> Ask the Coach
          </Button>
          <Button variant="ghost" className="text-slate-500" onClick={handleFinish}>
            End Session
          </Button>
        </div>
      </div>

      {/* Progress */}
      <div className="mb-8">
        <div className="flex justify-between text-sm font-medium mb-2">
          <span className="text-slate-500">Question {currentIndex + 1} of {sessionData.session.totalQuestions}</span>
          <span className="text-blue-600">{Math.round(progress)}% Completed</span>
        </div>
        <Progress value={progress} className="h-2" />
      </div>

      {/* Question Card */}
      <Card className="shadow-lg border-slate-200 mb-6 overflow-hidden">
        <div className="bg-slate-50 px-6 py-4 border-b border-slate-100 flex justify-between items-center">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            {currentQuestion.topic}
          </span>
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500 bg-white px-2 py-1 rounded shadow-sm border border-slate-100">
            {currentQuestion.difficulty}
          </span>
        </div>
        <CardContent className="p-6 sm:p-8">
          <h2 className="text-xl font-semibold text-slate-900 mb-6 leading-relaxed">
            {currentQuestion.prompt}
          </h2>

          <div className="space-y-3">
            {currentQuestion.options.map((opt) => {
              const isSelected = selectedOptions.includes(opt.id);
              let stateClass = "border-slate-200 hover:border-blue-300 hover:bg-blue-50/50 cursor-pointer";
              let icon = null;

              if (currentResult) {
                const isCorrectOption = currentResult.correctOptionIds.includes(opt.id);
                
                if (isCorrectOption) {
                  stateClass = "border-green-500 bg-green-50";
                  icon = <CheckCircle2 className="w-5 h-5 text-green-600 ml-auto shrink-0" />;
                } else if (isSelected && !isCorrectOption) {
                  stateClass = "border-red-300 bg-red-50 opacity-75";
                  icon = <XCircle className="w-5 h-5 text-red-500 ml-auto shrink-0" />;
                } else {
                  stateClass = "border-slate-100 bg-slate-50 opacity-50 cursor-default";
                }
              } else if (isSelected) {
                stateClass = "border-blue-600 bg-blue-50 ring-1 ring-blue-600";
              }

              return (
                <div 
                  key={opt.id}
                  onClick={() => handleOptionToggle(opt.id)}
                  className={`flex items-center p-4 rounded-xl border-2 transition-all ${stateClass}`}
                >
                  <div className={`w-6 h-6 rounded flex items-center justify-center shrink-0 mr-4 border ${
                    isSelected ? (currentResult ? (currentResult.isCorrect ? 'bg-green-600 border-green-600 text-white' : 'bg-red-600 border-red-600 text-white') : 'bg-blue-600 border-blue-600 text-white') 
                    : 'border-slate-300 bg-white'
                  }`}>
                    {isSelected && !currentResult && <div className="w-2.5 h-2.5 bg-white rounded-sm" />}
                    {isSelected && currentResult && <CheckCircle2 className="w-4 h-4 text-white" />}
                  </div>
                  <span className={`text-base ${currentResult && !currentResult.correctOptionIds.includes(opt.id) && isSelected ? 'line-through text-slate-500' : 'text-slate-800'}`}>
                    {opt.label}
                  </span>
                  {icon}
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Result & Explanation */}
      {currentResult && (
        <Card className={`mb-6 border-0 shadow-md ${currentResult.isCorrect ? 'bg-green-50 text-green-900' : 'bg-red-50 text-red-900'}`}>
          <CardContent className="p-6">
            <div className="flex items-start gap-4">
              <div className="shrink-0 mt-1">
                {currentResult.isCorrect ? (
                  <CheckCircle2 className="w-6 h-6 text-green-600" />
                ) : (
                  <XCircle className="w-6 h-6 text-red-600" />
                )}
              </div>
              <div>
                <h3 className={`font-bold text-lg mb-2 ${currentResult.isCorrect ? 'text-green-800' : 'text-red-800'}`}>
                  {currentResult.isCorrect ? "Correct!" : "Incorrect"}
                </h3>
                {currentResult.explanation && (
                  <div className="prose prose-sm max-w-none text-current opacity-90 leading-relaxed">
                    <p>{currentResult.explanation}</p>
                  </div>
                )}

                {aiExplanations[currentQuestion.id] ? (
                  <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/60 p-4">
                    <div className="flex items-center gap-2 mb-2 text-blue-700">
                      <Sparkles className="w-4 h-4" />
                      <span className="text-xs font-bold uppercase tracking-wider">AI Explanation</span>
                    </div>
                    <div className="prose prose-sm max-w-none text-slate-700 leading-relaxed whitespace-pre-line">
                      <p>{aiExplanations[currentQuestion.id]}</p>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/60 p-4">
                    <div className="flex items-center gap-2 text-blue-700">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span className="text-xs font-bold uppercase tracking-wider">
                        Generating AI explanation...
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Action Bar */}
      <div className="flex justify-end pt-4">
        {!currentResult ? (
          <Button 
            size="lg" 
            className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 font-bold"
            disabled={selectedOptions.length === 0 || submitAnswer.isPending}
            onClick={handleSubmitAnswer}
          >
            {submitAnswer.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            Submit Answer
          </Button>
        ) : (
          <Button 
            size="lg" 
            className="w-full sm:w-auto bg-slate-900 hover:bg-slate-800 text-white font-bold"
            onClick={handleNext}
            disabled={isLoadingNext}
          >
            {isLoadingNext && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            {isLastQuestion ? "View Results" : "Next Question"}
            {!isLoadingNext && <ChevronRight className="w-5 h-5 ml-1" />}
          </Button>
        )}
      </div>

      <CoachPanel
        open={coachOpen}
        onOpenChange={setCoachOpen}
        certificationId={sessionData.session.certificationId}
        certificationTitle={sessionData.session.certificationTitle}
        questionContext={
          currentQuestion
            ? `Topic: ${currentQuestion.topic}\nDifficulty: ${currentQuestion.difficulty}\nQuestion: ${currentQuestion.prompt}\nOptions:\n${currentQuestion.options
                .map((o, i) => `${String.fromCharCode(65 + i)}. ${o.label}`)
                .join("\n")}`
            : undefined
        }
      />
    </div>
  );
}
