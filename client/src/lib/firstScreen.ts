/**
 * "The first screen has painted": resolved by the home page's cinematic once its opening frame (the
 * page's LCP image) is on screen. Deferred, invisible work (the background WebGL scene, which the
 * cinematic covers at first; logo geometry for sections further down) waits for it, so it never
 * competes with the first paint on a slow phone.
 *
 * Other routes have no such image: there it resolves immediately. A fallback timer guarantees it
 * resolves even if the cinematic never reports (image error, unmount).
 */
const FALLBACK_MS = 4000;

let resolveFn: () => void = () => {};
let done = false;
const painted = new Promise<void>((resolve) => {
  resolveFn = () => {
    done = true;
    resolve();
  };
});

if (typeof window !== "undefined") {
  window.setTimeout(() => resolveFn(), FALLBACK_MS);
}

export function markFirstScreenPainted(): void {
  if (!done) resolveFn();
}

export function whenFirstScreenPainted(): Promise<void> {
  if (!done && typeof window !== "undefined" && window.location.pathname !== "/") markFirstScreenPainted();
  return painted;
}
