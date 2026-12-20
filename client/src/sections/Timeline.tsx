import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useReducedMotion } from "framer-motion";
import { useRef } from "react";
import { timeline } from "../data/profile";
import { Section } from "../components/ui/primitives";

gsap.registerPlugin(ScrollTrigger);

export function Timeline() {
  const root = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();

  useGSAP(
    () => {
      if (reduce) return;
      // Progress line fills as the reader scrolls through the journey.
      gsap.fromTo(
        ".tl-progress",
        { scaleY: 0 },
        { scaleY: 1, ease: "none", scrollTrigger: { trigger: root.current, start: "top 70%", end: "bottom 60%", scrub: 0.6 } },
      );
      gsap.utils.toArray<HTMLElement>(".tl-item").forEach((el) => {
        gsap.from(el, {
          opacity: 0,
          x: el.dataset.side === "left" ? -40 : 40,
          duration: 0.9,
          ease: "power3.out",
          scrollTrigger: { trigger: el, start: "top 82%", toggleActions: "play none none reverse" },
        });
        const dot = el.querySelector(".tl-dot");
        if (dot) {
          gsap.from(dot, { scale: 0, duration: 0.6, ease: "back.out(2)", scrollTrigger: { trigger: el, start: "top 80%" } });
        }
      });
    },
    { scope: root, dependencies: [reduce] },
  );

  return (
    <Section id="timeline" eyebrow="12 — Career timeline" title="The journey so far" intro="Milestones in order; undated items are shown without dates rather than guessed.">
      <div ref={root} className="relative">
        <div className="absolute bottom-0 left-4 top-0 w-px bg-white/8 md:left-1/2" aria-hidden="true">
          <div className="tl-progress h-full w-px origin-top bg-gradient-to-b from-gold via-electric to-gold/0" />
        </div>
        <ol className="space-y-12">
          {timeline.map((t, i) => {
            const left = i % 2 === 0;
            return (
              <li key={t.id} data-side={left ? "left" : "right"} className="tl-item relative grid md:grid-cols-2 md:gap-16">
                <span
                  className="tl-dot absolute left-4 top-6 z-10 h-3.5 w-3.5 -translate-x-1/2 rounded-full border-2 border-gold bg-ink shadow-[0_0_0_6px_rgba(201,169,107,0.12)] md:left-1/2"
                  aria-hidden="true"
                />
                <div className={`pl-12 md:pl-0 ${left ? "md:col-start-1 md:text-right" : "md:col-start-2"}`}>
                  <article className={`glass inline-block w-full rounded-3xl p-6 text-left ${"placeholder" in t && t.placeholder ? "border-dashed opacity-80" : ""}`}>
                    <p className="font-mono text-xs uppercase tracking-[0.2em] text-gold">{t.when}</p>
                    <h3 className="mt-2 text-lg font-semibold">{t.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-titanium">{t.text}</p>
                  </article>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </Section>
  );
}
