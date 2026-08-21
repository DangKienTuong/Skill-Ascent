import { Router, type IRouter } from "express";
import { CreateContentSourceBody } from "@workspace/api-zod";
import {
  db,
  learningSourcesTable,
  contentChunksTable,
  pendingUploadsTable,
} from "@workspace/db";
import { sql, and, eq } from "drizzle-orm";
import { requireAuth, requireManager, getUserId } from "../middlewares/auth";
import { ingestSource } from "../lib/contentIngestion";
import { ObjectStorageService } from "../lib/objectStorage";
import { setObjectAclPolicy } from "../lib/objectAcl";
import { logger } from "../lib/logger";

const objectStorageService = new ObjectStorageService();

const router: IRouter = Router();

function serialize(
  source: typeof learningSourcesTable.$inferSelect,
  chunkCount: number,
) {
  return {
    id: source.id,
    name: source.name,
    provider: source.provider,
    url: source.url,
    objectPath: source.objectPath,
    certificationId: source.certificationId,
    topic: source.topic,
    status: source.status,
    error: source.error,
    chunkCount,
    createdAt: source.createdAt.toISOString(),
  };
}

// Manager-only: everything a manager needs to see the ingestion pipeline's
// progress for every source (including seeded ones, which are already
// "ready"). Distinct from GET /learning-sources (used by the learner Library
// page), which stays unchanged.
router.get("/content-sources", requireAuth, requireManager, async (_req, res) => {
  const sources = await db.select().from(learningSourcesTable);
  const counts = await db
    .select({
      sourceId: contentChunksTable.sourceId,
      count: sql<number>`count(*)::int`,
    })
    .from(contentChunksTable)
    .groupBy(contentChunksTable.sourceId);
  const countMap = new Map(counts.map((c) => [c.sourceId, c.count]));

  res.json(
    sources
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((s) => serialize(s, countMap.get(s.id) ?? 0)),
  );
});

router.post("/content-sources", requireAuth, requireManager, async (req, res) => {
  const parsed = CreateContentSourceBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Missing or invalid required fields" });
    return;
  }
  const body = parsed.data;

  if (body.provider === "link" && !body.url?.trim()) {
    res.status(400).json({ error: "url is required when provider is link" });
    return;
  }
  if (body.provider === "upload" && !body.objectPath?.trim()) {
    res
      .status(400)
      .json({ error: "objectPath is required when provider is upload" });
    return;
  }

  const userId = getUserId(res);

  if (body.provider === "upload") {
    // The object path is just a client-supplied string — without this
    // check a manager could pass any /objects/... path (e.g. one seen in
    // another manager's source listing) and take ownership of it below.
    // Only an object path this exact user minted via
    // POST /storage/uploads/request-url, and hasn't already attached to a
    // source, is accepted. The row is deleted here so it can't be reused.
    const [pending] = await db
      .delete(pendingUploadsTable)
      .where(
        and(
          eq(pendingUploadsTable.objectPath, body.objectPath!),
          eq(pendingUploadsTable.ownerId, userId),
        ),
      )
      .returning();
    if (!pending) {
      res.status(403).json({
        error:
          "This upload was not requested by you, or has already been used",
      });
      return;
    }

    // Set a private, owner-only ACL policy on the uploaded object before
    // it's ever readable back — GET /storage/objects/* enforces this
    // policy on every read.
    try {
      const objectFile = await objectStorageService.getObjectEntityFile(
        body.objectPath!,
      );
      await setObjectAclPolicy(objectFile, {
        owner: userId,
        visibility: "private",
      });
    } catch (err) {
      req.log.error({ err }, "failed to set ACL policy on uploaded object");
      res.status(400).json({ error: "Uploaded file not found" });
      return;
    }
  }

  const [source] = await db
    .insert(learningSourcesTable)
    .values({
      name: body.name,
      provider: body.provider,
      url: body.provider === "link" ? body.url : null,
      objectPath: body.provider === "upload" ? body.objectPath : null,
      certificationId: body.certificationId ?? null,
      topic: body.topic ?? null,
      status: "processing",
      uploadedBy: userId,
    })
    .returning();

  // Fire-and-forget: extraction/chunking/embedding never blocks this
  // request. The manager polls GET /content-sources for status.
  void ingestSource(source.id).catch((err) =>
    logger.error({ err, sourceId: source.id }, "content ingestion job failed"),
  );

  res.status(201).json(serialize(source, 0));
});

export default router;
