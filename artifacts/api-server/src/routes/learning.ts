import { Router, type IRouter } from "express";
import {
  db,
  certificationsTable,
  examSessionsTable,
  examAnswersTable,
  questionsTable,
  usersTable,
  learningPlansTable,
  learningPlanItemsTable,
  progressSnapshotsTable,
  learningInsightsTable,
  type Certification,
  type LearningPlan,
  type LearningPlanItem,
  type LearningInsight,
  type ProgressSnapshot,
} from "@workspace/db";
import { and, eq, desc, asc, inArray, sql } from "drizzle-orm";
import { requireAuth, requireManager, getUserId } from "../middlewares/auth";
import {
  computeReadiness,
  getReadiness,
  getTopicAccuracy,
  type ReadinessSessionInput,
  type TopicAccuracy,
} from "../lib/readiness";
import { aiEnabled } from "../ai-service";
import { generateWeeklyInsight } from "../ai-service/coachAgent";
import { logger } from "../lib/logger";
import { createExamSessionRecord } from "../lib/examSessionCreation";

const router: IRouter = Router();

const DAY_MS = 24 * 60 * 60 * 1000;

function daysBetween(target: Date, now: Date): number {
  return Math.ceil((target.getTime() - now.getTime()) / DAY_MS);
}

/** ISO-week key like "2026-W23" for idempotent weekly insight generation. */
export function isoWeekKey(date: Date): string {
  const d = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(
    ((d.getTime() - yearStart.getTime()) / DAY_MS + 1) / 7,
  );
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

// ---------------------------------------------------------------------------
// Serializers
// ---------------------------------------------------------------------------

function serializePlanItem(
  item: LearningPlanItem,
  linkedSessionStatus: string | null = null,
) {
  return {
    id: item.id,
    planId: item.planId,
    type: item.type,
    title: item.title,
    topic: item.topic,
    orderIndex: item.orderIndex,
    dueDate: item.dueDate ? item.dueDate.toISOString() : null,
    status: item.status,
    completedAt: item.completedAt ? item.completedAt.toISOString() : null,
    linkedSessionId: item.linkedSessionId,
    linkedSessionStatus,
  };
}

function serializePlan(plan: LearningPlan, cert: Certification) {
  return {
    id: plan.id,
    certificationId: plan.certificationId,
    certificationTitle: cert.title,
    certificationCode: cert.code,
    provider: cert.provider,
    accentColor: cert.accentColor,
    targetExamDate: plan.targetExamDate
      ? plan.targetExamDate.toISOString()
      : null,
    status: plan.status,
    createdAt: plan.createdAt.toISOString(),
    updatedAt: plan.updatedAt.toISOString(),
  };
}

function serializeInsight(
  insight: LearningInsight,
  certTitle: string | null,
) {
  return {
    id: insight.id,
    certificationId: insight.certificationId,
    certificationTitle: certTitle,
    weekKey: insight.weekKey,
    title: insight.title,
    body: insight.body,
    topic: insight.topic ?? null,
    trend: insight.trend,
    status: insight.status,
    createdAt: insight.createdAt.toISOString(),
  };
}

function serializeSnapshot(snap: ProgressSnapshot) {
  return {
    id: snap.id,
    certificationId: snap.certificationId,
    readinessScore: snap.readinessScore,
    weakTopics: snap.weakTopics ?? [],
    strongTopics: snap.strongTopics ?? [],
    createdAt: snap.createdAt.toISOString(),
  };
}

async function certTitleMap(): Promise<Map<number, string>> {
  const certs = await db
    .select({ id: certificationsTable.id, title: certificationsTable.title })
    .from(certificationsTable);
  return new Map(certs.map((c) => [c.id, c.title]));
}

// ---------------------------------------------------------------------------
// Roadmap item generation (deterministic, from the cert's topic list)
// ---------------------------------------------------------------------------

export function buildRoadmapItems(
  cert: Certification,
  targetExamDate: Date | null,
): {
  type: string;
  title: string;
  topic: string | null;
  orderIndex: number;
  dueDate: Date | null;
}[] {
  const topics = (cert.topics as string[]) ?? [];
  const items: {
    type: string;
    title: string;
    topic: string | null;
    orderIndex: number;
  }[] = [];

  topics.forEach((topic) => {
    items.push({
      type: "topic",
      title: `Study ${topic}`,
      topic,
      orderIndex: items.length,
    });
    items.push({
      type: "practice",
      title: `Practice quiz: ${topic}`,
      topic,
      orderIndex: items.length,
    });
  });

  items.push({
    type: "mock_exam",
    title: `Full mock exam: ${cert.code}`,
    topic: null,
    orderIndex: items.length,
  });

  // Spread due dates evenly between now and the target exam date, if set.
  const now = Date.now();
  const span =
    targetExamDate && targetExamDate.getTime() > now
      ? targetExamDate.getTime() - now
      : null;
  const count = items.length;
  return items.map((it, idx) => ({
    ...it,
    dueDate:
      span != null
        ? new Date(now + Math.round((span * (idx + 1)) / count))
        : null,
  }));
}

async function loadPlanWithCert(userId: string, certificationId: number) {
  const [plan] = await db
    .select()
    .from(learningPlansTable)
    .where(
      and(
        eq(learningPlansTable.userId, userId),
        eq(learningPlansTable.certificationId, certificationId),
      ),
    )
    .limit(1);
  if (!plan) return null;
  const [cert] = await db
    .select()
    .from(certificationsTable)
    .where(eq(certificationsTable.id, certificationId))
    .limit(1);
  if (!cert) return null;
  return { plan, cert };
}

async function buildPlanDetail(
  userId: string,
  plan: LearningPlan,
  cert: Certification,
) {
  const items = await db
    .select()
    .from(learningPlanItemsTable)
    .where(eq(learningPlanItemsTable.planId, plan.id))
    .orderBy(asc(learningPlanItemsTable.orderIndex));

  const linkedIds = items
    .map((i) => i.linkedSessionId)
    .filter((id): id is number => id != null);
  const sessionStatusById = new Map<number, string>();
  if (linkedIds.length > 0) {
    const linkedSessions = await db
      .select({ id: examSessionsTable.id, status: examSessionsTable.status })
      .from(examSessionsTable)
      .where(inArray(examSessionsTable.id, linkedIds));
    for (const s of linkedSessions) sessionStatusById.set(s.id, s.status);
  }

  const readiness = await getReadiness(userId, cert.id);

  const totalItems = items.length;
  const completedItems = items.filter((i) => i.status === "completed").length;
  const progressPercent = totalItems
    ? Math.round((completedItems / totalItems) * 100)
    : 0;

  const now = new Date();
  const daysRemaining = plan.targetExamDate
    ? daysBetween(plan.targetExamDate, now)
    : null;

  // Study-pace warning: not enough days left for the remaining work, assuming
  // roughly one roadmap item completed every two days.
  let studyPaceWarning: string | null = null;
  if (daysRemaining != null) {
    const remainingItems = totalItems - completedItems;
    if (daysRemaining < 0) {
      studyPaceWarning =
        "Your target exam date has passed. Set a new date to refresh your plan.";
    } else if (remainingItems > 0 && daysRemaining < remainingItems * 2) {
      studyPaceWarning = `Tight timeline: ${remainingItems} milestones left in ${daysRemaining} days. Consider increasing your weekly study time.`;
    } else if (readiness.readiness < cert.passingScore && daysRemaining <= 7) {
      studyPaceWarning = `Readiness (${readiness.readiness}) is below the passing score with ${daysRemaining} days left. Focus on your weak topics.`;
    }
  }

  return {
    plan: serializePlan(plan, cert),
    items: items.map((i) =>
      serializePlanItem(
        i,
        i.linkedSessionId != null
          ? sessionStatusById.get(i.linkedSessionId) ?? null
          : null,
      ),
    ),
    readiness: readiness.readiness,
    readinessBreakdown: readiness.breakdown,
    weakTopics: readiness.weakTopics,
    strongTopics: readiness.strongTopics,
    progressPercent,
    totalItems,
    completedItems,
    daysRemaining,
    studyPaceWarning,
  };
}

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

// Learner overview: every plan summarized, plus insights and a next action.
router.get("/learning/overview", requireAuth, async (_req, res) => {
  const userId = getUserId(res);

  const plans = await db
    .select()
    .from(learningPlansTable)
    .where(eq(learningPlansTable.userId, userId))
    .orderBy(desc(learningPlansTable.updatedAt));

  const certs = await db.select().from(certificationsTable);
  const certById = new Map(certs.map((c) => [c.id, c]));

  const now = new Date();
  const summaries: any[] = [];
  for (const plan of plans) {
    const cert = certById.get(plan.certificationId);
    if (!cert) continue;
    const items = await db
      .select({ status: learningPlanItemsTable.status })
      .from(learningPlanItemsTable)
      .where(eq(learningPlanItemsTable.planId, plan.id));
    const readiness = await getReadiness(userId, cert.id, now);
    summaries.push({
      certificationId: cert.id,
      certificationTitle: cert.title,
      certificationCode: cert.code,
      provider: cert.provider,
      accentColor: cert.accentColor,
      readiness: readiness.readiness,
      targetExamDate: plan.targetExamDate
        ? plan.targetExamDate.toISOString()
        : null,
      daysRemaining: plan.targetExamDate
        ? daysBetween(plan.targetExamDate, now)
        : null,
      totalItems: items.length,
      completedItems: items.filter((i) => i.status === "completed").length,
      status: plan.status,
      _weakTopics: readiness.weakTopics,
    });
  }

  // Readiness should reflect real activity even when the learner hasn't
  // created a formal learning plan yet. Pull in any certification they have
  // exam sessions for but no plan on, so practicing/taking exams alone is
  // enough to move the overall number off 0%.
  const planCertIds = new Set(summaries.map((s) => s.certificationId));
  const allSessionCertIds = await db
    .selectDistinct({ certificationId: examSessionsTable.certificationId })
    .from(examSessionsTable)
    .where(eq(examSessionsTable.userId, userId));
  const extraCertIds = allSessionCertIds
    .map((r) => r.certificationId)
    .filter((cid) => certById.has(cid) && !planCertIds.has(cid));

  const extraReadinessValues: number[] = [];
  for (const cid of extraCertIds) {
    const r = await getReadiness(userId, cid, now);
    // A learner who has started sessions but has no scored attempt yet still
    // has nonzero progress; give them a small baseline instead of a flat 0
    // so "overall readiness" isn't stuck at 0% the moment they begin.
    extraReadinessValues.push(r.readiness > 0 ? r.readiness : 10);
  }

  const allReadinessValues = [
    ...summaries.map((s) => s.readiness),
    ...extraReadinessValues,
  ];

  const overallReadiness = allReadinessValues.length
    ? Math.round(
        allReadinessValues.reduce((a, v) => a + v, 0) /
          allReadinessValues.length,
      )
    : 0;

  // Active weekly insights for the learner.
  const insights = await db
    .select()
    .from(learningInsightsTable)
    .where(
      and(
        eq(learningInsightsTable.userId, userId),
        eq(learningInsightsTable.status, "active"),
      ),
    )
    .orderBy(desc(learningInsightsTable.createdAt))
    .limit(5);
  const titles = await certTitleMap();

  // Next recommended action: the lowest-readiness plan with weak topics, else
  // the plan closest to its exam date, else create a goal.
  let nextAction: any = null;
  const sorted = [...summaries].sort((a, b) => a.readiness - b.readiness);
  const focus = sorted[0];
  if (focus) {
    const weak = focus._weakTopics as string[];
    if (weak.length > 0) {
      nextAction = {
        type: "practice",
        title: `Practice ${weak[0]}`,
        description: `Your weakest area on ${focus.certificationCode}. A focused practice set will lift your readiness fastest.`,
        certificationId: focus.certificationId,
        certificationCode: focus.certificationCode,
      };
    } else if (focus.readiness === 0) {
      nextAction = {
        type: "start",
        title: `Take your first ${focus.certificationCode} practice`,
        description:
          "Complete a practice session to establish your baseline readiness.",
        certificationId: focus.certificationId,
        certificationCode: focus.certificationCode,
      };
    } else {
      nextAction = {
        type: "mock_exam",
        title: `Try a ${focus.certificationCode} mock exam`,
        description:
          "You are progressing well. A full timed mock exam will confirm your readiness.",
        certificationId: focus.certificationId,
        certificationCode: focus.certificationCode,
      };
    }
  }

  res.json({
    plans: summaries.map(({ _weakTopics, ...rest }) => rest),
    insights: insights.map((i) =>
      serializeInsight(
        i,
        i.certificationId ? titles.get(i.certificationId) ?? null : null,
      ),
    ),
    nextAction,
    overallReadiness,
  });
});

// Roadmap + readiness detail for one certification.
router.get(
  "/learning/plans/:certificationId",
  requireAuth,
  async (req, res) => {
    const userId = getUserId(res);
    const certificationId = Number(req.params.certificationId);
    const loaded = await loadPlanWithCert(userId, certificationId);
    if (!loaded) {
      res.status(404).json({ error: "No plan for this certification" });
      return;
    }
    res.json(await buildPlanDetail(userId, loaded.plan, loaded.cert));
  },
);

// Create or update a plan, auto-generating roadmap items on first creation.
router.post("/learning/plans", requireAuth, async (req, res) => {
  const userId = getUserId(res);
  const certificationId = Number(req.body?.certificationId);
  if (!Number.isInteger(certificationId)) {
    res.status(400).json({ error: "certificationId is required" });
    return;
  }
  const [cert] = await db
    .select()
    .from(certificationsTable)
    .where(eq(certificationsTable.id, certificationId))
    .limit(1);
  if (!cert) {
    res.status(400).json({ error: "Certification not found" });
    return;
  }

  const targetExamDate =
    req.body?.targetExamDate != null && req.body.targetExamDate !== ""
      ? new Date(req.body.targetExamDate)
      : null;
  if (targetExamDate && Number.isNaN(targetExamDate.getTime())) {
    res.status(400).json({ error: "Invalid targetExamDate" });
    return;
  }

  const [existing] = await db
    .select()
    .from(learningPlansTable)
    .where(
      and(
        eq(learningPlansTable.userId, userId),
        eq(learningPlansTable.certificationId, certificationId),
      ),
    )
    .limit(1);

  let plan: LearningPlan;
  if (existing) {
    [plan] = await db
      .update(learningPlansTable)
      .set({ targetExamDate, status: "active", updatedAt: new Date() })
      .where(eq(learningPlansTable.id, existing.id))
      .returning();
  } else {
    [plan] = await db
      .insert(learningPlansTable)
      .values({ userId, certificationId, targetExamDate })
      .returning();
    const items = buildRoadmapItems(cert, targetExamDate);
    if (items.length > 0) {
      await db
        .insert(learningPlanItemsTable)
        .values(items.map((it) => ({ ...it, planId: plan.id })));
    }
  }

  res.json(await buildPlanDetail(userId, plan, cert));
});

// Update an existing plan's target date or status.
router.patch(
  "/learning/plans/:certificationId",
  requireAuth,
  async (req, res) => {
    const userId = getUserId(res);
    const certificationId = Number(req.params.certificationId);
    const loaded = await loadPlanWithCert(userId, certificationId);
    if (!loaded) {
      res.status(404).json({ error: "No plan for this certification" });
      return;
    }

    const updates: Partial<typeof learningPlansTable.$inferInsert> = {
      updatedAt: new Date(),
    };
    if ("targetExamDate" in (req.body ?? {})) {
      const raw = req.body.targetExamDate;
      if (raw == null || raw === "") {
        updates.targetExamDate = null;
      } else {
        const d = new Date(raw);
        if (Number.isNaN(d.getTime())) {
          res.status(400).json({ error: "Invalid targetExamDate" });
          return;
        }
        updates.targetExamDate = d;
      }
    }
    if (typeof req.body?.status === "string") {
      updates.status = req.body.status;
    }

    const [updated] = await db
      .update(learningPlansTable)
      .set(updates)
      .where(eq(learningPlansTable.id, loaded.plan.id))
      .returning();

    res.json(await buildPlanDetail(userId, updated, loaded.cert));
  },
);

// Toggle a roadmap item's completion state.
router.post(
  "/learning/plan-items/:id/toggle",
  requireAuth,
  async (req, res) => {
    const userId = getUserId(res);
    const id = Number(req.params.id);

    // Verify ownership via the parent plan.
    const [row] = await db
      .select({
        item: learningPlanItemsTable,
        planUserId: learningPlansTable.userId,
      })
      .from(learningPlanItemsTable)
      .innerJoin(
        learningPlansTable,
        eq(learningPlanItemsTable.planId, learningPlansTable.id),
      )
      .where(eq(learningPlanItemsTable.id, id))
      .limit(1);
    if (!row || row.planUserId !== userId) {
      res.status(404).json({ error: "Not found" });
      return;
    }

    const nowCompleted = row.item.status !== "completed";
    const [updated] = await db
      .update(learningPlanItemsTable)
      .set({
        status: nowCompleted ? "completed" : "pending",
        completedAt: nowCompleted ? new Date() : null,
      })
      .where(eq(learningPlanItemsTable.id, id))
      .returning();

    res.json(serializePlanItem(updated));
  },
);

// Launch (or resume) the exam session behind a practice/mock-exam roadmap
// milestone. Study/topic milestones have no launchable session.
router.post(
  "/learning/plan-items/:id/launch",
  requireAuth,
  async (req, res) => {
    const userId = getUserId(res);
    const id = Number(req.params.id);

    const [row] = await db
      .select({
        item: learningPlanItemsTable,
        planUserId: learningPlansTable.userId,
        certificationId: learningPlansTable.certificationId,
      })
      .from(learningPlanItemsTable)
      .innerJoin(
        learningPlansTable,
        eq(learningPlanItemsTable.planId, learningPlansTable.id),
      )
      .where(eq(learningPlanItemsTable.id, id))
      .limit(1);
    if (!row || row.planUserId !== userId) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    if (row.item.type !== "practice" && row.item.type !== "mock_exam") {
      res
        .status(400)
        .json({ error: "This milestone type has no launchable session" });
      return;
    }

    // Resume an in-progress linked session if one already exists.
    if (row.item.linkedSessionId != null) {
      const [existing] = await db
        .select()
        .from(examSessionsTable)
        .where(eq(examSessionsTable.id, row.item.linkedSessionId))
        .limit(1);
      if (existing && existing.status === "in_progress") {
        res.json({ sessionId: existing.id, mode: existing.mode });
        return;
      }
    }

    const [cert] = await db
      .select()
      .from(certificationsTable)
      .where(eq(certificationsTable.id, row.certificationId))
      .limit(1);
    if (!cert) {
      res.status(404).json({ error: "Certification not found" });
      return;
    }

    const mode = row.item.type === "mock_exam" ? "certification" : "practice";
    let questionCount = 10;
    if (mode === "certification") {
      const [{ count }] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(questionsTable)
        .where(eq(questionsTable.certificationId, cert.id));
      questionCount = count || 10;
    }
    const created = await createExamSessionRecord({
      userId,
      certificationId: cert.id,
      mode,
      topic: row.item.topic ?? undefined,
      questionCount,
    });
    if (!created.ok) {
      res.status(created.status).json({ error: created.error });
      return;
    }

    await db
      .update(learningPlanItemsTable)
      .set({ linkedSessionId: created.session.id })
      .where(eq(learningPlanItemsTable.id, id));

    res.json({ sessionId: created.session.id, mode: created.session.mode });
  },
);

// Practice history and analytics for one certification.
router.get(
  "/learning/analytics/:certificationId",
  requireAuth,
  async (req, res) => {
    const userId = getUserId(res);
    const certificationId = Number(req.params.certificationId);

    const sessions = await db
      .select()
      .from(examSessionsTable)
      .where(
        and(
          eq(examSessionsTable.userId, userId),
          eq(examSessionsTable.certificationId, certificationId),
          eq(examSessionsTable.status, "completed"),
        ),
      )
      .orderBy(asc(examSessionsTable.completedAt));

    const scoreOverTime = sessions.map((s) => ({
      date: (s.completedAt ?? s.startedAt).toISOString(),
      scorePercent: s.scorePercent ?? 0,
      mode: s.mode,
    }));

    // Average seconds spent per question, per session, over time.
    const timePerQuestionTrend = sessions
      .filter((s) => s.totalQuestions > 0 && s.timeSpentSeconds != null)
      .map((s) => ({
        date: (s.completedAt ?? s.startedAt).toISOString(),
        secondsPerQuestion: Math.round(
          (s.timeSpentSeconds ?? 0) / s.totalQuestions,
        ),
      }));

    const topics = await getTopicAccuracy(userId, certificationId);
    const topicAccuracy = topics.map((t) => ({
      topic: t.topic,
      total: t.total,
      correct: t.correct,
      accuracy: t.total ? Math.round((t.correct / t.total) * 100) : 0,
    }));

    const comparison = sessions
      .slice()
      .reverse()
      .map((s) => ({
        id: s.id,
        mode: s.mode,
        totalQuestions: s.totalQuestions,
        correctCount: s.correctCount ?? 0,
        scorePercent: s.scorePercent,
        completedAt: s.completedAt ? s.completedAt.toISOString() : null,
      }));

    const trajectory = await db
      .select()
      .from(progressSnapshotsTable)
      .where(
        and(
          eq(progressSnapshotsTable.userId, userId),
          eq(progressSnapshotsTable.certificationId, certificationId),
        ),
      )
      .orderBy(asc(progressSnapshotsTable.createdAt));

    const scores = sessions
      .map((s) => s.scorePercent)
      .filter((n): n is number => n != null);
    const totalQuestionsAnswered = sessions.reduce(
      (a, s) => a + (s.totalQuestions ?? 0),
      0,
    );
    const totalCorrect = sessions.reduce(
      (a, s) => a + (s.correctCount ?? 0),
      0,
    );
    const totals = {
      attempts: sessions.length,
      averageScore: scores.length
        ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
        : 0,
      bestScore: scores.length ? Math.max(...scores) : 0,
      totalQuestionsAnswered,
      totalCorrect,
      totalIncorrect: totalQuestionsAnswered - totalCorrect,
    };

    res.json({
      certificationId,
      scoreOverTime,
      timePerQuestionTrend,
      topicAccuracy,
      sessions: comparison,
      readinessTrajectory: trajectory.map(serializeSnapshot),
      totals,
    });
  },
);

// Readiness trajectory snapshots for one certification.
router.get(
  "/learning/progress/:certificationId",
  requireAuth,
  async (req, res) => {
    const userId = getUserId(res);
    const certificationId = Number(req.params.certificationId);
    const snaps = await db
      .select()
      .from(progressSnapshotsTable)
      .where(
        and(
          eq(progressSnapshotsTable.userId, userId),
          eq(progressSnapshotsTable.certificationId, certificationId),
        ),
      )
      .orderBy(asc(progressSnapshotsTable.createdAt));
    res.json(snaps.map(serializeSnapshot));
  },
);

// Active weekly insights for the current learner.
router.get("/learning/insights", requireAuth, async (_req, res) => {
  const userId = getUserId(res);
  const rows = await db
    .select()
    .from(learningInsightsTable)
    .where(
      and(
        eq(learningInsightsTable.userId, userId),
        eq(learningInsightsTable.status, "active"),
      ),
    )
    .orderBy(desc(learningInsightsTable.createdAt));
  const titles = await certTitleMap();
  res.json(
    rows.map((i) =>
      serializeInsight(
        i,
        i.certificationId ? titles.get(i.certificationId) ?? null : null,
      ),
    ),
  );
});

// Team readiness overview with per-certification breakdown (manager view).
router.get(
  "/learning/team",
  requireAuth,
  requireManager,
  async (req, res) => {
    // Optional certification filter narrows the matrix to a single cert.
    let filterCertId: number | null = null;
    if (req.query.certificationId != null) {
      const parsed = Number(req.query.certificationId);
      if (!Number.isInteger(parsed) || parsed <= 0) {
        res.status(400).json({ error: "Invalid certificationId" });
        return;
      }
      filterCertId = parsed;
    }

    const allCerts = await db.select().from(certificationsTable);
    const certs =
      filterCertId != null
        ? allCerts.filter((c) => c.id === filterCertId)
        : allCerts;
    const certById = new Map(certs.map((c) => [c.id, c]));

    const users = await db.select().from(usersTable);
    const sessions = (
      await db
        .select()
        .from(examSessionsTable)
        .where(eq(examSessionsTable.status, "completed"))
    ).filter((s) => filterCertId == null || s.certificationId === filterCertId);

    // Per-topic accuracy for every (user, cert) in one query.
    const topicRows = await db
      .select({
        userId: examSessionsTable.userId,
        certificationId: examSessionsTable.certificationId,
        topic: questionsTable.topic,
        total: sql<number>`count(*)::int`,
        correct: sql<number>`count(*) FILTER (WHERE ${examAnswersTable.isCorrect})::int`,
      })
      .from(examAnswersTable)
      .innerJoin(
        examSessionsTable,
        eq(examAnswersTable.sessionId, examSessionsTable.id),
      )
      .innerJoin(
        questionsTable,
        eq(examAnswersTable.questionId, questionsTable.id),
      )
      .where(eq(examSessionsTable.status, "completed"))
      .groupBy(
        examSessionsTable.userId,
        examSessionsTable.certificationId,
        questionsTable.topic,
      );

    const topicsByUserCert = new Map<string, TopicAccuracy[]>();
    for (const r of topicRows) {
      const key = `${r.userId}:${r.certificationId}`;
      const arr = topicsByUserCert.get(key) ?? [];
      arr.push({
        topic: r.topic,
        total: Number(r.total),
        correct: Number(r.correct),
      });
      topicsByUserCert.set(key, arr);
    }

    const sessionsByUserCert = new Map<string, ReadinessSessionInput[]>();
    for (const s of sessions) {
      const key = `${s.userId}:${s.certificationId}`;
      const arr = sessionsByUserCert.get(key) ?? [];
      arr.push({
        scorePercent: s.scorePercent,
        completedAt: s.completedAt,
        startedAt: s.startedAt,
      });
      sessionsByUserCert.set(key, arr);
    }

    const now = new Date();
    let readyCount = 0;
    let totalTracked = 0;

    const members = users.map((u) => {
      const certKeys = new Set(
        sessions
          .filter((s) => s.userId === u.id)
          .map((s) => s.certificationId),
      );
      const certReadiness = [...certKeys].map((cid) => {
        const key = `${u.id}:${cid}`;
        const result = computeReadiness(
          sessionsByUserCert.get(key) ?? [],
          topicsByUserCert.get(key) ?? [],
          now,
        );
        const cert = certById.get(cid);
        const ready = !!cert && result.readiness >= cert.passingScore;
        totalTracked += 1;
        if (ready) readyCount += 1;
        return {
          certificationId: cid,
          certificationCode: cert?.code ?? "",
          readiness: result.readiness,
          ready,
        };
      });
      const averageReadiness = certReadiness.length
        ? Math.round(
            certReadiness.reduce((a, c) => a + c.readiness, 0) /
              certReadiness.length,
          )
        : 0;
      return {
        id: u.id,
        name: u.name ?? u.email ?? "Learner",
        email: u.email,
        role: u.role,
        avatarColor: u.avatarColor,
        averageReadiness,
        sessionsCompleted: sessions.filter((s) => s.userId === u.id).length,
        certReadiness,
      };
    });

    const withScores = members.filter((m) => m.certReadiness.length > 0);
    const averageReadiness = withScores.length
      ? Math.round(
          withScores.reduce((a, m) => a + m.averageReadiness, 0) /
            withScores.length,
        )
      : 0;

    res.json({
      members,
      certifications: certs.map((c) => ({
        id: c.id,
        slug: c.slug,
        provider: c.provider,
        code: c.code,
        title: c.title,
        description: c.description,
        level: c.level,
        topics: c.topics,
        examDurationMinutes: c.examDurationMinutes,
        passingScore: c.passingScore,
        accentColor: c.accentColor,
        questionCount: 0,
      })),
      averageReadiness,
      readyCount,
      totalTracked,
    });
  },
);

// Daily progress-snapshot job. Records one readiness snapshot per active
// (learner, certification) pair — idempotent within a calendar day so it can
// be triggered repeatedly (cron, scheduler, manual run) without duplicates.
let dailySnapshotRunning = false;

export async function runDailySnapshots(): Promise<{
  pairs: number;
  skipped: boolean;
}> {
  // In-process lock: prevent overlapping runs (manual POST + scheduled tick)
  // from doing redundant work in the same process. DB-level idempotency is
  // guaranteed independently by the unique (user, cert, day) index.
  if (dailySnapshotRunning) {
    return { pairs: 0, skipped: true };
  }
  dailySnapshotRunning = true;
  try {
    // Distinct (user, cert) pairs that have at least one completed session.
    const pairs = await db
      .selectDistinct({
        userId: examSessionsTable.userId,
        certificationId: examSessionsTable.certificationId,
      })
      .from(examSessionsTable)
      .where(eq(examSessionsTable.status, "completed"));

    for (const p of pairs) {
      // recordProgressSnapshot upserts the (user, cert, today) row, so this is
      // idempotent within a calendar day even across concurrent triggers.
      await recordProgressSnapshot(p.userId, p.certificationId);
    }

    return { pairs: pairs.length, skipped: false };
  } finally {
    dailySnapshotRunning = false;
  }
}

router.post(
  "/learning/snapshots/run",
  requireAuth,
  requireManager,
  async (_req, res) => {
    const result = await runDailySnapshots();
    res.json(result);
  },
);

// CSV export of team readiness (manager view). Raw endpoint, not part of the
// generated client; the frontend triggers a download with a direct link.
router.get(
  "/learning/team/export.csv",
  requireAuth,
  requireManager,
  async (_req, res) => {
    const certs = await db.select().from(certificationsTable);
    const certById = new Map(certs.map((c) => [c.id, c]));
    const users = await db.select().from(usersTable);
    const sessions = await db
      .select()
      .from(examSessionsTable)
      .where(eq(examSessionsTable.status, "completed"));

    const lines: string[] = [
      "Learner,Email,Role,Certification,Code,Readiness,Ready,Attempts",
    ];
    const esc = (v: string | number | null) => {
      let s = String(v ?? "");
      // Neutralize spreadsheet formula injection: prefix a single quote when a
      // value begins with a character a spreadsheet would interpret as a formula.
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };

    for (const u of users) {
      const certKeys = new Set(
        sessions.filter((s) => s.userId === u.id).map((s) => s.certificationId),
      );
      for (const cid of certKeys) {
        const cert = certById.get(cid);
        if (!cert) continue;
        const userCertSessions = sessions.filter(
          (s) => s.userId === u.id && s.certificationId === cid,
        );
        const topics = await getTopicAccuracy(u.id, cid);
        const result = computeReadiness(
          userCertSessions.map((s) => ({
            scorePercent: s.scorePercent,
            completedAt: s.completedAt,
            startedAt: s.startedAt,
          })),
          topics,
        );
        lines.push(
          [
            esc(u.name ?? u.email ?? "Learner"),
            esc(u.email),
            esc(u.role),
            esc(cert.title),
            esc(cert.code),
            esc(result.readiness),
            esc(result.readiness >= cert.passingScore ? "yes" : "no"),
            esc(userCertSessions.length),
          ].join(","),
        );
      }
    }

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="team-readiness.csv"',
    );
    res.send(lines.join("\n"));
  },
);

// ---------------------------------------------------------------------------
// Post-submit hooks (called fire-and-forget from the exam submit handler)
// ---------------------------------------------------------------------------

/** Record a readiness snapshot for the learner/cert after a completed session. */
export async function recordProgressSnapshot(
  userId: string,
  certificationId: number,
): Promise<void> {
  try {
    const result = await getReadiness(userId, certificationId);
    const today = new Date().toISOString().slice(0, 10);
    // One snapshot per (user, cert, calendar day). Refresh the existing row so
    // the latest readiness is captured, regardless of how many sessions are
    // completed in a day or whether the daily job and submit hook overlap.
    await db
      .insert(progressSnapshotsTable)
      .values({
        userId,
        certificationId,
        readinessScore: result.readiness,
        weakTopics: result.weakTopics,
        strongTopics: result.strongTopics,
        snapshotDate: today,
      })
      .onConflictDoUpdate({
        target: [
          progressSnapshotsTable.userId,
          progressSnapshotsTable.certificationId,
          progressSnapshotsTable.snapshotDate,
        ],
        set: {
          readinessScore: result.readiness,
          weakTopics: result.weakTopics,
          strongTopics: result.strongTopics,
          createdAt: new Date(),
        },
      });
  } catch (err) {
    logger.error({ err }, "recordProgressSnapshot failed");
  }
}

const insightLocks = new Set<string>();

/** Idempotently generate a weekly AI insight for the learner/cert. */
export async function ensureWeeklyInsight(
  userId: string,
  certificationId: number,
): Promise<void> {
  if (!aiEnabled()) return;
  const weekKey = isoWeekKey(new Date());
  const lockKey = `${userId}:${certificationId}:${weekKey}`;
  // Acquire the in-process lock before any await so concurrent submits in this
  // instance can't both pass the existence check. Cross-instance/race safety is
  // additionally guaranteed by the unique index + onConflictDoNothing below.
  if (insightLocks.has(lockKey)) return;
  insightLocks.add(lockKey);

  try {
    const existing = await db
      .select({ id: learningInsightsTable.id })
      .from(learningInsightsTable)
      .where(
        and(
          eq(learningInsightsTable.userId, userId),
          eq(learningInsightsTable.certificationId, certificationId),
          eq(learningInsightsTable.weekKey, weekKey),
        ),
      )
      .limit(1);
    if (existing.length > 0) return;

    const [cert] = await db
      .select()
      .from(certificationsTable)
      .where(eq(certificationsTable.id, certificationId))
      .limit(1);
    if (!cert) return;

    const current = await getReadiness(userId, certificationId);

    // Compare against the most recent snapshot from a prior week to derive a
    // readiness delta and per-topic movement.
    const weekAgo = new Date(Date.now() - 7 * DAY_MS);
    const [prior] = await db
      .select()
      .from(progressSnapshotsTable)
      .where(
        and(
          eq(progressSnapshotsTable.userId, userId),
          eq(progressSnapshotsTable.certificationId, certificationId),
          sql`${progressSnapshotsTable.createdAt} < ${weekAgo}`,
        ),
      )
      .orderBy(desc(progressSnapshotsTable.createdAt))
      .limit(1);

    const readinessDelta = prior
      ? current.readiness - prior.readinessScore
      : current.readiness;

    const priorWeak = new Set(prior?.weakTopics ?? []);
    const improvedTopics = (prior?.weakTopics ?? [])
      .filter((t) => !current.weakTopics.includes(t))
      .map((topic) => ({ topic, delta: 15 }));
    const declinedTopics = current.weakTopics
      .filter((t) => !priorWeak.has(t))
      .map((topic) => ({ topic, delta: -15 }));

    // Count attempts in the last 7 days.
    const recentSessions = await db
      .select({ id: examSessionsTable.id })
      .from(examSessionsTable)
      .where(
        and(
          eq(examSessionsTable.userId, userId),
          eq(examSessionsTable.certificationId, certificationId),
          eq(examSessionsTable.status, "completed"),
          sql`${examSessionsTable.completedAt} >= ${weekAgo}`,
        ),
      );

    const insight = await generateWeeklyInsight({
      certTitle: cert.title,
      certCode: cert.code,
      readiness: current.readiness,
      readinessDelta,
      weakTopics: current.weakTopics,
      strongTopics: current.strongTopics,
      attemptsThisWeek: recentSessions.length,
      improvedTopics,
      declinedTopics,
    });

    await db
      .insert(learningInsightsTable)
      .values({
        userId,
        certificationId,
        weekKey,
        title: insight.title,
        body: insight.body,
        topic: insight.topic,
        trend: insight.trend,
        status: "active",
      })
      .onConflictDoNothing();
  } catch (err) {
    logger.error({ err }, "ensureWeeklyInsight failed");
  } finally {
    insightLocks.delete(lockKey);
  }
}

export default router;
