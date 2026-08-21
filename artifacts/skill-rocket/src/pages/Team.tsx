import React, { useMemo, useState } from "react";
import {
  useGetLearningTeam,
  getGetLearningTeamQueryKey,
  useListCertifications,
  getListCertificationsQueryKey,
  useRefreshCertificationContent,
  useGetCertificationRefreshStatus,
  getGetCertificationRefreshStatusQueryKey,
} from "@workspace/api-client-react";
import { Users, TrendingUp, Award, Search, Download, Sparkles } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Card,
  CardContent,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Progress } from "@/components/ui/progress";
import {
  Table,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableBody,
} from "@/components/ui/table";

const CSV_EXPORT_URL = `${import.meta.env.BASE_URL}api/learning/team/export.csv`.replace(
  /\/{2,}/g,
  "/",
);

// Manager-only trigger for the Content Agent's on-request refresh. Kicks off
// a background job that tops up thin question buckets and fills in missing
// topic summaries for the chosen certification — never a live, per-learner
// AI call. Polls status while the job is running.
function ContentAgentPanel({
  certifications,
}: {
  certifications: { id: number; code: string; title: string }[];
}) {
  const [certId, setCertId] = useState<string>(
    certifications[0] ? String(certifications[0].id) : "",
  );
  const selectedId = certId ? Number(certId) : undefined;

  const { data: status, refetch } = useGetCertificationRefreshStatus(
    selectedId ?? 0,
    {
      query: {
        queryKey: getGetCertificationRefreshStatusQueryKey(selectedId ?? 0),
        enabled: !!selectedId,
        refetchInterval: (query) =>
          query.state.data?.status === "running" ? 2000 : false,
      },
    },
  );

  const refresh = useRefreshCertificationContent({
    mutation: {
      onSuccess: () => refetch(),
    },
  });

  if (certifications.length === 0) return null;

  const isRunning = status?.status === "running";

  return (
    <Card className="shadow-sm mb-10">
      <CardContent className="p-6">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-violet-100 text-violet-600 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <p className="font-semibold text-slate-900">Content Agent</p>
              <p className="text-sm text-slate-500">
                Tops up the question bank and topic summaries for a
                certification. Runs on a daily schedule automatically, or
                on request here.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Select value={certId} onValueChange={setCertId}>
              <SelectTrigger className="w-48">
                <SelectValue placeholder="Certification" />
              </SelectTrigger>
              <SelectContent>
                {certifications.map((cert) => (
                  <SelectItem key={cert.id} value={String(cert.id)}>
                    {cert.code}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              onClick={() => selectedId && refresh.mutate({ id: selectedId })}
              disabled={!selectedId || isRunning || refresh.isPending}
            >
              {isRunning ? "Refreshing…" : "Refresh content"}
            </Button>
          </div>
        </div>
        {status && status.status !== "idle" && (
          <p className="text-xs text-slate-500 mt-4">
            {status.status === "running" &&
              `Running… ${status.topicsProcessed} topic(s) processed so far.`}
            {status.status === "done" &&
              `Last run: ${status.topicsProcessed} topic(s) processed, ${status.questionsGenerated} question(s) and ${status.summariesGenerated} summary(ies) generated.`}
            {status.status === "error" && `Last run failed: ${status.error}`}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

export default function Team() {
  const [certFilter, setCertFilter] = useState<string>("all");
  const params =
    certFilter === "all" ? undefined : { certificationId: Number(certFilter) };
  const { data: teamData, isLoading } = useGetLearningTeam(params, {
    query: { queryKey: getGetLearningTeamQueryKey(params) },
  });
  const { data: allCerts } = useListCertifications(undefined, {
    query: { queryKey: getListCertificationsQueryKey() },
  });
  const [search, setSearch] = useState("");

  const filteredMembers = useMemo(() => {
    if (!teamData) return [];
    const q = search.trim().toLowerCase();
    if (!q) return teamData.members;
    return teamData.members.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        (m.email ?? "").toLowerCase().includes(q),
    );
  }, [teamData, search]);

  if (isLoading) {
    return (
      <div className="p-8 max-w-7xl mx-auto space-y-6">
        <Skeleton className="h-10 w-64 mb-8" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <Skeleton className="h-32 rounded-xl" />
          <Skeleton className="h-32 rounded-xl" />
          <Skeleton className="h-32 rounded-xl" />
        </div>
        <Skeleton className="h-96 rounded-xl" />
      </div>
    );
  }

  if (!teamData) return null;

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <div className="mb-10 flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 mb-2">
            Team Readiness
          </h1>
          <p className="text-slate-500">
            Monitor your squad's certification readiness and pinpoint where
            coaching is needed.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Select value={certFilter} onValueChange={setCertFilter}>
            <SelectTrigger className="w-56">
              <SelectValue placeholder="All certifications" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All certifications</SelectItem>
              {(allCerts ?? []).map((cert) => (
                <SelectItem key={cert.id} value={String(cert.id)}>
                  {cert.code}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <a href={CSV_EXPORT_URL} download>
            <Button variant="outline">
              <Download className="w-4 h-4 mr-2" /> Export CSV
            </Button>
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
        <Card className="shadow-sm bg-blue-600 text-white border-0">
          <CardContent className="p-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-white/20 flex items-center justify-center">
                <Users className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-medium text-blue-100">Team Size</p>
                <p className="text-3xl font-bold">{teamData.members.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardContent className="p-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center">
                <TrendingUp className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-medium text-slate-500">
                  Avg Readiness
                </p>
                <p className="text-3xl font-bold text-slate-900">
                  {teamData.averageReadiness || 0}%
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardContent className="p-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
                <Award className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-medium text-slate-500">Exam-Ready</p>
                <p className="text-3xl font-bold text-slate-900">
                  {teamData.readyCount}
                  <span className="text-lg text-slate-400">
                    /{teamData.totalTracked}
                  </span>
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <ContentAgentPanel certifications={allCerts ?? []} />

      <Card className="shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
          <h2 className="font-semibold text-slate-900">
            Readiness Matrix
          </h2>
          <div className="relative w-64">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              className="h-9 pl-9 bg-white"
              placeholder="Search members..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50/50 hover:bg-slate-50/50">
                <TableHead className="w-[250px]">Team Member</TableHead>
                <TableHead className="w-[150px]">Avg Readiness</TableHead>
                {teamData.certifications.map((cert) => (
                  <TableHead
                    key={cert.id}
                    className="text-center min-w-[120px]"
                  >
                    <div className="flex flex-col items-center">
                      <span className="text-xs text-blue-600 font-mono bg-blue-50 px-2 rounded">
                        {cert.code}
                      </span>
                    </div>
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredMembers.map((member) => (
                <TableRow key={member.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <Avatar className="w-8 h-8">
                        <AvatarFallback className="bg-indigo-100 text-indigo-700 text-xs">
                          {member.name.charAt(0)}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="font-medium text-slate-900 text-sm">
                          {member.name}
                        </p>
                        <p className="text-xs text-slate-500">{member.email}</p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Progress
                        value={member.averageReadiness}
                        className="h-2 w-16"
                      />
                      <span className="text-sm font-medium">
                        {member.averageReadiness}%
                      </span>
                    </div>
                  </TableCell>
                  {teamData.certifications.map((cert) => {
                    const cr = member.certReadiness.find(
                      (s) => s.certificationId === cert.id,
                    );
                    return (
                      <TableCell key={cert.id} className="text-center">
                        {cr ? (
                          <div
                            className={`inline-flex items-center justify-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                              cr.ready
                                ? "bg-green-100 text-green-800"
                                : cr.readiness >= 50
                                  ? "bg-yellow-100 text-yellow-800"
                                  : "bg-red-100 text-red-800"
                            }`}
                          >
                            {cr.readiness}%
                          </div>
                        ) : (
                          <span className="text-slate-300 text-xs">—</span>
                        )}
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
              {filteredMembers.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={2 + teamData.certifications.length}
                    className="text-center text-slate-500 py-8"
                  >
                    No members match your search.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
}
