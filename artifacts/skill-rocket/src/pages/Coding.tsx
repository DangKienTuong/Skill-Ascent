import React, { useMemo, useState } from "react";
import { Link, useSearch } from "wouter";
import {
  useListCodingChallenges,
  getListCodingChallengesQueryKey,
  type CodingChallengeSummary,
  type ListCodingChallengesParams,
} from "@workspace/api-client-react";
import {
  Code2,
  CheckCircle2,
  Clock,
  ArrowRight,
  Trophy,
  Filter,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const DIFFICULTY_TONE: Record<string, string> = {
  easy: "bg-green-100 text-green-700 border-green-200",
  medium: "bg-amber-100 text-amber-700 border-amber-200",
  hard: "bg-red-100 text-red-700 border-red-200",
};

const LANGUAGE_LABEL: Record<string, string> = {
  python: "Python",
  javascript: "JavaScript",
  bash: "Bash",
};

function difficultyTone(d: string) {
  return DIFFICULTY_TONE[d] ?? "bg-slate-100 text-slate-700 border-slate-200";
}

export default function Coding() {
  const search = useSearch();
  const certificationId = useMemo(() => {
    const raw = new URLSearchParams(search).get("certificationId");
    const n = raw != null ? Number(raw) : NaN;
    return Number.isInteger(n) ? n : undefined;
  }, [search]);

  const [difficulty, setDifficulty] = useState<string>("all");
  const [language, setLanguage] = useState<string>("all");

  const params = useMemo(() => {
    const p: ListCodingChallengesParams = {};
    if (certificationId != null) p.certificationId = certificationId;
    if (difficulty !== "all") p.difficulty = difficulty;
    if (language !== "all") p.language = language;
    return p;
  }, [certificationId, difficulty, language]);

  const { data: challenges, isLoading } = useListCodingChallenges(params, {
    query: { queryKey: getListCodingChallengesQueryKey(params) },
  });

  const solvedCount = (challenges ?? []).filter((c) => c.solved).length;
  const total = challenges?.length ?? 0;

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <div className="mb-8 flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 mb-2">
            Coding Challenges
          </h1>
          <p className="text-slate-500 max-w-2xl">
            Write and run real code against automated test suites. Practice
            cloud automation, serverless functions, and infrastructure scripting
            in a live sandbox.
          </p>
        </div>
        {total > 0 && (
          <Card className="shadow-sm shrink-0">
            <CardContent className="p-4 flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-blue-50 flex items-center justify-center">
                <Trophy className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 leading-none">
                  {solvedCount}
                  <span className="text-base font-medium text-slate-400">
                    /{total}
                  </span>
                </p>
                <p className="text-xs text-slate-500 mt-1">Solved</p>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      <div className="flex items-center gap-3 mb-6 flex-wrap">
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <Filter className="w-4 h-4" />
          Filters
        </div>
        <Select value={difficulty} onValueChange={setDifficulty}>
          <SelectTrigger className="w-40">
            <SelectValue placeholder="Difficulty" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All difficulties</SelectItem>
            <SelectItem value="easy">Easy</SelectItem>
            <SelectItem value="medium">Medium</SelectItem>
            <SelectItem value="hard">Hard</SelectItem>
          </SelectContent>
        </Select>
        <Select value={language} onValueChange={setLanguage}>
          <SelectTrigger className="w-40">
            <SelectValue placeholder="Language" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All languages</SelectItem>
            <SelectItem value="python">Python</SelectItem>
            <SelectItem value="javascript">JavaScript</SelectItem>
            <SelectItem value="bash">Bash</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} className="h-44 rounded-xl" />
          ))}
        </div>
      ) : total === 0 ? (
        <Card className="bg-slate-50 border-dashed shadow-none">
          <CardContent className="flex flex-col items-center justify-center p-12 text-center">
            <Code2 className="w-12 h-12 text-slate-300 mb-4" />
            <h3 className="text-lg font-medium text-slate-900 mb-2">
              No challenges match
            </h3>
            <p className="text-slate-500 max-w-md">
              Try adjusting your filters to find more coding challenges.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {(challenges ?? []).map((c: CodingChallengeSummary) => (
            <Link key={c.id} href={`/coding/${c.id}`}>
              <Card className="shadow-sm hover:shadow-md transition-all hover:-translate-y-0.5 cursor-pointer h-full group">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                        <Code2 className="w-4.5 h-4.5 text-slate-600" />
                      </div>
                      {c.solved && (
                        <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0" />
                      )}
                    </div>
                    <Badge
                      variant="outline"
                      className={`capitalize ${difficultyTone(c.difficulty)}`}
                    >
                      {c.difficulty}
                    </Badge>
                  </div>
                  <CardTitle className="text-base mt-3 line-clamp-2 group-hover:text-blue-600 transition-colors">
                    {c.title}
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="flex items-center gap-2 flex-wrap mb-4">
                    <Badge variant="secondary" className="text-xs">
                      {LANGUAGE_LABEL[c.language] ?? c.language}
                    </Badge>
                    {c.certificationCode && (
                      <Badge
                        variant="outline"
                        className="text-xs"
                        style={{
                          color: c.accentColor ?? undefined,
                          borderColor: c.accentColor
                            ? `${c.accentColor}40`
                            : undefined,
                        }}
                      >
                        {c.certificationCode}
                      </Badge>
                    )}
                    {c.topic && (
                      <span className="text-xs text-slate-400">{c.topic}</span>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-1.5 text-slate-400">
                      {(c.timeLimitSeconds ?? 0) > 0 && (
                        <>
                          <Clock className="w-3.5 h-3.5" />
                          {Math.round((c.timeLimitSeconds ?? 0) / 60)} min
                        </>
                      )}
                    </span>
                    <span className="flex items-center gap-1 text-blue-600 font-medium opacity-0 group-hover:opacity-100 transition-opacity">
                      Solve <ArrowRight className="w-4 h-4" />
                    </span>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
