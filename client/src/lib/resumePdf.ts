import { profile } from "../data/profile";
import { PdfWriter } from "./pdfWriter";

/**
 * Generates a text-based (selectable, ATS-parseable) A4 resume PDF from the same
 * profile data the website renders. Placeholders are excluded.
 */
export async function downloadResumePdf() {
  const p = profile;
  const w = await PdfWriter.create(`${p.name} — Resume`);

  w.title(p.name, 22);
  w.text(p.titles.join(" | "), { size: 11, color: [120, 96, 50] });
  w.text([p.location, p.contact.email, p.contact.phoneDisplay, `linkedin.com/in/${p.contact.linkedinUsername}`].join("   •   "), {
    size: 9,
    color: [90, 90, 90],
  });
  w.rule();

  w.heading("Professional Summary");
  w.text(p.summary);

  w.heading("Career Objective");
  w.text(p.objective);

  w.heading("Work Experience");
  for (const job of p.experience) {
    w.twoColumn(`${job.role}, ${job.company}`, `${job.start} – ${job.end}`);
    w.text(`${job.location} · Project: ${job.project}`, { size: 9.5, color: [90, 90, 90] });
    job.responsibilities.forEach((r) => w.bullet(r));
  }

  w.heading("Technical Skills");
  for (const g of p.skills) w.labelled(g.title, g.items.map((i) => i.name).join(", "));

  w.heading("Projects");
  for (const proj of p.projects.filter((x) => !("placeholder" in x && x.placeholder))) {
    w.text(`${proj.name} — ${proj.tagline}`, { bold: true });
    w.text(proj.description);
    if ("contribution" in proj && proj.contribution) w.text(proj.contribution);
    if (proj.stack.length) w.text(`Technologies: ${proj.stack.join(", ")}`, { size: 9.5, color: [90, 90, 90] });
    w.space(2);
  }

  w.heading("Certifications");
  p.certifications.forEach((c) => w.bullet(`${c.name} — ${c.issuer}`));

  const education = p.education.filter((e) => !("placeholder" in e && e.placeholder));
  if (education.length) {
    w.heading("Education");
    education.forEach((e) => w.text(`${e.degree}, ${e.institution}, ${e.location} (${e.period}) — ${e.score}`));
  }

  w.save(`${p.name.replace(/\s+/g, "_")}_Resume.pdf`);
}
