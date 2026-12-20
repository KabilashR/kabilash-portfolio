import type { RequestHandler } from "express";
import { rateLimit, type Options } from "express-rate-limit";
import { RedisStore } from "rate-limit-redis";
import { env } from "../config/env";
import { getRedis } from "../lib/redis";

function store(prefix: string): Options["store"] | undefined {
  const redis = getRedis();
  if (!redis) return undefined; // in-memory store
  return new RedisStore({
    prefix: `rl:${prefix}:`,
    sendCommand: (...args: string[]) => redis.sendCommand(args),
  });
}

function limiter(prefix: string, limit: number, message: string): RequestHandler {
  return rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    store: store(prefix),
    // Fail open if the shared store is briefly unavailable rather than blocking all traffic.
    passOnStoreError: true,
    handler: (req, res) => {
      res.status(429).json({ error: { code: "RATE_LIMITED", message, requestId: String(req.id) } });
    },
  });
}

/** Built lazily so the Redis connection (if any) exists before limiters are created. */
export function createRateLimiters() {
  return {
    global: limiter("global", env.RATE_LIMIT_GLOBAL_MAX, "Too many requests, please slow down."),
    contact: limiter("contact", env.RATE_LIMIT_CONTACT_MAX, "Too many messages. Please try again later."),
  };
}
export type RateLimiters = ReturnType<typeof createRateLimiters>;
