import { useGSAP } from "@gsap/react";
import { useReducedMotion } from "framer-motion";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useEffect, useRef, useState } from "react";
import { setBackgroundCovered } from "../lib/backgroundOcclusion";
import { chooseQuality, FrameSequence, type SequenceManifest } from "../lib/frameSequence";
import { detectGpu } from "../lib/gpu";
import { markFirstScreenPainted } from "../lib/firstScreen";
import { afterIdle } from "../lib/useStage";

gsap.registerPlugin(ScrollTrigger);

const BASE = "/cinematic-frames";
const TITLE = "BEYOND THE CODE";
const SUBTITLE = "ENTER MY DIGITAL WORLD";
const TAGLINE = "Where Creativity Meets Technology";
/** Shown before the canvas has a frame, and as the still for reduced motion. */
const POSTER = { first: `${BASE}/sm/f001.webp`, firstLg: `${BASE}/lg/f001.webp`, still: `${BASE}/lg/f180.webp` };

let manifestPromise: Promise<SequenceManifest> | null = null;
function loadManifest() {
  manifestPromise ??= fetch(`${BASE}/manifest.json`).then((r) => {
    if (!r.ok) throw new Error(`manifest ${r.status}`);
    return r.json() as Promise<SequenceManifest>;
  });
  manifestPromise.catch(() => (manifestPromise = null)); // allow a retry on the next mount
  return manifestPromise;
}

/** Draws `img` to fill the canvas (object-fit: cover), centred. */
function drawCover(ctx: CanvasRenderingContext2D, img: ImageBitmap, w: number, h: number) {
  const iw = img.width;
  const ih = img.height;
  const scale = Math.max(w / iw, h / ih);
  const sw = w / scale;
  const sh = h / scale;
  ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, 0, 0, w, h);
}

/**
 * "Enter my digital world": a scroll-scrubbed cinematic image sequence on a 2D canvas.
 * Scrolling down plays the frames forward, scrolling up plays them backward (the playhead *is* the scroll
 * position). Frames load progressively (a few coarse-to-fine packs) once the section approaches; drawing happens only when the shown
 * frame changes, so an idle or off-screen section costs nothing.
 */
export function Cinematic() {
  const reduce = useReducedMotion() ?? false;
  const section = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const heading = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const glowBlue = useRef<HTMLDivElement>(null);
  const glowGold = useRef<HTMLDivElement>(null);
  const poster = useRef<HTMLImageElement>(null);
  const seq = useRef<FrameSequence | null>(null);
  const playhead = useRef({ frame: 0 });
  const repaint = useRef<() => void>(() => {});
  const [hasFrame, setHasFrame] = useState(false);
  const [near, setNear] = useState(false);

  // Start fetching when the section is within a screen, but never during the page's own load: the hero
  // and its 3D scene get the network and CPU first. Scrolling straight into the section starts it at once.
  useEffect(() => {
    const el = section.current;
    if (!el || reduce) {
      markFirstScreenPainted(); // static still: nothing to wait for
      return;
    }
    let scheduled = false;
    let started = false;
    let cancelIdle = () => {};
    let raf = 0;
    const go = () => {
      if (started) return;
      started = true;
      window.removeEventListener("scroll", go);
      markFirstScreenPainted();
      setNear(true);
    };
    // On screen at load: the poster (frame 1) is the page's first and largest paint. Fetch the packs only
    // once it is on screen, so megabytes of frames never compete with it; a scroll starts them at once.
    const afterPosterPaint = () => {
      window.addEventListener("scroll", go, { passive: true, once: true });
      const img = poster.current;
      // decode() even when complete: with decoding="async" a loaded image can still miss the next paint.
      const decoded = img ? img.decode().catch(() => undefined) : Promise.resolve();
      void decoded.then(() => {
        raf = requestAnimationFrame(() => (raf = requestAnimationFrame(go)));
      });
    };
    const schedule = () => {
      cancelIdle = afterIdle(go, 600);
    };
    const io = new IntersectionObserver(
      ([e]) => {
        const onScreen = Boolean(e?.isIntersecting) && e!.boundingClientRect.top < window.innerHeight;
        if (!onScreen) markFirstScreenPainted(); // e.g. a deep link further down: the poster is not the first screen
        if (!e?.isIntersecting) return;
        if (onScreen) return afterPosterPaint();
        if (scheduled) return;
        scheduled = true;
        if (document.readyState === "complete") schedule();
        else window.addEventListener("load", schedule, { once: true });
      },
      { rootMargin: "100% 0px" },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelIdle();
      cancelAnimationFrame(raf);
      started = true; // a pending decode must not start the packs after unmount
      window.removeEventListener("load", schedule);
      window.removeEventListener("scroll", go);
    };
  }, [reduce]);

  // Sequence + canvas painter. All per-frame work lives in refs: no React re-render while scrolling.
  useEffect(() => {
    const cvs = canvas.current;
    if (!near || reduce || !cvs) return;
    const ctx = cvs.getContext("2d", { alpha: false });
    if (!ctx) return;
    let disposed = false;
    let raf = 0;
    let shown: ImageBitmap | null = null;
    let w = 0;
    let h = 0;

    const paint = () => {
      raf = 0;
      const s = seq.current;
      if (!s || !w || !h) return;
      const frame = playhead.current.frame * (s.length - 1);
      s.setFocus(frame);
      const img = s.nearest(frame);
      // Same image as last time (duplicate frame, or the next one not decoded yet): leave the canvas as is.
      if (!img || img === shown) return;
      drawCover(ctx, img, w, h);
      if (!shown) setHasFrame(true);
      shown = img;
    };
    const request = () => {
      if (!raf && !disposed) raf = requestAnimationFrame(paint);
    };
    repaint.current = request;

    const resize = () => {
      const r = cvs.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const nw = Math.max(1, Math.round(r.width * dpr));
      const nh = Math.max(1, Math.round(r.height * dpr));
      if (nw === w && nh === h) return;
      w = cvs.width = nw;
      h = cvs.height = nh;
      ctx.imageSmoothingQuality = "medium";
      shown = null; // resizing clears the canvas: repaint
      request();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(cvs);

    loadManifest()
      .then((m) => {
        if (disposed) return;
        const { tier, step } = chooseQuality(window.innerWidth, window.devicePixelRatio || 1, detectGpu().software);
        // A few large packs in parallel: enough to fill the connection, few enough that the first
        // (whole-range) pack is not starved of bandwidth.
        const s = new FrameSequence(m, BASE, tier, step, request, tier === "lg" ? 3 : 2);
        seq.current = s;
        s.setFocus(playhead.current.frame * (s.length - 1));
        s.start();
        resize();
      })
      .catch(() => {
        /* the poster image stays visible */
      });

    return () => {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
      seq.current?.dispose();
      seq.current = null;
      repaint.current = () => {};
    };
  }, [near, reduce]);

  // Scroll choreography: playhead, heading, lights and progress rail all scrub with the section.
  useGSAP(
    () => {
      if (reduce) return;
      const trigger = { trigger: section.current, start: "top top", end: "bottom bottom" } as const;

      // While the pinned stage fills the viewport, the site-wide 3D background behind it is invisible:
      // tell it to stop rendering until the stage scrolls away.
      const cover = (self: ScrollTrigger) => setBackgroundCovered(window.scrollY < self.end - 1);
      ScrollTrigger.create({
        ...trigger,
        onRefresh: cover,
        onUpdate: cover,
        onLeave: () => setBackgroundCovered(false),
        onEnterBack: () => setBackgroundCovered(true),
      });

      // Light smoothing (0.35 s) turns wheel steps into a continuous camera move; reverses exactly on scroll up.
      gsap.to(playhead.current, { frame: 1, ease: "none", scrollTrigger: { ...trigger, scrub: 0.35 }, onUpdate: () => repaint.current() });

      const chars = heading.current?.querySelectorAll<HTMLElement>("[data-char]") ?? [];
      const sub = heading.current?.querySelectorAll<HTMLElement>("[data-sub]") ?? [];
      // Cinematic title entrance: letters rise out of depth when the section arrives.
      gsap
        .timeline({ scrollTrigger: { trigger: section.current, start: "top 75%", toggleActions: "play none none reverse" } })
        .from(chars, { opacity: 0, yPercent: 90, rotateX: -80, duration: 1.1, ease: "expo.out", stagger: 0.028 })
        .from(sub, { opacity: 0, y: 18, duration: 1, ease: "expo.out", stagger: 0.15 }, 0.35);

      const tl = gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: { ...trigger, scrub: true } });
      tl.to(heading.current, { yPercent: -45, scale: 1.12, opacity: 0, duration: 0.3 }, 0.08)
        .fromTo(glowBlue.current, { xPercent: -10, opacity: 0.55 }, { xPercent: 12, opacity: 0.9, duration: 1 }, 0)
        .fromTo(glowGold.current, { xPercent: 10, opacity: 0.35 }, { xPercent: -10, opacity: 0.75, duration: 1 }, 0)
        .fromTo(rail.current, { scaleX: 0 }, { scaleX: 1, duration: 1 }, 0);

      return () => setBackgroundCovered(false);
    },
    { scope: section, dependencies: [reduce] },
  );

  const words = TITLE.split(" ");

  return (
    <section
      ref={section}
      id="digital-world"
      aria-labelledby="digital-world-title"
      data-cinematic={reduce ? "static" : "scroll"}
      className={reduce ? "relative" : "relative h-[280svh] md:h-[340vh]"}
    >
      <div className={(reduce ? "relative h-[100svh] min-h-[560px]" : "sticky top-0 h-[100svh]") + " overflow-hidden bg-ink"}>
        {/* Frame stage. Landscape: full-bleed. Portrait phones: a 5:4 window so the scene is not cropped to a sliver. */}
        <div className="absolute inset-0 [@media(max-aspect-ratio:1/1)]:inset-x-0 [@media(max-aspect-ratio:1/1)]:top-[34%] [@media(max-aspect-ratio:1/1)]:bottom-auto [@media(max-aspect-ratio:1/1)]:aspect-[5/4] [@media(max-aspect-ratio:1/1)]:[mask-image:linear-gradient(to_bottom,transparent,#000_14%,#000_86%,transparent)]">
          <img
            ref={poster}
            src={reduce ? POSTER.still : POSTER.first}
            srcSet={reduce ? undefined : `${POSTER.first} 854w, ${POSTER.firstLg} 1280w`}
            sizes="100vw"
            alt=""
            aria-hidden
            decoding="async"
            // The opening image of the page: fetched first, never lazily.
            loading="eager"
            fetchPriority="high"
            className="absolute inset-0 h-full w-full object-cover transition-opacity duration-300"
            style={{ opacity: hasFrame ? 0 : 1 }}
          />
          {!reduce && <canvas ref={canvas} aria-hidden className="absolute inset-0 h-full w-full" />}
        </div>

        {/* Lighting and grade: blue and gold practicals, vignette, and fades into the neighbouring sections. */}
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div ref={glowBlue} className="absolute -left-[15%] top-[10%] h-[70%] w-[60%] rounded-full bg-[radial-gradient(closest-side,rgba(61,139,255,0.28),transparent)] mix-blend-screen" />
          <div ref={glowGold} className="absolute -right-[10%] bottom-[5%] h-[60%] w-[50%] rounded-full bg-[radial-gradient(closest-side,rgba(201,169,107,0.22),transparent)] mix-blend-screen" />
          <div className="absolute inset-0 bg-[radial-gradient(120%_85%_at_50%_45%,transparent_45%,rgba(6,7,9,0.85)_100%)]" />
          <div className="absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-ink to-transparent" />
          <div className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-ink to-transparent" />
        </div>

        {/* Title. The h2 carries the readable text; per-letter spans are presentation only. */}
        <div
          ref={heading}
          className="absolute inset-x-0 top-[14%] z-10 px-5 text-center will-change-transform [@media(min-aspect-ratio:1/1)]:top-1/2 [@media(min-aspect-ratio:1/1)]:-translate-y-1/2"
          style={{ perspective: "900px" }}
        >
          <div aria-hidden className="absolute inset-x-[4%] -inset-y-20 -z-10 bg-[radial-gradient(closest-side,rgba(6,7,9,0.6),transparent)]" />
          <h2
            id="digital-world-title"
            aria-label={TITLE}
            className="font-display text-[clamp(2rem,7vw,5.75rem)] font-semibold leading-[0.95] tracking-[0.04em] text-platinum [text-shadow:0_0_40px_rgba(61,139,255,0.35),0_2px_24px_rgba(0,0,0,0.6)]"
          >
            {words.map((word, w) => (
              <span key={w} aria-hidden className="inline-block whitespace-nowrap">
                {Array.from(word).map((c, i) => (
                  <span key={i} data-char className="inline-block [transform-style:preserve-3d]">
                    {c}
                  </span>
                ))}
                {w < words.length - 1 && <span className="inline-block w-[0.3em]" />}
              </span>
            ))}
          </h2>
          <p data-sub className="mt-6 font-display text-base font-medium uppercase tracking-[0.35em] text-gold-soft sm:text-xl">
            {SUBTITLE}
          </p>
          <p data-sub className="mt-3 text-sm text-silver/80 sm:text-base">{TAGLINE}</p>
        </div>

        {/* Scroll progress rail */}
        {!reduce && (
          <div aria-hidden className="absolute bottom-8 left-1/2 z-10 h-px w-40 -translate-x-1/2 bg-white/10 sm:w-56">
            <div ref={rail} className="h-full origin-left bg-gradient-to-r from-electric via-electric-soft to-gold" style={{ transform: "scaleX(0)" }} />
          </div>
        )}
      </div>
    </section>
  );
}
