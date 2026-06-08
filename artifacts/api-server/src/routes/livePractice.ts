import { Router, type IRouter } from "express";
import {
  db,
  certificationsTable,
  codingChallengesTable,
  codingSubmissionsTable,
  labSimulationsTable,
  labAttemptsTable,
  type CodingChallenge,
  type CodingSubmission,
  type LabSimulation,
  type LabAttempt,
  type CodingTestCase,
  type LabCanvasState,
} from "@workspace/db";
import { and, eq, desc, sql } from "drizzle-orm";
import { requireAuth, getUserId } from "../middlewares/auth";
import { runCode, isSupportedLanguage, SUPPORTED_LANGUAGES } from "../lib/codeRunner";
import { validateLab } from "../lib/labValidator";

const router: IRouter = Router();

// ---------------------------------------------------------------------------
// Lab component palettes per provider (drives the drag-drop sidebar)
// ---------------------------------------------------------------------------

interface LabComponentSpec {
  type: string;
  label: string;
  category: string;
}

const LAB_PALETTES: Record<string, LabComponentSpec[]> = {
  AWS: [
    { type: "VPC", label: "VPC", category: "Networking" },
    { type: "Subnet", label: "Subnet", category: "Networking" },
    { type: "InternetGateway", label: "Internet Gateway", category: "Networking" },
    { type: "RouteTable", label: "Route Table", category: "Networking" },
    { type: "SecurityGroup", label: "Security Group", category: "Networking" },
    { type: "ALB", label: "Load Balancer", category: "Networking" },
    { type: "EC2", label: "EC2 Instance", category: "Compute" },
    { type: "AutoScalingGroup", label: "Auto Scaling Group", category: "Compute" },
    { type: "Lambda", label: "Lambda", category: "Compute" },
    { type: "S3", label: "S3 Bucket", category: "Storage" },
    { type: "RDS", label: "RDS Database", category: "Database" },
    { type: "DynamoDB", label: "DynamoDB", category: "Database" },
  ],
  Azure: [
    { type: "VNet", label: "Virtual Network", category: "Networking" },
    { type: "LoadBalancer", label: "Load Balancer", category: "Networking" },
    { type: "VM", label: "Virtual Machine", category: "Compute" },
    { type: "Functions", label: "Azure Functions", category: "Compute" },
    { type: "BlobStorage", label: "Blob Storage", category: "Storage" },
    { type: "SQLDatabase", label: "Azure SQL", category: "Database" },
  ],
  "Google Cloud": [
    { type: "VPC", label: "VPC Network", category: "Networking" },
    { type: "LoadBalancer", label: "Load Balancer", category: "Networking" },
    { type: "ComputeEngine", label: "Compute Engine", category: "Compute" },
    { type: "CloudRun", label: "Cloud Run", category: "Compute" },
    { type: "CloudStorage", label: "Cloud Storage", category: "Storage" },
    { type: "CloudSQL", label: "Cloud SQL", category: "Database" },
  ],
};

function paletteFor(
  provider: string,
  required: string[],
): LabComponentSpec[] {
  const base = LAB_PALETTES[provider] ?? LAB_PALETTES.AWS;
  const known = new Set(base.map((c) => c.type));
  const extras = required
    .filter((r) => !known.has(r))
    .map((r) => ({ type: r, label: r, category: "Other" }));
  return [...base, ...extras];
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function certMaps() {
  const certs = await db
    .select({
      id: certificationsTable.id,
      code: certificationsTable.code,
      accentColor: certificationsTable.accentColor,
    })
    .from(certificationsTable);
  const codeById = new Map(certs.map((c) => [c.id, c.code]));
  const accentById = new Map(certs.map((c) => [c.id, c.accentColor]));
  return { codeById, accentById };
}

function publicTestCases(challenge: CodingChallenge): CodingTestCase[] {
  return (challenge.testCases ?? []).filter((tc) => !tc.hidden);
}

function serializeSubmission(s: CodingSubmission) {
  return {
    id: s.id,
    challengeId: s.challengeId,
    language: s.language,
    code: s.code,
    status: s.status,
    score: s.score,
    passedCount: s.passedCount,
    totalCount: s.totalCount,
    runtimeMs: s.runtimeMs,
    results: s.results ?? [],
    createdAt: s.createdAt.toISOString(),
  };
}

function serializeAttempt(a: LabAttempt) {
  return {
    id: a.id,
    labId: a.labId,
    status: a.status,
    score: a.score,
    passedCount: a.passedCount,
    totalCount: a.totalCount,
    taskResults: a.taskResults ?? [],
    canvas: a.canvas ?? { nodes: [], edges: [] },
    createdAt: a.createdAt.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Coding challenge routes
// ---------------------------------------------------------------------------

router.get("/coding/challenges", requireAuth, async (req, res) => {
  const userId = getUserId(res);
  const conditions = [];
  if (req.query.certificationId != null) {
    const id = Number(req.query.certificationId);
    if (Number.isInteger(id)) {
      conditions.push(eq(codingChallengesTable.certificationId, id));
    }
  }
  if (typeof req.query.difficulty === "string") {
    conditions.push(
      sql`lower(${codingChallengesTable.difficulty}) = ${req.query.difficulty.toLowerCase()}`,
    );
  }
  if (typeof req.query.language === "string") {
    conditions.push(
      sql`lower(${codingChallengesTable.language}) = ${req.query.language.toLowerCase()}`,
    );
  }

  const challenges = await db
    .select()
    .from(codingChallengesTable)
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(codingChallengesTable.orderIndex);

  // Aggregate the current user's submission stats per challenge.
  const stats = await db
    .select({
      challengeId: codingSubmissionsTable.challengeId,
      bestScore: sql<number>`max(${codingSubmissionsTable.score})::int`,
      attemptCount: sql<number>`count(*)::int`,
      solved: sql<boolean>`bool_or(${codingSubmissionsTable.status} = 'passed')`,
    })
    .from(codingSubmissionsTable)
    .where(eq(codingSubmissionsTable.userId, userId))
    .groupBy(codingSubmissionsTable.challengeId);
  const statById = new Map(stats.map((s) => [s.challengeId, s]));

  const { codeById, accentById } = await certMaps();

  res.json(
    challenges.map((c) => {
      const st = statById.get(c.id);
      return {
        id: c.id,
        slug: c.slug,
        title: c.title,
        language: c.language,
        difficulty: c.difficulty,
        topic: c.topic,
        certificationId: c.certificationId,
        certificationCode: c.certificationId
          ? codeById.get(c.certificationId) ?? null
          : null,
        accentColor: c.certificationId
          ? accentById.get(c.certificationId) ?? null
          : null,
        timeLimitSeconds: c.timeLimitSeconds,
        bestScore: st?.bestScore ?? 0,
        solved: st?.solved ?? false,
        attemptCount: st?.attemptCount ?? 0,
      };
    }),
  );
});

router.get("/coding/challenges/:id", requireAuth, async (req, res) => {
  const userId = getUserId(res);
  const id = Number(req.params.id);
  const [challenge] = await db
    .select()
    .from(codingChallengesTable)
    .where(eq(codingChallengesTable.id, id))
    .limit(1);
  if (!challenge) {
    res.status(404).json({ error: "Challenge not found" });
    return;
  }

  const [stat] = await db
    .select({
      bestScore: sql<number>`max(${codingSubmissionsTable.score})::int`,
      solved: sql<boolean>`bool_or(${codingSubmissionsTable.status} = 'passed')`,
    })
    .from(codingSubmissionsTable)
    .where(
      and(
        eq(codingSubmissionsTable.userId, userId),
        eq(codingSubmissionsTable.challengeId, id),
      ),
    );

  const { codeById, accentById } = await certMaps();

  res.json({
    id: challenge.id,
    slug: challenge.slug,
    title: challenge.title,
    description: challenge.description,
    language: challenge.language,
    difficulty: challenge.difficulty,
    topic: challenge.topic,
    certificationId: challenge.certificationId,
    certificationCode: challenge.certificationId
      ? codeById.get(challenge.certificationId) ?? null
      : null,
    accentColor: challenge.certificationId
      ? accentById.get(challenge.certificationId) ?? null
      : null,
    starterCode: challenge.starterCode,
    examples: challenge.examples ?? [],
    constraints: challenge.constraints ?? [],
    publicTestCases: publicTestCases(challenge),
    hints: challenge.hints ?? [],
    timeLimitSeconds: challenge.timeLimitSeconds,
    totalTestCount: (challenge.testCases ?? []).length,
    bestScore: stat?.bestScore ?? 0,
    solved: stat?.solved ?? false,
  });
});

router.post("/coding/run", requireAuth, async (req, res) => {
  const challengeId = Number(req.body?.challengeId);
  const code = typeof req.body?.code === "string" ? req.body.code : "";
  if (!Number.isInteger(challengeId)) {
    res.status(400).json({ error: "challengeId is required" });
    return;
  }
  const [challenge] = await db
    .select()
    .from(codingChallengesTable)
    .where(eq(codingChallengesTable.id, challengeId))
    .limit(1);
  if (!challenge) {
    res.status(404).json({ error: "Challenge not found" });
    return;
  }

  const language =
    typeof req.body?.language === "string"
      ? req.body.language
      : challenge.language;
  if (!isSupportedLanguage(language)) {
    res.status(400).json({
      error: `Unsupported language: ${language}. Supported: ${SUPPORTED_LANGUAGES.join(", ")}.`,
    });
    return;
  }
  // "Run" only exercises the visible test cases.
  const outcome = await runCode(language, code, publicTestCases(challenge));
  res.json(outcome);
});

router.post("/coding/challenges/:id/submit", requireAuth, async (req, res) => {
  const userId = getUserId(res);
  const id = Number(req.params.id);
  const code = typeof req.body?.code === "string" ? req.body.code : "";
  const [challenge] = await db
    .select()
    .from(codingChallengesTable)
    .where(eq(codingChallengesTable.id, id))
    .limit(1);
  if (!challenge) {
    res.status(404).json({ error: "Challenge not found" });
    return;
  }

  const language =
    typeof req.body?.language === "string"
      ? req.body.language
      : challenge.language;
  if (!isSupportedLanguage(language)) {
    res.status(400).json({
      error: `Unsupported language: ${language}. Supported: ${SUPPORTED_LANGUAGES.join(", ")}.`,
    });
    return;
  }
  // Submission runs the full hidden + visible suite.
  const outcome = await runCode(language, code, challenge.testCases ?? []);

  const [submission] = await db
    .insert(codingSubmissionsTable)
    .values({
      userId,
      challengeId: id,
      language,
      code,
      status: outcome.status,
      score: outcome.score,
      passedCount: outcome.passedCount,
      totalCount: outcome.totalCount,
      runtimeMs: outcome.runtimeMs,
      results: outcome.results,
    })
    .returning();

  res.json(serializeSubmission(submission));
});

router.get(
  "/coding/challenges/:id/submissions",
  requireAuth,
  async (req, res) => {
    const userId = getUserId(res);
    const id = Number(req.params.id);
    const rows = await db
      .select()
      .from(codingSubmissionsTable)
      .where(
        and(
          eq(codingSubmissionsTable.userId, userId),
          eq(codingSubmissionsTable.challengeId, id),
        ),
      )
      .orderBy(desc(codingSubmissionsTable.createdAt));
    res.json(rows.map(serializeSubmission));
  },
);

// ---------------------------------------------------------------------------
// Lab simulation routes
// ---------------------------------------------------------------------------

router.get("/labs", requireAuth, async (req, res) => {
  const userId = getUserId(res);
  const conditions = [];
  if (req.query.certificationId != null) {
    const id = Number(req.query.certificationId);
    if (Number.isInteger(id)) {
      conditions.push(eq(labSimulationsTable.certificationId, id));
    }
  }
  if (typeof req.query.provider === "string") {
    conditions.push(
      sql`lower(${labSimulationsTable.provider}) = ${req.query.provider.toLowerCase()}`,
    );
  }
  if (typeof req.query.difficulty === "string") {
    conditions.push(
      sql`lower(${labSimulationsTable.difficulty}) = ${req.query.difficulty.toLowerCase()}`,
    );
  }

  const labs = await db
    .select()
    .from(labSimulationsTable)
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(labSimulationsTable.orderIndex);

  const stats = await db
    .select({
      labId: labAttemptsTable.labId,
      bestScore: sql<number>`max(${labAttemptsTable.score})::int`,
      attemptCount: sql<number>`count(*)::int`,
      completed: sql<boolean>`bool_or(${labAttemptsTable.status} = 'passed')`,
    })
    .from(labAttemptsTable)
    .where(eq(labAttemptsTable.userId, userId))
    .groupBy(labAttemptsTable.labId);
  const statById = new Map(stats.map((s) => [s.labId, s]));

  const { codeById, accentById } = await certMaps();

  res.json(
    labs.map((l) => {
      const st = statById.get(l.id);
      return {
        id: l.id,
        slug: l.slug,
        title: l.title,
        description: l.description,
        provider: l.provider,
        difficulty: l.difficulty,
        goal: l.goal,
        certificationId: l.certificationId,
        certificationCode: l.certificationId
          ? codeById.get(l.certificationId) ?? null
          : null,
        accentColor: l.certificationId
          ? accentById.get(l.certificationId) ?? null
          : null,
        taskCount: (l.tasks ?? []).length,
        bestScore: st?.bestScore ?? 0,
        completed: st?.completed ?? false,
        attemptCount: st?.attemptCount ?? 0,
      };
    }),
  );
});

router.get("/labs/:id", requireAuth, async (req, res) => {
  const userId = getUserId(res);
  const id = Number(req.params.id);
  const [lab] = await db
    .select()
    .from(labSimulationsTable)
    .where(eq(labSimulationsTable.id, id))
    .limit(1);
  if (!lab) {
    res.status(404).json({ error: "Lab not found" });
    return;
  }

  const [lastAttempt] = await db
    .select()
    .from(labAttemptsTable)
    .where(
      and(
        eq(labAttemptsTable.userId, userId),
        eq(labAttemptsTable.labId, id),
      ),
    )
    .orderBy(desc(labAttemptsTable.createdAt))
    .limit(1);

  const [stat] = await db
    .select({
      bestScore: sql<number>`max(${labAttemptsTable.score})::int`,
      completed: sql<boolean>`bool_or(${labAttemptsTable.status} = 'passed')`,
    })
    .from(labAttemptsTable)
    .where(
      and(
        eq(labAttemptsTable.userId, userId),
        eq(labAttemptsTable.labId, id),
      ),
    );

  const { codeById, accentById } = await certMaps();

  res.json({
    id: lab.id,
    slug: lab.slug,
    title: lab.title,
    description: lab.description,
    provider: lab.provider,
    difficulty: lab.difficulty,
    goal: lab.goal,
    certificationId: lab.certificationId,
    certificationCode: lab.certificationId
      ? codeById.get(lab.certificationId) ?? null
      : null,
    accentColor: lab.certificationId
      ? accentById.get(lab.certificationId) ?? null
      : null,
    requiredComponents: lab.requiredComponents ?? [],
    tasks: lab.tasks ?? [],
    palette: paletteFor(lab.provider, lab.requiredComponents ?? []),
    guideUrl: lab.guideUrl,
    lastCanvas: lastAttempt?.canvas ?? { nodes: [], edges: [] },
    bestScore: stat?.bestScore ?? 0,
    completed: stat?.completed ?? false,
  });
});

router.post("/labs/:id/validate", requireAuth, async (req, res) => {
  const userId = getUserId(res);
  const id = Number(req.params.id);
  const [lab] = await db
    .select()
    .from(labSimulationsTable)
    .where(eq(labSimulationsTable.id, id))
    .limit(1);
  if (!lab) {
    res.status(404).json({ error: "Lab not found" });
    return;
  }

  const rawCanvas = req.body?.canvas ?? {};
  const canvas: LabCanvasState = {
    nodes: Array.isArray(rawCanvas.nodes) ? rawCanvas.nodes : [],
    edges: Array.isArray(rawCanvas.edges) ? rawCanvas.edges : [],
  };

  const outcome = validateLab(canvas, lab as LabSimulation);

  const [attempt] = await db
    .insert(labAttemptsTable)
    .values({
      userId,
      labId: id,
      canvas,
      status: outcome.status,
      score: outcome.score,
      passedCount: outcome.passedCount,
      totalCount: outcome.totalCount,
      taskResults: outcome.taskResults,
    })
    .returning();

  res.json(serializeAttempt(attempt));
});

router.get("/labs/:id/attempts", requireAuth, async (req, res) => {
  const userId = getUserId(res);
  const id = Number(req.params.id);
  const rows = await db
    .select()
    .from(labAttemptsTable)
    .where(
      and(
        eq(labAttemptsTable.userId, userId),
        eq(labAttemptsTable.labId, id),
      ),
    )
    .orderBy(desc(labAttemptsTable.createdAt));
  res.json(rows.map(serializeAttempt));
});

export default router;
