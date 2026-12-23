import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { profile } from "../data/profile";
import { whenFirstScreenPainted } from "../lib/firstScreen";
import { afterIdle } from "../lib/useStage";
import { ErrorBoundary } from "../components/ui/ErrorBoundary";
import { detectGpu } from "../lib/gpu";
import { cx, Reveal, Section } from "../components/ui/primitives";
import { logoDataUrl, TECH_LOGOS } from "../components/skills/techLogos";
import type { LogoInput, TechLogoTile } from "../components/three/TechLogos3D";

const loadTechLogos3D = () => import("../components/three/TechLogos3D");
const TechLogos3D = lazy(loadTechLogos3D);

const FULL_TURN = Math.PI * 2;

export function Skills() {
  const gpu = useMemo(() => detectGpu(), []);
  const prefersReduced = useReducedMotion() ?? false;
  // Software rasterisers cannot sustain 17 live WebGL views: they get the official 2D marks instead.
  const use3D = gpu.webgl && !gpu.software;
  const wallRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [mounted3D, setMounted3D] = useState(false);
  const [ready3D, setReady3D] = useState(false);
  const invalidate = useRef<() => void>(() => {});

  // One entry per skill name (some skills belong to several categories).
  const all = useMemo(() => {
    const map = new Map<string, { name: string; description: string; groups: string[] }>();
    for (const g of profile.skills) {
      for (const s of g.items) {
        const existing = map.get(s.name);
        if (existing) existing.groups.push(g.title);
        else map.set(s.name, { name: s.name, description: s.description, groups: [g.title] });
      }
    }
    return map;
  }, []);
  const [selected, setSelected] = useState<string>("Playwright");
  const detail = all.get(selected);

  // Only logos whose skill exists in the profile are shown, so the wall can never drift from the data.
  const tiles = useMemo<TechLogoTile[]>(
    () =>
      TECH_LOGOS.filter((logo) => all.has(logo.name)).map((logo) => ({
        logo,
        track: { current: null },
        input: { hover: false, px: 0, py: 0, spin: 0, selected: false } satisfies LogoInput,
      })),
    [all],
  );

  useEffect(() => {
    for (const t of tiles) t.input.selected = t.logo.name === selected;
    invalidate.current();
  }, [selected, tiles]);

  // Warm everything up in idle time long before the wall is reached: fetch the 3D chunk and
  // extrude the logo geometry a few marks at a time, so nothing blocks the main thread on arrival.
  useEffect(() => {
    if (!use3D) return;
    const abort = new AbortController();
    let cancelIdle = () => {};
    // Not before the first screen has painted: on a slow phone extrusion would otherwise compete with it.
    void whenFirstScreenPainted().then(() => {
      if (abort.signal.aborted) return;
      cancelIdle = afterIdle(() => {
        void loadTechLogos3D();
        void import("../components/three/shared/logoModels").then((m) => m.prebuildLogoModels(TECH_LOGOS, abort.signal));
      }, 300);
    });
    return () => {
      abort.abort();
      cancelIdle();
    };
  }, [use3D]);

  useEffect(() => {
    const el = wallRef.current;
    if (!el) return;
    // Mount (and compile shaders) a full screen ahead; render only while actually on screen.
    const near = new IntersectionObserver(([e]) => e?.isIntersecting && setMounted3D(true), { rootMargin: "100% 0px" });
    const visible = new IntersectionObserver(([e]) => setInView(Boolean(e?.isIntersecting)), { rootMargin: "60px" });
    near.observe(el);
    visible.observe(el);
    // Or earlier, in idle time after load, so WebGL context creation never lands mid-scroll.
    // (Desktop only: on phones the extra context would cost memory for a section many never reach.)
    const cancelIdle = use3D && !gpu.lowPower ? afterIdle(() => setMounted3D(true), 3000) : () => undefined;
    return () => {
      near.disconnect();
      visible.disconnect();
      cancelIdle();
    };
  }, [use3D, gpu.lowPower]);

  const onReady = useCallback((fn: () => void) => {
    invalidate.current = fn;
    setReady3D(true);
  }, []);

  const enter = (input: LogoInput) => {
    if (!input.hover) input.spin += FULL_TURN;
    input.hover = true;
    invalidate.current();
  };
  const leave = (input: LogoInput) => {
    input.hover = false;
    input.px = 0;
    input.py = 0;
    invalidate.current();
  };
  const move = (input: LogoInput, e: ReactPointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    input.px = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
    input.py = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
    invalidate.current();
  };

  const show3D = use3D && ready3D;

  return (
    <Section
      id="skills"
      eyebrow="05 — Technical skills"
      title="A toolkit for building and breaking software"
      intro="Hover or tap a technology to spin and tilt it, select it for details, or browse every skill by category."
    >
      <div className="grid gap-8 lg:grid-cols-[1fr_1fr]">
        <Reveal>
          <div className="glass relative overflow-hidden rounded-[2rem]">
            <div className="relative">
              <div
                ref={wallRef}
                className="flex flex-wrap justify-center gap-2.5 p-4 sm:gap-3 sm:p-6"
                role="group"
                aria-label="Technologies"
                data-logos={show3D ? "webgl" : "2d"}
              >
                {tiles.map((t) => {
                  const isSel = selected === t.logo.name;
                  const src = logoDataUrl(t.logo);
                  return (
                    <button
                      key={t.logo.name}
                      type="button"
                      data-testid="tech-logo"
                      aria-pressed={isSel}
                      aria-label={`${t.logo.name}: show details`}
                      onClick={() => setSelected(t.logo.name)}
                      onPointerEnter={() => enter(t.input)}
                      onPointerMove={(e) => move(t.input, e)}
                      onPointerLeave={() => leave(t.input)}
                      onPointerCancel={() => leave(t.input)}
                      onFocus={(e) => e.currentTarget.matches(":focus-visible") && enter(t.input)}
                      onBlur={() => leave(t.input)}
                      style={{ touchAction: "pan-y" }}
                      className={cx(
                        "group flex w-[calc((100%-1.25rem)/3)] cursor-pointer flex-col items-center rounded-2xl border p-1.5 pb-2.5 transition-colors sm:w-[calc((100%-2.25rem)/4)] xl:w-[calc((100%-3rem)/5)]",
                        isSel ? "border-gold/50 bg-gold/[0.06]" : "border-white/6 bg-white/[0.015] hover:border-white/15",
                      )}
                    >
                      <span ref={(el) => void (t.track.current = el)} className="relative block aspect-square w-full">
                        {!show3D &&
                          (src ? (
                            <img
                              src={src}
                              alt=""
                              className="absolute inset-[24%] h-[52%] w-[52%] object-contain transition-transform duration-300 group-hover:scale-110"
                              draggable={false}
                            />
                          ) : (
                            <span aria-hidden="true" className="absolute inset-[24%] grid place-items-center rounded-xl border border-electric/40 font-mono text-sm text-electric">
                              SQL
                            </span>
                          ))}
                      </span>
                      <span className={cx("text-xs font-medium", isSel ? "text-gold-soft" : "text-silver/80")}>{t.logo.name}</span>
                    </button>
                  );
                })}
              </div>
              {use3D && mounted3D && (
                <ErrorBoundary fallback={null} onError={() => setReady3D(false)}>
                  <Suspense fallback={null}>
                    <TechLogos3D tiles={tiles} active={inView} reducedMotion={prefersReduced} onReady={onReady} />
                  </Suspense>
                </ErrorBoundary>
              )}
            </div>
            <div className="border-t border-white/6 p-6" aria-live="polite">
              <AnimatePresence mode="wait">
                {detail && (
                  <motion.div key={detail.name} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }}>
                    <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-gold">{detail.groups.join(" · ")}</p>
                    <h3 className="mt-1 text-2xl font-semibold">{detail.name}</h3>
                    <p className="mt-2 text-silver/80">{detail.description}</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </Reveal>

        <div className="grid content-start gap-4 sm:grid-cols-2">
          {profile.skills.map((g, i) => (
            <Reveal key={g.id} delay={(i % 4) * 0.05}>
              <div className="glass h-full rounded-3xl p-5">
                <h3 className="font-mono text-[11px] uppercase tracking-[0.2em] text-titanium">{g.title}</h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  {g.items.map((s) => (
                    <button
                      key={s.name}
                      type="button"
                      onClick={() => setSelected(s.name)}
                      aria-pressed={selected === s.name}
                      className={cx(
                        "chip cursor-pointer transition-colors",
                        selected === s.name ? "!border-gold/50 !bg-gold/10 !text-gold-soft" : "hover:!border-white/25 hover:!text-platinum",
                      )}
                    >
                      {s.name}
                    </button>
                  ))}
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </Section>
  );
}
