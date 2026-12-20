import pino from "pino";
import { env, isProd } from "../config/env";

/**
 * Structured JSON logger. Request/response bodies are never logged, and any field
 * that could carry resume or contact content is redacted defensively.
 */
export const logger = pino({
  level: env.LOG_LEVEL,
  base: { service: "kr-portfolio-api" },
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "req.headers['x-delete-token']",
      "*.resumeText",
      "*.jobDescription",
      "*.text",
      "*.message",
      "*.email",
      "*.deleteToken",
    ],
    censor: "[redacted]",
  },
  ...(isProd || env.NODE_ENV === "test"
    ? {}
    : { transport: { target: "pino-pretty", options: { colorize: true, translateTime: "SYS:HH:MM:ss" } } }),
});
