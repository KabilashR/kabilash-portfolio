import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/**
 * One prefiltered studio environment map per WebGL renderer, built locally (no network HDRs).
 * Cached so every material in a canvas shares a single texture.
 */
const cache = new WeakMap<THREE.WebGLRenderer, THREE.Texture>();

export function getRoomEnvironment(gl: THREE.WebGLRenderer): THREE.Texture {
  const hit = cache.get(gl);
  if (hit) return hit;
  // PMREMGenerator restores the clear colour but not its alpha: keep transparent canvases transparent.
  const clearAlpha = gl.getClearAlpha();
  const pmrem = new THREE.PMREMGenerator(gl);
  const room = new RoomEnvironment();
  const tex = pmrem.fromScene(room, 0.04).texture;
  room.dispose();
  pmrem.dispose();
  gl.setClearAlpha(clearAlpha);
  cache.set(gl, tex);
  return tex;
}

export function releaseRoomEnvironment(gl: THREE.WebGLRenderer) {
  cache.get(gl)?.dispose();
  cache.delete(gl);
}
