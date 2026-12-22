/**
 * Split deployment: the site on a static CDN (Cloudflare Pages, headers from client/dist/_headers) and
 * the API on its own host. Checks that the CDN gets the same security and cache headers as the server
 * sends today, and that the API accepts the site's cross-origin requests.
 */
import request from "supertest";
import { describe, expect, it } from "vitest";
import { apiOrigin, mediaCacheControl as cdnMediaCacheControl, pagesHeaders } from "../../client/scripts/cloudflarePages";

const SITE = "https://kabilash-portfolio.pages.dev";
process.env.CORS_ORIGINS = SITE; // read when the config module loads, below
const { createApp, mediaCacheControl } = await import("../src/app");
const { createRateLimiters } = await import("../src/middleware/rateLimit");
const app = createApp({ limiters: createRateLimiters() });

/** Header name -> value for one rule of a generated _headers file. */
function rule(file: string, pattern: string): Record<string, string> {
  const blocks = file.split(/\n(?=\/)/);
  const block = blocks.find((b) => b.split("\n")[0] === pattern || b.split("\n")[1] === pattern);
  if (!block) throw new Error(`no rule for ${pattern}`);
  return Object.fromEntries(
    block
      .split("\n")
      .filter((l) => l.startsWith("  "))
      .map((l) => {
        const i = l.indexOf(":");
        return [l.slice(0, i).trim().toLowerCase(), l.slice(i + 1).trim()];
      }),
  );
}

describe("static CDN headers (client/scripts/cloudflarePages.ts)", () => {
  it("uses the server's cache policy for every kind of media file", () => {
    for (const f of [
      "/cinematic-frames/lg/p03-33d57b2383.bin",
      "/cinematic-frames/manifest.json",
      "/cinematic-frames/lg/f001.webp",
      "/telephone-animation/frames/lg/p03.bin",
      "/telephone-animation/frames/sm/p10-0123456789.bin",
    ]) {
      expect(cdnMediaCacheControl(f)).toBe(mediaCacheControl(f));
    }
  });

  it("sends the same security headers as the server", async () => {
    const server = await request(app).get("/api/health/live");
    const cdn = rule(pagesHeaders({ api: null, mediaFiles: [] }), "/*");
    for (const [name, value] of Object.entries(cdn)) {
      expect({ name, value: server.headers[name] }).toEqual({ name, value });
    }
  });

  it("allows the API origin for fetch only when the API is remote", () => {
    const remote = rule(pagesHeaders({ api: "https://api.example.com", mediaFiles: [] }), "/*");
    expect(remote["content-security-policy"]).toContain("connect-src 'self' https://api.example.com;");
    const local = rule(pagesHeaders({ api: null, mediaFiles: [] }), "/*");
    expect(local["content-security-policy"]).toContain("connect-src 'self';");
  });

  it("writes one exact-path cache rule per media file, so rules never overlap", () => {
    const file = pagesHeaders({ api: null, mediaFiles: ["/cinematic-frames/lg/p00-336f49eddb.bin", "/cinematic-frames/manifest.json"] });
    expect(rule(file, "/cinematic-frames/lg/p00-336f49eddb.bin")["cache-control"]).toBe("public, max-age=31536000, immutable");
    expect(rule(file, "/cinematic-frames/manifest.json")["cache-control"]).toBe("no-cache");
    expect(rule(file, "/assets/*")["cache-control"]).toBe("public, max-age=31536000, immutable");
  });

  it("fails the build instead of exceeding Cloudflare's 100-rule limit", () => {
    const many = Array.from({ length: 120 }, (_, i) => `/cinematic-frames/lg/p${i}-0123456789.bin`);
    expect(() => pagesHeaders({ api: null, mediaFiles: many })).toThrow(/at most 100/);
  });

  it("accepts only an http(s) API base URL", () => {
    expect(apiOrigin(undefined)).toBeNull();
    expect(apiOrigin(" ")).toBeNull();
    expect(apiOrigin("https://kabilash-portfolio.onrender.com/")).toBe("https://kabilash-portfolio.onrender.com");
    expect(() => apiOrigin("kabilash-portfolio.onrender.com")).toThrow(/not a valid URL/);
    expect(() => apiOrigin("javascript:alert(1)")).toThrow(/http\(s\)/);
  });
});

describe("cross-origin API access (CORS_ORIGINS)", () => {
  it("lets the site's origin wake the API and send the contact form", async () => {
    await request(app)
      .get("/api/health/live")
      .set("Origin", SITE)
      .expect("Access-Control-Allow-Origin", SITE)
      .expect(200);
    const preflight = await request(app)
      .options("/api/v1/contact")
      .set("Origin", SITE)
      .set("Access-Control-Request-Method", "POST")
      .set("Access-Control-Request-Headers", "content-type")
      .expect(204);
    expect(preflight.headers["access-control-allow-origin"]).toBe(SITE);
    expect(preflight.headers["access-control-allow-methods"]).toContain("POST");
  });

  it("does not grant access to other origins", async () => {
    const res = await request(app).get("/api/health/live").set("Origin", "https://evil.example");
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });
});
