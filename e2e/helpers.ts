import { PDFDocument, StandardFonts } from "pdf-lib";

export const RESUME_LINES = [
  "Alex Candidate",
  "alex.candidate@mail.test | +91 98765 43210 | linkedin.com/in/alex-candidate",
  "Professional Summary",
  "QA engineer with experience in manual, functional, regression and API testing of web applications.",
  "Technical Skills",
  "TypeScript, Python, SQL, Playwright, Postman, JIRA, React, Node.js",
  "Work Experience",
  "QA Engineer Intern - Example Corp (2026 - Present)",
  "- Prepared and executed 120 test cases for the checkout flow",
  "- Reported and verified 45 defects in JIRA",
  "- Automated regression testing with Playwright and TypeScript",
  "- Performed API testing using Postman",
  "- Collaborated with developers to resolve issues",
  "Projects",
  "- Built an online examination system with Flask and SQLite",
  "Education",
  "B.E. Computer Science - Example University",
  "Certifications",
  "Python - Example Academy",
];

export async function resumePdf(): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  RESUME_LINES.forEach((line, i) => page.drawText(line, { x: 40, y: 800 - i * 18, size: 10, font }));
  return Buffer.from(await pdf.save());
}

export const JOB_DESCRIPTION =
  "We are hiring a QA Automation Engineer experienced with Playwright, TypeScript, Cypress, API testing, " +
  "CI/CD pipelines and Jenkins. Regression testing and JIRA defect tracking are required.";
