import React, { useState } from "react";
import {
  useListContentSources,
  getListContentSourcesQueryKey,
  useCreateContentSource,
  useListCertifications,
  getListCertificationsQueryKey,
} from "@workspace/api-client-react";
import { useUpload } from "@workspace/object-storage-web";
import {
  UploadCloud,
  Link2,
  FileText,
  Loader2,
  CheckCircle2,
  XCircle,
  Clock,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const UPLOAD_BASE_PATH = `${import.meta.env.BASE_URL}api/storage`.replace(/\/{2,}/g, "/");

function StatusBadge({ status, error }: { status: string; error?: string | null }) {
  if (status === "ready") {
    return (
      <Badge variant="secondary" className="bg-green-100 text-green-800 gap-1">
        <CheckCircle2 className="w-3.5 h-3.5" /> Ready
      </Badge>
    );
  }
  if (status === "failed") {
    return (
      <Badge
        variant="secondary"
        className="bg-red-100 text-red-800 gap-1"
        title={error ?? undefined}
      >
        <XCircle className="w-3.5 h-3.5" /> Failed
      </Badge>
    );
  }
  return (
    <Badge variant="secondary" className="bg-amber-100 text-amber-800 gap-1">
      <Clock className="w-3.5 h-3.5 animate-pulse" /> Processing
    </Badge>
  );
}

export default function ContentSources() {
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [certId, setCertId] = useState<string>("none");
  const [topic, setTopic] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<"upload" | "link">("upload");
  const [formError, setFormError] = useState<string | null>(null);

  const { data: certifications } = useListCertifications(undefined, {
    query: { queryKey: getListCertificationsQueryKey() },
  });

  const { data: sources, isLoading } = useListContentSources({
    query: {
      queryKey: getListContentSourcesQueryKey(),
      refetchInterval: (query) =>
        (query.state.data ?? []).some((s) => s.status === "processing")
          ? 3000
          : false,
    },
  });

  const create = useCreateContentSource();
  const { uploadFile: uploadFileRaw, isUploading } = useUpload({ basePath: UPLOAD_BASE_PATH });
  const uploadFile = async (f: File) => {
    const result = await uploadFileRaw(f);
    if (!result) throw new Error("Upload failed");
    return result;
  };

  const resetForm = () => {
    setName("");
    setUrl("");
    setTopic("");
    setCertId("none");
    setFile(null);
    setFormError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim()) {
      setFormError("Give this source a name.");
      return;
    }

    const certificationId = certId !== "none" ? Number(certId) : undefined;
    const topicValue = topic.trim() || undefined;

    try {
      if (mode === "link") {
        if (!url.trim()) {
          setFormError("Paste a document link.");
          return;
        }
        await create.mutateAsync({
          data: {
            name: name.trim(),
            provider: "link",
            url: url.trim(),
            certificationId,
            topic: topicValue,
          },
        });
      } else {
        if (!file) {
          setFormError("Choose a file to upload.");
          return;
        }
        const uploaded = await uploadFile(file);
        await create.mutateAsync({
          data: {
            name: name.trim(),
            provider: "upload",
            objectPath: uploaded.objectPath,
            certificationId,
            topic: topicValue,
          },
        });
      }
      resetForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to create source");
    }
  };

  const certNameById = new Map(
    (certifications ?? []).map((c) => [c.id, c.code]),
  );

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 mb-2">
          Content Sources
        </h1>
        <p className="text-slate-500">
          Feed the study library with real source material. Uploaded files and
          document links are extracted, chunked, and embedded automatically,
          then picked up the next time the Content Agent refreshes questions
          and topic summaries.
        </p>
      </div>

      <Card className="shadow-sm mb-10">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <UploadCloud className="w-5 h-5 text-blue-600" /> Add a source
          </CardTitle>
          <CardDescription>
            Tag it to a certification and topic so the Content Agent knows
            where to apply it.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-5">
            <Tabs value={mode} onValueChange={(v) => setMode(v as "upload" | "link")}>
              <TabsList>
                <TabsTrigger value="upload" className="gap-1.5">
                  <FileText className="w-4 h-4" /> Upload file
                </TabsTrigger>
                <TabsTrigger value="link" className="gap-1.5">
                  <Link2 className="w-4 h-4" /> Document link
                </TabsTrigger>
              </TabsList>
              <TabsContent value="upload" className="pt-4">
                <Label htmlFor="file" className="mb-1.5 block">
                  PDF or text file
                </Label>
                <Input
                  id="file"
                  type="file"
                  accept=".pdf,.txt,.md,text/plain,application/pdf"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                />
              </TabsContent>
              <TabsContent value="link" className="pt-4">
                <Label htmlFor="url" className="mb-1.5 block">
                  Document URL
                </Label>
                <Input
                  id="url"
                  type="url"
                  placeholder="https://docs.example.com/reference-guide"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                />
              </TabsContent>
            </Tabs>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <Label htmlFor="name" className="mb-1.5 block">
                  Name
                </Label>
                <Input
                  id="name"
                  placeholder="e.g. Networking Fundamentals Guide"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div>
                <Label className="mb-1.5 block">Certification</Label>
                <Select value={certId} onValueChange={setCertId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Optional" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Not tied to one</SelectItem>
                    {(certifications ?? []).map((cert) => (
                      <SelectItem key={cert.id} value={String(cert.id)}>
                        {cert.code}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="topic" className="mb-1.5 block">
                  Topic
                </Label>
                <Input
                  id="topic"
                  placeholder="Optional, e.g. Networking"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                />
              </div>
            </div>

            {formError && <p className="text-sm text-red-600">{formError}</p>}

            <Button
              type="submit"
              disabled={isUploading || create.isPending}
            >
              {isUploading || create.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Ingesting…
                </>
              ) : (
                "Add source"
              )}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-100 bg-slate-50">
          <h2 className="font-semibold text-slate-900">All sources</h2>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50/50 hover:bg-slate-50/50">
                <TableHead>Name</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Certification</TableHead>
                <TableHead>Topic</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Chunks</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-slate-500 py-8">
                    Loading…
                  </TableCell>
                </TableRow>
              )}
              {!isLoading && (sources ?? []).length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-slate-500 py-8">
                    No content sources yet.
                  </TableCell>
                </TableRow>
              )}
              {(sources ?? []).map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-medium text-slate-900">{s.name}</TableCell>
                  <TableCell className="capitalize text-slate-500">{s.provider}</TableCell>
                  <TableCell className="text-slate-500">
                    {s.certificationId ? certNameById.get(s.certificationId) ?? "—" : "—"}
                  </TableCell>
                  <TableCell className="text-slate-500">{s.topic ?? "—"}</TableCell>
                  <TableCell>
                    <StatusBadge status={s.status} error={s.error} />
                  </TableCell>
                  <TableCell className="text-right text-slate-500">{s.chunkCount}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
}
