import { use } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/**
 * Renderer set-up shared by every canvas.
 *
 * Shader error checks make three.js call getProgramInfoLog / getShaderInfoLog the first time each
 * program is used. Those calls block the main thread until the driver has finished compiling, which
 * profiling measured at 100-450 ms per stall on an integrated GPU (D3D11/ANGLE), several times per page.
 * They only produce diagnostics, so they stay on in development and are off in production builds.
 */
export function configureRenderer(gl: THREE.WebGLRenderer) {
  gl.debug.checkShaderErrors = import.meta.env.DEV;
  // A synchronous GPU query: cheap now, on an idle context, but ~200 ms if first asked while shaders are
  // compiling in parallel (it waits for the queue). three.js caches the answer.
  gl.capabilities.getMaxAnisotropy();
}

/**
 * Runs `run` with drawing replaced by background shader compilation: every gl.render() call it makes is
 * turned into renderer.compileAsync() for the same objects, with the render target, camera and lights
 * the real call would use (so the exact shader variants are compiled), and nothing is drawn. Resolves
 * when every program is linked. Afterwards the real calls find their programs ready and never block
 * on a compile (KHR_parallel_shader_compile).
 */
export async function compileByDryRun(gl: THREE.WebGLRenderer, run: () => void): Promise<void> {
  const jobs: Array<Promise<unknown>> = [];
  const render = gl.render;
  gl.render = (scene: THREE.Object3D, camera: THREE.Camera) => {
    const override = (scene as THREE.Scene).overrideMaterial;
    if (!override) {
      jobs.push(gl.compileAsync(scene, camera));
      return;
    }
    // An override material (depth passes) is drawn on every mesh, and each kind of mesh (instanced,
    // skinned...) needs its own shader variant: compile it on the scene's own meshes, then restore them.
    const swapped: Array<[THREE.Mesh, THREE.Material | THREE.Material[]]> = [];
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        swapped.push([mesh, mesh.material]);
        mesh.material = override;
      }
    });
    try {
      jobs.push(gl.compileAsync(scene, camera));
    } finally {
      for (const [mesh, material] of swapped) mesh.material = material;
    }
  };
  try {
    run();
  } finally {
    gl.render = render;
  }
  await Promise.all(jobs);
}

const SHADOW_SIDE: Record<THREE.Side, THREE.Side> = {
  [THREE.FrontSide]: THREE.BackSide,
  [THREE.BackSide]: THREE.FrontSide,
  [THREE.DoubleSide]: THREE.DoubleSide,
};

/**
 * Pre-compiles the depth shaders three.js uses to draw shadow casters into a shadow map.
 *
 * The shadow pass draws through renderBufferDirect with private depth materials, so neither compileAsync
 * nor a dry-run frame reaches it: its programs used to link synchronously on the first visible frame
 * (measured 0.7-1.3 s on an integrated GPU, as the hero scrolled into view). Each caster is given, for
 * the duration of one compileAsync, a depth material set up exactly as WebGLShadowMap sets up its own
 * (shadow side, alpha test, maps, clipping); three.js shares linked programs between materials with
 * the same shader key, so the shadow pass then finds them ready.
 *
 * The returned materials keep those programs alive: dispose them only after the first shadow pass.
 */
export function compileShadowCasters(
  gl: THREE.WebGLRenderer,
  scene: THREE.Object3D,
  camera: THREE.Camera,
): { ready: Promise<unknown>; dispose: () => void } {
  const materials: THREE.MeshDepthMaterial[] = [];
  const dispose = () => materials.forEach((m) => m.dispose());
  if (!gl.shadowMap.enabled) return { ready: Promise.resolve(), dispose };

  const depthFor = (source: THREE.Material): THREE.MeshDepthMaterial => {
    const s = source as THREE.MeshStandardMaterial & { alphaToCoverage?: boolean };
    const m = new THREE.MeshDepthMaterial();
    m.side = s.shadowSide ?? SHADOW_SIDE[s.side];
    m.visible = s.visible;
    m.wireframe = s.wireframe ?? false;
    m.alphaMap = s.alphaMap ?? null;
    m.alphaTest = s.alphaToCoverage ? 0.5 : s.alphaTest;
    m.map = s.map ?? null;
    m.displacementMap = s.displacementMap ?? null;
    m.displacementScale = s.displacementScale ?? 1;
    m.clipShadows = s.clipShadows;
    m.clippingPlanes = s.clippingPlanes;
    m.clipIntersection = s.clipIntersection;
    materials.push(m);
    return m;
  };

  // Every mesh is detached from its material for the call (compileAsync skips meshes without one), and
  // casters get their depth stand-ins; all are restored before returning.
  const swapped: Array<[THREE.Mesh, THREE.Material | THREE.Material[]]> = [];
  let casters = 0;
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    swapped.push([mesh, mesh.material]);
    if (mesh.castShadow && !mesh.customDepthMaterial) {
      casters++;
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(depthFor) : depthFor(mesh.material);
    } else {
      (mesh as { material: THREE.Material | THREE.Material[] | null }).material = null;
    }
  });
  // The shadow pass draws casters against an empty stand-in scene (no fog, no environment), which is part
  // of the shader key: compile against an empty scene too. Lights still come from `scene`.
  const shadowPassScene = new THREE.Scene();
  // The shadow pass renders into the light's shadow map: bind a render target so three.js picks the same
  // (linear, untone-mapped) variant. The variant is chosen synchronously inside compileAsync.
  const target = new THREE.WebGLRenderTarget(1, 1);
  const prev = gl.getRenderTarget();
  let ready: Promise<unknown>;
  try {
    gl.setRenderTarget(target);
    ready = casters ? gl.compileAsync(scene, camera, shadowPassScene) : Promise.resolve();
  } finally {
    gl.setRenderTarget(prev);
    for (const [mesh, material] of swapped) mesh.material = material;
    target.dispose();
  }
  return { ready, dispose };
}

/**
 * One prefiltered studio environment map per WebGL renderer, built locally (no network HDRs) and shared
 * by every material in that canvas.
 *
 * Built without blocking the main thread: PMREM filtering needs its own GGX/blur shaders, which used to
 * compile synchronously inside the first render (measured 460 ms on desktop, 1.4 s on a throttled phone,
 * landing mid-scroll). The shaders are now compiled first with KHR_parallel_shader_compile
 * (renderer.compileAsync, off the main thread), and the filtering passes only run once they are ready.
 */
interface Entry {
  promise: Promise<THREE.Texture>;
  texture: THREE.Texture | null;
  released: boolean;
}

const cache = new WeakMap<THREE.WebGLRenderer, Entry>();

/** Same blur radius as before: the look is unchanged. */
const SIGMA = 0.04;

export function loadRoomEnvironment(gl: THREE.WebGLRenderer): Promise<THREE.Texture> {
  let entry = cache.get(gl);
  if (!entry) {
    const e: Entry = { promise: Promise.resolve(null as unknown as THREE.Texture), texture: null, released: false };
    e.promise = build(gl, e).then((t) => {
      if (e.released) {
        t.dispose();
        throw new Error("environment released");
      }
      e.texture = t;
      return t;
    });
    e.promise.catch(() => undefined); // nobody may be waiting any more (canvas unmounted)
    cache.set(gl, e);
    entry = e;
  }
  return entry.promise;
}

/** Suspends (inside a <Suspense> in the canvas) until the environment is ready, then returns it. */
export function useRoomEnvironment(gl: THREE.WebGLRenderer): THREE.Texture {
  return use(loadRoomEnvironment(gl));
}

export function releaseRoomEnvironment(gl: THREE.WebGLRenderer) {
  const entry = cache.get(gl);
  if (!entry) return;
  entry.released = true;
  entry.texture?.dispose();
  cache.delete(gl);
}

async function build(gl: THREE.WebGLRenderer, entry: Entry): Promise<THREE.Texture> {
  const pmrem = new THREE.PMREMGenerator(gl);
  const room = new RoomEnvironment();
  const t0 = performance.now();
  try {
    try {
      await precompile(gl, pmrem, room);
    } catch {
      /* fall back to compiling during the filtering passes */
    }
    if (entry.released || gl.getContext().isContextLost()) throw new Error("environment released");
    // PMREMGenerator restores the clear colour but not its alpha: keep transparent canvases transparent.
    const clearAlpha = gl.getClearAlpha();
    const texture = pmrem.fromScene(room, SIGMA).texture;
    gl.setClearAlpha(clearAlpha);
    performance.measure?.("3d:room-environment", { start: t0 });
    return texture;
  } finally {
    room.dispose();
    pmrem.dispose();
  }
}

/**
 * Compiles every program the PMREM passes use, in the background: a dry run of fromScene (same
 * generator, so the real run reuses its targets and materials) with each pass turned into a compile.
 */
async function precompile(gl: THREE.WebGLRenderer, pmrem: THREE.PMREMGenerator, room: THREE.Scene) {
  if (!gl.extensions.has("KHR_parallel_shader_compile")) return; // compiles synchronously either way
  await compileByDryRun(gl, () => pmrem.fromScene(room, SIGMA).dispose());
}
