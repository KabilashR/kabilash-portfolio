import { expect, test } from "@playwright/test";

test.describe("Portfolio", () => {
  test("renders the hero with the real profile photo and primary actions", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("KABILASH R");
    await expect(page.getByText("QA ENGINEER", { exact: false }).first()).toBeVisible();
    const photo = page.getByRole("img", { name: "Portrait of Kabilash R" });
    await expect(photo).toBeVisible();
    expect(await photo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
    for (const name of ["EXPLORE MY WORK", "VIEW RESUME", "CONTACT ME"]) {
      await expect(page.getByRole("link", { name })).toBeVisible();
    }
  });

  test("hero buttons scroll to their sections", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "EXPLORE MY WORK" }).click();
    await expect(page).toHaveURL(/#projects$/);
    await expect(page.getByRole("heading", { name: "Selected work" })).toBeInViewport();
    await page.goto("/");
    await page.getByRole("link", { name: "CONTACT ME" }).click();
    await expect(page.getByRole("heading", { name: /Let's build something/ })).toBeInViewport();
  });

  test("every required section is present", async ({ page }) => {
    await page.goto("/");
    for (const id of ["about", "summary", "objective", "experience", "skills", "qa", "fullstack", "ai", "projects", "certifications", "education", "timeline", "resume", "analyzer", "contact"]) {
      await expect(page.locator(`#${id}`)).toHaveCount(1);
    }
  });

  test("cinematic section scrubs its frame sequence forward and backward with scroll", async ({ page }) => {
    await page.goto("/");
    const section = page.locator("#digital-world");
    await expect(section.getByRole("heading", { name: "BEYOND THE CODE" })).toHaveCount(1);
    await expect(section).toContainText("ENTER MY DIGITAL WORLD");
    await expect(section).toContainText("Where Creativity Meets Technology");
    const mode = await section.getAttribute("data-cinematic");
    if (mode !== "scroll") return; // reduced-motion projects render the static still instead

    const geo = await section.evaluate((el) => ({ top: el.getBoundingClientRect().top + scrollY, h: el.offsetHeight, vh: innerHeight }));
    const scrollTo = (p: number) => page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), geo.top + p * (geo.h - geo.vh));
    const signature = () =>
      section.locator("canvas").evaluate((c: HTMLCanvasElement) => {
        const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
        let h = 0;
        for (let i = 0; i < d.length; i += 4099) h = (h * 31 + d[i]!) >>> 0;
        return h;
      });
    // Let the sequence load around two points, then check that returning to a point shows the same frame.
    await scrollTo(0.6);
    await expect.poll(signature, { timeout: 15_000 }).not.toBe(0);
    await page.waitForTimeout(2500);
    const at60 = await signature();
    await scrollTo(0.2);
    await page.waitForTimeout(2500);
    const at20 = await signature();
    expect(at20).not.toBe(at60);
    await scrollTo(0.6);
    await expect.poll(signature, { timeout: 5_000 }).toBe(at60);
  });

  test("sections follow the requested order", async ({ page }) => {
    await page.goto("/");
    const order = ["digital-world", "home", "about", "education", "skills", "experience", "disciplines", "projects", "certifications", "timeline", "resume", "analyzer", "connect", "contact"];
    await expect(page.locator("#contact")).toHaveCount(1); // the home sections render after their lazy chunk
    const tops = await page.evaluate(
      (ids) => ids.map((id) => document.getElementById(id)!.getBoundingClientRect().top + window.scrollY),
      order,
    );
    for (let i = 1; i < tops.length; i++) expect(tops[i], `${order[i]} after ${order[i - 1]}`).toBeGreaterThan(tops[i - 1]!);
    // Let's connect sits immediately before Contact.
    expect(await page.locator("#connect").evaluate((el) => el.nextElementSibling?.id)).toBe("contact");
    // Beyond the Code opens the page; the hero follows it directly.
    expect(await page.locator("#digital-world").evaluate((el) => el.previousElementSibling)).toBeNull();
    expect(await page.locator("#home").evaluate((el) => el.previousElementSibling?.id)).toBe("digital-world");
    expect(await page.locator("footer").evaluate((el) => el.compareDocumentPosition(document.getElementById("contact")!) & Node.DOCUMENT_POSITION_PRECEDING)).toBeTruthy();
  });

  test("education shows the exact qualifications", async ({ page }) => {
    await page.goto("/");
    const edu = page.locator("#education");
    await edu.scrollIntoViewIfNeeded();
    for (const text of [
      "B.Sc – Computer Science", "Swami Dayanandha College of Arts & Science", "Manjakkudi, Thiruvarur", "2023 – 2026", "70%",
      "Higher Secondary (XII Standard)", "Veludayar Higher Secondary School", "Thiruvarur", "2022 – 2023", "73%",
    ]) {
      await expect(edu).toContainText(text);
    }
    // Navigation (desktop bar or mobile menu) links to the section.
    await expect(page.locator('header a[href$="#education"]').first()).toHaveCount(1);
  });

  test("Let's connect shows the telephone animation linked to the real number, with one compact copy in the footer", async ({ page }) => {
    await page.goto("/");
    const stage = page.locator("#connect [data-telephone]");
    const footer = page.locator("footer [data-telephone]");
    await expect(page.locator("[data-telephone]")).toHaveCount(2);
    await expect(page.getByRole("heading", { name: "LET'S CONNECT" })).toHaveCount(1);
    await expect(page.locator("#connect")).toContainText("One Call. One Conversation. Endless Possibilities.");
    for (const link of [stage, footer]) {
      await expect(link).toHaveAttribute("href", "tel:+919345423667");
      await expect(link).toHaveAttribute("aria-label", "Call Kabilash R at +91 93454 23667");
    }
    await stage.scrollIntoViewIfNeeded();
    const poster = stage.locator("img");
    await expect.poll(() => poster.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
    if (await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
    // The canvas plays the original frames: its picture keeps changing while the stage is on screen.
    const canvas = stage.locator("canvas");
    const signature = () =>
      canvas.evaluate((c: HTMLCanvasElement) => {
        const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
        let h = 0;
        for (let i = 0; i < d.length; i += 4099) h = (h * 31 + d[i]!) >>> 0;
        return h;
      });
    await expect.poll(() => canvas.evaluate((c) => getComputedStyle(c).opacity), { timeout: 40_000 }).toBe("1");
    const first = await signature();
    await expect.poll(signature, { timeout: 15_000 }).not.toBe(first);

    // Leave and come back, twice: playback pauses off screen and resumes on every return.
    for (let round = 0; round < 2; round++) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      await page.waitForTimeout(400);
      const away = await signature();
      await page.waitForTimeout(600);
      expect(await signature()).toBe(away); // paused: nothing drawn while out of view
      await stage.scrollIntoViewIfNeeded();
      await expect.poll(signature, { timeout: 10_000 }).not.toBe(away);
    }

    // A hidden tab stops drawing; becoming visible again resumes playback.
    const setHidden = (hidden: boolean) =>
      page.evaluate((h) => {
        Object.defineProperty(document, "hidden", { configurable: true, get: () => h });
        document.dispatchEvent(new Event("visibilitychange"));
      }, hidden);
    await setHidden(true);
    await page.waitForTimeout(300);
    const hiddenFrame = await signature();
    await page.waitForTimeout(800);
    expect(await signature()).toBe(hiddenFrame);
    await setHidden(false);
    await expect.poll(signature, { timeout: 10_000 }).not.toBe(hiddenFrame);
  });

  test("shows only real profile facts", async ({ page }) => {
    await page.goto("/");
    await page.locator("#experience").scrollIntoViewIfNeeded();
    await expect(page.locator("#experience")).toContainText("GyanMatrix Technologies Pvt. Ltd.");
    await expect(page.locator("#experience")).toContainText("June 2026");
    await page.locator("#certifications").scrollIntoViewIfNeeded();
    for (const c of ["Python", "Zoho Creator Training", "Data Analytics", "Responsive Website"]) {
      await expect(page.locator("#certifications")).toContainText(c);
    }
  });

  test("skill selection updates the detail panel", async ({ page }) => {
    await page.goto("/#skills");
    await page.getByRole("button", { name: "Flask", exact: true }).click();
    await expect(page.locator("#skills")).toContainText("Lightweight Python web framework");
  });

  test("technology logo wall shows every official mark and drives the detail panel", async ({ page }) => {
    await page.goto("/#skills");
    const logos = page.getByTestId("tech-logo");
    await expect(logos).toHaveCount(17);
    for (const name of ["React.js", "Playwright", "MongoDB", "SQL", "VS Code", "Claude"]) {
      await expect(page.getByRole("button", { name: `${name}: show details` })).toBeVisible();
    }
    const mongo = page.getByRole("button", { name: "MongoDB: show details" });
    await mongo.click();
    await expect(mongo).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#skills")).toContainText("Document database for flexible application data.");
    // Keyboard users reach and activate the same control.
    await page.getByRole("button", { name: "Python: show details" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#skills")).toContainText("Backend services with Flask");
  });

  test("AI Resume Analyzer project card opens the live project in a new tab", async ({ page }) => {
    await page.goto("/#projects");
    const card = page.locator("#projects article", { hasText: "AI Resume Analyzer" });
    await expect(card).toHaveCount(1);
    for (const tech of ["React", "Node.js", "MongoDB", "AI"]) await expect(card.getByText(tech, { exact: true })).toBeVisible();
    const link = card.getByRole("link", { name: /View Project/ });
    await expect(link).toHaveAttribute("href", "https://ai-resume-analyzer-frontend-x0p2.onrender.com/");
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", /noopener/);
  });

  test("Digri.ai is shown as a company project with QA contributions, and every project is kept", async ({ page }) => {
    await page.goto("/#projects");
    const projects = page.locator("#projects");
    for (const name of ["AI Resume Analyzer", "Digri.ai", "ExamSphere", "Full Stack Project"]) {
      await expect(projects.getByRole("heading", { name, exact: true })).toHaveCount(1);
    }
    const card = page.locator("article[aria-labelledby='proj-digri']");
    await card.scrollIntoViewIfNeeded();
    await expect(card.getByText("Company Project", { exact: true })).toBeVisible();
    await expect(card).toContainText("GyanMatrix Technologies Pvt. Ltd.");
    await expect(card).toContainText("QA Engineer");
    await expect(card).toContainText("Professional Experience | Live Project");
    await expect(card).toContainText("Live / Production");
    await expect(card).toContainText("LIVE PROJECT – Currently Available in Production");
    await expect(card.getByRole("img", { name: "Digri.ai logo" })).toBeVisible();
    expect(await card.getByRole("img", { name: "Digri.ai logo" }).evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
    const responsibilities = card.getByRole("list", { name: "Digri.ai responsibilities" }).getByRole("listitem");
    await expect(responsibilities).toHaveCount(10);
    await expect(responsibilities.filter({ hasText: "Bug Identification and Reporting using Jira" })).toHaveCount(1);
    await expect(responsibilities.filter({ hasText: "Playwright Automation Testing" })).toHaveCount(1);
    // A company product: the only external links go to its public production site; no screenshots.
    const visit = card.getByRole("link", { name: /Visit Live Project/ });
    await expect(visit).toHaveAttribute("href", "https://digri.ai/");
    await expect(visit).toHaveAttribute("target", "_blank");
    await expect(visit).toHaveAttribute("rel", /noopener/);
    for (const href of await card.locator("a[target=_blank]").evaluateAll((as) => as.map((a) => a.getAttribute("href")))) {
      expect(href).toBe("https://digri.ai/");
    }
    await expect(card.locator("img")).toHaveCount(1); // the logo only
    await expect(card.getByRole("img", { name: /Abstract illustration of a QA workflow/ })).toBeVisible();

    await card.getByRole("link", { name: "View My QA Contributions" }).click();
    await expect(page).toHaveURL(/\/projects\/digri-ai$/);
    await expect(page).toHaveTitle(/Digri\.ai — QA contributions/);
    await expect(page.getByRole("heading", { level: 1, name: "Digri.ai" })).toBeVisible();
    await expect(page.getByText(/company project, not a personal project/)).toBeVisible();
    const contributions = page.getByRole("heading", { level: 3 });
    await expect(contributions).toHaveCount(10);
    await expect(contributions.first()).toHaveText("Manual Testing");

    await page.getByRole("link", { name: "← Back to projects" }).first().click();
    await expect(page).toHaveURL(/\/#projects$/);
    await expect(page.locator("article[aria-labelledby='proj-digri']")).toBeVisible();
  });

  test("unknown project pages show the 404 page", async ({ page }) => {
    await page.goto("/projects/not-a-project");
    await expect(page.getByRole("heading", { name: "This page doesn't exist" })).toBeVisible();
  });

  test("downloads the resume as a PDF", async ({ page }) => {
    await page.goto("/#resume");
    const download = page.waitForEvent("download");
    await page.locator("#resume").getByRole("button", { name: /Download PDF/ }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe("Kabilash_R_Resume.pdf");
    const path = await file.path();
    const { readFileSync } = await import("node:fs");
    expect(readFileSync(path).subarray(0, 5).toString()).toBe("%PDF-");
  });

  test("full-page resume route renders the ATS-friendly document", async ({ page }) => {
    await page.goto("/resume");
    const resume = page.getByRole("article", { name: "Resume" });
    await expect(resume).toContainText("Professional Summary");
    await expect(resume).toContainText("kabilashr.01@gmail.com");
    await expect(resume).not.toContainText("to be added");
  });

  test("contact form validates input and reports server unavailability honestly", async ({ page }) => {
    await page.goto("/#contact");
    const form = page.locator("#contact form");
    await form.getByRole("button", { name: /Send message/ }).click();
    await expect(form.getByText(/at least 2|Too small/i).first()).toBeVisible();

    await form.getByLabel("Name").fill("QA Bot");
    await form.getByLabel("Email").fill("qa@example.com");
    await form.getByLabel("Subject").fill("Hello there");
    await form.getByLabel("Message").fill("Testing the contact form end to end.");
    await form.getByRole("button", { name: /Send message/ }).click();
    // No database in this environment: the UI must say so and offer email instead.
    await expect(form.getByText(/temporarily unavailable/i)).toBeVisible();
    await expect(form.getByRole("link", { name: "Email instead" })).toHaveAttribute("href", "mailto:kabilashr.01@gmail.com");
  });

  test("unknown routes show a 404 page", async ({ page }) => {
    await page.goto("/does-not-exist");
    await expect(page.getByRole("heading", { name: "This page doesn't exist" })).toBeVisible();
  });
});
