/**
 * Marks the document while it is being scrolled: <html data-scrolling> is present during a scroll
 * gesture and removed ~160 ms after the last scroll event.
 *
 * Decorative looping animations pause under it (see styles/index.css), so scrolling frames are spent on
 * scrolling: measured on the Digri.ai card, whose glass background is re-blurred whenever anything
 * inside it animates. One passive listener and at most one timer per gesture; the attribute changes
 * only at the start and end of a gesture, never per scroll event.
 */
const QUIET_MS = 160;

let installed = false;

export function installScrollActivity(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const root = document.documentElement;
  let last = 0;
  let timer: number | null = null;
  const settle = () => {
    const idle = performance.now() - last;
    if (idle >= QUIET_MS) {
      delete root.dataset.scrolling;
      timer = null;
    } else {
      timer = window.setTimeout(settle, QUIET_MS - idle);
    }
  };
  window.addEventListener(
    "scroll",
    () => {
      last = performance.now();
      if (timer === null) {
        root.dataset.scrolling = "";
        timer = window.setTimeout(settle, QUIET_MS);
      }
    },
    { passive: true },
  );
}
