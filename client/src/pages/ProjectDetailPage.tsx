import { useEffect } from "react";
import { useParams } from "react-router-dom";
import { CompanyFacts } from "../components/projects/CompanyFacts";
import { LiveBadge } from "../components/projects/LiveBadge";
import { ProjectLogo } from "../components/projects/ProjectLogo";
import { QaPipelineVisual } from "../components/projects/QaPipelineVisual";
import { ButtonLink, Icon, Reveal } from "../components/ui/primitives";
import { profile, type Project } from "../data/profile";
import NotFoundPage from "./NotFoundPage";

/** The project whose detail page lives at /projects/:slug (see Project.detail in data/profile.ts). */
function findProject(slug: string | undefined): Project | undefined {
  if (!slug) return undefined;
  return (profile.projects as Project[]).find((p) => p.detail?.path === `/projects/${slug}`);
}

/** The responsibilities, in the order a piece of work moves through QA. */
const WORKFLOW = [
  { step: "Design", text: "Test cases written from the requirements" },
  { step: "Execute", text: "Manual and functional runs across modules" },
  { step: "Report", text: "Defects logged and tracked in Jira" },
  { step: "Validate", text: "Fixes retested and validated" },
  { step: "Protect", text: "Regression checks, automated with Playwright" },
];

/**
 * Detail page for a company project: what the work covered, written as the contribution of the
 * designation held. It never presents the product as personally developed or owned, and shows no
 * internal screens, code, data, metrics or private URLs.
 */
export default function ProjectDetailPage() {
  const { slug } = useParams();
  const project = findProject(slug);

  useEffect(() => {
    if (project) document.title = `${project.name} — QA contributions — ${profile.name}`;
  }, [project]);

  if (!project?.company) return <NotFoundPage />;
  const { company } = project;
  const responsibilities = project.responsibilities ?? [];

  return (
    <article className="mx-auto max-w-6xl px-5 pb-24 pt-28 sm:px-8" aria-labelledby="project-title">
      <ButtonLink to="/#projects" variant="ghost" className="!py-2">
        ← Back to projects
      </ButtonLink>

      {/* Hero */}
      <header className="glass-strong relative mt-8 overflow-hidden rounded-[2rem] p-6 md:p-10">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-electric/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-gold/10 blur-3xl" />
        <div className="relative grid gap-10 lg:grid-cols-[1fr_1.05fr] lg:items-center">
          <div>
            {project.logo && <ProjectLogo logo={project.logo} href={project.demo} name={project.name} className="mb-6" />}
            <p className="eyebrow">Company project · QA contributions</p>
            <h1 id="project-title" className="text-metal mt-4 text-5xl font-semibold md:text-6xl">
              {project.name}
            </h1>
            <p className="mt-2 text-gold-soft">{project.tagline}</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <span className="chip !border-gold/40 !text-gold-soft">
                <Icon name="shield" className="h-3.5 w-3.5" /> Company Project
              </span>
              <span className="chip !border-electric/40 !text-electric-soft">{company.designation}</span>
            </div>
            {project.live && project.demo && (
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <LiveBadge />
                <ButtonLink
                  href={project.demo}
                  target="_blank"
                  rel="noopener noreferrer"
                  variant="primary"
                  className="!py-2.5"
                  aria-label={`Visit Live Project: ${project.name} (opens in a new tab)`}
                >
                  Visit Live Project <Icon name="arrowUpRight" />
                </ButtonLink>
              </div>
            )}
            <CompanyFacts company={company} className="mt-6" />
          </div>
          <QaPipelineVisual className="shadow-[0_40px_80px_-40px_rgba(61,139,255,0.45)]" />
        </div>
      </header>

      {/* Scope and confidentiality */}
      <Reveal>
        <section className="mt-10 grid gap-6 lg:grid-cols-[1.4fr_1fr]" aria-labelledby="overview-title">
          <div className="glass rounded-[2rem] p-6 md:p-8">
            <h2 id="overview-title" className="text-2xl font-semibold">Overview</h2>
            <p className="mt-4 text-lg leading-relaxed text-silver/85">{project.description}</p>
            {project.contribution && <p className="mt-4 leading-relaxed text-silver/80">{project.contribution}</p>}
          </div>
          <aside className="rounded-[2rem] border border-gold/20 bg-gold/[0.04] p-6 md:p-8" aria-label="About this page">
            <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.22em] text-gold">
              <Icon name="info" className="h-4 w-4" /> About this page
            </p>
            <p className="mt-4 text-sm leading-relaxed text-silver/80">
              {project.name} is a {company.name} company project, not a personal project. This page describes only my
              contribution as a {company.designation}.
            </p>
            <p className="mt-3 text-sm leading-relaxed text-silver/80">
              Out of respect for confidentiality it shows no internal screens, source code or data; the only link is the
              public production site. The workflow illustration is abstract.
            </p>
          </aside>
        </section>
      </Reveal>

      {/* Contributions */}
      <section className="mt-16" aria-labelledby="contributions-title">
        <Reveal>
          <p className="eyebrow">What I did</p>
          <h2 id="contributions-title" className="mt-3 text-3xl font-semibold md:text-4xl">
            My QA contributions
          </h2>
        </Reveal>
        <ol className="mt-8 grid gap-4 md:grid-cols-2">
          {responsibilities.map((r, i) => (
            <li key={r.title}>
              <Reveal delay={(i % 2) * 0.05} className="h-full">
                <div className="glass group relative h-full overflow-hidden rounded-3xl p-6 transition-colors duration-300 hover:border-electric/30">
                  <div className="absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-gold/50 to-transparent opacity-60 transition-opacity group-hover:opacity-100" />
                  <span className="font-mono text-xs tracking-[0.2em] text-gold/80">{String(i + 1).padStart(2, "0")}</span>
                  <h3 className="mt-3 text-lg font-semibold">{r.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-silver/75">{r.text}</p>
                </div>
              </Reveal>
            </li>
          ))}
        </ol>
      </section>

      {/* How the responsibilities fit together */}
      <Reveal>
        <section className="glass mt-16 rounded-[2rem] p-6 md:p-10" aria-labelledby="workflow-title">
          <p className="eyebrow">QA workflow</p>
          <h2 id="workflow-title" className="mt-3 text-2xl font-semibold md:text-3xl">How the work fits together</h2>
          <ol className="mt-8 grid gap-4 md:grid-cols-5">
            {WORKFLOW.map((w, i) => (
              <li key={w.step} className="relative rounded-2xl border border-white/8 bg-white/[0.025] p-4">
                <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-electric-soft">
                  {String(i + 1).padStart(2, "0")} · {w.step}
                </span>
                <p className="mt-2 text-sm text-silver/80">{w.text}</p>
              </li>
            ))}
          </ol>
          {project.stack.length > 0 && (
            <div className="mt-8 flex flex-wrap items-center gap-2">
              <span className="mr-1 font-mono text-[10px] uppercase tracking-[0.22em] text-titanium">Tools</span>
              {project.stack.map((s) => (
                <span key={s} className="chip">{s}</span>
              ))}
            </div>
          )}
        </section>
      </Reveal>

      <div className="mt-14 flex flex-wrap gap-3">
        <ButtonLink to="/#projects" variant="ghost">
          ← Back to projects
        </ButtonLink>
        <ButtonLink to="/#contact" variant="gold">
          Get in touch <Icon name="arrowRight" />
        </ButtonLink>
      </div>
    </article>
  );
}
