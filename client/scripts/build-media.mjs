// Builds web-optimised copies of the two frame sequences that were dropped into public/.
// Usage: `npm run media -w client` (re-run after replacing the source frames).
//
// Sources (read-only, never modified; excluded from the production build by vite.config.ts):
//   public/Futuristic_software_developer_wo_18699eac_1080p-jpg-frames/ezgif-frame-NNN.jpg  (1920x1080)
//   public/tele/ezgif-frame-NNN.jpg                                                         (1920x1080)
//
// Outputs:
//   public/cinematic-frames/{lg,sm}/pNN-<hash>.bin + manifest.json   scroll-scrubbed sequence (two resolution tiers)
//   public/telephone-animation/frames/{lg,sm}/pNN-<hash>.bin + manifest.json   the telephone loop, played on a canvas
//   public/telephone-animation/telephone-192.webp + poster.webp           footer thumbnail (animated) and still
//
// Only resizes/re-encodes: frame order, timing and content are unchanged. Byte-identical source frames
// are written once and referenced by index from the manifest, so duplicates are downloaded once.
//
// Packing: each tier's WebP frames are concatenated into a few "pack" files (the manifest lists the byte
// range of every frame). One request per pack instead of one per frame: hundreds of small requests are
// latency-bound on a remote host (each pays a full round trip), a dozen large ones are bandwidth-bound.
// Pack names carry a content hash, so they are served as immutable. The frames inside are the exact
// WebP bytes encoded above; only the posters stay as individual files.
//   - cinematic packs follow coarse-to-fine order (every 32nd frame, then 16th, 8th ...): the first pack
//     alone covers the whole scroll range, every further pack refines it.
//   - telephone packs follow playback order: playback starts after the first pack.
//
// `npm run media -w client -- pack` re-packs existing fNNN.webp frames without re-encoding.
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

/** Indices 0..n-1 ordered coarse-to-fine (strides 32, 16, 8, 4, 2, 1); same order as the client's loader. */
function coarseToFine(n) {
  const out = [];
  const seen = new Uint8Array(n);
  for (let stride = 32; stride >= 1; stride >>= 1) {
    for (let i = 0; i < n; i += stride) if (!seen[i]) { seen[i] = 1; out.push(i); }
  }
  if (n > 0 && !seen[n - 1]) out.splice(1, 0, n - 1);
  return out;
}

const frameFile = (i) => `f${String(i + 1).padStart(3, "0")}.webp`;

/**
 * Concatenates the frames of one tier directory into pack files, in `order` (unique frame indices),
 * `sizes` frames per pack (the last size repeats). Deletes the individual frames except `keep`.
 * Returns the manifest entries: { file, bytes, frames, offsets } (offsets has frames.length + 1 entries).
 */
async function packTier(dir, tier, order, sizes, keep = []) {
  const packs = [];
  let at = 0;
  for (let p = 0; at < order.length; p++) {
    const size = sizes[Math.min(p, sizes.length - 1)];
    const frames = order.slice(at, at + size);
    at += size;
    const parts = await Promise.all(frames.map((i) => readFile(path.join(dir, frameFile(i)))));
    const offsets = [0];
    for (const b of parts) offsets.push(offsets[offsets.length - 1] + b.length);
    const data = Buffer.concat(parts);
    const hash = createHash("sha256").update(data).digest("hex").slice(0, 10);
    const file = `p${String(p).padStart(2, "0")}-${hash}.bin`;
    await writeFile(path.join(dir, file), data);
    packs.push({ file: `${tier}/${file}`, bytes: data.length, frames, offsets });
  }
  const keepSet = new Set(keep.map(frameFile));
  for (const f of await readdir(dir)) {
    if (/^f\d+\.webp$/.test(f) && !keepSet.has(f)) await rm(path.join(dir, f));
  }
  return packs;
}

/** Removes old packs so a re-run never leaves stale hashed files behind. */
async function clearPacks(dir) {
  for (const f of await readdir(dir)) if (/^p\d+-[0-9a-f]+\.bin$/.test(f)) await rm(path.join(dir, f));
}

/** Cinematic: posters kept as files (first frame in both tiers, the reduced-motion still in lg). */
const CINEMATIC_POSTERS = { lg: [0, 179], sm: [0] };

async function packCinematic(out, manifest) {
  const uniqueOrder = [];
  const taken = new Set();
  for (const f of coarseToFine(manifest.count)) {
    const u = manifest.frames[f];
    if (!taken.has(u)) { taken.add(u); uniqueOrder.push(u); }
  }
  const packs = {};
  for (const tier of Object.keys(manifest.tiers)) {
    const dir = path.join(out, tier);
    await clearPacks(dir);
    // A small first pack (every 32nd frame) gives full-range coverage fast; then 16 frames per pack.
    packs[tier] = await packTier(dir, tier, uniqueOrder, [8, 8, 16], CINEMATIC_POSTERS[tier] ?? []);
  }
  return { ...manifest, version: 2, packs };
}

async function packTelephone(out, manifest) {
  const order = Array.from({ length: manifest.count }, (_, i) => i);
  const packs = {};
  for (const tier of Object.keys(manifest.tiers)) {
    const dir = path.join(out, "frames", tier);
    await clearPacks(dir);
    // Playback order; a short first pack so the loop starts quickly.
    packs[tier] = await packTier(dir, tier, order, [8, 16]);
  }
  return { ...manifest, version: 2, packs };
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
  await writeFile(path.join(out, "manifest.json"), JSON.stringify(await packCinematic(out, manifest)));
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
  const manifest = {
    version: 1, count: src.length, fps: 20, pad: 3, aspect: meta.width / meta.height,
    tiers: Object.fromEntries(Object.entries(tiers).map(([t, { width }]) => [t, { width }])),
  };
  await writeFile(path.join(out, "frames", "manifest.json"), JSON.stringify(await packTelephone(out, manifest)));
  await sharp(src[0]).resize({ width: 960 }).webp({ quality: 80, smartSubsample: true }).toFile(path.join(out, "poster.webp"));
  // Footer thumbnail: tiny, so a single animated WebP is the cheapest way to play it.
  const thumbs = await Promise.all(src.map((f) => sharp(f).resize({ width: 192 }).toBuffer()));
  await sharp(thumbs, { join: { animated: true } })
    .webp({ quality: 80, smartSubsample: true, effort: 5, loop: 0, delay: Array(thumbs.length).fill(50) })
    .toFile(path.join(out, "telephone-192.webp"));
  console.log(`telephone: ${src.length} frames -> ${out}`);
}

/** Re-packs the existing individual frames (no re-encode): the deployed frame bytes stay identical. */
async function repack() {
  const cine = path.join(pub, "cinematic-frames");
  const cm = JSON.parse(await readFile(path.join(cine, "manifest.json"), "utf8"));
  await writeFile(path.join(cine, "manifest.json"), JSON.stringify(await packCinematic(cine, { ...cm, packs: undefined })));
  const tel = path.join(pub, "telephone-animation");
  const tm = JSON.parse(await readFile(path.join(tel, "frames", "manifest.json"), "utf8"));
  await writeFile(path.join(tel, "frames", "manifest.json"), JSON.stringify(await packTelephone(tel, { ...tm, packs: undefined })));
  console.log("re-packed cinematic and telephone frames");
}

// `npm run media -w client -- telephone` (or `cinematic`) rebuilds just one of them; `pack` only re-packs.
const only = process.argv[2];
if (only === "pack") await repack();
else {
  if (!only || only === "cinematic") await cinematic();
  if (!only || only === "telephone") await telephone();
}
