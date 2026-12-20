import mongoose from "mongoose";
import { env } from "../config/env";
import { logger } from "../lib/logger";

mongoose.set("strictQuery", true);

/** Persistence is optional: without MONGODB_URI the contact form reports itself unavailable. */
export const isDbConfigured = () => Boolean(env.MONGODB_URI);
export const isDbReady = () => mongoose.connection.readyState === 1;

export async function connectMongo(uri = env.MONGODB_URI): Promise<void> {
  if (!uri) {
    logger.warn("MONGODB_URI not set: contact messages will not be persisted");
    return;
  }
  mongoose.connection.on("disconnected", () => logger.warn("MongoDB disconnected"));
  mongoose.connection.on("reconnected", () => logger.info("MongoDB reconnected"));
  mongoose.connection.on("error", (err) => logger.error({ err: err.message }, "MongoDB error"));

  await mongoose.connect(uri, {
    maxPoolSize: env.MONGODB_MAX_POOL_SIZE,
    minPoolSize: 2,
    serverSelectionTimeoutMS: 10_000,
    socketTimeoutMS: 45_000,
    retryWrites: true,
    // Build indexes at startup; in very large deployments manage them via migrations instead.
    autoIndex: true,
  });
  logger.info("MongoDB connected");
}

export async function disconnectMongo(): Promise<void> {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
}
