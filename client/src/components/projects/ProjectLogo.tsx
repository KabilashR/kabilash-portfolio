import type { Project } from "../../data/profile";
import { cx } from "../ui/primitives";

/**
 * Official project logo on a light plate, so its original colours read correctly on the dark site.
 * Intrinsic size is set (no layout shift); it lifts slightly on hover. Links to the live product when given.
 */
export function ProjectLogo({
  logo,
  href,
  name,
  className,
}: {
  logo: NonNullable<Project["logo"]>;
  href?: string | null;
  name: string;
  className?: string;
}) {
  const plate = cx(
    "group/logo inline-flex items-center rounded-2xl bg-white px-4 py-2.5 ring-1 ring-white/30 shadow-[0_14px_34px_-16px_rgba(0,0,0,0.8)] transition-[transform,box-shadow] duration-500 ease-[var(--ease-premium)] hover:-translate-y-0.5 hover:scale-[1.04] hover:shadow-[0_18px_40px_-12px_rgba(69,168,163,0.55)]",
    className,
  );
  const img = (
    <img
      src={logo.src}
      alt={logo.alt}
      width={logo.width}
      height={logo.height}
      loading="lazy"
      decoding="async"
      className="h-9 w-auto transition-transform duration-500 ease-[var(--ease-premium)] group-hover/logo:-rotate-1 md:h-10"
    />
  );
  if (!href) return <span className={plate}>{img}</span>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={plate} aria-label={`${name} website (opens in a new tab)`}>
      {img}
    </a>
  );
}
