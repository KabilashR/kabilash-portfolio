import { defineConfig } from "tsup";

// Bundles the server and the internal @kr/shared workspace package into one ESM
// artifact; third-party dependencies stay external and are installed in the image.
export default defineConfig({
  entry: ["src/server.ts"],
  format: ["esm"],
  platform: "node",
  target: "node20",
  sourcemap: true,
  clean: true,
  noExternal: ["@kr/shared"],
});
