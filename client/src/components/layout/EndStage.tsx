import { useReducedMotion } from "framer-motion";
import { lazy, Suspense, useCallback, useMemo, useRef, useState } from "react";
import { detectGpu } from "../../lib/gpu";
import { useStage } from "../../lib/useStage";
import { ErrorBoundary } from "../ui/ErrorBoundary";

const EndScene = lazy(() => import("../three/EndScene"));

/**
 * Decorative closing band between the last section and the footer: the 3D developer environment
 * (lazy, paused offscreen), or a static perspective grid without WebGL. Its edges fade into the
 * page so the footer below stays clean and readable.
 */
export function EndStage() {
  const reduce = useReducedMotion() ?? false;
  const gpu = useMemo(() => detectGpu(), []);
  const canUse3D = gpu.webgl && !gpu.software;
  const band = useRef<HTMLDivElement>(null);
  const { mount, active } = useStage(band, { enabled: canUse3D, idleMountAfter: gpu.lowPower ? 0 : 4000 });
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  const onError = useCallback(() => setFailed(true), []);
  const show3D = canUse3D && mount && ready && !failed;

  return (
    <div
      ref={band}
      aria-hidden="true"
      className="no-print relative h-[320px] w-full overflow-hidden sm:h-[clamp(360px,60vh,620px)]"
      data-endscene={show3D ? "webgl" : "static"}
      style={{
        maskImage: "linear-gradient(to bottom, transparent, #000 22%, #000 78%, transparent)",
        WebkitMaskImage: "linear-gradient(to bottom, transparent, #000 22%, #000 78%, transparent)",
      }}
    >
      {/* Static fallback: a perspective grid in the site palette. */}
      <div className="absolute inset-0" style={{ opacity: show3D ? 0 : 1, transition: "opacity 700ms ease", perspective: "600px" }}>
        <div
          className="absolute inset-x-[-50%] bottom-[-10%] h-[80%]"
          style={{
            transform: "rotateX(62deg)",
            transformOrigin: "50% 100%",
            backgroundImage:
              "linear-gradient(rgba(61,139,255,0.28) 1px, transparent 1px), linear-gradient(90deg, rgba(61,139,255,0.28) 1px, transparent 1px)",
            backgroundSize: "48px 48px",
            maskImage: "linear-gradient(to top, #000, transparent 85%)",
            WebkitMaskImage: "linear-gradient(to top, #000, transparent 85%)",
          }}
        />
        <div className="absolute left-1/2 top-[38%] h-40 w-[60%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(201,169,107,0.16),transparent)] blur-2xl" />
      </div>
      {canUse3D && mount && !failed && (
        <div className="absolute inset-0" style={{ opacity: show3D ? 1 : 0, transition: "opacity 800ms ease" }}>
          <ErrorBoundary fallback={null} onError={onError}>
            <Suspense fallback={null}>
              <EndScene track={band} active={active} reducedMotion={reduce} lowPower={gpu.lowPower} onReady={onReady} />
            </Suspense>
          </ErrorBoundary>
        </div>
      )}
    </div>
  );
}
