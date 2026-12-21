import { randomUUID } from "node:crypto";
import path from "node:path";
import compression from "compression";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import { env } from "./config/env";
import { logger } from "./lib/logger";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler";
import type { RateLimiters } from "./middleware/rateLimit";
import { contactRouter } from "./routes/contact";
import { healthRouter } from "./routes/health";
export interface AppDeps {
  limiters: RateLimiters;
}

const REQUEST_ID = /^[A-Za-z0-9._-]{8,128}$/;
const HASHED_PACK = /-[0-9a-f]{8,}\.bin$/;

/** Cache policy for files under the media sequence directories. */
export function mediaCacheControl(file: string): string {
  if (file.endsWith(".json")) return "no-cache";
  if (HASHED_PACK.test(file)) return "public, max-age=31536000, immutable";
  return "public, max-age=604800, stale-while-revalidate=86400";
}

export function createApp({ limiters }: AppDeps) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", env.TRUST_PROXY_HOPS);

  app.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        const incoming = req.headers["x-request-id"];
        const id = typeof incoming === "string" && REQUEST_ID.test(incoming) ? incoming : randomUUID();
        res.setHeader("X-Request-Id", id);
        return id;
      },
      autoLogging: { ignore: (req) => req.url?.startsWith("/api/health") ?? false },
      // Log only method, path and status; no headers, query strings or bodies.
      serializers: {
        req: (req) => ({ id: req.id, method: req.method, url: String(req.url).split("?")[0] }),
        res: (res) => ({ statusCode: res.statusCode }),
      },
    }),
  );

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", "data:", "blob:"],
          fontSrc: ["'self'", "data:"],
          connectSrc: ["'self'"],
          frameSrc: ["'self'", "blob:"],
          workerSrc: ["'self'", "blob:"],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginEmbedderPolicy: false,
    }),
  );

  if (env.CORS_ORIGINS.length > 0) {
    app.use(
      "/api",
      cors({
        origin: env.CORS_ORIGINS,
        methods: ["GET", "POST"],
        allowedHeaders: ["Content-Type", "X-Request-Id"],
        exposedHeaders: ["X-Request-Id", "RateLimit", "RateLimit-Policy", "Retry-After"],
        maxAge: 600,
      }),
    );
  }

  app.use(compression());
  app.use(express.json({ limit: "256kb" }));

  app.use("/api/health", healthRouter());
  app.use("/api/v1", limiters.global);
  app.use("/api/v1/contact", contactRouter(limiters));
  app.use("/api", notFoundHandler);

  if (env.STATIC_DIR) {
    const root = path.resolve(env.STATIC_DIR);
    // Hashed build assets are immutable; HTML is always revalidated.
    app.use("/assets", express.static(path.join(root, "assets"), { immutable: true, maxAge: "1y", index: false }));
    // Media sequences: frame packs carry a content hash in their name, so they are immutable (a new build
    // writes new names); the manifest that indexes them is always revalidated so a new set is picked up
    // as a whole. Posters (unhashed) are cached for a week and revalidated in the background.
    for (const dir of ["cinematic-frames", "telephone-animation"]) {
      app.use(
        `/${dir}`,
        express.static(path.join(root, dir), {
          index: false,
          setHeaders(res, file) {
            res.setHeader("Cache-Control", mediaCacheControl(file));
          },
        }),
      );
    }
    app.use(express.static(root, { index: false, maxAge: "1h" }));
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      res.setHeader("Cache-Control", "no-cache");
      res.sendFile(path.join(root, "index.html"));
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
