import { Router, type IRouter } from "express";
import { db, certificationsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth, requireManager } from "../middlewares/auth";
import {
  refreshCertificationContent,
  getContentRefreshStatus,
} from "../ai-service/contentPollingJob";
import { aiEnabled } from "../ai-service";
import { logger } from "../lib/logger";

const router: IRouter = Router();

// Manager-only, on-request trigger for the Content Agent. Kicks off a
// background refresh and returns immediately; the actual generation never
// happens inline with this request, and never happens on any learner route.
router.post(
  "/certifications/:id/refresh-content",
  requireAuth,
  requireManager,
  async (req, res) => {
    const id = Number(req.params.id);
    if (!aiEnabled()) {
      res.status(503).json({ error: "AI is not configured (missing OPENAI_API_KEY)" });
      return;
    }
    const [cert] = await db
      .select({ id: certificationsTable.id })
      .from(certificationsTable)
      .where(eq(certificationsTable.id, id))
      .limit(1);
    if (!cert) {
      res.status(404).json({ error: "Not found" });
      return;
    }

    void refreshCertificationContent(id).catch((err) =>
      logger.error({ err, id }, "manager-triggered content refresh failed"),
    );

    res.status(202).json(getContentRefreshStatus(id));
  },
);

router.get(
  "/certifications/:id/refresh-content",
  requireAuth,
  requireManager,
  async (req, res) => {
    const id = Number(req.params.id);
    res.json(getContentRefreshStatus(id));
  },
);

export default router;
