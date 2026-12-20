import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import type { PointerEvent } from "react";
import { profile, type Project } from "../data/profile";
import { ButtonLink, cx, Icon, PendingLink, Reveal, Section } from "../components/ui/primitives";

function TiltCard({ children, className }: { children: React.ReactNode; className?: string }) {
  const reduce = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rx = useSpring(useTransform(y, [-0.5, 0.5], [6, -6]), { stiffness: 200, damping: 20 });
  const ry = useSpring(useTransform(x, [-0.5, 0.5], [-8, 8]), { stiffness: 200, damping: 20 });
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    x.set((e.clientX - r.left) / r.width - 0.5);
    y.set((e.clientY - r.top) / r.height - 0.5);
  };
  const reset = () => {
    x.set(0);
    y.set(0);
  };
  return (
    <div style={{ perspective: 1000 }} className={className}>
      <motion.div
        onPointerMove={reduce ? undefined : onMove}
        onPointerLeave={reset}
        style={reduce ? undefined : { rotateX: rx, rotateY: ry, transformStyle: "preserve-3d" }}
        className="h-full"
      >
        {children}
      </motion.div>
    </div>
  );
}

/** Screenshot slot: shows the real image when provided, otherwise a labelled placeholder. */
function Screenshot({ project }: { project: Project }) {
  if (project.screenshot) {
    const small = project.screenshot.replace("-1280.", "-640.");
    return (
      <img
        src={project.screenshot}
        srcSet={small !== project.screenshot ? `${small} 640w, ${project.screenshot} 1280w` : undefined}
        sizes="(min-width: 1024px) 600px, 90vw"
        alt={`${project.name} screenshot`}
        loading="lazy"
        decoding="async"
        className="aspect-[16/9] w-full rounded-2xl object-cover object-left-top ring-1 ring-white/10"
      />
    );
  }
  return (
    <div className="relative grid aspect-[16/9] w-full place-items-center overflow-hidden rounded-2xl border border-dashed border-white/10 bg-[linear-gradient(135deg,rgba(255,255,255,0.03),rgba(255,255,255,0.0))]">
      <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.035)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.035)_1px,transparent_1px)] bg-[size:28px_28px]" />
      <div className="relative text-center">
        <p className="font-display text-2xl font-semibold text-platinum/90">{project.name}</p>
        <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.2em] text-titanium">Screenshot to be added</p>
      </div>
    </div>
  );
}

function ProjectCard({ project, wide }: { project: Project; wide?: boolean }) {
  return (
    <TiltCard className="h-full">
      <article
        className={cx(
          "glass flex h-full flex-col gap-6 rounded-[2rem] p-6 md:p-7",
          wide && "lg:grid lg:grid-cols-[1.1fr_1fr] lg:items-center lg:gap-10",
          project.placeholder && "opacity-80",
        )}
        aria-labelledby={`proj-${project.id}`}
      >
        <div style={{ transform: "translateZ(30px)" }}>
          <Screenshot project={project} />
        </div>
        <div className="flex flex-1 flex-col">
          <div className="flex flex-wrap items-center gap-2">
            {project.featured && <span className="chip !border-electric/40 !text-electric-soft">Flagship</span>}
            {project.placeholder && <span className="chip !border-dashed">Editable placeholder</span>}
          </div>
          <h3 id={`proj-${project.id}`} className="mt-3 text-2xl font-semibold">{project.name}</h3>
          <p className="text-sm text-gold-soft">{project.tagline}</p>
          <p className="mt-3 leading-relaxed text-silver/80">{project.description}</p>
          {project.role && <p className="mt-3 text-sm text-titanium">Role: {project.role}</p>}
          {project.highlights.length > 0 && (
            <ul className="mt-4 space-y-1.5 text-sm text-silver/80">
              {project.highlights.map((h) => (
                <li key={h} className="flex gap-2">
                  <Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-gold" /> {h}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            {project.stack.length > 0 ? project.stack.map((s) => <span key={s} className="chip">{s}</span>) : <span className="chip !border-dashed !text-titanium">Tech stack to be added</span>}
          </div>
          <div className="mt-auto flex flex-wrap gap-3 pt-6">
            {project.demo ? (
              <ButtonLink
                href={project.demo}
                target="_blank"
                rel="noopener noreferrer"
                variant={project.featured ? "electric" : "ghost"}
                className="!py-2.5"
                aria-label={`View Project: ${project.name} (opens in a new tab)`}
              >
                View Project <Icon name="arrowUpRight" />
              </ButtonLink>
            ) : (
              <PendingLink label="View Project" />
            )}
            {project.github ? (
              <ButtonLink href={project.github} target="_blank" rel="noopener noreferrer" variant="ghost" className="!py-2.5">
                <Icon name="github" /> GitHub
              </ButtonLink>
            ) : (
              <PendingLink label="GitHub" />
            )}
          </div>
        </div>
      </article>
    </TiltCard>
  );
}

export function Projects() {
  const [featured, ...rest] = profile.projects;
  return (
    <Section
      id="projects"
      eyebrow="10 — Projects showcase"
      title="Selected work"
      intro="Real projects, described as they are. Screenshots and links will be added as they become available."
    >
      <Reveal>
        <ProjectCard project={featured!} wide />
      </Reveal>
      <div className="mt-6 grid gap-6 md:grid-cols-2">
        {rest.map((p, i) => (
          <Reveal key={p.id} delay={(i % 2) * 0.08}>
            <ProjectCard project={p} />
          </Reveal>
        ))}
      </div>
    </Section>
  );
}
