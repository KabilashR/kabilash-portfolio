import { useId } from "react";
import { cx } from "../ui/primitives";

/**
 * Abstract illustration of a QA workflow, used for company projects instead of product screenshots
 * (internal screens are confidential). Pure SVG: no network requests, no decoding, crisp at any size.
 * The SVG itself is static, so it is painted once. Motion lives on small HTML layers that animate only
 * transform and opacity (.qa-* in styles/index.css): those run on the compositor, with no repaint of the
 * illustration or of the blurred glass card behind it (animating inside the SVG measured 3-8 fps lower
 * while scrolling past the card). It stops under prefers-reduced-motion.
 */
const STAGES = ["Test cases", "Execute", "Jira report", "Retest", "Regression", "Playwright"] as const;

const W = 640;
const H = 360;
const nodes = STAGES.map((label, i) => ({ label, x: 70 + i * 100, y: i % 2 === 0 ? 222 : 142 }));
const path = nodes
  .map((n, i) => {
    if (i === 0) return `M ${n.x} ${n.y}`;
    const p = nodes[i - 1]!;
    return `C ${p.x + 50} ${p.y} ${n.x - 50} ${n.y} ${n.x} ${n.y}`;
  })
  .join(" ");

export function QaPipelineVisual({ className, caption = true }: { className?: string; caption?: boolean }) {
  const uid = useId().replace(/:/g, "");
  const grid = `qa-grid-${uid}`;
  const line = `qa-line-${uid}`;
  const glow = `qa-glow-${uid}`;
  return (
    <div
      role="img"
      aria-label="Abstract illustration of a QA workflow: test cases, execution, Jira reporting, retesting, regression testing and Playwright automation."
      className={cx(
        "relative aspect-[16/9] w-full overflow-hidden rounded-2xl bg-[radial-gradient(120%_90%_at_20%_10%,rgba(61,139,255,0.14),transparent_55%),radial-gradient(90%_80%_at_90%_100%,rgba(201,169,107,0.12),transparent_60%),linear-gradient(180deg,#0b0d11,#060709)] ring-1 ring-white/10",
        className,
      )}
    >
      <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full" aria-hidden="true" focusable="false">
        <defs>
          <pattern id={grid} width="32" height="32" patternUnits="userSpaceOnUse">
            <path d="M 32 0 L 0 0 0 32" fill="none" stroke="rgba(255,255,255,0.045)" strokeWidth="1" />
          </pattern>
          <linearGradient id={line} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#c9a96b" />
            <stop offset="0.5" stopColor="#8bbcff" />
            <stop offset="1" stopColor="#3d8bff" />
          </linearGradient>
          <radialGradient id={glow}>
            <stop offset="0" stopColor="#8bbcff" stopOpacity="0.55" />
            <stop offset="1" stopColor="#8bbcff" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width={W} height={H} fill={`url(#${grid})`} />
        {/* Horizon */}
        <line x1="0" x2={W} y1="300" y2="300" stroke="rgba(201,169,107,0.18)" />

        {/* Track and the flow line */}
        <path d={path} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="10" strokeLinecap="round" />
        <path d={path} fill="none" stroke={`url(#${line})`} strokeOpacity="0.7" strokeWidth="1.5" strokeDasharray="6 10" />

        {nodes.map((n, i) => (
          <g key={n.label} transform={`translate(${n.x} ${n.y})`}>
            <circle r="30" fill={`url(#${glow})`} opacity="0.3" />
            <rect x="-11" y="-11" width="22" height="22" rx="4" transform="rotate(45)" fill="#0b0d11" stroke="rgba(226,204,156,0.75)" strokeWidth="1.5" />
            <circle r="3.5" fill="#e2cc9c" />
            <text
              y={n.y > 180 ? 44 : -34}
              textAnchor="middle"
              fill="rgba(212,216,223,0.82)"
              style={{ font: "500 13px var(--font-mono)", letterSpacing: "0.08em", textTransform: "uppercase" }}
            >
              {n.label}
            </text>
          </g>
        ))}
      </svg>
      {/* Composited motion: node glows pulsing along the flow, and a scan line sweeping across. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        {nodes.map((n, i) => (
          <span
            key={n.label}
            className="qa-node absolute aspect-square w-[11%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(139,188,255,0.6),rgba(139,188,255,0)_70%)]"
            style={{ left: `${(n.x / W) * 100}%`, top: `${(n.y / H) * 100}%`, animationDelay: `${i * 0.6}s` }}
          />
        ))}
        <div className="qa-scan absolute inset-0">
          <span className="absolute inset-y-0 left-0 w-[2px] bg-electric-soft/35" />
        </div>
      </div>
      {caption && (
        <>
          <span className="absolute left-4 top-3 font-mono text-[10px] uppercase tracking-[0.24em] text-gold/80">QA workflow</span>
          <span className="absolute bottom-3 right-4 font-mono text-[9px] uppercase tracking-[0.2em] text-titanium/80">Illustration</span>
        </>
      )}
    </div>
  );
}
