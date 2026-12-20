import { motion, useReducedMotion } from "framer-motion";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { Link } from "react-router-dom";

export function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

/** Fade/slide-in on first view; static when the user prefers reduced motion. */
export function Reveal({ children, delay = 0, className, y = 24 }: { children: ReactNode; delay?: number; className?: string; y?: number }) {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      // Depth entrance: content tips up out of the page in perspective (transform + opacity only: GPU-composited).
      initial={{ opacity: 0, y, rotateX: 7, scale: 0.985 }}
      whileInView={{ opacity: 1, y: 0, rotateX: 0, scale: 1 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.85, delay, ease: [0.16, 1, 0.3, 1] }}
      style={{ transformPerspective: 1100, transformOrigin: "50% 100%" }}
    >
      {children}
    </motion.div>
  );
}

export function Section({
  id,
  eyebrow,
  title,
  intro,
  children,
  className,
}: {
  id: string;
  eyebrow: string;
  title: ReactNode;
  intro?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={cx("relative mx-auto w-full max-w-7xl px-5 py-24 sm:px-8 md:py-32", className)}>
      <Reveal className="mb-12 max-w-3xl md:mb-16">
        <p className="eyebrow mb-4">{eyebrow}</p>
        <h2 id={`${id}-title`} className="text-3xl font-semibold leading-tight sm:text-4xl md:text-5xl">
          {title}
        </h2>
        {intro && <p className="mt-5 text-base leading-relaxed text-titanium md:text-lg">{intro}</p>}
      </Reveal>
      {children}
    </section>
  );
}

const btnBase =
  "inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-medium tracking-wide transition-all duration-300 ease-[var(--ease-premium)] disabled:cursor-not-allowed disabled:opacity-50";
const variants = {
  primary:
    "bg-gradient-to-b from-platinum to-silver text-ink shadow-[0_10px_30px_-10px_rgba(212,216,223,0.5)] hover:shadow-[0_14px_40px_-10px_rgba(212,216,223,0.7)] hover:-translate-y-0.5",
  gold: "border border-gold/50 text-gold-soft hover:bg-gold/10 hover:border-gold hover:-translate-y-0.5",
  ghost: "border border-white/12 text-silver hover:border-white/30 hover:bg-white/5 hover:-translate-y-0.5",
  electric: "bg-electric text-white shadow-[0_10px_30px_-10px_rgba(61,139,255,0.7)] hover:bg-[#5a9dff] hover:-translate-y-0.5",
} as const;
export type ButtonVariant = keyof typeof variants;

export function Button({ variant = "primary", className, ...props }: ComponentPropsWithoutRef<"button"> & { variant?: ButtonVariant }) {
  return <button type="button" className={cx(btnBase, variants[variant], className)} {...props} />;
}

export function ButtonLink({
  variant = "primary",
  className,
  to,
  href,
  children,
  ...props
}: { variant?: ButtonVariant; className?: string; to?: string; href?: string; children: ReactNode } & Omit<ComponentPropsWithoutRef<"a">, "href">) {
  const cls = cx(btnBase, variants[variant], className);
  if (to) {
    return (
      <Link to={to} className={cls} {...props}>
        {children}
      </Link>
    );
  }
  return (
    <a href={href} className={cls} {...props}>
      {children}
    </a>
  );
}

/** For links not provided yet: visibly marked, focusable, never a dead click. */
export function PendingLink({ label }: { label: string }) {
  return (
    <span
      className="inline-flex cursor-help items-center gap-1.5 rounded-full border border-dashed border-white/15 px-4 py-2 text-xs text-titanium"
      title="This link has not been added yet"
      tabIndex={0}
      aria-label={`${label}: link to be added`}
    >
      {label} · to be added
    </span>
  );
}

export function Icon({ name, className = "h-4 w-4" }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

const ICONS = {
  arrowRight: <path d="M5 12h14M13 6l6 6-6 6" />,
  arrowUpRight: <path d="M7 17 17 7M8 7h9v9" />,
  download: <path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" />,
  print: <path d="M7 9V4h10v5M7 17H5a1 1 0 0 1-1-1v-5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v5a1 1 0 0 1-1 1h-2M7 14h10v6H7z" />,
  mail: <path d="M4 6h16v12H4zM4 7l8 6 8-6" />,
  phone: <path d="M6 3h3l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2z" />,
  pin: <path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zm0-8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" />,
  linkedin: <path d="M4 9h3v11H4zM5.5 4.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zM10 9h3v1.6c.6-1 1.8-1.8 3.4-1.8 3 0 3.6 2 3.6 4.6V20h-3v-5.8c0-1.4 0-3-1.9-3s-2.1 1.4-2.1 2.9V20h-3z" />,
  github: <path d="M9 19c-4 1.4-4-2-6-2.5m12 5v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1-.3-3.4 1.3a11.6 11.6 0 0 0-6 0C6.8 2.3 5.8 2.6 5.8 2.6a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4.4 9c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21" />,
  upload: <path d="M12 16V4m0 0-4 4m4-4 4 4M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />,
  file: <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h6" />,
  trash: <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />,
  check: <path d="m5 12 5 5 9-10" />,
  alert: <path d="M12 9v4m0 4h.01M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  sparkles: <path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" />,
  copy: <path d="M9 9h10v10H9zM5 15V5h10" />,
  shield: <path d="M12 3 5 6v6c0 4.4 3 8 7 9 4-1 7-4.6 7-9V6z" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  info: <path d="M12 8h.01M11 12h1v5h1M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z" />,
  graduation: <path d="M2 9.5 12 5l10 4.5-10 4.5zM6 11.3V16c0 1.4 2.7 3 6 3s6-1.6 6-3v-4.7M22 9.5V15" />,
  school: <path d="M3 21h18M5 21V10l7-5 7 5v11M9 21v-5h6v5M12 8.5v2.5" />,
  calendar: <path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" />,
  award: <path d="M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM8.5 13.9 7 21l5-3 5 3-1.5-7.1" />,
} as const;
export type IconName = keyof typeof ICONS;
