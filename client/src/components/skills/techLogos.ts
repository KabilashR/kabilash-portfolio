import {
  siBootstrap,
  siClaude,
  siCss,
  siFigma,
  siFlask,
  siHtml5,
  siJavascript,
  siJira,
  siMongodb,
  siNodedotjs,
  siPython,
  siReact,
  siSqlite,
  siTypescript,
  type SimpleIcon,
} from "simple-icons";
import playwrightSvg from "../../assets/logos/playwright.svg?raw";
import vscodeSvg from "../../assets/logos/vscode.svg?raw";

/**
 * Official technology marks used by the Skills logo wall.
 *
 * - Single-colour brand marks come from simple-icons (CC0, maintained against each brand's guidelines).
 * - Playwright and VS Code ship multi-colour official logos, vendored in src/assets/logos.
 * - SQL is a language standard with no logo; it is drawn as a 3D database object instead (svg: null).
 *
 * `name` must match the skill name in data/profile.ts so selecting a logo drives the shared detail panel.
 */
export interface TechLogo {
  name: string;
  /** Brand colour, used for the glow and the 2D fallback tint. */
  color: string;
  /** Complete SVG markup with fills, or null for a procedurally modelled mark. */
  svg: string | null;
}

const fromSimpleIcon = (icon: SimpleIcon) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#${icon.hex}" d="${icon.path}"/></svg>`;

const simple = (name: string, icon: SimpleIcon): TechLogo => ({ name, color: `#${icon.hex}`, svg: fromSimpleIcon(icon) });

export const TECH_LOGOS: readonly TechLogo[] = [
  simple("React.js", siReact),
  simple("JavaScript", siJavascript),
  simple("TypeScript", siTypescript),
  simple("Python", siPython),
  simple("Node.js", siNodedotjs),
  simple("MongoDB", siMongodb),
  simple("HTML", siHtml5),
  simple("CSS", siCss),
  { name: "Playwright", color: "#2EAD33", svg: playwrightSvg },
  simple("Flask", siFlask),
  { name: "SQL", color: "#5AA9FF", svg: null },
  simple("SQLite", siSqlite),
  simple("Bootstrap", siBootstrap),
  simple("JIRA", siJira),
  simple("Figma", siFigma),
  { name: "VS Code", color: "#1F9CF0", svg: vscodeSvg },
  simple("Claude", siClaude),
];

/** data: URL of the 2D mark, for the no-WebGL / software-rendering fallback (CSP allows img-src data:). */
export function logoDataUrl(logo: TechLogo): string | null {
  return logo.svg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(logo.svg)}` : null;
}
