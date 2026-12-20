/**
 * Plays a looping image sequence (see scripts/build-media.mjs, telephone frames) on a 2D canvas.
 *
 * - Frames are fetched once as compressed blobs (a few MB in total) and decoded just ahead of the
 *   playhead with createImageBitmap (off the main thread); bitmaps behind the playhead are closed, so
 *   only a handful of decoded frames exist at any time.
 * - Time-based: the frame shown depends on elapsed time, never on rAF rate; a frame that is not decoded
 *   yet leaves the previous one on screen (no flicker or blank canvas).
 * - pause()/play() stop the rAF loop entirely; dispose() aborts downloads and frees every bitmap.
 */

export interface LoopManifest {
  version: number;
  count: number;
  fps: number;
  pad: number;
  aspect: number;
  tiers: Record<string, { width: number }>;
}

const AHEAD = 4;

export class LoopPlayer {
  private blobs: (Blob | null)[];
  private bitmaps = new Map<number, ImageBitmap>();
  private decoding = new Set<number>();
  private abort = new AbortController();
  private raf = 0;
  private playing = false;
  private shown = -1;
  private start = 0;
  private offset = 0; // frame to resume from after a pause
  private ctx: CanvasRenderingContext2D;
  private loadedAll = false;
  private disposed = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly manifest: LoopManifest,
    private readonly base: string,
    private readonly tier: string,
    private readonly onFirstFrame: () => void,
  ) {
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("2D canvas unavailable");
    this.ctx = ctx;
    this.blobs = new Array<Blob | null>(manifest.count).fill(null);
    const width = manifest.tiers[tier]!.width;
    canvas.width = width;
    canvas.height = Math.round(width / manifest.aspect);
  }

  /** Downloads every frame (in order, bounded concurrency). Resolves when all are in memory. */
  async load(concurrency = 6) {
    let next = 0;
    const worker = async () => {
      while (next < this.manifest.count && !this.disposed) {
        const i = next++;
        const url = `${this.base}/${this.tier}/f${String(i + 1).padStart(this.manifest.pad, "0")}.webp`;
        const res = await fetch(url, { signal: this.abort.signal });
        if (!res.ok) throw new Error(`frame ${i + 1}: ${res.status}`);
        this.blobs[i] = await res.blob();
      }
    };
    await Promise.all(Array.from({ length: concurrency }, worker));
    this.loadedAll = !this.disposed;
    if (this.loadedAll && this.playing) this.kick();
  }

  play() {
    if (this.playing || this.disposed) return;
    this.playing = true;
    this.start = performance.now() - (this.offset / this.manifest.fps) * 1000;
    this.kick();
  }

  pause() {
    if (!this.playing) return;
    this.playing = false;
    this.offset = Math.max(0, this.shown);
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    // Keep only the frame on screen's neighbours: a paused stage holds no decoded backlog.
    for (const [i, bmp] of this.bitmaps) if (i !== this.shown) { bmp.close(); this.bitmaps.delete(i); }
  }

  dispose() {
    this.disposed = true;
    this.pause();
    this.abort.abort();
    for (const bmp of this.bitmaps.values()) bmp.close();
    this.bitmaps.clear();
    this.blobs = [];
  }

  private kick() {
    if (!this.raf && this.playing && this.loadedAll) this.raf = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    this.raf = 0;
    if (!this.playing || this.disposed) return;
    const n = this.manifest.count;
    const frame = Math.floor(((now - this.start) / 1000) * this.manifest.fps) % n;
    for (let k = 0; k <= AHEAD; k++) this.decode((frame + k) % n);
    const bmp = this.bitmaps.get(frame);
    if (bmp && frame !== this.shown) {
      this.ctx.drawImage(bmp, 0, 0, this.canvas.width, this.canvas.height);
      if (this.shown < 0) this.onFirstFrame();
      this.shown = frame;
      // Free everything that is not the current frame or about to be shown.
      for (const [i, b] of this.bitmaps) {
        const ahead = (i - frame + n) % n;
        if (ahead > AHEAD) { b.close(); this.bitmaps.delete(i); }
      }
    }
    this.kick();
  };

  private decode(i: number) {
    if (this.bitmaps.has(i) || this.decoding.has(i)) return;
    const blob = this.blobs[i];
    if (!blob) return;
    this.decoding.add(i);
    createImageBitmap(blob).then(
      (bmp) => {
        this.decoding.delete(i);
        if (this.disposed) bmp.close();
        else this.bitmaps.set(i, bmp);
      },
      () => this.decoding.delete(i),
    );
  }
}
