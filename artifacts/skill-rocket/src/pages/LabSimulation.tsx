import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  MiniMap,
  addEdge,
  useNodesState,
  useEdgesState,
  type Node,
  type Edge,
  type Connection,
  type ReactFlowInstance,
  MarkerType,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  useGetLab,
  getGetLabQueryKey,
  useValidateLab,
  useListLabAttempts,
  getListLabAttemptsQueryKey,
  type LabComponentSpec,
  type LabTask,
  type LabAttempt,
  type LabTaskResult,
  type LabDetail,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Play,
  Trash2,
  Target,
  Network,
  Loader2,
  PartyPopper,
  GripVertical,
  Lightbulb,
  BookOpen,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const CATEGORY_TONE: Record<string, string> = {
  Networking: "border-l-purple-400",
  Compute: "border-l-blue-400",
  Storage: "border-l-green-400",
  Database: "border-l-amber-400",
  Other: "border-l-slate-400",
};

let nodeSeq = 1;
function nextNodeId() {
  return `n${Date.now()}_${nodeSeq++}`;
}

interface LabCanvasProps {
  lab: LabDetail;
  onValidated: (attempt: LabAttempt) => void;
}

function LabCanvas({ lab, onValidated }: LabCanvasProps) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const validateMutation = useValidateLab();

  const wrapperRef = useRef<HTMLDivElement>(null);
  const [rfInstance, setRfInstance] = useState<ReactFlowInstance | null>(null);

  const initialNodes: Node[] = (lab.lastCanvas?.nodes ?? []).map((n) => ({
    id: n.id,
    position: n.position,
    data: { label: n.label ?? n.type, componentType: n.type },
    type: "default",
  }));
  const initialEdges: Edge[] = (lab.lastCanvas?.edges ?? []).map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    markerEnd: { type: MarkerType.ArrowClosed },
  }));

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);
  const [taskResults, setTaskResults] = useState<LabTaskResult[]>([]);
  const [lastAttempt, setLastAttempt] = useState<LabAttempt | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) ?? null;

  const updateSelectedLabel = useCallback(
    (label: string) => {
      if (!selectedNodeId) return;
      setNodes((nds) =>
        nds.map((n) =>
          n.id === selectedNodeId
            ? { ...n, data: { ...n.data, label } }
            : n,
        ),
      );
    },
    [selectedNodeId, setNodes],
  );

  const deleteSelectedNode = useCallback(() => {
    if (!selectedNodeId) return;
    setNodes((nds) => nds.filter((n) => n.id !== selectedNodeId));
    setEdges((eds) =>
      eds.filter(
        (e) => e.source !== selectedNodeId && e.target !== selectedNodeId,
      ),
    );
    setSelectedNodeId(null);
  }, [selectedNodeId, setNodes, setEdges]);

  const onConnect = useCallback(
    (connection: Connection) =>
      setEdges((eds) =>
        addEdge(
          { ...connection, markerEnd: { type: MarkerType.ArrowClosed } },
          eds,
        ),
      ),
    [setEdges],
  );

  const onDragStart = (event: React.DragEvent, spec: LabComponentSpec) => {
    event.dataTransfer.setData("application/reactflow", JSON.stringify(spec));
    event.dataTransfer.effectAllowed = "move";
  };

  const onDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  }, []);

  const onDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();
      const raw = event.dataTransfer.getData("application/reactflow");
      if (!raw || !rfInstance) return;
      const spec: LabComponentSpec = JSON.parse(raw);
      const position = rfInstance.screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });
      const newNode: Node = {
        id: nextNodeId(),
        position,
        data: { label: spec.label, componentType: spec.type },
        type: "default",
      };
      setNodes((nds) => nds.concat(newNode));
    },
    [rfInstance, setNodes],
  );

  const handleValidate = async () => {
    const canvas = {
      nodes: nodes.map((n) => ({
        id: n.id,
        type: (n.data?.componentType as string) ?? "Unknown",
        label: (n.data?.label as string) ?? "",
        position: { x: n.position.x, y: n.position.y },
      })),
      edges: edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
      })),
    };
    try {
      const attempt = await validateMutation.mutateAsync({
        id: lab.id,
        data: { canvas },
      });
      setTaskResults(attempt.taskResults);
      setLastAttempt(attempt);
      onValidated(attempt);
      await queryClient.invalidateQueries({
        queryKey: getListLabAttemptsQueryKey(lab.id),
      });
      await queryClient.invalidateQueries({
        queryKey: getGetLabQueryKey(lab.id),
      });
      if (attempt.status === "passed") {
        toast({
          title: "Architecture validated",
          description: `All ${attempt.totalCount} tasks passed. Excellent design.`,
        });
      } else {
        toast({
          title: "Not quite there",
          description: `${attempt.passedCount}/${attempt.totalCount} tasks passed. Review the checklist.`,
          variant: "destructive",
        });
      }
    } catch (err) {
      toast({
        title: "Validation failed",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleClear = () => {
    setNodes([]);
    setEdges([]);
    setTaskResults([]);
    setLastAttempt(null);
    setSelectedNodeId(null);
  };

  const resultByTaskId = new Map(taskResults.map((r) => [r.taskId, r]));
  const passed = lastAttempt?.status === "passed";

  // Group palette by category for the sidebar.
  const grouped = lab.palette.reduce<Record<string, LabComponentSpec[]>>(
    (acc, spec) => {
      (acc[spec.category] ??= []).push(spec);
      return acc;
    },
    {},
  );

  return (
    <div className="flex flex-col lg:flex-row flex-1 min-h-0">
      {/* Palette sidebar */}
      <div className="lg:w-56 border-r bg-card overflow-y-auto shrink-0">
        <div className="p-4 border-b">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 flex items-center gap-1.5">
            <Network className="w-3.5 h-3.5" /> Components
          </p>
          <p className="text-xs text-slate-400 mt-1">Drag onto the canvas</p>
        </div>
        <div className="p-3 space-y-4">
          {Object.entries(grouped).map(([category, specs]) => (
            <div key={category}>
              <p className="text-[11px] font-semibold text-slate-400 uppercase mb-1.5 px-1">
                {category}
              </p>
              <div className="space-y-1.5">
                {specs.map((spec) => (
                  <div
                    key={spec.type}
                    draggable
                    onDragStart={(e) => onDragStart(e, spec)}
                    className={cn(
                      "flex items-center gap-2 px-2.5 py-2 rounded-md border border-l-4 bg-white dark:bg-slate-800 shadow-sm cursor-grab active:cursor-grabbing hover:shadow transition-shadow text-sm",
                      CATEGORY_TONE[spec.category] ?? CATEGORY_TONE.Other,
                    )}
                  >
                    <GripVertical className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                    <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                      {spec.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Canvas */}
      <div className="flex-1 relative min-h-[400px]" ref={wrapperRef}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onInit={setRfInstance}
          onDrop={onDrop}
          onDragOver={onDragOver}
          onNodeClick={(_, node) => setSelectedNodeId(node.id)}
          onPaneClick={() => setSelectedNodeId(null)}
          fitView
          proOptions={{ hideAttribution: true }}
        >
          <Background gap={16} />
          <Controls />
          <MiniMap pannable zoomable />
        </ReactFlow>

        {/* Canvas toolbar */}
        <div className="absolute top-3 right-3 z-10 flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleClear}
            className="bg-white shadow-sm"
          >
            <Trash2 className="w-4 h-4 mr-1.5" /> Clear
          </Button>
          <Button
            size="sm"
            onClick={handleValidate}
            disabled={validateMutation.isPending}
            className="shadow-sm"
          >
            {validateMutation.isPending ? (
              <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
            ) : (
              <Play className="w-4 h-4 mr-1.5" />
            )}
            Validate
          </Button>
        </div>

        {nodes.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="text-center text-slate-300">
              <Network className="w-12 h-12 mx-auto mb-2" />
              <p className="text-sm">
                Drag components from the left to start building
              </p>
            </div>
          </div>
        )}

        {/* Component property panel — appears when a node is selected */}
        {selectedNode && (
          <div className="absolute bottom-3 left-3 z-10 w-64 rounded-lg border bg-white dark:bg-slate-800 shadow-lg animate-in fade-in slide-in-from-bottom-2">
            <div className="flex items-center justify-between border-b px-3 py-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5" /> Properties
              </p>
              <button
                type="button"
                onClick={() => setSelectedNodeId(null)}
                className="text-slate-400 hover:text-slate-600"
                aria-label="Close properties"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 space-y-3">
              <div>
                <p className="text-[11px] font-semibold text-slate-400 uppercase mb-1">
                  Type
                </p>
                <Badge variant="secondary" className="text-xs">
                  {(selectedNode.data?.componentType as string) ?? "Unknown"}
                </Badge>
              </div>
              <div>
                <label
                  htmlFor="node-label"
                  className="block text-[11px] font-semibold text-slate-400 uppercase mb-1"
                >
                  Label
                </label>
                <Input
                  id="node-label"
                  value={(selectedNode.data?.label as string) ?? ""}
                  onChange={(e) => updateSelectedLabel(e.target.value)}
                  className="h-8 text-sm"
                  placeholder="Component name"
                />
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={deleteSelectedNode}
                className="w-full text-red-600 hover:text-red-700 hover:bg-red-50"
              >
                <Trash2 className="w-4 h-4 mr-1.5" /> Delete component
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Task checklist sidebar */}
      <div className="lg:w-80 border-l bg-card overflow-y-auto shrink-0">
        {passed && (
          <div className="m-4 rounded-lg bg-green-50 border border-green-200 p-4 flex items-center gap-3 animate-in fade-in slide-in-from-top-2">
            <PartyPopper className="w-8 h-8 text-green-600" />
            <div>
              <p className="font-semibold text-green-900">Lab complete</p>
              <p className="text-sm text-green-700">
                Score {lastAttempt?.score}% — well architected.
              </p>
            </div>
          </div>
        )}

        <div className="p-4 border-b">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 flex items-center gap-1.5">
            <Target className="w-3.5 h-3.5" /> Objectives
          </p>
          {lastAttempt && (
            <p className="text-sm text-slate-500 mt-1">
              {lastAttempt.passedCount} of {lastAttempt.totalCount} tasks
              complete
            </p>
          )}
        </div>

        <div className="p-3 space-y-2">
          {lab.tasks.map((task: LabTask) => {
            const result = resultByTaskId.get(task.id);
            const isPassed = result?.passed;
            const evaluated = result != null;
            return (
              <div
                key={task.id}
                className={cn(
                  "rounded-lg border p-3",
                  evaluated
                    ? isPassed
                      ? "border-green-200 bg-green-50/50"
                      : "border-red-200 bg-red-50/50"
                    : "border-slate-200",
                )}
              >
                <div className="flex items-start gap-2">
                  {evaluated ? (
                    isPassed ? (
                      <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                    )
                  ) : (
                    <div className="w-4 h-4 rounded-full border-2 border-slate-300 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {task.title}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {task.description}
                    </p>
                    {result && !isPassed && (
                      <p className="text-xs text-red-600 mt-1.5">
                        {result.feedback}
                      </p>
                    )}
                    {task.hint && !isPassed && (
                      <p className="text-xs text-blue-600 mt-1.5 flex items-start gap-1">
                        <Lightbulb className="w-3 h-3 shrink-0 mt-0.5" />
                        <span>{task.hint}</span>
                      </p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function LabSimulation({
  params,
}: {
  params: { id: string };
}) {
  const id = Number(params.id);
  const { data: lab, isLoading } = useGetLab(id, {
    query: { queryKey: getGetLabQueryKey(id) },
  });
  const { data: attempts } = useListLabAttempts(id, {
    query: { queryKey: getListLabAttemptsQueryKey(id) },
  });
  const [, setLatest] = useState<LabAttempt | null>(null);

  if (isLoading) {
    return (
      <div className="p-8 max-w-7xl mx-auto space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-[600px] rounded-xl" />
      </div>
    );
  }

  if (!lab) {
    return (
      <div className="p-8 max-w-3xl mx-auto text-center">
        <p className="text-slate-500">Lab not found.</p>
        <Link href="/labs">
          <Button variant="outline" className="mt-4">
            <ArrowLeft className="w-4 h-4 mr-2" /> Back to labs
          </Button>
        </Link>
      </div>
    );
  }

  const bestScore = lab.bestScore ?? 0;

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="border-b bg-card px-6 py-3">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/labs">
              <Button variant="ghost" size="icon" className="shrink-0">
                <ArrowLeft className="w-5 h-5" />
              </Button>
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-bold text-lg truncate text-slate-900 dark:text-slate-50">
                  {lab.title}
                </h1>
                {lab.completed && (
                  <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0" />
                )}
              </div>
              <div className="flex items-center gap-2 mt-0.5">
                <Badge variant="secondary" className="text-xs">
                  {lab.provider}
                </Badge>
                <Badge variant="outline" className="capitalize text-xs">
                  {lab.difficulty}
                </Badge>
                {(attempts?.length ?? 0) > 0 && (
                  <span className="text-xs text-slate-400">
                    Best {bestScore}% · {attempts?.length} attempts
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
        <div className="mt-3 rounded-lg bg-blue-50 border border-blue-100 px-4 py-2.5 flex items-start justify-between gap-4">
          <p className="text-sm text-blue-900">
            <span className="font-semibold">Goal: </span>
            {lab.goal}
          </p>
          {lab.guideUrl && (
            <a
              href={lab.guideUrl}
              target="_blank"
              rel="noreferrer"
              className="shrink-0 inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 hover:text-blue-900 hover:underline"
            >
              <BookOpen className="w-4 h-4" /> Guide
            </a>
          )}
        </div>
      </div>

      <ReactFlowProvider>
        <LabCanvas lab={lab} onValidated={setLatest} />
      </ReactFlowProvider>
    </div>
  );
}
