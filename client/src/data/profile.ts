/**
 * Single source of truth for all profile content. The website sections, the printable
 * resume and the downloadable resume PDF all render from this file.
 *
 * Editing guide:
 * - Fields marked `TODO` are placeholders: replace them with real information.
 * - Placeholders render with a visible "to be added" treatment and are excluded from
 *   the resume PDF, so nothing unverified is ever presented as fact.
 */

export type LinkValue = string | null; // null = not provided yet

export interface SkillItem {
  name: string;
  description: string;
}
export interface SkillGroup {
  id: string;
  title: string;
  items: SkillItem[];
}
export interface Project {
  id: string;
  name: string;
  tagline: string;
  description: string;
  role: string;
  highlights: string[];
  stack: string[];
  /** Path under /public, or null until a real screenshot is provided. */
  screenshot: string | null;
  github: LinkValue;
  demo: LinkValue;
  featured?: boolean;
  placeholder?: boolean;
  /**
   * Work done for an employer. Shown as a company project with the designation held, never as a
   * personally owned product, and without internal screenshots, code, data or private URLs.
   */
  company?: { name: string; designation: string; category: string; status?: string };
  /** The contribution made to a company project, shown after its description. */
  contribution?: string;
  /** In production: shown with a LIVE badge, and `demo` is the public production URL. */
  live?: boolean;
  /** Official logo (path under /public, with its intrinsic size so it never shifts the layout). */
  logo?: { src: string; alt: string; width: number; height: number };
  /** Contribution areas: titles on the card; titles and what each covers on the detail page. */
  responsibilities?: Array<{ title: string; text: string }>;
  /** In-site page describing the contribution (a route path, see App.tsx). */
  detail?: { path: string; label: string };
}
export interface EducationItem {
  degree: string;
  institution: string;
  location: string;
  period: string;
  /** Final percentage, as provided. */
  score: string;
  kind: "degree" | "school";
  details?: string;
  placeholder?: boolean;
}

export const profile = {
  name: "Kabilash R",
  shortName: "Kabilash",
  initials: "KR",
  titles: ["QA Engineer", "AI Software Developer", "Full Stack Developer", "Automation Testing Engineer"],
  heroTitles: ["QA Engineer", "AI Software Developer", "Full Stack Developer"],
  heroTagline: "Building intelligent applications. Ensuring software quality. Creating innovative digital experiences.",
  location: "Coimbatore, Tamil Nadu, India",
  photo: {
    webp: { small: "/profile/kabilash-480.webp", large: "/profile/kabilash-960.webp" },
    jpg: { small: "/profile/kabilash-480.jpg", large: "/profile/kabilash-960.jpg" },
    alt: "Portrait of Kabilash R",
  },

  contact: {
    email: "kabilashr.01@gmail.com",
    phone: "9345423667",
    phoneDisplay: "+91 93454 23667",
    phoneHref: "tel:+919345423667",
    linkedinUsername: "kabilash-raja",
    linkedin: "https://www.linkedin.com/in/kabilash-raja",
    github: null as LinkValue, // TODO: add GitHub profile URL
  },

  about: [
    "I'm Kabilash R, a QA Engineer and software developer based in Coimbatore. I currently work as a QA Engineer Intern at GyanMatrix Technologies, where I test Digri.ai, an AI-powered educational platform, across web and mobile.",
    "My work sits where quality engineering meets product development: I design and run manual, functional, regression, UI and API tests, automate checks with Playwright and TypeScript, and build web applications with React, Node.js, Python and Flask, increasingly with AI tools in the loop.",
  ],

  summary:
    "QA Engineer Intern with hands-on experience in end-to-end testing of a production AI-powered education platform: manual, functional, regression, UI and API testing, test case design and execution, and Jira-based defect tracking. Skilled in Playwright automation with TypeScript, and in building full stack web applications with React.js, Node.js, Python and Flask, backed by MongoDB, SQL and SQLite.",

  objective:
    "To build a successful career in the IT industry as a QA Engineer and Software Developer, leveraging my experience in Quality Assurance and skills in Full Stack Development and AI-Powered Software Development. Knowledgeable in Manual Testing, API Testing, and Automation Testing using Playwright, along with developing modern web applications using AI tools and technologies. Passionate about delivering high-quality software, identifying defects, developing innovative solutions, and continuously learning emerging technologies.",

  experience: [
    {
      role: "QA Engineer Intern",
      company: "GyanMatrix Technologies Pvt. Ltd.",
      location: "Coimbatore, India",
      start: "June 2026",
      end: "Present",
      project: "Digri.ai",
      responsibilities: [
        "End-to-end application testing",
        "Manual testing",
        "Functional testing",
        "Regression testing",
        "UI testing",
        "Test case preparation and execution",
        "Bug identification and reporting",
        "Jira defect tracking and retesting",
        "Web and mobile application validation",
        "Requirement analysis",
        "Developer collaboration",
        "API testing",
        "Playwright automation with TypeScript",
        "AI-powered application development and testing exploration",
      ],
    },
  ],

  skills: [
    {
      id: "programming",
      title: "Programming",
      items: [
        { name: "TypeScript", description: "Typed JavaScript for Playwright test suites and web applications." },
        { name: "Python", description: "Backend services with Flask, scripting and data work." },
        { name: "SQL", description: "Querying and validating relational data during development and testing." },
        { name: "JavaScript", description: "Interactive front-end behaviour and Node.js services." },
        { name: "HTML", description: "Semantic, accessible page structure." },
        { name: "CSS", description: "Responsive layouts and styling." },
      ],
    },
    {
      id: "frontend",
      title: "Frontend",
      items: [
        { name: "React.js", description: "Component-based user interfaces." },
        { name: "Bootstrap", description: "Responsive UI building with a utility and component framework." },
      ],
    },
    {
      id: "backend",
      title: "Backend",
      items: [
        { name: "Node.js", description: "JavaScript runtime for APIs and tooling." },
        { name: "Python", description: "Application logic and services." },
        { name: "Flask", description: "Lightweight Python web framework, used in ExamSphere." },
      ],
    },
    {
      id: "database",
      title: "Database",
      items: [
        { name: "MongoDB", description: "Document database for flexible application data." },
        { name: "SQL", description: "Relational schema design and queries." },
        { name: "SQLite", description: "Embedded relational database, used in ExamSphere." },
      ],
    },
    {
      id: "testing",
      title: "Testing",
      items: [
        { name: "Manual Testing", description: "Structured exploratory and scripted testing of web and mobile apps." },
        { name: "Functional Testing", description: "Verifying features against requirements." },
        { name: "Regression Testing", description: "Re-validating existing behaviour after every change." },
        { name: "API Testing", description: "Validating endpoints, payloads, status codes and error handling." },
        { name: "UI Testing", description: "Checking layouts, interactions and visual consistency." },
      ],
    },
    {
      id: "automation",
      title: "Automation",
      items: [
        { name: "Playwright", description: "Cross-browser end-to-end automation." },
        { name: "TypeScript", description: "Maintainable, typed automation code." },
      ],
    },
    {
      id: "tools",
      title: "Tools",
      items: [
        { name: "JIRA", description: "Defect tracking, retesting and workflow management." },
        { name: "Figma", description: "Reviewing designs and validating UI against specs." },
        { name: "Claude", description: "AI assistant for development, analysis and test design." },
        { name: "VS Code", description: "Primary development environment." },
      ],
    },
    {
      id: "ai",
      title: "AI",
      items: [
        { name: "AI-powered Software Development", description: "Using AI tools to design, build and test software faster." },
        { name: "AI Application Development", description: "Building applications that integrate LLM capabilities." },
      ],
    },
  ] satisfies SkillGroup[],

  disciplines: {
    qa: {
      title: "QA Engineering",
      lead: "Quality is designed in, not inspected in. I test the way users actually work, then automate what must never break again.",
      practices: [
        { title: "Test design", text: "Requirement analysis, test case preparation and structured execution across features." },
        { title: "Functional & regression", text: "Validating features against requirements and re-checking existing behaviour after changes." },
        { title: "API & UI testing", text: "Verifying endpoints and responses, and checking interfaces across web and mobile." },
        { title: "Defect lifecycle", text: "Clear bug reports, Jira tracking, retesting and close collaboration with developers." },
        { title: "Automation", text: "End-to-end checks with Playwright and TypeScript." },
      ],
    },
    fullstack: {
      title: "Full Stack Development",
      lead: "From database schema to the last pixel, I build web applications end to end.",
      practices: [
        { title: "Frontend", text: "React.js, HTML, CSS, JavaScript and Bootstrap for responsive interfaces." },
        { title: "Backend", text: "Node.js, Python and Flask for application logic and APIs." },
        { title: "Data", text: "MongoDB, SQL and SQLite for persistence." },
        { title: "Quality built in", text: "Applying a tester's mindset to validation, error handling and edge cases." },
      ],
    },
    ai: {
      title: "AI Software Development",
      lead: "I use AI as a development partner and as a product capability, with a tester's scepticism about its output.",
      practices: [
        { title: "AI-assisted engineering", text: "Using tools such as Claude to accelerate design, coding and test creation." },
        { title: "AI application development", text: "Integrating LLMs into products, as in my AI Resume Analyzer project." },
        { title: "Testing AI products", text: "Exploring how to validate AI-powered features such as those in Digri.ai." },
      ],
    },
  },

  projects: [
    {
      id: "resume-analyzer",
      name: "AI Resume Analyzer",
      tagline: "AI-powered resume analysis platform",
      description:
        "Analyze your resume, discover your strengths, improve your skills and find better career opportunities with AI.",
      role: "Full stack development",
      highlights: ["AI resume analysis", "ATS compatibility score", "Personalized job matching", "Secure user accounts"],
      stack: ["React", "Node.js", "MongoDB", "AI"],
      screenshot: "/projects/ai-resume-analyzer-1280.webp",
      github: null, // TODO: add repository URL
      demo: "https://ai-resume-analyzer-frontend-x0p2.onrender.com/", // keep in sync with RESUME_ANALYZER_URL
      featured: true,
    },
    {
      id: "digri",
      name: "Digri.ai",
      tagline: "AI-powered educational platform",
      description:
        "Digri.ai is an AI-powered educational platform designed to enhance digital learning, assessments, and student experiences.",
      contribution:
        "I am working as a QA Engineer on this project, contributing to quality assurance through manual testing, functional testing, regression testing, bug reporting, retesting, and Playwright automation.",
      role: "QA Engineer",
      company: {
        name: "GyanMatrix Technologies Pvt. Ltd.",
        designation: "QA Engineer",
        category: "Professional Experience | Live Project",
        status: "Live / Production",
      },
      live: true,
      logo: { src: "/projects/digri-ai-logo.svg", alt: "Digri.ai logo", width: 165, height: 53 },
      highlights: [],
      // What each area covers, described as the scope of the work (no metrics or outcomes are claimed).
      responsibilities: [
        { title: "Manual Testing", text: "Hands-on testing of features through the user interface, following real user flows." },
        { title: "Functional Testing", text: "Verifying that each feature behaves as its requirements describe." },
        { title: "Regression Testing", text: "Re-checking existing functionality after changes, so that fixes and new features do not break what already works." },
        { title: "Test Case Creation and Execution", text: "Writing structured test cases with steps and expected results, then executing them and recording the outcome." },
        { title: "Bug Identification and Reporting using Jira", text: "Finding defects and logging them in Jira with reproduction steps and expected versus actual behaviour." },
        { title: "Bug Retesting and Validation", text: "Retesting reported issues once they are fixed, and validating the fix before they are closed." },
        { title: "API Testing", text: "Checking API requests and responses: status codes, payloads and error handling." },
        { title: "Playwright Automation Testing", text: "Automating repeatable browser test flows with Playwright." },
        { title: "Cross-module Testing", text: "Testing how modules work together, following user journeys across module boundaries." },
        { title: "Web Application Testing", text: "Testing the web application end to end, from interface behaviour to complete user flows." },
      ],
      stack: ["Playwright", "TypeScript", "Jira"],
      // A company product: only its public production URL is linked; no internal screenshots or source.
      screenshot: null,
      github: null,
      demo: "https://digri.ai/",
      detail: { path: "/projects/digri-ai", label: "View My QA Contributions" },
    },
    {
      id: "examsphere",
      name: "ExamSphere",
      tagline: "AI Online Examination System",
      description: "An AI-enabled online examination system built with Python, Flask and SQLite.",
      role: "Developer",
      highlights: ["Online examination workflow", "Python and Flask backend", "SQLite persistence"],
      stack: ["Python", "Flask", "SQLite"],
      screenshot: null, // TODO
      github: null, // TODO
      demo: null, // TODO
    },
    {
      id: "more-1",
      name: "Full Stack Project",
      tagline: "Additional work, details to be added",
      description: "Editable card for additional full stack projects. Update this entry in src/data/profile.ts.",
      role: "",
      highlights: [],
      stack: [],
      screenshot: null,
      github: null,
      demo: null,
      placeholder: true,
    },
  ] satisfies Project[],

  certifications: [
    { name: "Python", issuer: "NXT Wave" },
    { name: "Zoho Creator Training", issuer: "Zoho" },
    { name: "Data Analytics", issuer: "NXT Wave" },
    { name: "Responsive Website", issuer: "NXT Wave" },
  ],

  education: [
    {
      degree: "B.Sc – Computer Science",
      institution: "Swami Dayanandha College of Arts & Science",
      location: "Manjakkudi, Thiruvarur",
      period: "2023 – 2026",
      score: "70%",
      kind: "degree",
    },
    {
      degree: "Higher Secondary (XII Standard)",
      institution: "Veludayar Higher Secondary School",
      location: "Thiruvarur",
      period: "2022 – 2023",
      score: "73%",
      kind: "school",
    },
  ] as EducationItem[],
} as const;

export type Profile = typeof profile;

/** The live AI Resume Analyzer project (external; opens in a new tab). */
export const RESUME_ANALYZER_URL = "https://ai-resume-analyzer-frontend-x0p2.onrender.com/";

/** Timeline built only from facts above (no invented dates). */
export const timeline = [
  {
    id: "education",
    when: "2022 – 2026",
    title: "Academic foundation",
    text: "Higher Secondary at Veludayar Higher Secondary School, Thiruvarur (2022 – 2023), then B.Sc Computer Science at Swami Dayanandha College of Arts & Science, Manjakkudi (2023 – 2026).",
  },
  {
    id: "certs",
    when: "Certifications",
    title: "Python, Data Analytics, Responsive Website & Zoho Creator",
    text: "Certifications from NXT Wave and Zoho Creator training from Zoho.",
  },
  {
    id: "projects",
    when: "Projects",
    title: "ExamSphere",
    text: "Built an AI online examination system with Python, Flask and SQLite.",
  },
  {
    id: "gyanmatrix",
    when: "June 2026",
    title: "QA Engineer Intern, GyanMatrix Technologies",
    text: "Testing Digri.ai end to end across web and mobile, with API testing and Playwright automation.",
  },
  {
    id: "now",
    when: "Present",
    title: "QA + AI + Full Stack",
    text: "Combining quality engineering with AI-powered full stack development, including the AI Resume Analyzer.",
  },
] as const;

export const navSections = [
  { id: "about", label: "About" },
  { id: "education", label: "Education" },
  { id: "skills", label: "Skills" },
  { id: "experience", label: "Experience" },
  { id: "disciplines", label: "Expertise" },
  { id: "projects", label: "Projects" },
  { id: "timeline", label: "Journey" },
  { id: "resume", label: "Resume" },
  { id: "contact", label: "Contact" },
] as const;
