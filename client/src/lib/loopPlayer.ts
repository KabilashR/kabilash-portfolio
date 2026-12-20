/**
 * Looping image-sequence playback (the telephone frames, see scripts/build-media.mjs) on a 2D canvas.
 *
 * Two parts:
 * - FrameStore: one per (sequence, tier) for the whole page session. Downloads frames in playback order
 *   with bounded concurrency, retries each failed frame with backoff, and keeps the compressed blobs
 *   (~3-4 MB), so leaving and re-entering the section, or remounting the component, never re-downloads.
 *   It only downloads while at least one player is subscribed.
 * - LoopPlayer: draws the store's frames at the clip's frame rate. It starts as soon as the first frame
 *   exists and only advances onto frames that are downloaded and decoded: if the network or decoder is
 *   behind, it holds the current frame (buffering) instead of skipping or going blank. Frames are decoded
 *   a few ahead with createImageBitmap (off the main thread); everything else is closed, so decoded
 *   memory stays at a handful of frames.
 */

export interface LoopManifest {
  version: number;
  count: number;
  fps: number;
  pad: number;
  aspect: number;
  tiers: Record<string, { width: number }>;
}

const S = { Idle: 0, Loading: 1, Ready: 2, Failed: 3 } as const;

const MAX_ATTEMPTS = 4;

export class FrameStore {
  readonly blobs: (Blob | null)[];
  readonly state: Uint8Array;
  private attempts: Uint8Array;
  private inflight = 0;
  private subscribers = new Set<() => void>();

  constructor(
    readonly manifest: LoopManifest,
    private readonly base: string,
    readonly tier: string,
    private readonly concurrency = 6,
  ) {
    this.blobs = new Array<Blob | null>(manifest.count).fill(null);
    this.state = new Uint8Array(manifest.count);
    this.attempts = new Uint8Array(manifest.count);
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

  private url(i: number) {
    return `${this.base}/${this.tier}/f${String(i + 1).padStart(this.manifest.pad, "0")}.webp`;
  }

  private pump() {
    while (this.subscribers.size && this.inflight < this.concurrency) {
      const i = this.state.indexOf(S.Idle); // playback order: the earliest missing frame first
      if (i < 0) return;
      this.fetchFrame(i);
    }
  }

  private fetchFrame(i: number) {
    this.state[i] = S.Loading;
    this.inflight++;
    fetch(this.url(i))
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.blob();
      })
      .then(
        (blob) => {
          this.blobs[i] = blob;
          this.state[i] = S.Ready;
          for (const cb of this.subscribers) cb();
        },
        () => {
          // Transient failures (offline blip, 5xx, dropped connection) retry with backoff; the frame is
          // only given up after MAX_ATTEMPTS, and then playback skips it rather than stalling forever.
          const n = ++this.attempts[i]!;
          if (n >= MAX_ATTEMPTS) {
            this.state[i] = S.Failed;
            for (const cb of this.subscribers) cb();
          } else {
            this.state[i] = S.Loading;
            setTimeout(() => {
              this.state[i] = S.Idle;
              this.pump();
            }, 400 * 2 ** n);
          }
        },
      )
      .finally(() => {
        this.inflight--;
        this.pump();
      });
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
    this.unsubscribe = this.store.subscribe(this.kick);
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

    // Decode the next few frames; close the rest.
    const keep = new Set<number>([this.current]);
    let f = this.current;
    for (let k = 0; k < AHEAD; k++) {
      f = this.nextPlayable(f);
      if (f < 0) break;
      keep.add(f);
      this.decode(f);
    }
    for (const [i, b] of this.bitmaps) {
      if (!keep.has(i)) {
        b.close();
        this.bitmaps.delete(i);
      }
    }
    this.kick();
  };

  private decode(i: number) {
    if (this.bitmaps.has(i) || this.decoding.has(i) || !this.store.ready(i)) return;
    this.decoding.add(i);
    createImageBitmap(this.store.blobs[i]!).then(
      (bmp) => {
        this.decoding.delete(i);
        if (this.disposed) bmp.close();
        else this.bitmaps.set(i, bmp);
      },
      () => {
        this.decoding.delete(i);
        this.store.markDead(i); // undecodable data: skip the frame rather than stall on it
      },
    );
  }
}
