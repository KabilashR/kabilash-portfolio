import { useReducedMotion } from "framer-motion";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { profile } from "../../data/profile";
import { detectGpu } from "../../lib/gpu";
import { useStage } from "../../lib/useStage";
import { ErrorBoundary } from "../ui/ErrorBoundary";

const AboutWorkspace = lazy(() => import("../three/AboutWorkspace"));

/** Static composition shown without WebGL, and while the 3D workspace loads. */
function WorkspaceFallback() {
  return (
    <div className="absolute inset-0 flex items-center justify-center p-6">
      <div className="glass relative w-full max-w-sm rounded-3xl p-5">
        <div className="mb-4 flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-bad/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-warn/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-good/80" />
          <span className="ml-3 font-mono text-[11px] text-titanium">orders.api.spec.ts</span>
        </div>
        <pre className="overflow-hidden font-mono text-[11.5px] leading-6 text-electric-soft/90">
          <code>
            {"test('creates an order', async ({ request }) => {\n  const res = await request.post('/api/orders');\n  expect(res.status()).toBe(201);\n});"}
          </code>
        </pre>
        <p className="mt-3 font-mono text-[11px] text-good">✓ 8 passed</p>
        <img
          src={profile.photo.webp.small}
          alt=""
          width={480}
          height={480}
          loading="lazy"
          decoding="async"
          className="absolute -bottom-6 -right-4 h-24 w-20 rounded-xl border border-gold/40 object-cover object-[50%_30%] shadow-2xl"
        />
      </div>
    </div>
  );
}

/**
 * The About section's 3D workspace stage. The WebGL scene is fetched about one screen before the
 * section arrives, renders only while on screen, and falls back to a static composition when WebGL
 * is unavailable or software-rendered.
 */
export function AboutStage() {
  const reduce = useReducedMotion() ?? false;
  const gpu = useMemo(() => detectGpu(), []);
  const canUse3D = gpu.webgl && !gpu.software;
  const stage = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLElement | null>(null);
  const { mount, active } = useStage(stage, { enabled: canUse3D });
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  const onError = useCallback(() => setFailed(true), []);
  const show3D = canUse3D && mount && ready && !failed;

  useEffect(() => {
    track.current = stage.current?.closest("section") ?? null;
  }, []);

  return (
    <div
      ref={stage}
      aria-hidden="true"
      className="relative h-[320px] w-full sm:h-[380px] lg:sticky lg:top-28 lg:h-[460px]"
      data-workspace={show3D ? "webgl" : "static"}
    >
      {/* Glow under the workspace, tying it into the page background. */}
      <div className="pointer-events-none absolute inset-x-6 bottom-4 top-10 rounded-full bg-[radial-gradient(closest-side,rgba(61,139,255,0.16),transparent)] blur-2xl" />
      <div style={{ opacity: show3D ? 0 : 1, transition: "opacity 600ms ease" }}>
        <WorkspaceFallback />
      </div>
      {canUse3D && mount && !failed && (
        <div className="absolute inset-0" style={{ opacity: show3D ? 1 : 0, transition: "opacity 700ms ease" }}>
          <ErrorBoundary fallback={null} onError={onError}>
            <Suspense fallback={null}>
              <AboutWorkspace
                track={track}
                photo={profile.photo.webp.small}
                active={active}
                reducedMotion={reduce}
                lowPower={gpu.lowPower}
                onReady={onReady}
              />
            </Suspense>
          </ErrorBoundary>
        </div>
      )}
    </div>
  );
}
