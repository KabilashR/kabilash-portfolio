import { useReducedMotion } from "framer-motion";
import type { PointerEvent } from "react";
import { profile } from "../data/profile";
import { Icon, Reveal, Section } from "../components/ui/primitives";

export function Certifications() {
  return (
    <Section id="certifications" eyebrow="11 — Certifications" title="Certifications">
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {profile.certifications.map((c, i) => (
          <Reveal key={c.name} delay={i * 0.06}>
            <article className="glass group relative h-full overflow-hidden rounded-3xl p-6">
              <div className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/[0.06] to-transparent transition-transform duration-1000 group-hover:translate-x-full" />
              <div className="mb-8 grid h-12 w-12 place-items-center rounded-2xl border border-gold/30 bg-gold/5">
                <svg viewBox="0 0 24 24" className="h-6 w-6 text-gold" fill="none" stroke="currentColor" strokeWidth={1.6} aria-hidden="true">
                  <circle cx="12" cy="9" r="5" />
                  <path d="m9 13.5-1.5 7L12 18l4.5 2.5-1.5-7" />
                </svg>
              </div>
              <h3 className="text-lg font-semibold">{c.name}</h3>
              <p className="mt-1 text-sm text-titanium">{c.issuer}</p>
            </article>
          </Reveal>
        ))}
      </div>
    </Section>
  );
}

/** 3D hover tilt via CSS variables (no React state per pointer move). Mouse/pen only. */
function tilt(e: PointerEvent<HTMLElement>) {
  if (e.pointerType === "touch") return;
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--rx", `${((e.clientY - r.top) / r.height - 0.5) * -8}deg`);
  e.currentTarget.style.setProperty("--ry", `${((e.clientX - r.left) / r.width - 0.5) * 10}deg`);
}
function untilt(e: PointerEvent<HTMLElement>) {
  e.currentTarget.style.setProperty("--rx", "0deg");
  e.currentTarget.style.setProperty("--ry", "0deg");
}

export function Education() {
  const reduce = useReducedMotion() ?? false;
  return (
    <Section id="education" eyebrow="04 — Education" title={<>Academic <span className="text-gold">foundation.</span></>}>
      <div className="grid gap-6 md:grid-cols-2">
        {profile.education.map((e, i) => (
          <Reveal key={e.degree} delay={i * 0.12} y={36} className="[perspective:1200px]">
            <div
              onPointerMove={reduce ? undefined : tilt}
              onPointerLeave={reduce ? undefined : untilt}
              className="group h-full"
            >
              <article
                aria-labelledby={`edu-${i}`}
                className="glass relative h-full overflow-hidden rounded-[2rem] p-7 transition-[transform,border-color,box-shadow] duration-500 ease-[var(--ease-premium)] [transform:rotateX(var(--rx,0deg))_rotateY(var(--ry,0deg))] group-hover:border-gold/30 group-hover:shadow-[0_40px_80px_-40px_rgba(201,169,107,0.35)] group-hover:[transform:rotateX(var(--rx,0deg))_rotateY(var(--ry,0deg))_translateZ(14px)] sm:p-8"
              >
                {/* Lighting: a blue (degree) or gold (school) wash, and a sheen that sweeps on hover. */}
                <div
                  aria-hidden
                  className={`pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full blur-3xl ${e.kind === "degree" ? "bg-electric/15" : "bg-gold/12"}`}
                />
                <div aria-hidden className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/[0.05] to-transparent transition-transform duration-1000 group-hover:translate-x-full" />

                <div className="relative flex items-start justify-between gap-5">
                  <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border border-gold/30 bg-gold/5 text-gold shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition-transform duration-500 group-hover:-translate-y-1">
                    <Icon name={e.kind === "degree" ? "graduation" : "school"} className="h-7 w-7" />
                  </span>
                  <div className="text-right">
                    <p className="font-display text-4xl font-semibold leading-none text-platinum sm:text-5xl">{e.score}</p>
                    <p className="mt-1.5 text-[11px] uppercase tracking-[0.2em] text-titanium">Percentage</p>
                  </div>
                </div>

                <h3 id={`edu-${i}`} className="relative mt-7 text-2xl font-semibold leading-snug">
                  {e.degree}
                </h3>
                <p className="relative mt-2 text-gold-soft">{e.institution}</p>

                <dl className="relative mt-6 grid gap-3 border-t border-white/6 pt-5 text-sm sm:grid-cols-2">
                  <div className="flex items-center gap-2.5">
                    <Icon name="pin" className="h-4 w-4 shrink-0 text-gold" />
                    <dt className="sr-only">Location</dt>
                    <dd className="text-silver/85">{e.location}</dd>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <Icon name="calendar" className="h-4 w-4 shrink-0 text-gold" />
                    <dt className="sr-only">Duration</dt>
                    <dd className="text-silver/85">{e.period}</dd>
                  </div>
                </dl>
              </article>
            </div>
          </Reveal>
        ))}
      </div>
    </Section>
  );
}
