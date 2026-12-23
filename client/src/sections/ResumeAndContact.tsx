import "../lib/zodConfig"; // first: configures zod before @kr/shared builds its schemas
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { ContactRequest } from "@kr/shared";
import { profile, RESUME_ANALYZER_URL } from "../data/profile";
import { API_IS_REMOTE, ApiError, api, wakeApi } from "../lib/api";
import { downloadResumePdf } from "../lib/resumePdf";
import { ResumeDocument } from "../components/resume/ResumeDocument";
import { Button, ButtonLink, Icon, Reveal, Section } from "../components/ui/primitives";

export function useResumeActions() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const download = async () => {
    setBusy(true);
    setError(null);
    try {
      await downloadResumePdf();
    } catch {
      setError("The PDF could not be generated. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  const print = () => navigate("/resume?print=1");
  return { download, print, busy, error };
}

export function ResumeSection() {
  const { download, print, busy, error } = useResumeActions();
  return (
    <Section id="resume" eyebrow="13 — Complete resume" title="Resume" intro="An ATS-friendly resume generated from the same data as this site, so the two never drift apart.">
      <Reveal className="mb-8 flex flex-wrap gap-3">
        <Button variant="primary" onClick={download} disabled={busy}>
          <Icon name="download" /> {busy ? "Preparing PDF…" : "Download PDF"}
        </Button>
        <Button variant="ghost" onClick={print}>
          <Icon name="print" /> Print resume
        </Button>
        <ButtonLink to="/resume" variant="ghost">
          Full-page view <Icon name="arrowUpRight" />
        </ButtonLink>
        {error && <p role="alert" className="w-full text-sm text-bad">{error}</p>}
      </Reveal>
      <Reveal>
        <div className="relative max-h-[760px] overflow-hidden rounded-[2rem]">
          <ResumeDocument />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-ink to-transparent" />
        </div>
      </Reveal>
    </Section>
  );
}

export function AnalyzerTeaser() {
  const features = [
    { t: "AI Resume Analysis", d: "Analyze your resume and discover your strengths." },
    { t: "ATS Compatibility Score", d: "See how well your resume fits applicant tracking systems." },
    { t: "Personalized Job Matching", d: "Find better career opportunities with AI." },
    { t: "Your account", d: "Sign in to continue your resume improvement journey." },
  ];
  return (
    <Section id="analyzer" eyebrow="14 — AI Resume Analyzer" title={<>Flagship project: <span className="text-gold">AI Resume Analyzer</span></>}>
      <Reveal>
        <div className="glass relative overflow-hidden rounded-[2rem] p-8 md:p-12">
          <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-electric/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-gold/10 blur-3xl" />
          <div className="relative grid gap-10 lg:grid-cols-[1fr_1fr] lg:items-center">
            <div>
              <p className="max-w-lg text-lg leading-relaxed text-silver/85">
                Build a resume that gets noticed. Analyze your resume, discover your strengths, improve your skills and find better career opportunities with AI.
              </p>
              <div className="mt-6 flex flex-wrap gap-2">
                {["React", "Node.js", "MongoDB", "AI"].map((t) => (
                  <span key={t} className="chip">{t}</span>
                ))}
              </div>
              <div className="mt-8 flex flex-wrap gap-3">
                <ButtonLink href={RESUME_ANALYZER_URL} target="_blank" rel="noopener noreferrer" variant="electric" aria-label="View Project: AI Resume Analyzer (opens in a new tab)">
                  View Project <Icon name="arrowUpRight" />
                </ButtonLink>
              </div>
            </div>
            <ul className="grid gap-4 sm:grid-cols-2">
              {features.map((f) => (
                <li key={f.t} className="rounded-2xl border border-white/8 bg-white/[0.02] p-5">
                  <p className="font-medium text-platinum">{f.t}</p>
                  <p className="mt-1 text-sm text-titanium">{f.d}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Reveal>
    </Section>
  );
}

type FieldErrors = Partial<Record<"name" | "email" | "subject" | "message", string>>;

export function Contact() {
  const formRef = useRef<HTMLFormElement>(null);
  // When the API runs on a separate host that sleeps when idle, start it as the visitor approaches the
  // form (about a screen away), so it is usually awake by the time they press Send.
  useEffect(() => {
    const form = formRef.current;
    if (!API_IS_REMOTE || !form || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          void wakeApi();
          io.disconnect();
        }
      },
      { rootMargin: "100% 0px" },
    );
    io.observe(form);
    return () => io.disconnect();
  }, []);
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [message, setMessage] = useState<string>("");
  const [errors, setErrors] = useState<FieldErrors>({});

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget; // React clears currentTarget after the first await
    const data = Object.fromEntries(new FormData(form)) as Record<string, string>;
    const parsed = ContactRequest.safeParse(data);
    if (!parsed.success) {
      const fe: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const k = issue.path[0] as keyof FieldErrors;
        if (k && !fe[k]) fe[k] = issue.message;
      }
      setErrors(fe);
      return;
    }
    setErrors({});
    setState("sending");
    try {
      await api.contact(parsed.data);
      setState("sent");
      form.reset();
    } catch (err) {
      setState("error");
      setMessage(err instanceof ApiError ? err.message : "Message could not be sent.");
    }
  };

  const channels = [
    { icon: "mail" as const, label: "Email", value: profile.contact.email, href: `mailto:${profile.contact.email}` },
    { icon: "phone" as const, label: "Phone", value: profile.contact.phoneDisplay, href: profile.contact.phoneHref },
    { icon: "linkedin" as const, label: "LinkedIn", value: `in/${profile.contact.linkedinUsername}`, href: profile.contact.linkedin },
    { icon: "pin" as const, label: "Location", value: profile.location, href: null },
  ];

  const input =
    "w-full rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-platinum placeholder:text-titanium-2 outline-none transition focus:border-gold/60 focus:bg-white/[0.05]";

  return (
    <Section id="contact" eyebrow="15 — Contact" title={<>Let's build something <span className="text-gold">reliable.</span></>} intro="Open to QA, automation and full stack opportunities. The fastest way to reach me is email.">
      <div className="grid gap-8 lg:grid-cols-[0.85fr_1.15fr]">
        <Reveal>
          <ul className="grid gap-4">
            {channels.map((c) => (
              <li key={c.label}>
                {c.href ? (
                  <a
                    href={c.href}
                    target={c.href.startsWith("http") ? "_blank" : undefined}
                    rel={c.href.startsWith("http") ? "noopener noreferrer" : undefined}
                    className="glass group flex items-center gap-4 rounded-3xl p-5 transition hover:border-gold/30"
                  >
                    <span className="grid h-11 w-11 place-items-center rounded-2xl border border-white/10 text-gold transition group-hover:border-gold/40">
                      <Icon name={c.icon} className="h-5 w-5" />
                    </span>
                    <span>
                      <span className="block text-xs uppercase tracking-[0.18em] text-titanium">{c.label}</span>
                      <span className="block text-platinum">{c.value}</span>
                    </span>
                    <Icon name="arrowUpRight" className="ml-auto h-4 w-4 text-titanium transition group-hover:text-gold" />
                  </a>
                ) : (
                  <div className="glass flex items-center gap-4 rounded-3xl p-5">
                    <span className="grid h-11 w-11 place-items-center rounded-2xl border border-white/10 text-gold">
                      <Icon name={c.icon} className="h-5 w-5" />
                    </span>
                    <span>
                      <span className="block text-xs uppercase tracking-[0.18em] text-titanium">{c.label}</span>
                      <span className="block text-platinum">{c.value}</span>
                    </span>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Reveal>

        <Reveal delay={0.1}>
          <form ref={formRef} onFocus={() => void wakeApi()} onSubmit={onSubmit} noValidate className="glass grid gap-4 rounded-[2rem] p-6 md:p-8" aria-describedby="contact-status">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name" error={errors.name}>
                <input name="name" autoComplete="name" className={input} placeholder="Your name" aria-invalid={Boolean(errors.name)} />
              </Field>
              <Field label="Email" error={errors.email}>
                <input name="email" type="email" autoComplete="email" className={input} placeholder="you@company.com" aria-invalid={Boolean(errors.email)} />
              </Field>
            </div>
            <Field label="Subject" error={errors.subject}>
              <input name="subject" className={input} placeholder="Opportunity, project or question" aria-invalid={Boolean(errors.subject)} />
            </Field>
            <Field label="Message" error={errors.message}>
              <textarea name="message" rows={5} className={`${input} resize-y`} placeholder="Tell me a little about it…" aria-invalid={Boolean(errors.message)} />
            </Field>
            {/* Honeypot, hidden from people and assistive tech */}
            <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
              <label>
                Website <input name="website" tabIndex={-1} autoComplete="off" />
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Button type="submit" variant="primary" disabled={state === "sending"}>
                {state === "sending" ? "Sending…" : "Send message"} <Icon name="arrowRight" />
              </Button>
              <p id="contact-status" role="status" aria-live="polite" className="text-sm">
                {state === "sent" && <span className="text-good">Thank you, your message was received.</span>}
                {state === "error" && (
                  <span className="text-bad">
                    {message}{" "}
                    <a className="underline" href={`mailto:${profile.contact.email}`}>
                      Email instead
                    </a>
                  </span>
                )}
              </p>
            </div>
          </form>
        </Reveal>
      </div>
    </Section>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1.5 text-sm text-titanium">
      {label}
      {children}
      {error && <span className="text-xs text-bad">{error}</span>}
    </label>
  );
}
