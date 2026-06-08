import type {
  LabSimulation,
  LabCanvasState,
  LabTaskResult,
  LabTask,
  LabTaskRule,
} from "@workspace/db";

export interface LabValidationOutcome {
  status: "passed" | "failed";
  score: number;
  passedCount: number;
  totalCount: number;
  taskResults: LabTaskResult[];
}

function nodesOfType(canvas: LabCanvasState, type: string) {
  return canvas.nodes.filter(
    (n) => n.type.toLowerCase() === type.toLowerCase(),
  );
}

function hasEdgeBetweenTypes(
  canvas: LabCanvasState,
  fromType: string,
  toType: string,
): boolean {
  const byId = new Map(canvas.nodes.map((n) => [n.id, n]));
  return canvas.edges.some((e) => {
    const src = byId.get(e.source);
    const tgt = byId.get(e.target);
    if (!src || !tgt) return false;
    const a = src.type.toLowerCase();
    const b = tgt.type.toLowerCase();
    const f = fromType.toLowerCase();
    const t = toType.toLowerCase();
    return (a === f && b === t) || (a === t && b === f);
  });
}

function isConnected(canvas: LabCanvasState, type: string): boolean {
  const ids = new Set(nodesOfType(canvas, type).map((n) => n.id));
  if (ids.size === 0) return false;
  return canvas.edges.some((e) => ids.has(e.source) || ids.has(e.target));
}

function evaluateRule(
  canvas: LabCanvasState,
  rule: LabTaskRule,
): { ok: boolean; detail: string } {
  switch (rule.type) {
    case "component_exists": {
      const ok = nodesOfType(canvas, rule.componentType ?? "").length > 0;
      return {
        ok,
        detail: ok
          ? `${rule.componentType} present`
          : `Missing ${rule.componentType}`,
      };
    }
    case "component_count": {
      const count = nodesOfType(canvas, rule.componentType ?? "").length;
      const ok = count >= (rule.count ?? 1);
      return {
        ok,
        detail: ok
          ? `${count} x ${rule.componentType}`
          : `Need at least ${rule.count} ${rule.componentType} (have ${count})`,
      };
    }
    case "edge_exists": {
      const ok = hasEdgeBetweenTypes(
        canvas,
        rule.fromType ?? "",
        rule.toType ?? "",
      );
      return {
        ok,
        detail: ok
          ? `${rule.fromType} connected to ${rule.toType}`
          : `Connect ${rule.fromType} to ${rule.toType}`,
      };
    }
    case "component_connected": {
      const ok = isConnected(canvas, rule.componentType ?? "");
      return {
        ok,
        detail: ok
          ? `${rule.componentType} wired up`
          : `${rule.componentType} has no connections`,
      };
    }
    default:
      return { ok: false, detail: "Unknown rule" };
  }
}

function evaluateTask(
  canvas: LabCanvasState,
  task: LabTask,
): LabTaskResult {
  const details: string[] = [];
  let allOk = true;
  for (const rule of task.rules) {
    const { ok, detail } = evaluateRule(canvas, rule);
    if (!ok) allOk = false;
    details.push(detail);
  }
  return {
    taskId: task.id,
    title: task.title,
    passed: allOk,
    feedback: details.join("; "),
  };
}

export function validateLab(
  canvas: LabCanvasState,
  lab: LabSimulation,
): LabValidationOutcome {
  const safeCanvas: LabCanvasState = {
    nodes: Array.isArray(canvas?.nodes) ? canvas.nodes : [],
    edges: Array.isArray(canvas?.edges) ? canvas.edges : [],
  };
  const taskResults = lab.tasks.map((task) =>
    evaluateTask(safeCanvas, task),
  );
  const passedCount = taskResults.filter((t) => t.passed).length;
  const totalCount = taskResults.length || 1;
  const score = Math.round((passedCount / totalCount) * 100);
  return {
    status: passedCount === taskResults.length ? "passed" : "failed",
    score,
    passedCount,
    totalCount,
    taskResults,
  };
}
