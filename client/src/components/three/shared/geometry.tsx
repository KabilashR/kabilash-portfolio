import type { ThreeElements } from "@react-three/fiber";
import { use } from "react";
import * as THREE from "three";
import { toCreasedNormals } from "three-stdlib";
import { runWhenIdle } from "../../../lib/idleQueue";

/**
 * drei's <RoundedBox>, with its geometry built once per parameter set and shared.
 *
 * drei builds a fresh ExtrudeGeometry and runs toCreasedNormals for every mesh on mount. The logo wall
 * alone mounted 17 identical plates, and the workstation's pieces repeat across three canvases: profiling
 * showed that work inside long scene-mount tasks. The geometry below is produced by the same code path
 * with the same defaults (identical vertices and normals), cached, and shared by every mesh and canvas:
 * a BufferGeometry can be drawn by several WebGL contexts. Cached geometries live for the page session
 * (a few KB each), so they are never disposed by an unmounting mesh.
 *
 * Building is deferred to idle time, one geometry per task: a <RoundedBox> whose geometry is not built
 * yet suspends (inside the canvas' <Suspense>) instead of building it inside the scene mount.
 */

const EPS = 0.00001;

function createShape(width: number, height: number, radius0: number) {
  const shape = new THREE.Shape();
  const radius = radius0 - EPS;
  shape.absarc(EPS, EPS, EPS, -Math.PI / 2, -Math.PI, true);
  shape.absarc(EPS, height - radius * 2, EPS, Math.PI, Math.PI / 2, true);
  shape.absarc(width - radius * 2, height - radius * 2, EPS, Math.PI / 2, 0, true);
  shape.absarc(width - radius * 2, EPS, EPS, 0, -Math.PI / 2, true);
  return shape;
}

const cache = new Map<string, THREE.BufferGeometry>();
const building = new Map<string, Promise<THREE.BufferGeometry>>();

type BoxArgs = [number?, number?, number?];

function keyOf([width = 1, height = 1, depth = 1]: BoxArgs, ...rest: number[]) {
  return [width, height, depth, ...rest].join("|");
}

/** The geometry, built now if needed (synchronous). */
export function roundedBoxGeometry(
  [width = 1, height = 1, depth = 1]: BoxArgs = [],
  radius = 0.05,
  smoothness = 4,
  steps = 1,
  bevelSegments = 4,
  creaseAngle = 0.4,
): THREE.BufferGeometry {
  const key = keyOf([width, height, depth], radius, smoothness, steps, bevelSegments, creaseAngle);
  let geometry = cache.get(key);
  if (!geometry) {
    geometry = new THREE.ExtrudeGeometry(createShape(width, height, radius), {
      depth: depth - radius * 2,
      bevelEnabled: true,
      bevelSegments: bevelSegments * 2,
      steps,
      bevelSize: radius - EPS,
      bevelThickness: radius,
      curveSegments: smoothness,
    });
    geometry.center();
    toCreasedNormals(geometry, creaseAngle);
    cache.set(key, geometry);
  }
  return geometry;
}

/** The geometry, built in an idle slot (one shared build per parameter set). */
function loadRoundedBoxGeometry(args: BoxArgs, radius: number, smoothness: number, steps: number, bevelSegments: number, creaseAngle: number) {
  const key = keyOf(args, radius, smoothness, steps, bevelSegments, creaseAngle);
  let p = building.get(key);
  if (!p) {
    const built = cache.get(key);
    // Already built (synchronously, elsewhere): a promise React's use() reads as fulfilled, without suspending.
    p = built
      ? Object.assign(Promise.resolve(built), { status: "fulfilled" as const, value: built })
      : runWhenIdle(() => roundedBoxGeometry(args, radius, smoothness, steps, bevelSegments, creaseAngle));
    building.set(key, p);
  }
  return p;
}

type MeshProps = Omit<ThreeElements["mesh"], "args" | "geometry">;

/** Drop-in replacement for drei's <RoundedBox> (same props and look, shared geometry). */
export function RoundedBox({
  args,
  radius = 0.05,
  smoothness = 4,
  steps = 1,
  bevelSegments = 4,
  creaseAngle = 0.4,
  ...props
}: MeshProps & {
  args?: [number?, number?, number?];
  radius?: number;
  smoothness?: number;
  steps?: number;
  bevelSegments?: number;
  creaseAngle?: number;
}) {
  // use() on every render (never conditionally): React requires the same hook calls once a suspended
  // render retries. The per-key promise is shared and settles once, so later renders read it synchronously.
  const geometry = use(loadRoundedBoxGeometry(args ?? [], radius, smoothness, steps, bevelSegments, creaseAngle));
  return <mesh {...props} geometry={geometry} />;
}
