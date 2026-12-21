import { useId } from "react";
import { cx } from "../ui/primitives";

/**
 * Abstract illustration of a QA workflow, used for company projects instead of product screenshots
 * (internal screens are confidential). Pure SVG: no network requests, no decoding, crisp at any size.
 * Motion is CSS only (stroke-dashoffset and opacity, see .qa-* in styles/index.css), stops under
 * prefers-reduced-motion, and costs nothing while off screen.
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
        {/* Horizon and scan line */}
        <line x1="0" x2={W} y1="300" y2="300" stroke="rgba(201,169,107,0.18)" />
        <rect className="qa-scan" x="0" y="0" width="2" height={H} fill="rgba(139,188,255,0.35)" />

        {/* Track, moving dashes, and a travelling pulse */}
        <path d={path} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="10" strokeLinecap="round" />
        <path d={path} fill="none" stroke={`url(#${line})`} strokeOpacity="0.55" strokeWidth="1.5" strokeDasharray="6 10" className="qa-dash" />
        <path d={path} fill="none" stroke={`url(#${line})`} strokeWidth="3" strokeLinecap="round" pathLength={1000} strokeDasharray="70 930" className="qa-pulse" />

        {nodes.map((n, i) => (
          <g key={n.label} transform={`translate(${n.x} ${n.y})`}>
            <circle r="30" fill={`url(#${glow})`} className="qa-node" style={{ animationDelay: `${i * 0.6}s` }} />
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
      {caption && (
        <>
          <span className="absolute left-4 top-3 font-mono text-[10px] uppercase tracking-[0.24em] text-gold/80">QA workflow</span>
          <span className="absolute bottom-3 right-4 font-mono text-[9px] uppercase tracking-[0.2em] text-titanium/80">Illustration</span>
        </>
      )}
    </div>
  );
}
