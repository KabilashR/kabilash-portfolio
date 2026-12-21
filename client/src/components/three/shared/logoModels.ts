import { use } from "react";
import * as THREE from "three";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js";
import type { TechLogo } from "../../skills/techLogos";

/**
 * Extruded 3D models of the official technology marks, shared by every scene that shows them
 * (Skills wall, About workspace, closing scene). Geometry is built once per page load and cached;
 * a BufferGeometry can be drawn by several WebGL contexts.
 */

export const LOGO_SIZE = 0.9;
export const LOGO_DEPTH = 0.085;
export const LOGO_BEVEL = 0.012;

export interface LogoPart {
  geometry: THREE.ExtrudeGeometry;
  color: THREE.Color;
}
export interface LogoModel {
  parts: LogoPart[];
  scale: number;
}

/** Brand marks that are near-black or very dark would vanish on dark surfaces; lift them, keep the hue. */
export function displayColor(hex: string): THREE.Color {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  if (hsl.s < 0.08 && hsl.l < 0.4) return new THREE.Color("#d9dde3");
  if (hsl.l < 0.3) c.setHSL(hsl.h, Math.min(1, hsl.s), 0.42);
  return c;
}

const modelCache = new Map<string, LogoModel>();

/** Parses an official SVG mark and extrudes every filled path into a bevelled solid, one mesh per colour layer. */
export function buildLogoModel(logo: TechLogo): LogoModel {
  const cached = modelCache.get(logo.name);
  if (cached) return cached;
  if (!logo.svg) throw new Error(`No SVG for ${logo.name}`);

  const data = new SVGLoader().parse(logo.svg);
  const layers: Array<{ shapes: THREE.Shape[]; color: THREE.Color }> = [];
  const box = new THREE.Box2();
  for (const path of data.paths) {
    const fill = (path.userData?.style as { fill?: string } | undefined)?.fill;
    if (!fill || fill === "none" || fill.startsWith("url(")) continue;
    const shapes = path.toShapes();
    if (shapes.length === 0) continue;
    for (const s of shapes) for (const p of s.getPoints(6)) box.expandByPoint(p);
    layers.push({ shapes, color: displayColor(fill) });
  }

  const size = box.getSize(new THREE.Vector2());
  const center = box.getCenter(new THREE.Vector2());
  const scale = LOGO_SIZE / Math.max(size.x, size.y, 1e-6);

  const parts = layers.map(({ shapes, color }, i) => {
    // Later SVG layers paint over earlier ones: give each a hair more depth so overlaps never z-fight.
    const geometry = new THREE.ExtrudeGeometry(shapes, {
      depth: (LOGO_DEPTH + i * 0.004) / scale,
      curveSegments: 10,
      bevelEnabled: true,
      bevelThickness: LOGO_BEVEL / scale,
      bevelSize: (LOGO_BEVEL * 0.6) / scale,
      bevelSegments: 2,
    });
    geometry.translate(-center.x, -center.y, 0);
    geometry.computeVertexNormals();
    return { geometry, color };
  });

  const model = { parts, scale };
  modelCache.set(logo.name, model);
  return model;
}

export const isLogoModelReady = (logo: TechLogo) => !logo.svg || modelCache.has(logo.name);

type IdleCb = (deadline: { timeRemaining: () => number; didTimeout: boolean }) => void;
const requestIdle: (cb: IdleCb) => number =
  typeof window !== "undefined" && "requestIdleCallback" in window
    ? (cb) => window.requestIdleCallback(cb, { timeout: 300 })
    : (cb) => window.setTimeout(() => cb({ timeRemaining: () => 8, didTimeout: true }), 16);
const cancelIdle: (id: number) => void =
  typeof window !== "undefined" && "cancelIdleCallback" in window ? (id) => window.cancelIdleCallback(id) : (id) => window.clearTimeout(id);

const pending = new Map<string, Promise<void>>();

/**
 * Builds the given models in idle time (see prebuildLogoModels); one shared promise per logo set, so
 * every scene asking for the same marks waits on the same work.
 */
export function loadLogoModels(logos: readonly TechLogo[]): Promise<void> {
  const key = logos.map((l) => l.name).join("|");
  let p = pending.get(key);
  if (!p) {
    p = prebuildLogoModels(logos);
    pending.set(key, p);
  }
  return p;
}

/**
 * Suspends (inside a <Suspense> in the canvas) until every model is built. Scenes call this before
 * rendering marks, so extrusion never runs synchronously inside a scene mount (profiling measured 1.8 s
 * for the logo wall on a throttled phone when it did).
 */
export function useLogoModels(logos: readonly TechLogo[]) {
  use(loadLogoModels(logos));
}

/**
 * Builds models in browser idle time, one or a few per task, so extrusion never blocks scrolling.
 * Resolves when every model is ready. Returns a cancel function via the `signal`.
 */
export function prebuildLogoModels(logos: readonly TechLogo[], signal?: AbortSignal): Promise<void> {
  const queue = logos.filter((l) => !isLogoModelReady(l));
  if (queue.length === 0) return Promise.resolve();
  return new Promise((resolve) => {
    let id = 0;
    const work: IdleCb = (deadline) => {
      if (signal?.aborted) return resolve();
      // Always make progress on a timeout; otherwise use the idle budget.
      do {
        const next = queue.shift();
        if (!next) break;
        buildLogoModel(next);
      } while (queue.length > 0 && deadline.timeRemaining() > 6);
      if (queue.length === 0) resolve();
      else id = requestIdle(work);
    };
    id = requestIdle(work);
    signal?.addEventListener("abort", () => {
      cancelIdle(id);
      resolve();
    });
  });
}
