import { Router } from "express";
import { isDbConfigured, isDbReady } from "../db/mongo";
import { getRedis, isRedisReady } from "../lib/redis";
export function healthRouter() {
  const router = Router();

  /** Liveness: the process is up. Used by orchestrators to restart hung instances. */
  router.get("/live", (_req, res) => {
    res.json({ status: "ok" });
  });

  /** Readiness: dependencies that are configured are reachable. Used to gate traffic. */
  router.get("/ready", (_req, res) => {
    const db = isDbConfigured() ? isDbReady() : true;
    const redis = isRedisReady();
    const ready = db && redis;
    res.status(ready ? 200 : 503).json({
      status: ready ? "ready" : "degraded",
      checks: {
        mongo: isDbConfigured() ? (isDbReady() ? "up" : "down") : "not_configured",
        redis: getRedis() ? (redis ? "up" : "down") : "not_configured",
      },
    });
  });

  return router;
}
