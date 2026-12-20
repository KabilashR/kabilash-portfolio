import * as THREE from "three";

/**
 * Renders an animated code editor into a CanvasTexture for the 3D monitors.
 * Redraws are throttled and the GPU upload happens only when the visible text or the cursor
 * actually changes, so an idle screen costs nothing per frame.
 */

/** [kind, text] tokens. Kinds: k keyword, s string, f function, p plain, c comment, n newline. */
type Script = ReadonlyArray<readonly [string, string]>;

export interface CodeScreenScript {
  file: string;
  code: Script;
  running: string;
  passed: string;
}

/** Hero monitor: an end-to-end Playwright test of a sign-in flow. */
export const E2E_SCRIPT: CodeScreenScript = {
  file: "login.spec.ts",
  running: "● running 3 tests…",
  passed: "✓ 3 passed · chromium · firefox · webkit",
  code: [
    ["k", "import "], ["p", "{ test, expect } "], ["k", "from "], ["s", "'@playwright/test'"], ["p", ";"], ["n", ""],
    ["n", ""],
    ["k", "test"], ["p", "("], ["s", "'user can sign in'"], ["p", ", "], ["k", "async "], ["p", "({ page }) => {"], ["n", ""],
    ["p", "  "], ["k", "await "], ["p", "page."], ["f", "goto"], ["p", "("], ["s", "'/login'"], ["p", ");"], ["n", ""],
    ["p", "  "], ["k", "await "], ["p", "page."], ["f", "getByLabel"], ["p", "("], ["s", "'Email'"], ["p", ")."], ["f", "fill"], ["p", "(user.email);"], ["n", ""],
    ["p", "  "], ["k", "await "], ["p", "page."], ["f", "getByLabel"], ["p", "("], ["s", "'Password'"], ["p", ")."], ["f", "fill"], ["p", "(user.password);"], ["n", ""],
    ["p", "  "], ["k", "await "], ["p", "page."], ["f", "getByRole"], ["p", "("], ["s", "'button'"], ["p", ", { name: "], ["s", "'Sign in'"], ["p", " })."], ["f", "click"], ["p", "();"], ["n", ""],
    ["n", ""],
    ["p", "  "], ["k", "await "], ["f", "expect"], ["p", "(page)."], ["f", "toHaveURL"], ["p", "("], ["s", "/dashboard/"], ["p", ");"], ["n", ""],
    ["p", "  "], ["k", "await "], ["f", "expect"], ["p", "(page."], ["f", "getByRole"], ["p", "("], ["s", "'heading'"], ["p", "))."], ["f", "toBeVisible"], ["p", "();"], ["n", ""],
    ["p", "});"], ["n", ""],
    ["n", ""],
    ["c", "// quality is a feature — ship it with confidence"], ["n", ""],
  ],
};

/** About workspace monitor: an API contract test. */
export const API_SCRIPT: CodeScreenScript = {
  file: "orders.api.spec.ts",
  running: "● running API suite…",
  passed: "✓ 12 passed · status · schema · errors",
  code: [
    ["k", "test"], ["p", "("], ["s", "'POST /orders validates input'"], ["p", ", "], ["k", "async "], ["p", "({ request }) => {"], ["n", ""],
    ["p", "  "], ["k", "const "], ["p", "res = "], ["k", "await "], ["p", "request."], ["f", "post"], ["p", "("], ["s", "'/api/orders'"], ["p", ", {"], ["n", ""],
    ["p", "    data: { items: [] },"], ["n", ""],
    ["p", "  });"], ["n", ""],
    ["p", "  "], ["f", "expect"], ["p", "(res."], ["f", "status"], ["p", "())."], ["f", "toBe"], ["p", "(400);"], ["n", ""],
    ["p", "  "], ["f", "expect"], ["p", "("], ["k", "await "], ["p", "res."], ["f", "json"], ["p", "())."], ["f", "toMatchObject"], ["p", "({"], ["n", ""],
    ["p", "    error: { code: "], ["s", "'VALIDATION_ERROR'"], ["p", " },"], ["n", ""],
    ["p", "  });"], ["n", ""],
    ["p", "});"], ["n", ""],
    ["n", ""],
    ["c", "// every endpoint: happy path, bad input, auth, limits"], ["n", ""],
  ],
};

/** Closing scene monitor: a React component under development. */
export const BUILD_SCRIPT: CodeScreenScript = {
  file: "Dashboard.tsx",
  running: "● vite · building…",
  passed: "✓ build ready · 0 type errors",
  code: [
    ["k", "export function "], ["f", "Dashboard"], ["p", "() {"], ["n", ""],
    ["p", "  "], ["k", "const "], ["p", "{ data, isLoading } = "], ["f", "useQuery"], ["p", "(stats);"], ["n", ""],
    ["p", "  "], ["k", "if "], ["p", "(isLoading) "], ["k", "return "], ["p", "<"], ["f", "Skeleton"], ["p", " />;"], ["n", ""],
    ["n", ""],
    ["p", "  "], ["k", "return "], ["p", "("], ["n", ""],
    ["p", "    <"], ["f", "Grid"], ["p", ">"], ["n", ""],
    ["p", "      {data."], ["f", "map"], ["p", "((s) => <"], ["f", "StatCard"], ["p", " key={s.id} {...s} />)}"], ["n", ""],
    ["p", "    </"], ["f", "Grid"], ["p", ">"], ["n", ""],
    ["p", "  );"], ["n", ""],
    ["p", "}"], ["n", ""],
  ],
};

const COLORS: Record<string, string> = {
  k: "#c9a96b", // keywords: gold
  s: "#8bbcff", // strings: electric
  f: "#e8ecf2", // functions: platinum
  p: "#9aa1ac", // punctuation/plain: titanium
  c: "#5d636d", // comments
};

type Token = { kind: string; text: string };

function toLines(code: Script): Token[][] {
  const lines: Token[][] = [[]];
  for (const [kind, text] of code) {
    if (kind === "n") lines.push([]);
    else lines[lines.length - 1]!.push({ kind, text });
  }
  return lines;
}

export function createCodeScreen(script: CodeScreenScript = E2E_SCRIPT, width = 768, height = 480) {
  const LINES = toLines(script.code);
  const TOTAL_CHARS = LINES.reduce((n, l) => n + l.reduce((m, t) => m + t.text.length, 0) + 1, 0);
  const s = width / 1024; // layout was designed at 1024 px wide

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.generateMipmaps = false; // a screen seen near head-on: skip mip regeneration on every upload
  texture.minFilter = THREE.LinearFilter;

  let typed = -1;
  let cursorOn = false;
  let last = -Infinity;
  const CHARS_PER_SEC = 38;
  // The first cycle starts part-way through, so the screen already shows real code on first view.
  let cycleStart = -Math.min(160, TOTAL_CHARS * 0.4) / CHARS_PER_SEC * 1000;
  const HOLD_MS = 3500;

  function paint(nextTyped: number, nextCursor: boolean) {
    typed = nextTyped;
    cursorOn = nextCursor;
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, "#0d1117");
    bg.addColorStop(1, "#080a0e");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#11151c";
    ctx.fillRect(0, 0, width, 44 * s);
    ["#e2685f", "#e0a84a", "#3fb68b"].forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc((26 + i * 22) * s, 22 * s, 7 * s, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.font = `500 ${18 * s}px 'JetBrains Mono', monospace`;
    ctx.fillStyle = "#9aa1ac";
    ctx.fillText(script.file, 110 * s, 28 * s);
    ctx.fillStyle = "#c9a96b";
    ctx.fillRect(110 * s, 40 * s, ctx.measureText(script.file).width, 3 * s);

    ctx.font = `${20 * s}px 'JetBrains Mono', monospace`;
    let remaining = typed;
    let cursor = { x: 70 * s, y: 92 * s };
    let placed = false;
    LINES.forEach((line, i) => {
      const y = (92 + i * 32) * s;
      ctx.fillStyle = "#3a404a";
      ctx.fillText(String(i + 1).padStart(2, " "), 18 * s, y);
      let x = 70 * s;
      for (const tok of line) {
        if (remaining <= 0) break;
        const visible = tok.text.slice(0, remaining);
        remaining -= visible.length;
        ctx.fillStyle = COLORS[tok.kind] ?? "#9aa1ac";
        ctx.fillText(visible, x, y);
        x += ctx.measureText(visible).width;
      }
      if (!placed && remaining <= 0) {
        cursor = { x, y };
        placed = true;
      } else if (remaining > 0) remaining -= 1; // the newline character
    });

    if (cursorOn) {
      ctx.fillStyle = "#e8ecf2";
      ctx.fillRect(cursor.x + 2 * s, cursor.y - 18 * s, 10 * s, 22 * s);
    }

    ctx.fillStyle = "#0f1a2b";
    ctx.fillRect(0, height - 34 * s, width, 34 * s);
    ctx.font = `${16 * s}px 'JetBrains Mono', monospace`;
    ctx.fillStyle = "#8bbcff";
    ctx.fillText(typed >= TOTAL_CHARS ? script.passed : script.running, 18 * s, height - 11 * s);
    texture.needsUpdate = true;
  }

  function draw(time: number, animate: boolean) {
    if (!animate) {
      if (typed !== TOTAL_CHARS) paint(TOTAL_CHARS, false);
      return;
    }
    if (time - last < 50) return; // ~20 fps is plenty for typing
    last = time;
    // Time-based progress so typing speed is identical at any frame rate.
    const typingMs = (TOTAL_CHARS / CHARS_PER_SEC) * 1000;
    if (time - cycleStart > typingMs + HOLD_MS) cycleStart = time;
    const nextTyped = Math.min(TOTAL_CHARS, Math.floor(((time - cycleStart) / 1000) * CHARS_PER_SEC));
    const nextCursor = Math.floor(time / 500) % 2 === 0;
    if (nextTyped !== typed || nextCursor !== cursorOn) paint(nextTyped, nextCursor);
  }

  paint(TOTAL_CHARS, false);
  return { texture, draw, dispose: () => texture.dispose() };
}
