import React, { useEffect, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { 
  useGetCertification,
  useCreateExamSession,
  getGetCertificationQueryKey
} from "@workspace/api-client-react";
import { 
  ArrowLeft, 
  Clock, 
  Target, 
  CheckCircle, 
  BookOpen,
  Zap,
  Shield,
  PlayCircle,
  Rocket
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import TopicSummaryCard from "@/components/TopicSummaryCard";

export default function CertificationDetail({ params }: { params: { id: string } }) {
  const certId = parseInt(params.id);
  const [, setLocation] = useLocation();
  const search = useSearch();
  const [isStartingSession, setIsStartingSession] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  
  // Session Configuration State
  const [sessionMode, setSessionMode] = useState<"practice" | "certification">("practice");
  const [questionCount, setQuestionCount] = useState<number>(10);
  const [topic, setTopic] = useState<string>("all");
  const [difficulty, setDifficulty] = useState<string>("all");

  const { data: cert, isLoading } = useGetCertification(certId, {
    query: {
      enabled: !!certId,
      queryKey: getGetCertificationQueryKey(certId)
    }
  });

  const createSession = useCreateExamSession();

  // A "practice this topic" link from Focus Areas / Coach recommendations
  // pre-selects the topic and opens the session dialog automatically.
  useEffect(() => {
    if (!cert) return;
    const params = new URLSearchParams(search);
    const topicParam = params.get("topic");
    if (!topicParam) return;
    const matchesTopic = cert.topicBreakdown.some((tb) => tb.topic === topicParam);
    if (!matchesTopic) return;
    setTopic(topicParam);
    setSessionMode(params.get("mode") === "certification" ? "certification" : "practice");
    setDialogOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cert, search]);

  const openSessionDialog = (mode: "practice" | "certification") => {
    setSessionMode(mode);
    setDialogOpen(true);
  };

  const handleStartSession = async () => {
    setIsStartingSession(true);
    try {
      const session = await createSession.mutateAsync({
        data: {
          certificationId: certId,
          mode: sessionMode,
          questionCount: sessionMode === "certification" ? cert?.questionCount : questionCount,
          topic: topic !== "all" ? topic : undefined,
          difficulty: difficulty !== "all" ? difficulty : undefined,
        }
      });
      
      setDialogOpen(false);
      setLocation(`/${sessionMode === "certification" ? "exam" : "practice"}/${session.session.id}`);
    } catch (error) {
      console.error("Failed to start session:", error);
      setIsStartingSession(false);
    }
  };

  if (isLoading) {
    return (
      <div className="p-8 max-w-5xl mx-auto space-y-6">
        <Skeleton className="h-6 w-24 mb-6" />
        <Skeleton className="h-10 w-3/4 mb-2" />
        <Skeleton className="h-6 w-1/2" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-8">
          <div className="md:col-span-2 space-y-4">
            <Skeleton className="h-40 rounded-xl" />
            <Skeleton className="h-64 rounded-xl" />
          </div>
          <Skeleton className="h-96 rounded-xl" />
        </div>
      </div>
    );
  }

  if (!cert) return <div className="p-8 text-center text-slate-500">Certification not found</div>;

  return (
    <div className="p-8 max-w-6xl mx-auto">
      <Link href="/certifications" className="inline-flex items-center text-sm font-medium text-slate-500 hover:text-slate-900 mb-8 transition-colors">
        <ArrowLeft className="w-4 h-4 mr-1" /> Back to Catalog
      </Link>

      <div className="mb-10">
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <Badge variant="secondary" className="bg-blue-100 text-blue-700 hover:bg-blue-100 text-sm px-3 py-1 font-mono">
            {cert.code}
          </Badge>
          <Badge variant="outline" className="text-slate-600 bg-white shadow-sm px-3 py-1">
            {cert.provider}
          </Badge>
          <Badge variant="outline" className="text-slate-600 bg-white shadow-sm px-3 py-1">
            {cert.level}
          </Badge>
        </div>
        <h1 className="text-4xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50 mb-4">
          {cert.title}
        </h1>
        <p className="text-xl text-slate-600 max-w-3xl leading-relaxed">
          {cert.description}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Main Content */}
        <div className="lg:col-span-2 space-y-8">
          
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card className="bg-slate-50 border-0 shadow-none">
              <CardContent className="p-4 text-center">
                <Clock className="w-6 h-6 text-slate-400 mx-auto mb-2" />
                <p className="text-xs text-slate-500 uppercase tracking-wider font-semibold mb-1">Duration</p>
                <p className="text-lg font-bold text-slate-900">{cert.examDurationMinutes}m</p>
              </CardContent>
            </Card>
            <Card className="bg-slate-50 border-0 shadow-none">
              <CardContent className="p-4 text-center">
                <BookOpen className="w-6 h-6 text-slate-400 mx-auto mb-2" />
                <p className="text-xs text-slate-500 uppercase tracking-wider font-semibold mb-1">Questions</p>
                <p className="text-lg font-bold text-slate-900">{cert.questionCount}</p>
              </CardContent>
            </Card>
            <Card className="bg-slate-50 border-0 shadow-none">
              <CardContent className="p-4 text-center">
                <Target className="w-6 h-6 text-slate-400 mx-auto mb-2" />
                <p className="text-xs text-slate-500 uppercase tracking-wider font-semibold mb-1">Pass Score</p>
                <p className="text-lg font-bold text-slate-900">{cert.passingScore}%</p>
              </CardContent>
            </Card>
            <Card className="bg-slate-50 border-0 shadow-none">
              <CardContent className="p-4 text-center">
                <CheckCircle className="w-6 h-6 text-blue-500 mx-auto mb-2" />
                <p className="text-xs text-slate-500 uppercase tracking-wider font-semibold mb-1">Your Best</p>
                <p className="text-lg font-bold text-blue-700">{cert.bestScore ? `${cert.bestScore}%` : '--'}</p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Exam Topics</CardTitle>
              <CardDescription>
                Expand a topic for an overview of what it covers
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {cert.topicBreakdown.map((tb, i) => (
                  <TopicSummaryCard
                    key={i}
                    certTitle={cert.title}
                    topic={tb.topic}
                    count={tb.count}
                  />
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          <Card className="shadow-lg border-blue-100 relative overflow-hidden">
            <div className="absolute top-0 right-0 p-4 opacity-10">
              <Rocket className="w-32 h-32 text-blue-600" />
            </div>
            <CardHeader className="relative z-10 pb-4">
              <CardTitle className="text-xl">Mission Control</CardTitle>
              <CardDescription>Start your preparation</CardDescription>
            </CardHeader>
            <CardContent className="relative z-10 space-y-3">
              <Button
                onClick={() => openSessionDialog("practice")}
                className="w-full h-14 text-base font-bold bg-blue-600 hover:bg-blue-700 shadow-md flex items-center justify-center gap-2"
              >
                <PlayCircle className="w-5 h-5" /> Start Practice Session
              </Button>
              <Button
                onClick={() => openSessionDialog("certification")}
                variant="outline"
                className="w-full h-14 text-base font-bold border-2 border-indigo-200 text-indigo-700 hover:bg-indigo-50 shadow-sm flex items-center justify-center gap-2"
              >
                <Shield className="w-5 h-5" /> Start Mock Exam
              </Button>
              <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogContent className="sm:max-w-[500px]">
                  <DialogHeader>
                    <DialogTitle>Configure Session</DialogTitle>
                    <DialogDescription>
                      Customize your practice mission parameters.
                    </DialogDescription>
                  </DialogHeader>
                  
                  <div className="grid gap-6 py-4">
                    <div className="space-y-4">
                      <Label className="text-base">Mode</Label>
                      <RadioGroup 
                        defaultValue="practice" 
                        value={sessionMode} 
                        onValueChange={(v) => setSessionMode(v as any)}
                        className="grid grid-cols-2 gap-4"
                      >
                        <div>
                          <RadioGroupItem value="practice" id="practice" className="peer sr-only" />
                          <Label
                            htmlFor="practice"
                            className="flex flex-col items-center justify-between rounded-md border-2 border-slate-200 bg-transparent p-4 hover:bg-slate-50 peer-data-[state=checked]:border-blue-600 peer-data-[state=checked]:bg-blue-50 cursor-pointer"
                          >
                            <Zap className="mb-3 h-6 w-6 text-blue-600" />
                            <span className="font-semibold text-slate-900">Practice</span>
                            <span className="text-xs text-slate-500 mt-1 text-center">Instant feedback & explanations</span>
                          </Label>
                        </div>
                        <div>
                          <RadioGroupItem value="certification" id="certification" className="peer sr-only" />
                          <Label
                            htmlFor="certification"
                            className="flex flex-col items-center justify-between rounded-md border-2 border-slate-200 bg-transparent p-4 hover:bg-slate-50 peer-data-[state=checked]:border-indigo-600 peer-data-[state=checked]:bg-indigo-50 cursor-pointer"
                          >
                            <Shield className="mb-3 h-6 w-6 text-indigo-600" />
                            <span className="font-semibold text-slate-900">Mock Exam</span>
                            <span className="text-xs text-slate-500 mt-1 text-center">Timed, graded at the end</span>
                          </Label>
                        </div>
                      </RadioGroup>
                    </div>

                    {sessionMode === "practice" && (
                      <>
                        <div className="space-y-3">
                          <div className="flex justify-between">
                            <Label>Number of Questions</Label>
                            <span className="text-sm font-bold text-blue-600">{questionCount}</span>
                          </div>
                          <Slider 
                            value={[questionCount]} 
                            onValueChange={(v) => setQuestionCount(v[0])} 
                            max={50} min={5} step={5} 
                          />
                        </div>

                        <div className="space-y-3">
                          <Label>Focus Topic</Label>
                          <Select value={topic} onValueChange={setTopic}>
                            <SelectTrigger>
                              <SelectValue placeholder="All Topics" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="all">All Topics (Balanced)</SelectItem>
                              {cert.topicBreakdown.map((tb, i) => (
                                <SelectItem key={i} value={tb.topic}>{tb.topic}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-3">
                          <Label>Difficulty Focus</Label>
                          <Select value={difficulty} onValueChange={setDifficulty}>
                            <SelectTrigger>
                              <SelectValue placeholder="Mixed Difficulty" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="all">Mixed (Adaptive)</SelectItem>
                              <SelectItem value="Easy">Easy</SelectItem>
                              <SelectItem value="Medium">Medium</SelectItem>
                              <SelectItem value="Hard">Hard</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </>
                    )}

                    {sessionMode === "certification" && (
                      <div className="bg-amber-50 p-4 rounded-lg border border-amber-200 mt-2">
                        <h4 className="font-semibold text-amber-800 flex items-center gap-2 mb-2">
                          <Shield className="w-4 h-4" /> Exam Simulation
                        </h4>
                        <p className="text-sm text-amber-700">
                          This will start a full timed mock exam with {cert.questionCount} questions. You will have {cert.examDurationMinutes} minutes. No feedback will be provided until you finish.
                        </p>
                      </div>
                    )}
                  </div>
                  
                  <DialogFooter>
                    <Button 
                      onClick={handleStartSession} 
                      disabled={isStartingSession}
                      className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700"
                    >
                      {isStartingSession ? "Initializing Mission..." : "Launch"}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </CardContent>
            <CardFooter className="bg-slate-50 border-t flex flex-col items-start gap-2 py-4">
              <span className="text-xs font-semibold text-slate-500 uppercase">Your History</span>
              <div className="flex w-full justify-between items-center text-sm">
                <span className="text-slate-600">Total Attempts:</span>
                <span className="font-bold text-slate-900">{cert.attempts}</span>
              </div>
              <div className="flex w-full justify-between items-center text-sm">
                <span className="text-slate-600">Highest Score:</span>
                <span className={`font-bold ${cert.bestScore && cert.bestScore >= cert.passingScore ? 'text-green-600' : 'text-slate-900'}`}>
                  {cert.bestScore ? `${cert.bestScore}%` : 'N/A'}
                </span>
              </div>
            </CardFooter>
          </Card>
          
          {cert.recentSessions && cert.recentSessions.length > 0 && (
            <Card className="shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold uppercase tracking-wider text-slate-500">Recent Activity</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {cert.recentSessions.slice(0, 3).map(session => (
                    <Link key={session.id} href={session.status === 'completed' ? `/results/${session.id}` : `/${session.mode === 'certification' ? 'exam' : 'practice'}/${session.id}`}>
                      <div className="flex justify-between items-center group cursor-pointer">
                        <div>
                          <p className="text-sm font-medium text-slate-900 group-hover:text-blue-600 transition-colors">
                            {session.mode === 'certification' ? 'Mock Exam' : 'Practice'}
                          </p>
                          <p className="text-xs text-slate-500">{new Date(session.startedAt).toLocaleDateString()}</p>
                        </div>
                        {session.status === 'completed' ? (
                          <Badge variant="outline" className={session.passed ? "text-green-600 border-green-200 bg-green-50" : "text-red-600 border-red-200 bg-red-50"}>
                            {session.scorePercent}%
                          </Badge>
                        ) : (
                          <Badge variant="secondary" className="text-blue-600 bg-blue-50">In Progress</Badge>
                        )}
                      </div>
                    </Link>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
