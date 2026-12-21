/**
 * Whether an opaque, full-viewport stage currently hides the site-wide 3D background (the pinned
 * cinematic section does for its whole scroll range). The background skips rendering while hidden, so
 * the GPU and main thread go to what is actually on screen.
 *
 * Plain module state read every frame (no React state, no re-renders while scrolling).
 */
let covered = false;
let snap = false;

export function setBackgroundCovered(value: boolean) {
  if (covered && !value) snap = true; // revealed: jump straight to the current scroll position
  covered = value;
}

export function isBackgroundCovered() {
  return covered;
}

/** True once after the background is revealed again: the camera should snap instead of easing. */
export function takeBackgroundSnap() {
  const s = snap;
  snap = false;
  return s;
}
