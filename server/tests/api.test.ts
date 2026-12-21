import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import { createApp, mediaCacheControl } from "../src/app";
import { connectMongo, disconnectMongo } from "../src/db/mongo";
import { createRateLimiters } from "../src/middleware/rateLimit";
import { ContactMessageModel } from "../src/models/ContactMessage";

const MESSAGE = { name: "Recruiter", email: "r@example.com", subject: "Opportunity", message: "We would like to talk." };

describe("media cache policy", () => {
  it("serves hashed frame packs as immutable, manifests revalidated, posters for a week", () => {
    expect(mediaCacheControl("/x/cinematic-frames/lg/p03-33d57b2383.bin")).toBe("public, max-age=31536000, immutable");
    expect(mediaCacheControl("/x/cinematic-frames/manifest.json")).toBe("no-cache");
    expect(mediaCacheControl("/x/cinematic-frames/lg/f001.webp")).toBe("public, max-age=604800, stale-while-revalidate=86400");
    // An unhashed .bin is not treated as immutable.
    expect(mediaCacheControl("/x/telephone-animation/frames/lg/p03.bin")).toBe("public, max-age=604800, stale-while-revalidate=86400");
  });
});

describe("API without persistence", () => {
  const app = createApp({ limiters: createRateLimiters() });

  it("reports liveness and readiness", async () => {
    await request(app).get("/api/health/live").expect(200, { status: "ok" });
    const ready = await request(app).get("/api/health/ready").expect(200);
    expect(ready.body.checks).toEqual({ mongo: "not_configured", redis: "not_configured" });
  });

  it("sets security headers and a request id", async () => {
    const res = await request(app).get("/api/health/live");
    expect(res.headers["x-request-id"]).toBeTruthy();
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });

  it("returns 503 with Retry-After for the contact form when storage is off", async () => {
    const res = await request(app).post("/api/v1/contact").send(MESSAGE).expect(503);
    expect(res.body.error.code).toBe("STORAGE_UNAVAILABLE");
    expect(res.headers["retry-after"]).toBe("10");
  });

  it("no longer exposes the removed analyzer endpoints", async () => {
    await request(app).post("/api/v1/analyses").send({}).expect(404);
    await request(app).post("/api/v1/documents/extract").expect(404);
    await request(app).get("/api/health/capabilities").expect(404);
  });

  it("returns JSON 404 for unknown API routes and rejects malformed JSON", async () => {
    const res = await request(app).get("/api/v1/nope").expect(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
    const bad = await request(app).post("/api/v1/contact").set("Content-Type", "application/json").send("{bad").expect(400);
    expect(bad.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects oversized JSON bodies with 413", async () => {
    const res = await request(app)
      .post("/api/v1/contact")
      .send({ ...MESSAGE, message: "x".repeat(300 * 1024) })
      .expect(413);
    expect(res.body.error.code).toBe("PAYLOAD_TOO_LARGE");
  });
});

describe("API with MongoDB persistence", () => {
  let mongo: MongoMemoryServer;
  const app = createApp({ limiters: createRateLimiters() });

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create({ instance: { launchTimeout: 90_000 } });
    await connectMongo(mongo.getUri());
  });
  afterAll(async () => {
    await disconnectMongo();
    await mongo?.stop();
  });

  it("stores contact messages and silently drops honeypot submissions", async () => {
    await request(app).post("/api/v1/contact").send(MESSAGE).expect(202);
    await request(app).post("/api/v1/contact").send({ ...MESSAGE, website: "spam" }).expect(202); // accepted but dropped
    expect(await ContactMessageModel.countDocuments()).toBe(1);
    await request(app).post("/api/v1/contact").send({ ...MESSAGE, email: "nope" }).expect(400);
  });
});
