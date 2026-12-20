import { createClient, type RedisClientType } from "redis";
import { env } from "../config/env";
import { logger } from "./logger";

let client: RedisClientType | null = null;

/** Shared Redis connection used for distributed rate limiting across instances. */
export async function connectRedis(): Promise<RedisClientType | null> {
  if (!env.REDIS_URL) {
    logger.warn("REDIS_URL not set: rate limits are per-instance (fine for one instance, not for a fleet)");
    return null;
  }
  client = createClient({ url: env.REDIS_URL, socket: { reconnectStrategy: (n) => Math.min(n * 200, 5000) } });
  client.on("error", (err: Error) => logger.error({ err: err.message }, "Redis error"));
  await client.connect();
  logger.info("Redis connected");
  return client;
}

export const getRedis = () => client;
export const isRedisReady = () => (client ? client.isReady : true);

export async function disconnectRedis() {
  if (client?.isOpen) await client.quit();
}
