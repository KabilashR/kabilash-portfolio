import { createPortal, useFrame, useThree } from "@react-three/fiber";
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import * as THREE from "three";
import { compileByDryRun, compileShadowCasters } from "./env";

/**
 * Multi-viewport rendering inside ONE WebGL context.
 *
 * A region is a separate THREE.Scene + camera drawn into the on-screen rectangle of a DOM element.
 * Rectangles are measured against the canvas every frame; because the canvas and its regions are
 * in the same scrolling flow, their relative positions never drift during scroll (no 1-frame lag).
 *
 * Per frame: clear → optional main scene → each visible region (scissored, own depth clear).
 * Regions outside the canvas or viewport are skipped entirely (no draw calls) and flagged
 * `visible = false` so their own frame callbacks can skip work too.
 */

export interface RegionState {
  el: RefObject<HTMLElement | null>;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** Extra drawing room around the element, as a fraction of its size on each side. */
  bleed: number;
  order: number;
  visible: boolean;
  /** Drawn viewport (including bleed) in CSS px, relative to the canvas' top-left corner. */
  x: number;
  y: number;
  width: number;
  height: number;
}

const RegionsContext = createContext<Set<RegionState> | null>(null);
const RegionContext = createContext<RegionState | null>(null);

export function useRegion(): RegionState {
  const r = useContext(RegionContext);
  if (!r) throw new Error("useRegion must be used inside <Region>");
  return r;
}

export function useRegionList() {
  return useContext(RegionsContext);
}

export function RegionRoot({ children, renderMain }: { children: ReactNode; renderMain: boolean }) {
  const regions = useMemo(() => new Set<RegionState>(), []);

  useFrame((state) => {
    const { gl, scene, camera, size } = state;
    const canvas = gl.domElement.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const autoClear = gl.autoClear;
    gl.autoClear = false;
    gl.setScissorTest(false);
    gl.setViewport(0, 0, size.width, size.height);
    gl.clear(true, true, false);
    if (renderMain) gl.render(scene, camera);

    const list = regions.size > 1 ? [...regions].sort((a, b) => a.order - b.order) : regions;
    for (const r of list) {
      const el = r.el.current;
      if (!el) {
        r.visible = false;
        continue;
      }
      const b = el.getBoundingClientRect();
      const bx = b.width * r.bleed;
      const by = b.height * r.bleed;
      const left = b.left - bx;
      const top = b.top - by;
      const w = b.width + 2 * bx;
      const h = b.height + 2 * by;
      const visible =
        w > 1 &&
        h > 1 &&
        left < Math.min(canvas.right, vw) &&
        left + w > Math.max(canvas.left, 0) &&
        top < Math.min(canvas.bottom, vh) &&
        top + h > Math.max(canvas.top, 0);
      r.visible = visible;
      if (!visible) continue;
      r.x = left - canvas.left;
      r.y = top - canvas.top;
      r.width = w;
      r.height = h;
      const aspect = w / h;
      if (Math.abs(r.camera.aspect - aspect) > 1e-4) {
        r.camera.aspect = aspect;
        r.camera.updateProjectionMatrix();
      }
      const glY = canvas.bottom - (top + h); // WebGL viewports start bottom-left
      gl.setViewport(r.x, glY, w, h);
      gl.setScissor(r.x, glY, w, h);
      gl.setScissorTest(true);
      gl.clear(false, true, false);
      gl.render(r.scene, r.camera);
    }

    gl.setScissorTest(false);
    gl.setViewport(0, 0, size.width, size.height);
    gl.autoClear = autoClear;
  }, 1);

  return <RegionsContext.Provider value={regions}>{children}</RegionsContext.Provider>;
}

export function Region({
  track,
  bleed = 0,
  order = 0,
  fov = 30,
  children,
}: {
  track: RefObject<HTMLElement | null>;
  bleed?: number;
  order?: number;
  fov?: number;
  children: ReactNode;
}) {
  const regions = useContext(RegionsContext);
  if (!regions) throw new Error("<Region> must be inside <RegionRoot>");
  const [state] = useState<RegionState>(() => ({
    el: track,
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(fov, 1, 0.1, 50),
    bleed,
    order,
    visible: false,
    x: 0,
    y: 0,
    width: 0,
    height: 0,
  }));
  state.bleed = bleed;
  state.order = order;

  useLayoutEffect(() => {
    regions.add(state);
    return () => {
      regions.delete(state);
    };
  }, [regions, state]);

  return createPortal(
    <RegionContext.Provider value={state}>{children}</RegionContext.Provider>,
    state.scene,
    { camera: state.camera, events: { enabled: false, priority: 0 } },
  );
}

/**
 * Layout size (offsetWidth/Height) of an element: unaffected by CSS transforms, so entrance
 * scale animations never trigger geometry rebuilds or canvas reallocation.
 */
export function useLayoutSize(ref: RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => {
      const width = el.offsetWidth;
      const height = el.offsetHeight;
      setSize((s) => (s.width === width && s.height === height ? s : { width, height }));
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

/**
 * Compiles every shader the canvas needs with KHR_parallel_shader_compile (via compileAsync)
 * BEFORE the first frame, so the page never freezes on a synchronous shader compile.
 * Place it last inside the Suspense boundary that holds the scene content.
 */
export function Warmup({
  onReady,
  offscreenVariants = false,
  dryFrame = false,
}: {
  onReady: () => void;
  offscreenVariants?: boolean;
  /**
   * Also compile what only the frame loop renders (reflection blur passes, contact-shadow passes, region
   * draws...): one hidden frame runs with every gl.render() turned into a background compile. Those
   * passes' materials are private to their libraries, so they are reached by running them. Components
   * that count their frames (ContactShadows frames={1}) must bake again after warm-up: drei's resets its
   * count whenever it re-renders, which it does when the parent marks warm-up complete.
   */
  dryFrame?: boolean;
}) {
  const gl = useThree((s) => s.gl);
  const get = useThree((s) => s.get);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const regions = useContext(RegionsContext);
  useEffect(() => {
    let cancelled = false;
    const jobs: Array<Promise<unknown>> = [gl.compileAsync(scene, camera)];
    regions?.forEach((r) => jobs.push(gl.compileAsync(r.scene, r.camera)));
    // Shadow-map depth shaders (the shadow pass is private to three.js; see compileShadowCasters).
    const shadows = compileShadowCasters(gl, scene, camera);
    jobs.push(shadows.ready);
    let target: THREE.WebGLRenderTarget | null = null;
    if (offscreenVariants) {
      // Reflections render the scene into a render target, where three.js picks a different shader
      // variant (linear output, no tone mapping). Compile those too, or the first reflection pass
      // links every program synchronously and freezes the page. The variant is chosen synchronously
      // inside compileAsync, so the target only needs to be bound for the call itself.
      target = new THREE.WebGLRenderTarget(1, 1);
      const prev = gl.getRenderTarget();
      gl.setRenderTarget(target);
      jobs.push(gl.compileAsync(scene, camera));
      gl.setRenderTarget(prev);
    }
    Promise.all(jobs)
      .then(() => (dryFrame && !cancelled ? compileByDryRun(gl, () => get().advance(performance.now(), true)) : undefined))
      .catch(() => undefined) // a failed pre-compile just means compiling on first use
      .then(() => {
        target?.dispose();
        if (!cancelled) onReady();
      });
    return () => {
      cancelled = true;
      shadows.dispose();
    };
    // Run once, when the scene content has mounted.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
