import { Router, type IRouter } from "express";
import healthRouter from "./health";
import meRouter from "./me";
import certificationsRouter from "./certifications";
import questionsRouter from "./questions";
import examSessionsRouter from "./examSessions";
import contentRouter from "./content";
import dashboardRouter from "./dashboard";
import aiRouter from "./ai";
import learningRouter from "./learning";
import livePracticeRouter from "./livePractice";
import contentAgentRouter from "./contentAgent";
import storageRouter from "./storage";
import contentSourcesRouter from "./contentSources";

const router: IRouter = Router();

router.use(healthRouter);
router.use(meRouter);
router.use(certificationsRouter);
router.use(questionsRouter);
router.use(examSessionsRouter);
router.use(contentRouter);
router.use(dashboardRouter);
router.use(aiRouter);
router.use(learningRouter);
router.use(livePracticeRouter);
router.use(contentAgentRouter);
router.use(storageRouter);
router.use(contentSourcesRouter);

export default router;
