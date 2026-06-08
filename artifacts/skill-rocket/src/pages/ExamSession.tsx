import React, { useState, useEffect, useRef } from "react";
import { useLocation } from "wouter";
import { 
  useGetExamSession, 
  useSubmitAnswer, 
  useSubmitExamSession,
  getGetExamSessionQueryKey
} from "@workspace/api-client-react";
import { 
  Clock,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Flag
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export default function ExamSession({ params }: { params: { sessionId: string } }) {
  const sessionId = parseInt(params.sessionId);
  const [, setLocation] = useLocation();
  
  const startTime = useRef(Date.now());
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number[]>>({});
  const [flagged, setFlagged] = useState<Set<number>>(new Set());
  
  const { data: sessionData, isLoading } = useGetExamSession(sessionId, {
    query: {
      enabled: !!sessionId,
      queryKey: getGetExamSessionQueryKey(sessionId)
    }
  });

  const submitAnswer = useSubmitAnswer();
  const submitExam = useSubmitExamSession();

  const questions = sessionData?.questions || [];
  const currentQuestion = questions[currentIndex];
  const isLastQuestion = currentIndex === (sessionData?.session.totalQuestions || 0) - 1;

  // Timed mock exam: count down from the certification's allotted exam time,
  // anchored to the real session start so a page refresh stays accurate.
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const autoSubmitted = useRef(false);
  useEffect(() => {
    const startedAtMs = sessionData
      ? new Date(sessionData.session.startedAt).getTime()
      : startTime.current;
    const tick = () =>
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000)));
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [sessionData]);

  const durationSeconds = (sessionData?.session.examDurationMinutes ?? 0) * 60;
  const remainingSeconds =
    durationSeconds > 0 ? Math.max(0, durationSeconds - elapsedSeconds) : null;
  const isExpired = remainingSeconds !== null && remainingSeconds <= 0;
  const isLowTime = remainingSeconds !== null && remainingSeconds <= 60;

  const formatTime = (secs: number) => {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    const mm = m.toString().padStart(2, "0");
    const ss = s.toString().padStart(2, "0");
    return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
  };

  const handleOptionToggle = (optionId: number) => {
    if (!currentQuestion || isExpired) return;
    
    setAnswers(prev => {
      const currentSelection = prev[currentQuestion.id] || [];
      let newSelection = [];
      
      if (currentQuestion.type === "multi_select") {
        newSelection = currentSelection.includes(optionId)
          ? currentSelection.filter(id => id !== optionId)
          : [...currentSelection, optionId];
      } else {
        newSelection = [optionId];
      }
      
      // Save to backend quietly
      submitAnswer.mutate({
        id: sessionId,
        data: {
          questionId: currentQuestion.id,
          selectedOptionIds: newSelection
        }
      });
      
      return { ...prev, [currentQuestion.id]: newSelection };
    });
  };

  const toggleFlag = () => {
    if (!currentQuestion) return;
    setFlagged(prev => {
      const newSet = new Set(prev);
      if (newSet.has(currentQuestion.id)) newSet.delete(currentQuestion.id);
      else newSet.add(currentQuestion.id);
      return newSet;
    });
  };

  const handleSubmitExam = async () => {
    const timeSpentSeconds = Math.floor((Date.now() - startTime.current) / 1000);
    try {
      await submitExam.mutateAsync({
        id: sessionId,
        data: { timeSpentSeconds }
      });
      setLocation(`/results/${sessionId}`);
    } catch (error) {
      console.error("Failed to submit exam:", error);
    }
  };

  // Auto-submit the moment the exam timer hits zero.
  useEffect(() => {
    if (isExpired && !autoSubmitted.current && sessionData) {
      autoSubmitted.current = true;
      void handleSubmitExam();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isExpired, sessionData]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-8 bg-slate-50">
        <Loader2 className="w-10 h-10 text-indigo-600 animate-spin mb-4" />
        <p className="text-slate-500 font-medium">Preparing Exam Environment...</p>
      </div>
    );
  }

  if (!sessionData || !currentQuestion) {
    return <div className="p-8 text-center text-slate-500">Session not found</div>;
  }

  const answeredCount = Object.keys(answers).filter(k => answers[parseInt(k)].length > 0).length;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Bar - Fixed */}
      <header className="bg-slate-900 text-slate-50 border-b border-slate-800 sticky top-0 z-50 h-16 flex items-center justify-between px-6 shadow-sm">
        <div className="font-bold tracking-tight truncate max-w-[40%]">
          {sessionData.session.certificationTitle}
        </div>
        <div className="flex items-center gap-6">
          <div
            className={`flex items-center gap-2 font-mono text-lg px-3 py-1 rounded transition-colors ${
              remainingSeconds === null
                ? "text-indigo-300 bg-slate-800"
                : isLowTime
                  ? "text-red-100 bg-red-600 animate-pulse"
                  : "text-indigo-300 bg-slate-800"
            }`}
            title={remainingSeconds === null ? "Elapsed time" : "Time remaining"}
          >
            <Clock className="w-4 h-4" />
            {remainingSeconds === null
              ? formatTime(elapsedSeconds)
              : formatTime(remainingSeconds)}
          </div>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" size="sm" className="font-semibold">
                Finish Exam
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Submit Exam?</AlertDialogTitle>
                <AlertDialogDescription>
                  You have answered {answeredCount} out of {sessionData.session.totalQuestions} questions.
                  Are you sure you want to submit your exam now?
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Continue Exam</AlertDialogCancel>
                <AlertDialogAction onClick={handleSubmitExam} className="bg-indigo-600 hover:bg-indigo-700">
                  Submit Final Answers
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar Navigation */}
        <aside className="w-20 md:w-64 bg-white border-r border-slate-200 overflow-y-auto hidden sm:block">
          <div className="p-4 border-b border-slate-100 text-sm font-semibold text-slate-500 uppercase tracking-wider hidden md:block">
            Questions
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2 p-4">
            {questions.map((q, idx) => {
              const isAnswered = answers[q.id]?.length > 0;
              const isFlagged = flagged.has(q.id);
              const isActive = idx === currentIndex;
              
              return (
                <button
                  key={q.id}
                  onClick={() => setCurrentIndex(idx)}
                  className={`
                    h-10 rounded-md text-sm font-medium flex items-center justify-center relative transition-colors
                    ${isActive ? 'ring-2 ring-indigo-600 bg-indigo-50 text-indigo-700' : 
                      isAnswered ? 'bg-slate-200 text-slate-700 hover:bg-slate-300' : 'bg-slate-50 text-slate-500 border border-slate-200 hover:bg-slate-100'}
                  `}
                >
                  {idx + 1}
                  {isFlagged && <div className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 rounded-full border border-white" />}
                </button>
              );
            })}
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 overflow-y-auto p-4 md:p-8 flex flex-col">
          <div className="max-w-3xl w-full mx-auto flex-1 flex flex-col">
            <div className="flex justify-between items-center mb-6">
              <span className="text-sm font-bold text-slate-500 tracking-wider uppercase">
                Question {currentIndex + 1} of {sessionData.session.totalQuestions}
              </span>
              <Button 
                variant="outline" 
                size="sm"
                onClick={toggleFlag}
                className={flagged.has(currentQuestion.id) ? "border-red-200 bg-red-50 text-red-600" : "text-slate-500"}
              >
                <Flag className="w-4 h-4 mr-2" />
                {flagged.has(currentQuestion.id) ? "Flagged for Review" : "Flag for Review"}
              </Button>
            </div>

            <Card className="shadow-md border-slate-200 mb-8 flex-1">
              <CardContent className="p-6 sm:p-8">
                <h2 className="text-xl font-semibold text-slate-900 mb-8 leading-relaxed">
                  {currentQuestion.prompt}
                </h2>

                <div className="space-y-3">
                  {currentQuestion.options.map((opt) => {
                    const isSelected = (answers[currentQuestion.id] || []).includes(opt.id);

                    return (
                      <div 
                        key={opt.id}
                        onClick={() => handleOptionToggle(opt.id)}
                        className={`flex items-center p-4 rounded-xl border-2 transition-all cursor-pointer ${
                          isSelected 
                            ? "border-indigo-600 bg-indigo-50/50" 
                            : "border-slate-200 hover:border-indigo-300 hover:bg-slate-50"
                        }`}
                      >
                        <div className={`w-6 h-6 rounded flex items-center justify-center shrink-0 mr-4 border ${
                          isSelected ? 'bg-indigo-600 border-indigo-600' : 'border-slate-300 bg-white'
                        }`}>
                          {isSelected && <div className="w-2.5 h-2.5 bg-white rounded-sm" />}
                        </div>
                        <span className="text-base text-slate-800">
                          {opt.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            {/* Bottom Navigation */}
            <div className="flex justify-between items-center bg-white p-4 rounded-xl shadow-sm border border-slate-200 mt-auto">
              <Button 
                variant="outline"
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex(prev => prev - 1)}
              >
                <ChevronLeft className="w-4 h-4 mr-2" />
                Previous
              </Button>

              <div className="text-sm font-medium text-slate-500 hidden sm:block">
                {answeredCount} answered, {sessionData.session.totalQuestions - answeredCount} remaining
              </div>

              {!isLastQuestion ? (
                <Button 
                  className="bg-slate-900 hover:bg-slate-800 text-white"
                  onClick={() => setCurrentIndex(prev => prev + 1)}
                >
                  Next
                  <ChevronRight className="w-4 h-4 ml-2" />
                </Button>
              ) : (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button className="bg-indigo-600 hover:bg-indigo-700 text-white">
                      Review & Submit
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Submit Exam?</AlertDialogTitle>
                      <AlertDialogDescription>
                        You have answered {answeredCount} out of {sessionData.session.totalQuestions} questions.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Go Back</AlertDialogCancel>
                      <AlertDialogAction onClick={handleSubmitExam} className="bg-indigo-600 hover:bg-indigo-700">
                        Submit Final Answers
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
