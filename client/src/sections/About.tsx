import { profile } from "../data/profile";
import { AboutStage } from "../components/about/AboutStage";
import { Icon, Reveal, Section } from "../components/ui/primitives";

export function About() {
  const facts = [
    { label: "Based in", value: profile.location },
    { label: "Current role", value: `${profile.experience[0]!.role}, GyanMatrix Technologies` },
    { label: "Focus", value: "Quality engineering · AI applications · Full stack" },
  ];
  return (
    <Section id="about" eyebrow="01 — About me" title={<>Quality-minded engineer, <span className="text-gold">builder at heart.</span></>}>
      <div className="grid gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:items-start">
        <div className="space-y-10">
          <Reveal className="space-y-5 text-lg leading-relaxed text-silver/85">
            {profile.about.map((p) => (
              <p key={p.slice(0, 24)}>{p}</p>
            ))}
          </Reveal>
          <Reveal delay={0.1}>
            <dl className="glass divide-y divide-white/5 rounded-3xl">
              {facts.map((f) => (
                <div key={f.label} className="px-6 py-5">
                  <dt className="eyebrow !text-[10px] !text-titanium">{f.label}</dt>
                  <dd className="mt-1.5 text-platinum">{f.value}</dd>
                </div>
              ))}
            </dl>
          </Reveal>
        </div>
        {/* 3D developer workspace beside the story (decorative). */}
        <AboutStage />
      </div>

      <div className="mt-16 grid gap-6 lg:grid-cols-2">
        <Reveal>
          <article id="summary" aria-labelledby="summary-title" className="glass h-full scroll-mt-28 rounded-3xl p-8">
            <p className="eyebrow mb-3">02 — Professional summary</p>
            <h3 id="summary-title" className="text-2xl font-semibold">What I bring</h3>
            <p className="mt-4 leading-relaxed text-silver/80">{profile.summary}</p>
          </article>
        </Reveal>
        <Reveal delay={0.1}>
          <article id="objective" aria-labelledby="objective-title" className="glass relative h-full scroll-mt-28 overflow-hidden rounded-3xl p-8">
            <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-gold/10 blur-3xl" />
            <p className="eyebrow mb-3">03 — Career objective</p>
            <h3 id="objective-title" className="text-2xl font-semibold">Where I'm heading</h3>
            <p className="mt-4 leading-relaxed text-silver/80">{profile.objective}</p>
          </article>
        </Reveal>
      </div>
    </Section>
  );
}

export function Experience() {
  return (
    <Section id="experience" eyebrow="06 — Work experience" title="Experience" intro="Hands-on quality engineering on a live, AI-powered product.">
      {profile.experience.map((job) => (
        <Reveal key={job.company}>
          <article className="glass relative overflow-hidden rounded-[2rem] p-7 md:p-10">
            <div className="pointer-events-none absolute inset-y-0 left-0 w-px bg-gradient-to-b from-transparent via-gold/60 to-transparent" />
            <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
              <div>
                <h3 className="text-2xl font-semibold md:text-3xl">{job.role}</h3>
                <p className="mt-1 text-lg text-gold-soft">{job.company}</p>
                <p className="mt-2 flex items-center gap-2 text-sm text-titanium">
                  <Icon name="pin" /> {job.location}
                </p>
              </div>
              <div className="flex flex-col items-start gap-2 md:items-end">
                <span className="chip !border-electric/30 !text-electric-soft">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-electric" /> {job.start} – {job.end}
                </span>
                <span className="chip">Project: {job.project}</span>
              </div>
            </div>
            <div className="hairline my-8" />
            <ul className="grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
              {job.responsibilities.map((r) => (
                <li key={r} className="flex items-start gap-3 text-silver/85">
                  <Icon name="check" className="mt-1 h-4 w-4 shrink-0 text-gold" />
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          </article>
        </Reveal>
      ))}
    </Section>
  );
}

export function Disciplines() {
  const d = profile.disciplines;
  const blocks = [
    { id: "qa", n: "07", accent: "from-gold/25", data: d.qa },
    { id: "fullstack", n: "08", accent: "from-silver/20", data: d.fullstack },
    { id: "ai", n: "09", accent: "from-electric/25", data: d.ai },
  ];
  return (
    <Section id="disciplines" eyebrow="Expertise" title="Three disciplines, one standard of quality">
      <div className="grid gap-6 lg:grid-cols-3">
        {blocks.map((b, i) => (
          <Reveal key={b.id} delay={i * 0.08}>
            <article id={b.id} aria-labelledby={`${b.id}-title`} className="glass group relative h-full scroll-mt-28 overflow-hidden rounded-[2rem] p-8 transition-transform duration-500 hover:-translate-y-1">
              <div className={`pointer-events-none absolute -top-24 left-1/2 h-48 w-[120%] -translate-x-1/2 bg-gradient-to-b ${b.accent} to-transparent opacity-60 blur-2xl transition-opacity group-hover:opacity-100`} />
              <p className="eyebrow mb-4">{b.n}</p>
              <h3 id={`${b.id}-title`} className="text-2xl font-semibold">{b.data.title}</h3>
              <p className="mt-3 leading-relaxed text-silver/80">{b.data.lead}</p>
              <ul className="mt-7 space-y-4">
                {b.data.practices.map((p) => (
                  <li key={p.title} className="border-t border-white/6 pt-4">
                    <p className="font-medium text-platinum">{p.title}</p>
                    <p className="mt-1 text-sm leading-relaxed text-titanium">{p.text}</p>
                  </li>
                ))}
              </ul>
            </article>
          </Reveal>
        ))}
      </div>
    </Section>
  );
}
