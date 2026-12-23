import { useEffect, useState } from "react";

/** Fired on window once every group of a progressively mounted page is in the DOM. */
export const SECTIONS_MOUNTED_EVENT = "kr:sections-mounted";

const INTERACTION_EVENTS = ["scroll", "wheel", "pointerdown", "touchstart", "keydown", "hashchange"] as const;

/**
 * Mounts a long page in `groups` steps so the first screen paints before the rest of the page is styled
 * and laid out. Group 0 renders at once; each further group is committed in its own task after the
 * previous one has painted, so no single task lays out the whole document (that took ~1.6 s on a
 * throttled mobile CPU and held back the first paint).
 *
 * Every section still renders, in order. The first scroll, wheel, tap, key press or hash change, or a
 * deep link with a hash, mounts everything at once, so navigation and scroll positions never see a
 * partial page.
 */
export function useProgressiveMount(groups: number): number {
  const [mounted, setMounted] = useState(() => (typeof window !== "undefined" && window.location.hash ? groups : 1));

  // Visitor interaction: everything, now.
  useEffect(() => {
    if (mounted >= groups) return;
    const all = () => setMounted(groups);
    INTERACTION_EVENTS.forEach((e) => window.addEventListener(e, all, { passive: true, once: true }));
    return () => INTERACTION_EVENTS.forEach((e) => window.removeEventListener(e, all));
  }, [mounted >= groups, groups]); // eslint-disable-line react-hooks/exhaustive-deps

  // Otherwise one group per task, each after the previous commit has painted.
  useEffect(() => {
    if (mounted >= groups) {
      window.dispatchEvent(new Event(SECTIONS_MOUNTED_EVENT));
      return;
    }
    let timer = 0;
    const raf = requestAnimationFrame(() => {
      // A macrotask after the frame: the browser paints the current DOM before the next group is added.
      timer = window.setTimeout(() => setMounted((n) => Math.min(groups, n + 1)), 0);
    });
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [mounted, groups]);

  return mounted;
}
