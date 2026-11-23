import path from "node:path";
import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import { clerkMiddleware } from "@clerk/express";
import { publishableKeyFromHost } from "@clerk/shared/keys";
import {
  CLERK_PROXY_PATH,
  clerkProxyMiddleware,
  getClerkProxyHost,
} from "./middlewares/clerkProxyMiddleware";
import router from "./routes";
import { logger } from "./lib/logger";

const app: Express = express();

// On Replit the platform router serves the built web app and only forwards
// /api here. Other hosts have no such router, so when STATIC_DIR points at the
// Vite build output this server serves it too. Mounted before the Clerk
// middleware so page and asset requests never enter the auth handshake, which
// matches what the API sees on Replit.
const staticDir = process.env.STATIC_DIR;
if (staticDir) {
  const root = path.resolve(staticDir);
  const indexHtml = path.join(root, "index.html");
  app.use(express.static(root, { index: false }));
  app.use((req, res, next) => {
    const isPageRequest = req.method === "GET" || req.method === "HEAD";
    if (!isPageRequest || req.path === "/api" || req.path.startsWith("/api/")) {
      next();
      return;
    }
    // Client-side routes (/dashboard, /sign-in, ...) all resolve to the SPA.
    res.setHeader("Cache-Control", "no-cache");
    res.sendFile(indexHtml);
  });
}

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);

app.use(CLERK_PROXY_PATH, clerkProxyMiddleware());

app.use(cors({ credentials: true, origin: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(
  clerkMiddleware((req) => ({
    publishableKey: publishableKeyFromHost(
      getClerkProxyHost(req) ?? "",
      process.env.CLERK_PUBLISHABLE_KEY,
    ),
  })),
);

app.use("/api", router);

export default app;
