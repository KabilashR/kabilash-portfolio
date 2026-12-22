import { cx } from "../ui/primitives";

/**
 * "LIVE" status pill for projects in production. The pulse is transform + opacity only (composited,
 * no layout or paint per frame) and stops under prefers-reduced-motion.
 */
export function LiveBadge({ className }: { className?: string }) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-2 rounded-2xl sm:rounded-full border border-good/40 bg-good/10 px-3 py-1 text-xs text-good shadow-[0_0_24px_-8px_rgba(63,182,139,0.7)]",
        className,
      )}
    >
      <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
        <span className="live-ping absolute inline-flex h-full w-full animate-ping rounded-full bg-good opacity-60" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-good" />
      </span>
      <span>
        <strong className="font-semibold tracking-[0.12em]">LIVE PROJECT</strong> – Currently Available in Production
      </span>
    </span>
  );
}
