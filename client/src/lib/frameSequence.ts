/**
 * Progressive loader + bounded decoder for a scroll-scrubbed image sequence (see scripts/build-media.mjs).
 *
 * - Download: coarse-to-fine order (every 32nd frame first, then 16th, 8th...), so the whole scroll range is
 *   covered within the first few requests; frames near the playhead jump the queue. Frames are kept as
 *   compressed blobs (~50 KB each), never as decoded pixels.
 * - Decode: only a small window around the playhead is decoded, with createImageBitmap (off the main
 *   thread); bitmaps that fall outside the window are closed. Decoded memory stays at a few dozen MB
 *   however long the sequence is, and drawImage never triggers a synchronous decode.
 * - `nearest()` never returns a missing frame: it falls back to the closest decoded one, so the canvas is
 *   never cleared or left blank (no flicker), whatever order the network and decoder deliver in.
 * - Duplicate frames share one file (manifest.frames maps frame -> unique file): one request, one decode.
 */

export interface SequenceManifest {
  version: number;
  count: number;
  unique: number;
  aspect: number;
  pad: number;
  tiers: Record<string, { width: number; height: number }>;
  /** frames[i] = index of the unique file shown at frame i. */
  frames: number[];
}

export type Tier = "lg" | "sm";

/** Decoded frames kept either side of the playhead. */
const WINDOW = 6;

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
  private readonly requested = new Set<number>();
  private readonly abort = new AbortController();
  private readonly order: number[];
  private cursor = 0;
  private focus = 0;
  private active = 0;
  private running = false;
  private disposed = false;

  constructor(
    private readonly manifest: SequenceManifest,
    private readonly base: string,
    private readonly tier: Tier,
    step: number,
    /** Called when something new can be drawn (a frame near the playhead finished decoding). */
    private readonly onReady: () => void,
    private readonly concurrency = 6,
  ) {
    const frames: number[] = [];
    for (let i = 0; i < manifest.count; i += step) frames.push(i);
    if (frames[frames.length - 1] !== manifest.count - 1) frames.push(manifest.count - 1);
    this.frames = frames;
    this.order = coarseToFine(frames.length);
  }

  get length() {
    return this.frames.length;
  }

  url(unique: number) {
    return `${this.base}/${this.tier}/f${String(unique + 1).padStart(this.manifest.pad, "0")}.webp`;
  }

  start() {
    if (this.running || this.disposed) return;
    this.running = true;
    for (let i = 0; i < this.concurrency; i++) this.pump();
  }

  /** Moves download and decode priority to the frames around `frame` (a logical index). */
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

  /** Decodes the frames in the window around the focus; closes decoded frames outside it. */
  private syncWindow() {
    if (this.disposed) return;
    const want = new Set<number>();
    for (let d = 0; d <= WINDOW; d++) {
      for (const f of d ? [this.focus + d, this.focus - d] : [this.focus]) {
        if (f >= 0 && f < this.frames.length) want.add(this.uniqueOf(f));
      }
    }
    // Keep at least one bitmap (the last one shown stays valid until something nearer decodes).
    for (const [u, b] of this.bitmaps) {
      if (!want.has(u) && this.bitmaps.size > 1) { b.close(); this.bitmaps.delete(u); }
    }
    // Nearest first, at most two decodes in flight: the playhead's own frame is never queued behind far ones.
    for (const u of want) {
      if (this.active >= 2) break;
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
    }
    this.syncWindow();
  }

  /** Next logical frame to download: an unrequested neighbour of the playhead first, else the coarse-to-fine queue. */
  private next(): number | null {
    for (let d = 0; d <= WINDOW; d++) {
      for (const f of [this.focus + d, this.focus - d]) {
        if (f >= 0 && f < this.frames.length && !this.requested.has(this.uniqueOf(f))) return f;
      }
    }
    while (this.cursor < this.order.length) {
      const f = this.order[this.cursor++]!;
      if (!this.requested.has(this.uniqueOf(f))) return f;
    }
    return null;
  }

  private pump() {
    if (!this.running || this.disposed) return;
    const frame = this.next();
    if (frame === null) return;
    const unique = this.uniqueOf(frame);
    this.requested.add(unique);
    // The first requests (opening frame, coarse coverage) matter most; the rest must not compete with the page.
    const priority = this.requested.size <= 4 ? "high" : "low";
    fetch(this.url(unique), { signal: this.abort.signal, priority } as RequestInit)
      .then((r) => (r.ok ? r.blob() : null))
      .then(
        (blob) => {
          if (this.disposed) return;
          if (blob) {
            this.blobs.set(unique, blob);
            // Arrived inside the window (or nothing is decoded yet): decode it now.
            if (!this.bitmaps.size || Math.abs(frame - this.focus) <= WINDOW) this.decode(unique);
          }
          this.pump();
        },
        () => {
          if (!this.disposed) this.pump();
        },
      );
  }
}
