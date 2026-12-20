// Builds web-optimised copies of the two frame sequences that were dropped into public/.
// Usage: `npm run media -w client` (re-run after replacing the source frames).
//
// Sources (read-only, never modified; excluded from the production build by vite.config.ts):
//   public/Futuristic_software_developer_wo_18699eac_1080p-jpg-frames/ezgif-frame-NNN.jpg  (1920x1080)
//   public/tele/ezgif-frame-NNN.jpg                                                         (1920x1080)
//
// Outputs:
//   public/cinematic-frames/{lg,sm}/fNNN.webp + manifest.json   scroll-scrubbed sequence (two resolution tiers)
//   public/telephone-animation/frames/{lg,sm}/fNNN.webp + manifest.json   the telephone loop, played on a canvas
//   public/telephone-animation/telephone-192.webp + poster.webp           footer thumbnail (animated) and still
//
// Only resizes/re-encodes: frame order, timing and content are unchanged. Byte-identical source frames
// are written once and referenced by index from the manifest, so duplicates are downloaded once.
import sharp from "sharp";
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const pub = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");
const SOURCE_DIRS = ["Futuristic_software_developer_wo_18699eac_1080p-jpg-frames", "tele"];

const frameNo = (f) => Number(/(\d+)\.jpe?g$/i.exec(f)?.[1] ?? NaN);
async function listFrames(dir) {
  const files = (await readdir(dir)).filter((f) => /\.jpe?g$/i.test(f) && Number.isFinite(frameNo(f)));
  // Numeric order (not lexical), so frame 10 never sorts before frame 9 whatever the padding.
  return files.sort((a, b) => frameNo(a) - frameNo(b)).map((f) => path.join(dir, f));
}

/** Run async jobs with bounded parallelism (sharp is multi-threaded already; this just keeps I/O busy). */
async function pool(items, size, job) {
  let next = 0;
  await Promise.all(Array.from({ length: size }, async () => {
    while (next < items.length) { const i = next++; await job(items[i], i); }
  }));
}

async function cinematic() {
  const src = await listFrames(path.join(pub, SOURCE_DIRS[0]));
  if (!src.length) throw new Error("No cinematic frames found");
  const out = path.join(pub, "cinematic-frames");
  await rm(out, { recursive: true, force: true });
  const tiers = { lg: { width: 1280, quality: 70 }, sm: { width: 854, quality: 60 } };
  for (const t of Object.keys(tiers)) await mkdir(path.join(out, t), { recursive: true });

  // Deduplicate byte-identical frames: frames[i] is the index of the unique file to show for frame i.
  const seen = new Map();
  const unique = [];
  const frames = [];
  for (const file of src) {
    const hash = createHash("sha1").update(await readFile(file)).digest("hex");
    if (!seen.has(hash)) { seen.set(hash, unique.length); unique.push(file); }
    frames.push(seen.get(hash));
  }

  const meta = await sharp(unique[0]).metadata();
  await pool(unique, 6, async (file, i) => {
    const name = `f${String(i + 1).padStart(3, "0")}.webp`;
    for (const [t, { width, quality }] of Object.entries(tiers)) {
      await sharp(file).resize({ width, withoutEnlargement: true }).webp({ quality, effort: 5 }).toFile(path.join(out, t, name));
    }
  });

  const manifest = {
    version: 1,
    count: frames.length,
    unique: unique.length,
    aspect: meta.width / meta.height,
    pad: 3,
    tiers: Object.fromEntries(Object.entries(tiers).map(([t, { width }]) => [t, { width, height: Math.round(width / (meta.width / meta.height)) }])),
    frames,
  };
  await writeFile(path.join(out, "manifest.json"), JSON.stringify(manifest));
  console.log(`cinematic: ${src.length} frames (${unique.length} unique) -> ${out}`);
}

async function telephone() {
  const src = await listFrames(path.join(pub, SOURCE_DIRS[1]));
  if (!src.length) throw new Error("No telephone frames found");
  const out = path.join(pub, "telephone-animation");
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  // 160 frames over 8 s (the clip's length) = 20 fps. Every frame is kept, in order.
  // The large stage plays individually encoded still frames on a canvas: animated WebP's inter-frame
  // encoding blocks up the near-black background at this size, independent frames stay clean.
  const tiers = { lg: { width: 960, quality: 80 }, sm: { width: 640, quality: 78 } };
  for (const [t, { width, quality }] of Object.entries(tiers)) {
    await mkdir(path.join(out, "frames", t), { recursive: true });
    await pool(src, 6, (file, i) =>
      sharp(file).resize({ width }).webp({ quality, smartSubsample: true, effort: 5 })
        .toFile(path.join(out, "frames", t, `f${String(i + 1).padStart(3, "0")}.webp`)));
  }
  const meta = await sharp(src[0]).metadata();
  await writeFile(path.join(out, "frames", "manifest.json"), JSON.stringify({
    version: 1, count: src.length, fps: 20, pad: 3, aspect: meta.width / meta.height,
    tiers: Object.fromEntries(Object.entries(tiers).map(([t, { width }]) => [t, { width }])),
  }));
  await sharp(src[0]).resize({ width: 960 }).webp({ quality: 80, smartSubsample: true }).toFile(path.join(out, "poster.webp"));
  // Footer thumbnail: tiny, so a single animated WebP is the cheapest way to play it.
  const thumbs = await Promise.all(src.map((f) => sharp(f).resize({ width: 192 }).toBuffer()));
  await sharp(thumbs, { join: { animated: true } })
    .webp({ quality: 80, smartSubsample: true, effort: 5, loop: 0, delay: Array(thumbs.length).fill(50) })
    .toFile(path.join(out, "telephone-192.webp"));
  console.log(`telephone: ${src.length} frames -> ${out}`);
}

// `npm run media -w client -- telephone` (or `cinematic`) rebuilds just one of them.
const only = process.argv[2];
if (!only || only === "cinematic") await cinematic();
if (!only || only === "telephone") await telephone();
