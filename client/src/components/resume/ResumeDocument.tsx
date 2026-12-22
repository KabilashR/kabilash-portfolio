import { profile } from "../../data/profile";

/**
 * ATS-friendly resume: single column, standard headings, real text (no images or
 * tables), rendered from the same profile data as the website. Placeholder entries
 * (education, links not yet provided) are omitted so nothing unverified appears.
 */
export function ResumeDocument({ standalone = false }: { standalone?: boolean }) {
  // Only the dedicated resume page owns the document's <h1>; embedded, the name is an <h3>.
  const NameTag = standalone ? "h1" : "h3";
  const p = profile;
  const education = p.education.filter((e) => !("placeholder" in e && e.placeholder));
  const projects = p.projects.filter((x) => !("placeholder" in x && x.placeholder));

  return (
    <article className="resume-doc mx-auto max-w-[820px] rounded-2xl bg-[#0c0e12] p-7 text-[14px] leading-relaxed text-silver ring-1 ring-white/8 sm:p-10" aria-label="Resume">
      <header className="border-b border-white/10 pb-5">
        <NameTag className="font-display text-3xl font-semibold tracking-tight text-platinum">{p.name}</NameTag>
        <p className="mt-1 text-[15px] text-gold-soft">{p.titles.join(" | ")}</p>
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-titanium">
          <span>{p.location}</span>
          <a href={`mailto:${p.contact.email}`} className="hover:text-platinum">{p.contact.email}</a>
          <a href={p.contact.phoneHref} className="hover:text-platinum">{p.contact.phoneDisplay}</a>
          <a href={p.contact.linkedin} className="hover:text-platinum">linkedin.com/in/{p.contact.linkedinUsername}</a>
        </p>
      </header>

      <ResumeBlock title="Professional Summary">
        <p>{p.summary}</p>
      </ResumeBlock>

      <ResumeBlock title="Career Objective">
        <p>{p.objective}</p>
      </ResumeBlock>

      <ResumeBlock title="Work Experience">
        {p.experience.map((job) => (
          <div key={job.company}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h4 className="text-[15px] font-semibold text-platinum">
                {job.role}, {job.company}
              </h4>
              <span className="text-[13px] text-titanium">
                {job.start} – {job.end}
              </span>
            </div>
            <p className="text-[13px] text-titanium">
              {job.location} · Project: {job.project}
            </p>
            <ul className="mt-2 list-disc space-y-0.5 pl-5">
              {job.responsibilities.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>
        ))}
      </ResumeBlock>

      <ResumeBlock title="Technical Skills">
        <dl className="grid gap-1">
          {p.skills.map((g) => (
            <div key={g.id} className="grid gap-x-3 sm:grid-cols-[140px_1fr]">
              <dt className="font-semibold text-platinum">{g.title}</dt>
              <dd>{g.items.map((i) => i.name).join(", ")}</dd>
            </div>
          ))}
        </dl>
      </ResumeBlock>

      <ResumeBlock title="Projects">
        <div className="space-y-3">
          {projects.map((proj) => (
            <div key={proj.id}>
              <h4 className="font-semibold text-platinum">
                {proj.name} <span className="font-normal text-titanium">— {proj.tagline}</span>
              </h4>
              <p>{proj.description}</p>
              {"contribution" in proj && proj.contribution && <p>{proj.contribution}</p>}
              {proj.stack.length > 0 && <p className="text-[13px] text-titanium">Technologies: {proj.stack.join(", ")}</p>}
            </div>
          ))}
        </div>
      </ResumeBlock>

      <ResumeBlock title="Certifications">
        <ul className="list-disc space-y-0.5 pl-5">
          {p.certifications.map((c) => (
            <li key={c.name}>
              {c.name} — {c.issuer}
            </li>
          ))}
        </ul>
      </ResumeBlock>

      {education.length > 0 && (
        <ResumeBlock title="Education">
          {education.map((e) => (
            <p key={e.degree}>
              <span className="font-semibold text-platinum">{e.degree}</span>, {e.institution}, {e.location} ({e.period}) · {e.score}
            </p>
          ))}
        </ResumeBlock>
      )}
    </article>
  );
}

function ResumeBlock({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-6 break-inside-avoid-page">
      <h3 className="mb-2 border-b border-white/8 pb-1 font-display text-[13px] font-semibold uppercase tracking-[0.18em] text-gold">{title}</h3>
      {children}
    </section>
  );
}
