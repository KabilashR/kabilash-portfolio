import { useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { profile } from "../../data/profile";
import { detectGpu } from "../../lib/gpu";
import { getFrameStore, LoopPlayer, type LoopManifest } from "../../lib/loopPlayer";
import { cx, Icon, Reveal } from "../ui/primitives";

/** The original telephone loop: every frame, in order, at 20 fps (see scripts/build-media.mjs). */
const FRAMES = "/telephone-animation/frames";
const ANIM_SM = "/telephone-animation/telephone-192.webp";
const POSTER = "/telephone-animation/poster.webp";

/**
 * Plays only while on screen: off-screen (and with reduced motion) the still poster is shown, so the
 * browser is not decoding an animation nobody can see.
 */
function usePlaying<T extends Element>(reduce: boolean) {
  const ref = useRef<T>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || reduce) return;
    const io = new IntersectionObserver(([e]) => setVisible(Boolean(e?.isIntersecting)), { rootMargin: "120px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [reduce]);
  return [ref, visible && !reduce] as const;
}

/** 3D hover tilt driven by CSS variables (no React state per pointer move). Mouse/pen only. */
function tiltHandlers(enabled: boolean) {
  if (!enabled) return {};
  return {
    onPointerMove(e: PointerEvent<HTMLElement>) {
      if (e.pointerType === "touch") return;
      const r = e.currentTarget.getBoundingClientRect();
      e.currentTarget.style.setProperty("--rx", `${(((e.clientY - r.top) / r.height) - 0.5) * -10}deg`);
      e.currentTarget.style.setProperty("--ry", `${(((e.clientX - r.left) / r.width) - 0.5) * 12}deg`);
    },
    onPointerLeave(e: PointerEvent<HTMLElement>) {
      e.currentTarget.style.setProperty("--rx", "0deg");
      e.currentTarget.style.setProperty("--ry", "0deg");
    },
  };
}

const callLabel = `Call ${profile.name} at ${profile.contact.phoneDisplay}`;

let manifestPromise: Promise<LoopManifest> | null = null;
function loadManifest() {
  manifestPromise ??= fetch(`${FRAMES}/manifest.json`).then((r) => {
    if (!r.ok) throw new Error(`manifest ${r.status}`);
    return r.json() as Promise<LoopManifest>;
  });
  manifestPromise.catch(() => (manifestPromise = null));
  return manifestPromise;
}

/**
 * The large animation on a canvas. Frames download the first time the stage comes into view (960 px on
 * wider screens, 640 px on phones) and stay cached for the session; playback starts with the first
 * frame, pauses whenever the stage leaves the viewport or the tab is hidden, and resumes where it left
 * off. Until a frame is drawn (and with reduced motion) the still poster shows instead.
 */
function TelephoneCanvas({ playing, className }: { playing: boolean; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const player = useRef<LoopPlayer | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  // One effect owns the whole lifecycle while the stage is in view: create the player on first use,
  // play, follow tab visibility, and pause on exit. Every entry into the viewport re-runs it, so the
  // animation always resumes; a failed manifest request is retried on the next entry instead of
  // leaving the stage on its poster for good. StrictMode's extra mount/unmount is harmless: cleanup
  // only pauses, and the player is created once per mounted canvas.
  useEffect(() => {
    const cvs = canvas.current;
    if (!playing || !cvs) return;
    let cancelled = false;
    const onVisibility = () => {
      if (document.hidden) player.current?.pause();
      else if (!cancelled) player.current?.play();
    };
    loadManifest()
      .then((m) => {
        if (cancelled) return;
        if (!player.current) {
          const tier = window.innerWidth >= 768 && !detectGpu().software ? "lg" : "sm";
          player.current = new LoopPlayer(cvs, getFrameStore(m, FRAMES, tier), () => setReady(true));
        }
        setFailed(false);
        if (!document.hidden) player.current.play();
        document.addEventListener("visibilitychange", onVisibility);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
      player.current?.pause();
    };
  }, [playing]);

  // Free decoded frames when the stage unmounts (the downloaded frames stay cached for the session).
  useEffect(
    () => () => {
      player.current?.dispose();
      player.current = null;
    },
    [],
  );

  const showCanvas = ready && !failed;
  return (
    <>
      <img
        src={POSTER}
        alt=""
        width={960}
        height={540}
        loading="lazy"
        decoding="async"
        className={cx(className, "absolute inset-0 transition-opacity duration-300", showCanvas && "opacity-0")}
      />
      <canvas ref={canvas} aria-hidden className={cx(className, "absolute inset-0 transition-opacity duration-300", !showCanvas && "opacity-0")} />
    </>
  );
}

/** "Let's connect": a large stage for the original telephone animation, placed just before Contact. */
export function TelephoneSection() {
  const reduce = useReducedMotion() ?? false;
  const [ref, playing] = usePlaying<HTMLAnchorElement>(reduce);
  return (
    <section id="connect" aria-labelledby="connect-title" className="relative mx-auto w-full max-w-7xl overflow-x-clip px-5 pb-4 pt-24 sm:px-8 md:pt-32">
      <Reveal className="mx-auto mb-12 max-w-3xl text-center md:mb-16">
        <p className="eyebrow mb-4">Get in touch</p>
        <h2
          id="connect-title"
          className="font-display text-[clamp(2.5rem,8vw,6rem)] font-semibold leading-[0.95] tracking-[0.04em] text-platinum [text-shadow:0_0_40px_rgba(61,139,255,0.3)]"
        >
          LET'S CONNECT
        </h2>
        <p className="mt-5 text-base leading-relaxed text-gold-soft md:text-lg">One Call. One Conversation. Endless Possibilities.</p>
      </Reveal>

      <Reveal delay={0.1} y={40} className="relative mx-auto max-w-5xl">
        {/* Practical lights behind the stage and a soft floor reflection under it. */}
        <div aria-hidden className="pointer-events-none absolute -inset-x-[12%] -inset-y-[18%] -z-10">
          <div className="absolute left-0 top-[10%] h-[70%] w-[55%] bg-[radial-gradient(closest-side,rgba(61,139,255,0.22),transparent)]" />
          <div className="absolute right-0 top-[25%] h-[70%] w-[55%] bg-[radial-gradient(closest-side,rgba(201,169,107,0.2),transparent)]" />
          <div className="absolute inset-x-[18%] bottom-0 h-[22%] bg-[radial-gradient(closest-side,rgba(201,169,107,0.18),transparent)]" />
        </div>
        <a
          ref={ref}
          href={profile.contact.phoneHref}
          aria-label={callLabel}
          data-telephone="connect"
          {...tiltHandlers(!reduce)}
          className="group block [perspective:1400px] focus-visible:outline-none"
        >
          <div className="glass relative overflow-hidden rounded-[2rem] p-2 shadow-[0_60px_120px_-50px_rgba(0,0,0,0.9)] transition-[transform,border-color,box-shadow] duration-500 ease-[var(--ease-premium)] [transform:rotateX(var(--rx,0deg))_rotateY(var(--ry,0deg))] group-hover:border-gold/40 group-hover:shadow-[0_60px_120px_-40px_rgba(201,169,107,0.35),0_0_0_1px_rgba(61,139,255,0.15)] group-hover:[transform:rotateX(var(--rx,0deg))_rotateY(var(--ry,0deg))_translateZ(24px)] group-focus-visible:border-gold/70 sm:p-3">
            <div className="relative aspect-video overflow-hidden rounded-[1.6rem] bg-ink">
              <TelephoneCanvas playing={playing} className="h-full w-full object-cover" />
              <div aria-hidden className="pointer-events-none absolute inset-0 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06),inset_0_-90px_90px_-60px_rgba(6,7,9,0.95)]" />
              <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(55%_60%_at_50%_100%,rgba(201,169,107,0.2),transparent_70%)] opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
              {/* Call chip, raised off the stage in depth. */}
              <span className="absolute bottom-4 left-1/2 inline-flex -translate-x-1/2 items-center gap-3 whitespace-nowrap rounded-full border border-gold/40 bg-ink/70 px-5 py-2.5 text-sm text-platinum backdrop-blur-md transition duration-500 group-hover:border-gold group-hover:bg-ink/85 sm:bottom-6 sm:text-base">
                <Icon name="phone" className="h-4 w-4 text-gold" />
                {profile.contact.phoneDisplay}
                <Icon name="arrowUpRight" className="h-4 w-4 text-titanium transition group-hover:text-gold" />
              </span>
            </div>
          </div>
        </a>
      </Reveal>
    </section>
  );
}

/** Footer: a compact thumbnail of the same animation beside a call link. */
export function TelephoneBadge({ className }: { className?: string }) {
  const reduce = useReducedMotion() ?? false;
  const [ref, playing] = usePlaying<HTMLAnchorElement>(reduce);
  return (
    <a
      ref={ref}
      href={profile.contact.phoneHref}
      aria-label={callLabel}
      data-telephone="footer"
      {...tiltHandlers(!reduce)}
      className={cx("group inline-flex items-center gap-3 hover:text-platinum [perspective:600px]", className)}
    >
      <span className="relative block h-11 w-20 overflow-hidden rounded-lg border border-white/10 bg-ink transition duration-300 ease-[var(--ease-premium)] [transform:rotateX(var(--rx,0deg))_rotateY(var(--ry,0deg))] group-hover:border-gold/50 group-hover:shadow-[0_8px_24px_-8px_rgba(201,169,107,0.6)] group-hover:[transform:rotateX(var(--rx,0deg))_rotateY(var(--ry,0deg))_scale(1.12)]">
        <img src={playing ? ANIM_SM : POSTER} alt="" width={80} height={45} loading="lazy" decoding="async" className="h-full w-full object-cover" />
      </span>
      <span className="inline-flex items-center gap-2">
        <Icon name="phone" /> Call
      </span>
    </a>
  );
}
