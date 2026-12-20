import { useEffect, useState, type RefObject } from "react";

/**
 * Runs `cb` in an idle slot at least `delay` ms from now. Used to create WebGL contexts early
 * (context creation is ~100–400 ms of native work that cannot be split) while the visitor is still
 * reading the hero, instead of in the middle of a scroll. Returns a cancel function.
 */
export function afterIdle(cb: () => void, delay: number): () => void {
  let idleId = 0;
  const timer = window.setTimeout(() => {
    if ("requestIdleCallback" in window) idleId = window.requestIdleCallback(cb, { timeout: 3000 });
    else cb();
  }, delay);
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
