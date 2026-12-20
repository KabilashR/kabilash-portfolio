import { z } from "zod";

/**
 * Centralised, validated configuration. The process refuses to start with an
 * invalid configuration rather than failing later under load.
 */
const csv = z
  .string()
  .optional()
  .transform((v) =>
    (v ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  );

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  /** Comma-separated list of allowed browser origins. */
  CORS_ORIGINS: csv,
  /** Number of reverse proxies in front of the app (load balancer, CDN) for correct client IPs. */
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),

  MONGODB_URI: z.string().optional(),
  MONGODB_MAX_POOL_SIZE: z.coerce.number().int().positive().default(50),

  /** Optional shared store so rate limits hold across horizontally scaled instances. */
  REDIS_URL: z.string().optional(),

  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
  RATE_LIMIT_GLOBAL_MAX: z.coerce.number().int().positive().default(600),
  RATE_LIMIT_CONTACT_MAX: z.coerce.number().int().positive().default(5),

  /** Serve the built web client from this directory (single-container deployments). */
  STATIC_DIR: z.string().optional(),
});

export type Env = z.infer<typeof EnvSchema>;

function load(): Env {
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
    // eslint-disable-next-line no-console
    console.error(`Invalid environment configuration:\n${issues}`);
    process.exit(1);
  }
  return parsed.data;
}

export const env = load();
export const isProd = env.NODE_ENV === "production";
export const isTest = env.NODE_ENV === "test";
