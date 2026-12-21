import { useEffect, useState, type RefObject } from "react";

/** Time of the last scroll event (one passive listener for the whole page, installed on first use). */
let lastScrollAt = Number.NEGATIVE_INFINITY;
let tracking = false;
function trackScroll() {
  if (tracking) return;
  tracking = true;
  window.addEventListener("scroll", () => void (lastScrollAt = performance.now()), { passive: true });
}

/** How long scrolling must have been still before deferred heavy work may start. */
const SCROLL_QUIET_MS = 400;

/**
 * Runs `cb` in an idle slot at least `delay` ms from now, and only while the page is not being scrolled.
 * Used to create WebGL contexts early (context creation and scene set-up are native work that cannot
 * be split) while the visitor is reading, instead of in the middle of a scroll: requestIdleCallback
 * alone still fires between the frames of a scroll gesture. Returns a cancel function.
 */
export function afterIdle(cb: () => void, delay: number): () => void {
  trackScroll();
  let idleId = 0;
  let timer = 0;
  const quietFor = () => performance.now() - lastScrollAt;
  const attempt = () => {
    const quiet = quietFor();
    if (quiet < SCROLL_QUIET_MS) {
      timer = window.setTimeout(attempt, SCROLL_QUIET_MS - quiet + 50);
      return;
    }
    if (!("requestIdleCallback" in window)) return cb();
    idleId = window.requestIdleCallback(
      () => {
        idleId = 0;
        if (quietFor() < SCROLL_QUIET_MS) attempt(); // scrolling resumed while waiting for idle time
        else cb();
      },
      { timeout: 3000 },
    );
  };
  timer = window.setTimeout(attempt, delay);
  return () => {
    window.clearTimeout(timer);
    if (idleId && "cancelIdleCallback" in window) window.cancelIdleCallback(idleId);
  };
}

/**
 * Lifecycle for a below-the-fold 3D stage:
 * - `mount` turns true once the element is within `ahead` of the viewport (and stays true), so the
 *   scene's code, textures and shaders are ready before the user arrives;
 * - `active` is true only while the element is actually on screen, so its render loop pauses offscreen.
 */
export function useStage(
  ref: RefObject<Element | null>,
  { enabled = true, ahead = "100% 0px", margin = "80px 0px", idleMountAfter = 0 }: { enabled?: boolean; ahead?: string; margin?: string; idleMountAfter?: number } = {},
) {
  const [mount, setMount] = useState(false);
  const [active, setActive] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    const near = new IntersectionObserver(
      ([e]) => {
        if (e?.isIntersecting) {
          setMount(true);
          near.disconnect();
        }
      },
      { rootMargin: ahead },
    );
    const visible = new IntersectionObserver(([e]) => setActive(Boolean(e?.isIntersecting)), { rootMargin: margin });
    near.observe(el);
    visible.observe(el);
    const cancelIdle = idleMountAfter > 0 ? afterIdle(() => setMount(true), idleMountAfter) : () => undefined;
    return () => {
      near.disconnect();
      visible.disconnect();
      cancelIdle();
    };
  }, [ref, enabled, ahead, margin, idleMountAfter]);

  return { mount, active };
}
