import { motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { useEffect, type MutableRefObject, type RefObject } from "react";
import { profile } from "../../data/profile";
import type { PortraitPointer } from "../three/PortraitScene";

function Caption() {
  return (
    <div className="glass-strong rounded-2xl px-5 py-3.5 text-center">
      <p className="font-display text-base font-semibold text-platinum">{profile.name}</p>
      <p className="mt-0.5 font-mono text-[10.5px] uppercase tracking-[0.2em] text-gold">QA · AI · Full Stack</p>
    </div>
  );
}

export interface PortraitCardProps {
  /** The card element: the hero's WebGL canvas renders the 3D portrait exactly over it. */
  cardRef: RefObject<HTMLDivElement | null>;
  /** The caption plate; in WebGL mode the 3D scene moves it every frame to follow the card. */
  captionRef: RefObject<HTMLDivElement | null>;
  pointer: MutableRefObject<PortraitPointer>;
  /** The 3D portrait is being rendered by the hero canvas. */
  webgl: boolean;
  /** The 3D portrait's first frame is on screen: the DOM photo layer can hide. */
  ready3D: boolean;
}

/**
 * The real profile photograph in a glass frame with 3D depth.
 *
 * - Capable GPUs: the hero's single WebGL canvas renders the unaltered photo inside a physical frame
 *   with real perspective, lighting and glass reflections, in a viewport tracking this card.
 * - Reduced motion, software rendering or no WebGL: the DOM card below, with CSS 3D parallax.
 * The DOM <img> always stays in the document as the accessible, LCP-friendly source of truth.
 */
export function PortraitCard({ cardRef, captionRef, pointer, webgl, ready3D }: PortraitCardProps) {
  const reduce = useReducedMotion() ?? false;
  const domMotion = !reduce && !webgl;

  const mx = useMotionValue(0); // -1..1
  const my = useMotionValue(0);
  const spring = { stiffness: 140, damping: 18, mass: 0.6 };
  const rotY = useSpring(useTransform(mx, [-1, 1], [-14, 14]), spring);
  const rotX = useSpring(useTransform(my, [-1, 1], [10, -10]), spring);
  const shiftX = useSpring(useTransform(mx, [-1, 1], [-10, 10]), spring);
  const shiftY = useSpring(useTransform(my, [-1, 1], [-8, 8]), spring);
  const lift = useSpring(0, spring);
  const glareX = useTransform(mx, [-1, 1], [15, 85]);
  const glareY = useTransform(my, [-1, 1], [10, 90]);
  const glare = useMotionTemplate`radial-gradient(420px circle at ${glareX}% ${glareY}%, rgba(255,255,255,0.22), transparent 45%)`;

  useEffect(() => {
    if (reduce) return;
    const fine = window.matchMedia("(pointer: fine)").matches;
    const p = pointer.current;
    const el = cardRef.current;

    if (!fine) {
      // Touch: follow a finger dragged across the card; otherwise sway slowly on its own.
      p.autoSway = true;
      let raf = 0;
      if (!webgl) {
        const t0 = performance.now();
        const loop = (t: number) => {
          const s = (t - t0) / 1000;
          mx.set(Math.sin(s * 0.6) * 0.45);
          my.set(Math.cos(s * 0.5) * 0.3);
          raf = requestAnimationFrame(loop);
        };
        raf = requestAnimationFrame(loop);
      }
      const onTouch = (e: PointerEvent) => {
        if (!el || e.pointerType === "mouse") return;
        const r = el.getBoundingClientRect();
        p.autoSway = false;
        p.near = true;
        p.x = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
        p.y = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
      };
      const release = () => {
        p.autoSway = true;
        p.near = false;
      };
      if (webgl && el) {
        el.addEventListener("pointerdown", onTouch, { passive: true });
        el.addEventListener("pointermove", onTouch, { passive: true });
        el.addEventListener("pointerup", release);
        el.addEventListener("pointercancel", release);
        el.addEventListener("pointerleave", release);
      }
      return () => {
        cancelAnimationFrame(raf);
        if (el) {
          el.removeEventListener("pointerdown", onTouch);
          el.removeEventListener("pointermove", onTouch);
          el.removeEventListener("pointerup", release);
          el.removeEventListener("pointercancel", release);
          el.removeEventListener("pointerleave", release);
        }
      };
    }

    const onMove = (e: PointerEvent) => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      // Track across the whole viewport, saturating near the card.
      const x = Math.max(-1, Math.min(1, (e.clientX - cx) / (window.innerWidth / 2)));
      const y = Math.max(-1, Math.min(1, (e.clientY - cy) / (window.innerHeight / 2)));
      const near = Math.abs(e.clientX - cx) < r.width / 1.6 && Math.abs(e.clientY - cy) < r.height / 1.6;
      p.x = x;
      p.y = y;
      p.near = near;
      if (!webgl) {
        mx.set(x);
        my.set(y);
        lift.set(near ? 40 : 0);
      }
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [reduce, webgl, mx, my, lift, pointer, cardRef]);

  const show3D = webgl && ready3D;

  return (
    <div
      ref={cardRef}
      className="relative mx-auto w-full max-w-[340px] sm:max-w-[380px] lg:max-w-[420px]"
      style={{ perspective: 1200, touchAction: webgl ? "pan-y" : undefined }}
      data-portrait={show3D ? "webgl" : "dom"}
    >
      <div
        className={domMotion ? "animate-[float_7s_ease-in-out_infinite]" : ""}
        style={{ opacity: show3D ? 0 : 1, transition: "opacity 220ms ease" }}
      >
        <motion.div
          className="relative"
          style={domMotion ? { rotateX: rotX, rotateY: rotY, z: lift, transformStyle: "preserve-3d" } : undefined}
        >
          {/* Ambient halo */}
          <div className="absolute -inset-10 -z-10 rounded-[3rem] bg-[radial-gradient(closest-side,rgba(61,139,255,0.28),transparent)] blur-2xl" />
          <div className="absolute -inset-6 -z-10 translate-y-10 rounded-[3rem] bg-[radial-gradient(closest-side,rgba(201,169,107,0.18),transparent)] blur-2xl" />

          {/* Glass frame */}
          <div className="glass relative rounded-[2rem] p-3" style={{ transformStyle: "preserve-3d" }}>
            <div className="pointer-events-none absolute inset-0 rounded-[2rem] ring-1 ring-inset ring-gold/25" />
            {/* Photo plane, lifted in Z for depth */}
            <motion.div
              className="relative overflow-hidden rounded-[1.5rem] bg-ink-3"
              style={domMotion ? { x: shiftX, y: shiftY, translateZ: 30 } : undefined}
            >
              <picture>
                <source type="image/webp" srcSet={`${profile.photo.webp.small} 480w, ${profile.photo.webp.large} 960w`} sizes="(min-width: 1024px) 420px, 80vw" />
                <img
                  src={profile.photo.jpg.large}
                  srcSet={`${profile.photo.jpg.small} 480w, ${profile.photo.jpg.large} 960w`}
                  sizes="(min-width: 1024px) 420px, 80vw"
                  alt={profile.photo.alt}
                  width={960}
                  height={960}
                  // Below the cinematic (not the first screen): normal priority, so it never competes with the LCP poster.
                  decoding="async"
                  className="aspect-[4/5] w-full scale-[1.06] object-cover object-[50%_30%]"
                  draggable={false}
                />
              </picture>
              {/* Cinematic grade around (not on) the subject: vignette + base fade */}
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_35%,transparent_55%,rgba(6,7,9,0.55))]" />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-ink/85 to-transparent" />
              {domMotion && <motion.div className="pointer-events-none absolute inset-0 mix-blend-soft-light" style={{ background: glare }} />}
            </motion.div>

            {/* Caption plate floats above the photo (DOM mode: tilts with the card) */}
            {!webgl && (
              <motion.div className="absolute -bottom-5 left-1/2 w-[86%] -translate-x-1/2" style={domMotion ? { translateZ: 70 } : undefined}>
                <Caption />
              </motion.div>
            )}
          </div>
        </motion.div>
      </div>

      {/* WebGL mode: the caption stays crisp DOM text outside the hidden photo layer; the 3D scene
          offsets it every frame so it rides on the card's lower edge. */}
      {webgl && (
        <div ref={captionRef} className="absolute -bottom-5 left-1/2 w-[86%] will-change-transform" style={{ transform: "translate3d(-50%,0,0)" }}>
          <Caption />
        </div>
      )}
    </div>
  );
}
