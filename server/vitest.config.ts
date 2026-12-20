import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    testTimeout: 60_000,
    hookTimeout: 120_000,
    env: {
      NODE_ENV: "test",
      LOG_LEVEL: "silent",
      RATE_LIMIT_CONTACT_MAX: "1000",
    },
    fileParallelism: false,
  },
});
