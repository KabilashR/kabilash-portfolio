# Kabilash R — 3D Portfolio

A cinematic 3D personal portfolio for **Kabilash R** (QA Engineer · AI Software Developer · Full Stack Developer). The **AI Resume Analyzer** is a separate, independently hosted project; the portfolio links to it from the Projects section (`RESUME_ANALYZER_URL` in `client/src/data/profile.ts`).

| | |
|---|---|
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS v4, Three.js / React Three Fiber / Drei, GSAP + ScrollTrigger, Framer Motion |
| **Backend** | Node.js, Express 5, TypeScript, Zod, Mongoose (MongoDB), optional Redis |
| **3D** | Site-wide ambient 3D background; hero workstation and WebGL portrait of the real photo in one canvas; About-section developer workspace with scroll storytelling; interactive 3D technology logos (official marks); closing "developer environment" scene above the footer |
| **Documents** | Resume PDF via jsPDF |
| **Quality** | Vitest + Supertest API tests (incl. real MongoDB), Playwright end-to-end tests (desktop + mobile) |

---

## Quick start

```bash
npm install
cp .env.example .env          # optional: add MONGODB_URI
npm run dev                   # API on :4000, web on :5173 (proxied)
```

Open http://localhost:5173.

### Enabling the contact form (optional)

Set `MONGODB_URI` to store contact messages (collection `contactmessages`). Without MongoDB the form says it is unavailable and offers email instead.

---

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | API (tsx watch) + Vite dev server |
| `npm run typecheck` | Type-checks shared, server and client |
| `npm test` | API unit + integration tests (downloads a MongoDB binary on first run) |
| `npm run test:e2e` | Builds the client, starts the production server, runs Playwright (Chromium + Pixel 7) |
| `npm run build` | Bundles the API (`server/dist`) and the client (`client/dist`) |
| `npm start` | Runs the built API |
| `npm run optimize:photo -w client` | Regenerates the web-optimised profile photo sizes |
| `npm run media -w client` | Rebuilds the cinematic frames and telephone animation from the source frames in `client/public` |

---

## Project structure

```
packages/shared/      Zod contracts shared by API and web (contact form, errors)
server/src/
  config/env.ts       Validated, centralised configuration (fails fast on bad config)
  app.ts              Express app: security headers, logging, routing, static hosting
  server.ts           Bootstrap, connection setup, graceful shutdown
  routes/             health, contact
  models/             ContactMessage
  middleware/         rate limiting, error handling
  lib/                logger (redacting), redis, errors
server/tests/         Vitest + Supertest (with an in-memory MongoDB)
client/src/
  data/profile.ts     ★ Single source of truth for all profile content
  components/         layout (navbar, footer, background + closing stages), hero, about, three (scenes + shared/ regions, env, logo models, workstation), skills, resume, ui
  assets/logos/       Official multi-colour logos not covered by simple-icons (Playwright, VS Code)
  sections/           Portfolio sections
  pages/              Home, Resume, 404
  lib/                API client, GPU detection, PDF writer, resume PDF
e2e/                  Playwright specs
deploy/nginx.conf     Load balancer config for the Compose stack
```

## Editing your content

Everything lives in **`client/src/data/profile.ts`**: the website, the printable resume and the downloadable resume PDF all render from it.

Placeholders are marked `TODO` and appear on the site as clearly labelled "to be added" items. They are left out of the resume PDF:
- **GitHub** profile URL
- **Project links and screenshots**: put images in `client/public/projects/` and set `screenshot: "/projects/name.png"`
- **Full Stack Project** card: replace or add entries

**Profile photo:** replace `client/public/profile/kabilash-original.jpg`, then run `npm run optimize:photo -w client`. The script only resizes and re-encodes the image; it never retouches it.

**Cinematic section and telephone animation:** the source frames live in `client/public/Futuristic_software_developer_wo_18699eac_1080p-jpg-frames/` and `client/public/tele/`. They are never modified, and the build leaves them out of `dist` and the Docker image. `npm run media -w client` writes the copies the site actually serves:
- `client/public/cinematic-frames/`: 1280 px and 854 px WebP frames plus `manifest.json`. Identical frames are stored once.
- `client/public/telephone-animation/frames/`: all 160 telephone frames as 960 px and 640 px WebP stills plus `manifest.json`, played at 20 fps on a canvas in the "Let's connect" section.
- `client/public/telephone-animation/telephone-192.webp`: a small animated copy for the footer, plus `poster.webp`, a still image.

Run `npm run media -w client -- telephone` or `-- cinematic` to rebuild only one of them.

**Education:** edit `profile.education` in `client/src/data/profile.ts`. The Education section, the resume page and the PDF all read from it.

---

## API

All endpoints are versioned under `/api/v1`. Errors use one envelope: `{ "error": { "code", "message", "requestId" } }`.

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/v1/contact` | Contact message (honeypot-protected) |
| `GET` | `/api/health/live` · `/ready` | Liveness, readiness |

---

## Architecture for scale

The API is built to scale out horizontally:

- **Stateless instances.** No session state or local files. Any replica can serve any request, so you scale by adding replicas behind a load balancer (`docker compose up --scale api=N`, or Kubernetes/ECS).
- **Distributed rate limiting.** Limits are per IP and per endpoint. With `REDIS_URL` set they are shared across all replicas; if Redis briefly fails, limiting fails open rather than blocking traffic.
- **Timeouts and limits.** HTTP request timeout, 256 KB JSON body cap, and keep-alive tuned above typical load-balancer idle timeouts.
- **MongoDB.** Connection pooling (`MONGODB_MAX_POOL_SIZE`).
- **Frontend.** Route-level code splitting. three.js and jsPDF load only when needed. Fonts and assets are self-hosted. Hashed assets are served with immutable caching, ready for a CDN.
- **Cinematic frame sequence.**
  - The frames are drawn on a 2D canvas, and the GSAP ScrollTrigger scroll position sets which frame shows.
  - Loading starts after the page has finished loading and is idle, or immediately if the visitor scrolls into the section.
  - Frames download coarse to fine (every 32nd, then every 16th, and so on), and frames near the current scroll position are fetched first. They are kept compressed.
  - Only about 13 frames around the scroll position are decoded at a time, off the main thread with `createImageBitmap`; decoded frames outside that window are freed.
  - If a frame isn't ready yet, the nearest decoded one stays on screen, so the canvas never goes blank.
  - Phones, slow connections and devices without GPU acceleration get smaller frames and sample fewer of them. With reduced motion, a single still image is shown.
- **Telephone stage.** The frames download the first time the section comes into view and play at 20 fps on a canvas, decoding a few frames ahead. Playback stops whenever the section is off screen. Each frame is stored as its own image, because animated WebP produced blocky artifacts in the dark background at this size.
- **3D performance.**
  - *One context per scene, many viewports.* The hero desk and the portrait share one WebGL context; all 17 technology logos share another (`components/three/shared/regions.tsx` draws each into its DOM element's rectangle with scissoring). Scene canvases scroll in-flow with the page, so 3D never lags a frame behind the HTML.
  - *No main-thread shader stalls.* Every scene pre-compiles its shaders with `renderer.compileAsync` (parallel compilation) before its first frame, including the render-target variants used by reflections. The shadow-map type is pinned explicitly, because three.js swaps the deprecated soft type at the first shadow pass and would otherwise recompile every shader synchronously.
  - *Pay only for what is on screen.* Below-the-fold scenes load about a screen ahead (on desktop their WebGL contexts are created in idle time after load) and render only while visible. The hero pauses once it has scrolled under the navbar. The site-wide background renders on demand: every frame while scrolling or moving the pointer, about 30 fps when idle.
  - *Static where possible.* Shadow maps and contact shadows render once; code-screen textures upload only when their text changes; device-pixel ratio is clamped to the screen (max 1.5).
  - *Fallbacks.* With software rendering or no WebGL, every scene shows a static HTML/CSS version (DOM portrait, 2D logos, CSS background, static workspace and grid). With reduced motion, scenes render a still frame.
- **Operations.** Structured JSON logs with request IDs, liveness/readiness probes, graceful shutdown, and a non-root container with a health check.

### Deploying

```bash
cp .env.example .env
docker compose up --build --scale api=3
# → http://localhost:8080  (nginx → 3 API replicas → MongoDB + Redis)
```

For a single container, build the `Dockerfile` and set the environment variables. The image serves both the API and the web app on port 8080. Put it behind TLS: the CSP includes `upgrade-insecure-requests`.

### Static site on a CDN, API on its own host (Cloudflare Pages + Render)

The web app can be served by a static CDN while the API runs elsewhere. Pages then load from the edge with no cold start; only the contact form talks to the API.

- **Headers.** Every client build writes `client/dist/_headers` (`client/scripts/cloudflarePages.ts`): the same security headers and media cache policy the server sends, with the API origin added to `connect-src`. A server test keeps the two identical. Express ignores the file.
- **Routing.** Cloudflare Pages serves `index.html` for unknown paths when there is no top-level `404.html`, so client routes such as `/projects/digri-ai` work as direct links.
- **API wake-up.** Free API hosts stop idle instances. When `VITE_API_BASE_URL` is set, the page calls `/api/health/live` as the visitor nears the contact form, and a submit waits for that call (up to 60 s) before sending.

**Cloudflare Pages project** (connect the GitHub repository):

| Setting | Value |
|---|---|
| Framework preset | None |
| Build command | `npm run build -w client` |
| Build output directory | `client/dist` |
| Environment variable `VITE_API_BASE_URL` | The API's public URL, e.g. `https://<service>.onrender.com` |
| Environment variable `MONGOMS_DISABLE_POSTINSTALL` | `1` (skips the test-only MongoDB download) |

Node.js 22 is selected by `.node-version`.

**Or as a Cloudflare Worker** (the dashboard's "Create application → From Git repository" flow creates a Worker with static assets; `wrangler.jsonc` configures it, including the single-page-app fallback): build command `npm run build -w client`, deploy command `npx wrangler deploy`, and the two variables above set as **build** variables (Settings → Build → Variables and secrets). The Worker's name must match `name` in `wrangler.jsonc`.

**API host** (Render): set `CORS_ORIGINS` to the site's origin(s), comma-separated, e.g. `https://<project>.pages.dev` (add a custom domain here too if you use one). The API keeps serving the full site at its own URL as well.

---

## Privacy & security

- Logs record method, path, status and timings only; request bodies are never logged and sensitive fields are redacted.
- Strict CSP, HSTS, `nosniff`, frame protection and CORS allowlisting come via Helmet. Secrets exist only in server environment variables.
- The profile photo is never altered: every 3D scene (hero portrait, About desk frame) draws it as an unlit, un-tone-mapped texture with the same crop as the HTML image.

## Testing

- **API (Vitest):** 16 tests, including the static-hosting header parity and cross-origin (CORS) checks. Health probes, security headers, contact form with and without MongoDB (honeypot, validation), body-size limit, malformed JSON, and confirmation that the removed analyzer endpoints return 404.
- **E2E (Playwright):** 22 tests across desktop Chromium and Pixel 7. Navigation, sections, real profile facts, technology logo wall, the AI Resume Analyzer project link (exact URL, new tab), resume PDF download and contact validation.
