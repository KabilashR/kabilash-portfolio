/**
 * Looping image-sequence playback (the telephone frames, see scripts/build-media.mjs) on a 2D canvas.
 *
 * Two parts:
 * - FrameStore: one per (sequence, tier) for the whole page session. Downloads the frames as a few
 *   "pack" files in playback order (one request per pack, not per frame: on a remote host every
 *   request pays a full round trip, and 160 of them starved playback), with bounded concurrency and a
 *   retry with backoff per pack. It keeps the compressed blobs (~2-3 MB), so leaving and re-entering
 *   the section, or remounting the component, never re-downloads. It only downloads while at least one
 *   player is subscribed.
 * - LoopPlayer: draws the store's frames at the clip's frame rate. It starts as soon as the first frame
 *   exists and only advances onto frames that are downloaded and decoded: if the network or decoder is
 *   behind, it holds the current frame (buffering) instead of skipping or going blank. Frames are decoded
 *   a few ahead with createImageBitmap (off the main thread); everything else is closed, so decoded
 *   memory stays at a handful of frames. The canvas is drawn only when the frame changes.
 */

export interface LoopPack {
  /** Path relative to the frames base, e.g. "lg/p00-1a2b3c4d5e.bin". */
  file: string;
  bytes: number;
  /** Frame indices stored in this pack, in byte order. */
  frames: number[];
  /** Byte offsets: frame k spans [offsets[k], offsets[k + 1]). */
  offsets: number[];
}

export interface LoopManifest {
  version: number;
  count: number;
  fps: number;
  pad: number;
  aspect: number;
  tiers: Record<string, { width: number }>;
  packs: Record<string, LoopPack[]>;
}

const S = { Idle: 0, Loading: 1, Ready: 2, Failed: 3 } as const;

const MAX_ATTEMPTS = 4;

export class FrameStore {
  readonly blobs: (Blob | null)[];
  readonly state: Uint8Array;
  private readonly packs: LoopPack[];
  private readonly packState: Uint8Array;
  private readonly attempts: Uint8Array;
  private inflight = 0;
  private subscribers = new Set<() => void>();

  constructor(
    readonly manifest: LoopManifest,
    private readonly base: string,
    readonly tier: string,
    private readonly concurrency = 2,
  ) {
    this.blobs = new Array<Blob | null>(manifest.count).fill(null);
    this.state = new Uint8Array(manifest.count);
    this.packs = manifest.packs[tier] ?? [];
    this.packState = new Uint8Array(this.packs.length);
    this.attempts = new Uint8Array(this.packs.length);
  }

  /** Registers interest (starts/resumes downloading). Returns the unsubscribe function. */
  subscribe(onFrame: () => void) {
    this.subscribers.add(onFrame);
    this.pump();
    return () => {
      this.subscribers.delete(onFrame);
    };
  }

  ready(i: number) {
    return this.state[i] === S.Ready;
  }

  /** True when frame i will never load (all retries failed): playback steps over it. */
  dead(i: number) {
    return this.state[i] === S.Failed;
  }

  /** Gives up on a frame whose data cannot be decoded; playback steps over it. */
  markDead(i: number) {
    this.state[i] = S.Failed;
    this.blobs[i] = null;
  }

  private notify() {
    for (const cb of this.subscribers) cb();
  }

  private pump() {
    while (this.subscribers.size && this.inflight < this.concurrency) {
      const p = this.packState.indexOf(S.Idle); // playback order: the earliest missing pack first
      if (p < 0) return;
      void this.fetchPack(p);
    }
  }

  private async fetchPack(p: number) {
    const pack = this.packs[p]!;
    this.packState[p] = S.Loading;
    for (const i of pack.frames) this.state[i] = S.Loading;
    this.inflight++;
    try {
      const r = await fetch(`${this.base}/${pack.file}`, { priority: p === 0 ? "high" : "auto" } as RequestInit);
      if (!r.ok) throw new Error(String(r.status));
      const blob = await r.blob();
      if (blob.size !== pack.bytes) throw new Error("truncated pack");
      pack.frames.forEach((i, k) => {
        this.blobs[i] = blob.slice(pack.offsets[k], pack.offsets[k + 1], "image/webp");
        this.state[i] = S.Ready;
      });
      this.packState[p] = S.Ready;
      this.notify();
    } catch {
      // Transient failures (offline blip, 5xx, dropped connection) retry with backoff; the pack is only
      // given up after MAX_ATTEMPTS, and then playback skips its frames rather than stalling forever.
      const n = ++this.attempts[p]!;
      if (n >= MAX_ATTEMPTS) {
        this.packState[p] = S.Failed;
        for (const i of pack.frames) this.state[i] = S.Failed;
        this.notify();
      } else {
        setTimeout(() => {
          this.packState[p] = S.Idle;
          for (const i of pack.frames) this.state[i] = S.Idle;
          this.pump();
        }, 400 * 2 ** n);
      }
    } finally {
      this.inflight--;
      this.pump();
    }
  }
}

const stores = new Map<string, FrameStore>();
/** The page-wide store for a sequence tier (created once, reused by every mount). */
export function getFrameStore(manifest: LoopManifest, base: string, tier: string) {
  const key = `${base}|${tier}`;
  let s = stores.get(key);
  if (!s) {
    s = new FrameStore(manifest, base, tier);
    stores.set(key, s);
  }
  return s;
}

const AHEAD = 4;

export class LoopPlayer {
  private bitmaps = new Map<number, ImageBitmap>();
  private decoding = new Set<number>();
  private raf = 0;
  private playing = false;
  private disposed = false;
  private current = -1; // frame on the canvas (-1: nothing drawn yet)
  private acc = 0; // ms accumulated towards the next frame
  private last = 0;
  /** The decode-ahead set needs recomputing (the frame changed, or new data / a decode arrived). */
  private dirty = true;
  private unsubscribe: (() => void) | null = null;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly frameMs: number;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly store: FrameStore,
    private readonly onFirstFrame: () => void,
  ) {
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("2D canvas unavailable");
    this.ctx = ctx;
    const { manifest, tier } = store;
    const width = manifest.tiers[tier]!.width;
    canvas.width = width;
    canvas.height = Math.round(width / manifest.aspect);
    this.frameMs = 1000 / manifest.fps;
  }

  get isPlaying() {
    return this.playing;
  }

  play() {
    if (this.playing || this.disposed) return;
    this.playing = true;
    this.last = performance.now();
    this.acc = 0; // resume exactly where it paused: no jump for the time spent away
    this.dirty = true;
    this.unsubscribe = this.store.subscribe(this.onData);
    this.kick();
  }

  pause() {
    if (!this.playing) return;
    this.playing = false;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.unsubscribe?.();
    this.unsubscribe = null;
    // A paused stage keeps no decoded backlog (the canvas itself still shows the current frame).
    for (const [i, b] of this.bitmaps) {
      if (i !== this.current) {
        b.close();
        this.bitmaps.delete(i);
      }
    }
  }

  dispose() {
    this.pause();
    this.disposed = true;
    for (const b of this.bitmaps.values()) b.close();
    this.bitmaps.clear();
  }

  private onData = () => {
    this.dirty = true;
    this.kick();
  };

  private kick = () => {
    if (!this.raf && this.playing && !this.disposed) this.raf = requestAnimationFrame(this.tick);
  };

  /** The next frame after `i` that is not permanently missing (wraps around). */
  private nextPlayable(i: number) {
    const n = this.store.manifest.count;
    for (let k = 1; k <= n; k++) {
      const f = (i + k + n) % n;
      if (!this.store.dead(f)) return f;
    }
    return -1;
  }

  private tick = (now: number) => {
    this.raf = 0;
    if (!this.playing || this.disposed) return;
    // Cap the step so a stalled main thread or a long frame never fast-forwards through the clip.
    this.acc = Math.min(this.acc + (now - this.last), this.frameMs * 3);
    this.last = now;

    let target = this.nextPlayable(this.current);
    let advanced = false;
    while (target >= 0 && (this.current < 0 || this.acc >= this.frameMs)) {
      const bmp = this.bitmaps.get(target);
      if (!bmp) break; // not decoded yet: hold the current frame (buffering), never skip or blank
      this.ctx.drawImage(bmp, 0, 0, this.canvas.width, this.canvas.height);
      if (this.current < 0) this.onFirstFrame();
      else this.acc -= this.frameMs;
      this.current = target;
      advanced = true;
      target = this.nextPlayable(this.current);
    }
    if (!advanced && this.acc > this.frameMs) this.acc = this.frameMs; // buffering: don't bank time

    if (advanced || this.dirty) this.refill();
    this.kick();
  };

  /** Decodes the next few frames; closes the rest. */
  private refill() {
    this.dirty = false;
    let f = this.current;
    const keep: number[] = [this.current];
    for (let k = 0; k < AHEAD; k++) {
      f = this.nextPlayable(f);
      if (f < 0) break;
      keep.push(f);
      this.decode(f);
    }
    for (const [i, b] of this.bitmaps) {
      if (!keep.includes(i)) {
        b.close();
        this.bitmaps.delete(i);
      }
    }
  }

  private decode(i: number) {
    if (this.bitmaps.has(i) || this.decoding.has(i) || !this.store.ready(i)) return;
    this.decoding.add(i);
    createImageBitmap(this.store.blobs[i]!).then(
      (bmp) => {
        this.decoding.delete(i);
        if (this.disposed) bmp.close();
        else this.bitmaps.set(i, bmp);
        this.dirty = true;
      },
      () => {
        this.decoding.delete(i);
        this.store.markDead(i); // undecodable data: skip the frame rather than stall on it
        this.dirty = true;
      },
    );
  }
}
