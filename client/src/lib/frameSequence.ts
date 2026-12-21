/**
 * Progressive loader + bounded decoder for a scroll-scrubbed image sequence (see scripts/build-media.mjs).
 *
 * - Download: frames arrive in a handful of "pack" files (consecutive WebP files, byte ranges listed in the
 *   manifest), not one request per frame. Packs are in coarse-to-fine order (every 32nd frame first, then
 *   16th, 8th...), so the first pack alone covers the whole scroll range and every further pack refines it.
 *   A remote host pays one round trip per request; packing turns ~240 latency-bound requests into ~16
 *   bandwidth-bound ones. Only the packs holding frames this device actually shows are fetched (phones
 *   sampling every 2nd frame skip the odd-frame packs). Failed packs are retried with backoff.
 * - Frames are kept as compressed blobs (zero-copy slices of the pack), never as decoded pixels.
 * - Decode: only a small window around the playhead is decoded, with createImageBitmap (off the main
 *   thread); bitmaps that fall outside the window are closed. Decoded memory stays at a few dozen MB
 *   however long the sequence is, each frame is decoded at most once while it stays in the window, and
 *   drawImage never triggers a synchronous decode.
 * - `nearest()` never returns a missing frame: it falls back to the closest decoded one, so the canvas is
 *   never cleared or left blank (no flicker), whatever order the network and decoder deliver in.
 * - Duplicate frames share one file (manifest.frames maps frame -> unique file): one download, one decode.
 */

export interface SequencePack {
  /** Path relative to the sequence base, e.g. "lg/p00-1a2b3c4d5e.bin". */
  file: string;
  bytes: number;
  /** Unique frame indices stored in this pack, in byte order. */
  frames: number[];
  /** Byte offsets: frame k spans [offsets[k], offsets[k + 1]). */
  offsets: number[];
}

export interface SequenceManifest {
  version: number;
  count: number;
  unique: number;
  aspect: number;
  pad: number;
  tiers: Record<string, { width: number; height: number }>;
  /** frames[i] = index of the unique file shown at frame i. */
  frames: number[];
  packs: Record<string, SequencePack[]>;
}

export type Tier = "lg" | "sm";

/** Decoded frames kept either side of the playhead. */
const WINDOW = 6;
/** Decodes in flight at once: the playhead's own frame is never queued behind far ones. */
const MAX_DECODES = 2;
const MAX_ATTEMPTS = 4;

/** Indices 0..n-1 ordered coarse-to-fine (strides 32, 16, 8, 4, 2, 1), each index once. */
export function coarseToFine(n: number): number[] {
  const out: number[] = [];
  const seen = new Uint8Array(n);
  for (let stride = 32; stride >= 1; stride >>= 1) {
    for (let i = 0; i < n; i += stride) if (!seen[i]) { seen[i] = 1; out.push(i); }
  }
  if (n > 0 && !seen[n - 1]) out.splice(1, 0, n - 1); // the last frame early, so the end of the scroll is covered
  return out;
}

/** Picks the resolution tier and sampling step for this device and connection. */
export function chooseQuality(viewportWidth: number, dpr: number, softwareRendering = false): { tier: Tier; step: number } {
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  const constrained = Boolean(conn?.saveData) || /(^|-)(2g|3g)$/.test(conn?.effectiveType ?? "");
  const backing = viewportWidth * Math.min(dpr, 1.5);
  if (constrained) return { tier: "sm", step: 3 };
  // No GPU acceleration: every drawImage is a CPU blit, so draw smaller frames, half as often.
  if (softwareRendering) return { tier: "sm", step: 2 };
  if (viewportWidth < 768) return { tier: "sm", step: 2 }; // phones: 120 frames is still smooth over the scroll distance
  return { tier: backing > 1000 ? "lg" : "sm", step: 1 };
}

export class FrameSequence {
  /** Logical frames actually used (every `step`th source frame, always including the last). */
  readonly frames: number[];
  private readonly blobs = new Map<number, Blob>(); // unique index -> compressed frame
  private readonly bitmaps = new Map<number, ImageBitmap>(); // unique index -> decoded frame (window only)
  private readonly decoding = new Set<number>();
  private readonly abort = new AbortController();
  /** Packs this device needs, in download order. */
  private readonly packs: SequencePack[];
  private nextPack = 0;
  private focus = 0;
  private active = 0;
  private running = false;
  private disposed = false;

  constructor(
    private readonly manifest: SequenceManifest,
    private readonly base: string,
    tier: Tier,
    step: number,
    /** Called when something new can be drawn (a frame near the playhead finished decoding). */
    private readonly onReady: () => void,
    /** Packs downloaded in parallel. */
    private readonly concurrency = 2,
  ) {
    const frames: number[] = [];
    for (let i = 0; i < manifest.count; i += step) frames.push(i);
    if (frames[frames.length - 1] !== manifest.count - 1) frames.push(manifest.count - 1);
    this.frames = frames;
    const needed = new Set(frames.map((f) => manifest.frames[f]!));
    this.packs = (manifest.packs[tier] ?? []).filter((p) => p.frames.some((u) => needed.has(u)));
  }

  get length() {
    return this.frames.length;
  }

  start() {
    if (this.running || this.disposed) return;
    this.running = true;
    for (let i = 0; i < this.concurrency; i++) this.pump();
  }

  /** Moves decode priority to the frames around `frame` (a logical index). */
  setFocus(frame: number) {
    const f = Math.max(0, Math.min(this.frames.length - 1, Math.round(frame)));
    if (f === this.focus && this.bitmaps.size) return;
    this.focus = f;
    this.syncWindow();
  }

  /** The decoded frame closest to logical frame `frame`, or null before anything has decoded. */
  nearest(frame: number): ImageBitmap | null {
    const n = this.frames.length;
    const f = Math.max(0, Math.min(n - 1, Math.round(frame)));
    for (let d = 0; d < n; d++) {
      const a = this.bitmapAt(f - d) ?? this.bitmapAt(f + d);
      if (a) return a;
    }
    return null;
  }

  dispose() {
    this.disposed = true;
    this.running = false;
    this.abort.abort();
    for (const b of this.bitmaps.values()) b.close();
    this.bitmaps.clear();
    this.blobs.clear();
  }

  private uniqueOf(frame: number) {
    return this.manifest.frames[this.frames[frame]!]!;
  }

  private bitmapAt(frame: number) {
    if (frame < 0 || frame >= this.frames.length) return undefined;
    return this.bitmaps.get(this.uniqueOf(frame));
  }

  /**
   * Decodes the frames in the window around the focus (nearest first) and closes decoded frames outside
   * it. While the window has nothing downloaded yet (early, coarse coverage), the closest downloaded
   * frame is decoded instead, so the picture is always the best one available.
   */
  private syncWindow() {
    if (this.disposed) return;
    const want: number[] = [];
    const wanted = new Set<number>();
    const add = (f: number) => {
      if (f < 0 || f >= this.frames.length) return;
      const u = this.uniqueOf(f);
      if (!wanted.has(u)) { wanted.add(u); want.push(u); }
    };
    for (let d = 0; d <= WINDOW; d++) { add(this.focus + d); if (d) add(this.focus - d); }
    if (!want.some((u) => this.blobs.has(u))) {
      // Nearest downloaded frame outside the window: the fallback the playhead shows meanwhile.
      for (let d = WINDOW + 1; d < this.frames.length; d++) {
        const hit = [this.focus - d, this.focus + d].find((f) => f >= 0 && f < this.frames.length && this.blobs.has(this.uniqueOf(f)));
        if (hit !== undefined) { add(hit); break; }
      }
    }
    // Keep at least one bitmap (the last one shown stays valid until something nearer decodes).
    for (const [u, b] of this.bitmaps) {
      if (!wanted.has(u) && this.bitmaps.size > 1) { b.close(); this.bitmaps.delete(u); }
    }
    for (const u of want) {
      if (this.active >= MAX_DECODES) break;
      this.decode(u);
    }
  }

  private decode(unique: number) {
    if (this.bitmaps.has(unique) || this.decoding.has(unique)) return;
    const blob = this.blobs.get(unique);
    if (!blob) return;
    this.decoding.add(unique);
    this.active++;
    createImageBitmap(blob).then(
      (bmp) => this.decoded(unique, bmp),
      () => this.decoded(unique, null),
    );
  }

  private decoded(unique: number, bmp: ImageBitmap | null) {
    this.decoding.delete(unique);
    this.active--;
    if (this.disposed) { bmp?.close(); return; }
    if (bmp) {
      this.bitmaps.set(unique, bmp);
      this.onReady();
    } else {
      this.blobs.delete(unique); // undecodable bytes: never retry them in a loop
    }
    this.syncWindow();
  }

  private pump() {
    if (!this.running || this.disposed) return;
    const pack = this.packs[this.nextPack];
    if (!pack) return;
    this.nextPack++;
    void this.fetchPack(pack, 1);
  }

  private async fetchPack(pack: SequencePack, attempt: number) {
    // The first pack (whole-range coverage) matters most; the rest must not compete with the page.
    const priority = pack === this.packs[0] ? "high" : "low";
    try {
      const r = await fetch(`${this.base}/${pack.file}`, { signal: this.abort.signal, priority } as RequestInit);
      if (!r.ok) throw new Error(String(r.status));
      const blob = await r.blob();
      if (blob.size !== pack.bytes) throw new Error("truncated pack");
      if (this.disposed) return;
      pack.frames.forEach((u, k) => this.blobs.set(u, blob.slice(pack.offsets[k], pack.offsets[k + 1], "image/webp")));
      this.syncWindow();
      this.pump();
    } catch {
      if (this.disposed) return;
      // Transient failures (offline blip, 5xx, dropped connection) retry with backoff; after that the pack
      // is skipped: the sequence still plays from the frames that did arrive.
      if (attempt < MAX_ATTEMPTS) setTimeout(() => !this.disposed && void this.fetchPack(pack, attempt + 1), 400 * 2 ** attempt);
      else this.pump();
    }
  }
}
