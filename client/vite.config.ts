import { rm } from "node:fs/promises";
import path from "node:path";
import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { cloudflarePagesHeaders } from "./scripts/cloudflarePages";

// Raw source frames dropped into public/ (kept untouched as originals). Only their optimised copies in
// public/cinematic-frames and public/telephone-animation (see scripts/build-media.mjs) are deployed.
const PUBLIC_SOURCE_DIRS = ["Futuristic_software_developer_wo_18699eac_1080p-jpg-frames", "tele"];

function excludePublicSources(dirs: string[]): Plugin {
  let outDir = "";
  return {
    name: "exclude-public-sources",
    apply: "build",
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    async closeBundle() {
      await Promise.all(dirs.map((d) => rm(path.join(outDir, d), { recursive: true, force: true })));
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
    excludePublicSources(PUBLIC_SOURCE_DIRS),
    // dist/_headers for static CDN hosting (Cloudflare Pages); unused when Express serves the site.
    // Same VITE_API_BASE_URL the client is built with (client/.env* or the build environment).
    cloudflarePagesHeaders(loadEnv(mode, __dirname, "VITE_").VITE_API_BASE_URL),
  ],
  server: {
    port: 5173,
    proxy: { "/api": { target: "http://localhost:4000", changeOrigin: true } },
  },
  preview: {
    port: 4173,
    proxy: { "/api": { target: "http://localhost:4000", changeOrigin: true } },
  },
  build: {
    target: "es2022",
    sourcemap: true,
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        // Long-lived vendor chunks: 3D and PDF code only load on the routes that need them.
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          if (/[\\/](three|@react-three|three-stdlib|maath|camera-controls)[\\/]/.test(id)) return "vendor-three";
          if (/[\\/](gsap|@gsap|framer-motion|motion-dom|motion-utils)[\\/]/.test(id)) return "vendor-motion";
          if (/[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/.test(id)) return "vendor-react";
          return undefined;
        },
      },
    },
  },
}));
