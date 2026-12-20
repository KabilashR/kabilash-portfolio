import { useGSAP } from "@gsap/react";
import { motion, useReducedMotion } from "framer-motion";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { profile } from "../../data/profile";
import { detectGpu } from "../../lib/gpu";
import { ErrorBoundary } from "../ui/ErrorBoundary";
import { ButtonLink, Icon } from "../ui/primitives";
import type { PortraitPointer } from "../three/PortraitScene";
import { PortraitCard } from "./PortraitCard";

gsap.registerPlugin(ScrollTrigger);

import { useStage } from "../../lib/useStage";

const DeskScene = lazy(() => import("../three/DeskScene"));

export function Hero() {
  const reduce = useReducedMotion() ?? false;
  const section = useRef<HTMLElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const scrollProgress = useRef(0);
  const [inView, setInView] = useState(false);
  const gpu = useMemo(() => detectGpu(), []);
  // Without GPU acceleration, render one static frame instead of animating.
  const staticScene = reduce || gpu.software;
  const [deskReady, setDeskReady] = useState(false);
  const [deskFailed, setDeskFailed] = useState(false);
  const [portraitFailed, setPortraitFailed] = useState(false);
  // The 3D portrait rides in the desk's canvas (one WebGL context for the whole hero).
  const portrait3D = gpu.webgl && !gpu.software && !reduce && !deskFailed && !portraitFailed;
  const cardRef = useRef<HTMLDivElement>(null);
  const captionRef = useRef<HTMLDivElement>(null);
  const pointer = useRef<PortraitPointer>({ x: 0, y: 0, near: false, autoSway: false });
  const portrait = useMemo(
    () => (portrait3D ? { src: profile.photo.webp.large, track: cardRef, caption: captionRef, pointer } : null),
    [portrait3D],
  );
  // The hero sits below the opening cinematic section: create its WebGL scene when the visitor
  // approaches (or, on desktop, once the page is idle) instead of competing with the first screen.
  const stage = useStage(section, { ahead: "150% 0px", idleMountAfter: gpu.lowPower ? 0 : 2500 });
  const onDeskReady = useCallback(() => setDeskReady(true), []);
  const onDeskError = useCallback(() => setDeskFailed(true), []);
  const onPortraitError = useCallback(() => setPortraitFailed(true), []);
  // The canvas draws its own legibility grade; the CSS copy covers loading and no-WebGL.
  const cssGrade = !deskReady || deskFailed;

  // Stop the render loop entirely when the hero is off-screen.
  useEffect(() => {
    const el = section.current;
    if (!el) return;
    // Paused once only a sliver remains under the navbar (the graded bottom edge): no visible change,
    // and the next section's scenes get the GPU to themselves.
    const io = new IntersectionObserver(([e]) => setInView(Boolean(e?.isIntersecting)), { rootMargin: "-15% 0px 0px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Scroll-linked cinematic exit: camera push-in (in 3D) and content drift/fade.
  useGSAP(
    () => {
      ScrollTrigger.create({
        trigger: section.current,
        start: "top top",
        end: "bottom top",
        scrub: true,
        onUpdate: (self) => {
          scrollProgress.current = self.progress;
        },
      });
      if (!reduce) {
        // Desktop only, and only the text column: the photo never fades (no ghosting over the desk).
        gsap.matchMedia().add("(min-width: 1024px)", () => {
          gsap.to(content.current, {
            yPercent: -12,
            opacity: 0.15,
            ease: "none",
            scrollTrigger: { trigger: section.current, start: "top top", end: "bottom top", scrub: true },
          });
        });
      }
    },
    { scope: section, dependencies: [reduce] },
  );

  const fade = (delay: number) =>
    reduce
      ? {}
      : { initial: { opacity: 0, y: 28 }, animate: { opacity: 1, y: 0 }, transition: { duration: 1, delay, ease: [0.16, 1, 0.3, 1] as const } };

  return (
    <section ref={section} id="home" aria-label="Introduction" className="grain relative isolate min-h-[100svh] overflow-hidden">
      {/* 3D workspace */}
      <div
        className="absolute inset-0 -z-10"
        style={{ opacity: deskReady && !deskFailed ? 1 : 0, transition: "opacity 700ms ease" }}
      >
        {gpu.webgl && !deskFailed && stage.mount ? (
          <ErrorBoundary fallback={null} onError={onDeskError}>
            <Suspense fallback={null}>
              <DeskScene
                active={inView}
                reducedMotion={staticScene}
                scrollProgress={scrollProgress}
                lowPower={gpu.lowPower}
                portrait={portrait}
                onReady={onDeskReady}
                onPortraitError={onPortraitError}
              />
            </Suspense>
          </ErrorBoundary>
        ) : null}
      </div>
      {/* Legibility + cinematic grading layers (drawn inside the canvas once it is up) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{ opacity: cssGrade ? 1 : 0, transition: "opacity 700ms ease" }}
      >
        <div className="absolute inset-0 bg-[radial-gradient(75%_70%_at_60%_45%,transparent,rgba(6,7,9,0.55))]" />
        <div className="absolute inset-y-0 left-0 w-full bg-gradient-to-r from-ink/95 via-ink/55 to-transparent lg:w-[52%]" />
        <div className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-ink to-transparent" />
      </div>

      <div
        className="mx-auto grid min-h-[100svh] max-w-7xl items-center gap-14 px-5 pb-20 pt-32 sm:px-8 lg:grid-cols-[1.15fr_0.85fr] lg:gap-10 lg:pt-28"
      >
        <div ref={content}>
          <motion.p {...fade(0.1)} className="eyebrow mb-6 flex items-center gap-3">
            <span className="hairline inline-block w-10" /> {profile.location}
          </motion.p>
          <motion.h1 {...fade(0.2)} className="font-display text-[2.6rem] font-semibold leading-[1.02] sm:text-6xl lg:text-7xl">
            <span className="block text-titanium/90 text-[0.42em] font-medium tracking-[0.18em] mb-3">HELLO, I'M</span>
            <span className="text-metal">KABILASH R</span>
          </motion.h1>
          <motion.p {...fade(0.35)} className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-2 font-mono text-[12px] uppercase tracking-[0.2em] text-gold-soft sm:text-[13px]">
            {profile.heroTitles.map((t, i) => (
              <span key={t} className="flex items-center gap-3">
                {i > 0 && <span className="text-titanium-2" aria-hidden="true">|</span>}
                {t}
              </span>
            ))}
          </motion.p>
          <motion.p {...fade(0.5)} className="mt-7 max-w-xl text-lg leading-relaxed text-silver/85 sm:text-xl">
            {profile.heroTagline}
          </motion.p>
          <motion.div {...fade(0.65)} className="mt-10 flex flex-wrap gap-3">
            <ButtonLink to="/#projects" variant="primary">
              EXPLORE MY WORK <Icon name="arrowRight" />
            </ButtonLink>
            <ButtonLink to="/#resume" variant="gold">
              VIEW RESUME
            </ButtonLink>
            <ButtonLink to="/#contact" variant="ghost">
              CONTACT ME
            </ButtonLink>
          </motion.div>
        </div>

        <motion.div
          initial={reduce ? false : { opacity: 0, scale: 0.94, y: 30 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 1.3, delay: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="pb-8"
        >
          <PortraitCard cardRef={cardRef} captionRef={captionRef} pointer={pointer} webgl={portrait3D} ready3D={deskReady} />
        </motion.div>
      </div>

      <a
        href="#about"
        className="no-print absolute bottom-6 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-2 text-[11px] uppercase tracking-[0.3em] text-titanium hover:text-silver md:flex"
      >
        Scroll
        <span className="h-10 w-px overflow-hidden bg-white/10">
          <span className={reduce ? "block h-4 w-px bg-gold" : "block h-4 w-px animate-[scrollcue_2s_ease-in-out_infinite] bg-gold"} />
        </span>
      </a>
    </section>
  );
}
