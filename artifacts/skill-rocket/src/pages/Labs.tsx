import React, { useMemo, useState } from "react";
import { Link, useSearch } from "wouter";
import {
  useListLabs,
  getListLabsQueryKey,
  type LabSummary,
  type ListLabsParams,
} from "@workspace/api-client-react";
import {
  Network,
  CheckCircle2,
  ArrowRight,
  Trophy,
  Filter,
  Target,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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

const PROVIDER_TONE: Record<string, string> = {
  AWS: "bg-orange-100 text-orange-700 border-orange-200",
  Azure: "bg-blue-100 text-blue-700 border-blue-200",
  "Google Cloud": "bg-red-100 text-red-700 border-red-200",
};

function difficultyTone(d: string) {
  return DIFFICULTY_TONE[d] ?? "bg-slate-100 text-slate-700 border-slate-200";
}

function providerTone(p: string) {
  return PROVIDER_TONE[p] ?? "bg-slate-100 text-slate-700 border-slate-200";
}

export default function Labs() {
  const search = useSearch();
  const certificationId = useMemo(() => {
    const raw = new URLSearchParams(search).get("certificationId");
    const n = raw != null ? Number(raw) : NaN;
    return Number.isInteger(n) ? n : undefined;
  }, [search]);

  const [provider, setProvider] = useState<string>("all");
  const [difficulty, setDifficulty] = useState<string>("all");

  const params = useMemo(() => {
    const p: ListLabsParams = {};
    if (certificationId != null) p.certificationId = certificationId;
    if (provider !== "all") p.provider = provider;
    if (difficulty !== "all") p.difficulty = difficulty;
    return p;
  }, [certificationId, provider, difficulty]);

  const { data: labs, isLoading } = useListLabs(params, {
    query: { queryKey: getListLabsQueryKey(params) },
  });

  const completedCount = (labs ?? []).filter((l) => l.completed).length;
  const total = labs?.length ?? 0;

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <div className="mb-8 flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 mb-2">
            Lab Simulations
          </h1>
          <p className="text-slate-500 max-w-2xl">
            Design cloud architectures on an interactive canvas. Drag components,
            wire connections, and validate your design against real-world
            scenario requirements.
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
                  {completedCount}
                  <span className="text-base font-medium text-slate-400">
                    /{total}
                  </span>
                </p>
                <p className="text-xs text-slate-500 mt-1">Completed</p>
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
        <Select value={provider} onValueChange={setProvider}>
          <SelectTrigger className="w-44">
            <SelectValue placeholder="Provider" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All providers</SelectItem>
            <SelectItem value="AWS">AWS</SelectItem>
            <SelectItem value="Azure">Azure</SelectItem>
            <SelectItem value="Google Cloud">Google Cloud</SelectItem>
          </SelectContent>
        </Select>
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
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} className="h-52 rounded-xl" />
          ))}
        </div>
      ) : total === 0 ? (
        <Card className="bg-slate-50 border-dashed shadow-none">
          <CardContent className="flex flex-col items-center justify-center p-12 text-center">
            <Network className="w-12 h-12 text-slate-300 mb-4" />
            <h3 className="text-lg font-medium text-slate-900 mb-2">
              No labs match
            </h3>
            <p className="text-slate-500 max-w-md">
              Try adjusting your filters to find more lab scenarios.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {(labs ?? []).map((l: LabSummary) => (
            <Link key={l.id} href={`/labs/${l.id}`}>
              <Card className="shadow-sm hover:shadow-md transition-all hover:-translate-y-0.5 cursor-pointer h-full group flex flex-col">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <Badge
                      variant="outline"
                      className={providerTone(l.provider)}
                    >
                      {l.provider}
                    </Badge>
                    <div className="flex items-center gap-2">
                      {l.completed && (
                        <CheckCircle2 className="w-5 h-5 text-green-600" />
                      )}
                      <Badge
                        variant="outline"
                        className={`capitalize ${difficultyTone(l.difficulty)}`}
                      >
                        {l.difficulty}
                      </Badge>
                    </div>
                  </div>
                  <CardTitle className="text-base mt-3 line-clamp-2 group-hover:text-blue-600 transition-colors">
                    {l.title}
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0 flex flex-col flex-1">
                  <p className="text-sm text-slate-500 line-clamp-2 mb-3 flex-1">
                    {l.description}
                  </p>
                  <div className="flex items-center justify-between text-sm border-t pt-3">
                    <span className="flex items-center gap-1.5 text-slate-400">
                      <Target className="w-3.5 h-3.5" />
                      {l.taskCount ?? 0} tasks
                    </span>
                    <span className="flex items-center gap-1 text-blue-600 font-medium opacity-0 group-hover:opacity-100 transition-opacity">
                      Open lab <ArrowRight className="w-4 h-4" />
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
