/**
 * One passive pointer listener for the whole site. 3D scenes read the normalised position
 * (-1..1, y up) every frame instead of each attaching their own listeners or relying on
 * canvas events (most canvases sit behind content and never receive pointer events).
 */
export interface GlobalPointer {
  x: number;
  y: number;
}

const pointer: GlobalPointer = { x: 0, y: 0 };
let users = 0;

const onMove = (e: PointerEvent) => {
  if (e.pointerType !== "mouse" && e.pointerType !== "pen") return; // touch scrolling is not "looking around"
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -((e.clientY / window.innerHeight) * 2 - 1);
};

/** Starts tracking (ref-counted). Call the returned function to stop. */
export function useGlobalPointerSubscription(): () => void {
  if (users++ === 0) window.addEventListener("pointermove", onMove, { passive: true });
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (--users === 0) window.removeEventListener("pointermove", onMove);
  };
}

export function getGlobalPointer(): Readonly<GlobalPointer> {
  return pointer;
}
