import { useReducedMotion } from "framer-motion";
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { detectGpu } from "../../lib/gpu";
import { whenFirstScreenPainted } from "../../lib/firstScreen";
import { afterIdle } from "../../lib/useStage";
import { ErrorBoundary } from "../ui/ErrorBoundary";

const BackgroundScene = lazy(() => import("../three/BackgroundScene"));

/**
 * Site-wide ambient background behind every page: blue / purple / gold light with particles and
 * floating solids in WebGL, or a static CSS composition of the same palette when WebGL is
 * unavailable, software-rendered, or fails. The 3D layer loads after the page is idle so it never
 * competes with the hero for the main thread, then fades in over the CSS layer.
 */
export function BackgroundStage() {
  const reduce = useReducedMotion() ?? false;
  const gpu = useMemo(() => detectGpu(), []);
  const canUse3D = gpu.webgl && !gpu.software;
  const [mount3D, setMount3D] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!canUse3D) return;
    // Wait for the first screen to paint (the cinematic covers this layer at first anyway), then an idle
    // slot while the page is not being scrolled.
    let cancel = () => {};
    let live = true;
    void whenFirstScreenPainted().then(() => {
      if (live) cancel = afterIdle(() => setMount3D(true), 600);
    });
    return () => {
      live = false;
      cancel();
    };
  }, [canUse3D]);

  const onReady = useCallback(() => setReady(true), []);
  const onError = useCallback(() => setFailed(true), []);
  const show3D = mount3D && ready && !failed;

  return (
    <div aria-hidden="true" className="no-print pointer-events-none fixed inset-x-0 top-0 -z-20 h-[100lvh]" data-background={show3D ? "webgl" : "css"}>
      {/* Static fallback (also the first paint while the 3D layer loads). */}
      <div
        className="absolute inset-0"
        style={{
          opacity: show3D ? 0 : 1,
          transition: "opacity 900ms ease",
          background:
            "radial-gradient(40% 35% at 12% 20%, rgba(61,139,255,0.10), transparent 70%), radial-gradient(38% 32% at 88% 55%, rgba(123,92,255,0.08), transparent 70%), radial-gradient(34% 30% at 25% 90%, rgba(201,169,107,0.07), transparent 70%)",
        }}
      />
      {mount3D && !failed && (
        <div className="absolute inset-0" style={{ opacity: show3D ? 0.75 : 0, transition: "opacity 1200ms ease" }}>
          <ErrorBoundary fallback={null} onError={onError}>
            <Suspense fallback={null}>
              <BackgroundScene lowPower={gpu.lowPower} reducedMotion={reduce} onReady={onReady} />
            </Suspense>
          </ErrorBoundary>
        </div>
      )}
    </div>
  );
}
