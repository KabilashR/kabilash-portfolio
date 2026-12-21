import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { isBackgroundCovered, takeBackgroundSnap } from "../../lib/backgroundOcclusion";
import { getGlobalPointer, useGlobalPointerSubscription } from "../../lib/pointer";
import { configureRenderer } from "./shared/env";

/**
 * The site-wide ambient 3D layer: a fixed, full-viewport canvas behind every page.
 *
 * Deliberately cheap: one draw call for all particles (custom point shader), three additive orbs,
 * a handful of flat-shaded solids, two lights, no shadows, no post-processing, dpr ≤ 1.25.
 * The camera descends through the field as the page scrolls (scroll parallax: near objects move
 * faster than far ones) and leans with the pointer.
 *
 * Frame pacing: renders on demand — every frame while the page scrolls or the pointer moves, and at
 * ~30 fps while idle (glass cards blur what is behind them, so idle frames are kept rare). Nothing is
 * rendered while an opaque full-viewport stage (the pinned cinematic section) hides the layer.
 */

export interface BackgroundSceneProps {
  lowPower: boolean;
  reducedMotion: boolean;
  onReady?: () => void;
}

/** World-space depth the camera travels from the top of the page to the bottom. */
const TRAVEL = 30;

const PALETTE = [new THREE.Color("#3d8bff"), new THREE.Color("#8b6cff"), new THREE.Color("#c9a96b"), new THREE.Color("#8bbcff")];

/** Scroll progress 0..1 without forcing layout every frame: the scroll range is cached and only
 * re-measured when the document resizes. */
function useScrollProgress() {
  const range = useRef(1);
  useEffect(() => {
    const measure = () => {
      range.current = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(document.body);
    window.addEventListener("resize", measure, { passive: true });
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);
  return () => Math.min(1, Math.max(0, window.scrollY / range.current));
}

/** Drives `frameloop="demand"`: full rate while something moves, throttled otherwise. */
function FramePacer({ animate }: { animate: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    if (!animate) {
      invalidate();
      return;
    }
    let raf = 0;
    let warm = 2; // always draw the first frames (shader warm-up, readiness), even while hidden
    let last = 0;
    let y = window.scrollY;
    let px = 0;
    let py = 0;
    let settleUntil = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      const p = getGlobalPointer();
      const moved = window.scrollY !== y || p.x !== px || p.y !== py;
      y = window.scrollY;
      px = p.x;
      py = p.y;
      if (moved) settleUntil = t + 700; // keep full rate while the camera eases to rest
      if (warm <= 0 && isBackgroundCovered()) return; // hidden behind the cinematic stage: draw nothing
      if (warm > 0 || t < settleUntil || t - last >= 32) {
        warm--;
        last = t;
        invalidate();
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [animate, invalidate]);
  return null;
}

const particleVertex = /* glsl */ `
  attribute float aSeed;
  attribute vec3 aColor;
  uniform float uTime;
  uniform float uSize;
  uniform float uPixelRatio;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec3 p = position;
    // Slow individual drift.
    p.x += sin(uTime * 0.07 + aSeed * 40.0) * 0.35;
    p.y += cos(uTime * 0.05 + aSeed * 23.0) * 0.35;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float depth = -mv.z;
    gl_PointSize = uSize * uPixelRatio * (0.6 + aSeed) * (8.0 / max(depth, 0.5));
    // Twinkle, and fade particles that come too close to the camera or sit far in the fog.
    float tw = 0.55 + 0.45 * sin(uTime * (0.6 + aSeed) + aSeed * 6.2831);
    vAlpha = tw * smoothstep(0.8, 3.0, depth) * (1.0 - smoothstep(18.0, 30.0, depth));
    vColor = aColor;
  }
`;

const particleFragment = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = pow(max(0.0, 1.0 - d * 2.0), 1.8) * vAlpha;
    if (a < 0.01) discard;
    gl_FragColor = vec4(vColor * a, a);
  }
`;

function Particles({ count, animate }: { count: number; animate: boolean }) {
  const gl = useThree((s) => s.gl);
  const { geometry, material } = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    // Deterministic pseudo-random so every visit looks the same (and no layout differences in tests).
    let s = 1337;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (rnd() - 0.5) * 34;
      pos[i * 3 + 1] = 6 - rnd() * (TRAVEL + 14);
      pos[i * 3 + 2] = -rnd() * 22 + 2;
      const c = PALETTE[Math.floor(rnd() * PALETTE.length)]!;
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
      seed[i] = rnd();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -TRAVEL / 2, -8), 60);
    const m = new THREE.ShaderMaterial({
      vertexShader: particleVertex,
      fragmentShader: particleFragment,
      uniforms: { uTime: { value: 0 }, uSize: { value: 5 }, uPixelRatio: { value: 1 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    return { geometry: g, material: m };
  }, [count]);
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );
  useFrame(({ clock }) => {
    material.uniforms.uTime!.value = animate ? clock.elapsedTime : 0;
    material.uniforms.uPixelRatio!.value = gl.getPixelRatio();
  });
  return <points geometry={geometry} material={material} frustumCulled={false} />;
}

function orbTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,0.35)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const ORBS = [
  { color: "#3d8bff", pos: [-7, -2, -12], scale: 16, opacity: 0.16, speed: 0.05 },
  { color: "#7b5cff", pos: [8, -13, -14], scale: 18, opacity: 0.13, speed: 0.04 },
  { color: "#c9a96b", pos: [-4, -24, -11], scale: 14, opacity: 0.11, speed: 0.06 },
  { color: "#3d8bff", pos: [6, -33, -13], scale: 16, opacity: 0.12, speed: 0.05 },
] as const;

function Orbs({ animate }: { animate: boolean }) {
  const tex = useMemo(orbTexture, []);
  useEffect(() => () => tex.dispose(), [tex]);
  const refs = useRef<Array<THREE.Mesh | null>>([]);
  useFrame(({ clock }) => {
    if (!animate) return;
    const t = clock.elapsedTime;
    refs.current.forEach((m, i) => {
      const o = ORBS[i]!;
      if (!m) return;
      m.position.x = o.pos[0] + Math.sin(t * o.speed + i) * 1.5;
      m.position.y = o.pos[1] + Math.cos(t * o.speed * 0.8 + i) * 1.2;
    });
  });
  return (
    <>
      {ORBS.map((o, i) => (
        <mesh
          key={i}
          ref={(m) => {
            refs.current[i] = m;
          }}
          position={o.pos as unknown as [number, number, number]}
          scale={o.scale}
        >
          <planeGeometry />
          <meshBasicMaterial map={tex} color={o.color} transparent opacity={o.opacity} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </mesh>
      ))}
    </>
  );
}

const SOLIDS = [
  { kind: "ico", pos: [-9.1, -1.5, -8], s: 0.7, color: "#8a909b", spin: [0.11, 0.17] },
  { kind: "oct", pos: [9.5, -5.5, -10], s: 0.8, color: "#3d8bff", spin: [0.15, 0.09] },
  { kind: "torus", pos: [-10.1, -10, -9], s: 0.75, color: "#c9a96b", spin: [0.08, 0.14] },
  { kind: "dodeca", pos: [8.7, -14.5, -8], s: 0.6, color: "#8b6cff", spin: [0.13, 0.1] },
  { kind: "knot", pos: [-9.0, -19.5, -10], s: 0.55, color: "#c9a96b", spin: [0.1, 0.12] },
  { kind: "ico", pos: [9.8, -24, -9], s: 0.75, color: "#3d8bff", spin: [0.09, 0.16] },
  { kind: "tetra", pos: [-9.2, -28.5, -8], s: 0.7, color: "#8a909b", spin: [0.14, 0.08] },
  { kind: "oct", pos: [9.0, -33, -10], s: 0.7, color: "#c9a96b", spin: [0.12, 0.13] },
] as const;

function geometryFor(kind: (typeof SOLIDS)[number]["kind"]) {
  switch (kind) {
    case "ico":
      return new THREE.IcosahedronGeometry(1, 0);
    case "oct":
      return new THREE.OctahedronGeometry(1, 0);
    case "torus":
      return new THREE.TorusGeometry(0.8, 0.26, 12, 32);
    case "dodeca":
      return new THREE.DodecahedronGeometry(1, 0);
    case "knot":
      return new THREE.TorusKnotGeometry(0.75, 0.22, 64, 10);
    default:
      return new THREE.TetrahedronGeometry(1, 0);
  }
}

function Solids({ count, animate }: { count: number; animate: boolean }) {
  const items = useMemo(() => SOLIDS.filter((_, i) => count >= SOLIDS.length || i % 2 === 0).slice(0, count), [count]);
  const geos = useMemo(() => items.map((it) => geometryFor(it.kind)), [items]);
  const mats = useMemo(
    () =>
      items.map(
        (it) =>
          new THREE.MeshStandardMaterial({
            color: it.color,
            metalness: 0.75,
            roughness: 0.32,
            flatShading: true,
            emissive: new THREE.Color(it.color),
            emissiveIntensity: 0.05,
            transparent: true,
            opacity: 0.4,
            depthWrite: false,
          }),
      ),
    [items],
  );
  useEffect(
    () => () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
    [geos, mats],
  );
  const refs = useRef<Array<THREE.Mesh | null>>([]);
  useFrame(({ clock }) => {
    if (!animate) return;
    const t = clock.elapsedTime;
    refs.current.forEach((m, i) => {
      const it = items[i];
      if (!m || !it) return;
      m.rotation.x = t * it.spin[0];
      m.rotation.y = t * it.spin[1];
      m.position.y = it.pos[1] + Math.sin(t * 0.4 + i) * 0.25;
    });
  });
  return (
    <>
      {items.map((it, i) => (
        <mesh
          key={i}
          ref={(m) => {
            refs.current[i] = m;
          }}
          geometry={geos[i]}
          material={mats[i]}
          position={it.pos as unknown as [number, number, number]}
          scale={it.s * 0.8}
          rotation={[i, i * 0.7, 0]}
        />
      ))}
    </>
  );
}

function CameraRig({ animate }: { animate: boolean }) {
  const progress = useScrollProgress();
  const size = useThree((s) => s.size);
  useEffect(() => useGlobalPointerSubscription(), []);
  useFrame(({ camera }, dt) => {
    const p = getGlobalPointer();
    const s = progress();
    // Narrow screens: pull back so the side objects stay at the edges, away from the text.
    const back = size.width < 768 ? 3 : 0;
    const tx = animate ? p.x * 0.6 : 0;
    const ty = -s * TRAVEL + (animate ? p.y * 0.35 : 0);
    // Revealed after being hidden: jump to the current scroll position instead of sweeping there.
    const k = animate && !takeBackgroundSnap() ? 1 - Math.exp(-6 * Math.min(dt, 0.1)) : 1;
    camera.position.x += (tx - camera.position.x) * k;
    camera.position.y += (ty - camera.position.y) * k;
    camera.position.z = 10 + back;
    camera.lookAt(camera.position.x * 0.4, camera.position.y, 0);
  });
  return null;
}

function Ready({ onReady }: { onReady?: () => void }) {
  const done = useRef(false);
  useFrame(() => {
    if (done.current || !onReady) return;
    done.current = true;
    requestAnimationFrame(() => onReady());
  });
  return null;
}

export default function BackgroundScene({ lowPower, reducedMotion, onReady }: BackgroundSceneProps) {
  const animate = !reducedMotion;
  return (
    <Canvas
      frameloop="demand"
      dpr={[1, lowPower ? 1 : 1.25]}
      camera={{ position: [0, 0, 10], fov: 50, near: 0.5, far: 40 }}
      gl={{ antialias: false, alpha: true, powerPreference: "default", stencil: false }}
      onCreated={({ gl }) => configureRenderer(gl)}
      style={{ pointerEvents: "none" }}
      aria-hidden="true"
    >
      <FramePacer animate={animate} />
      <ambientLight intensity={0.5} />
      <directionalLight position={[-5, 4, 6]} intensity={1.6} color="#8bbcff" />
      <pointLight position={[6, -6, 4]} intensity={30} distance={40} decay={1.4} color="#c9a96b" />
      <pointLight position={[-6, -22, 4]} intensity={26} distance={40} decay={1.4} color="#8b6cff" />
      <Orbs animate={animate} />
      <Particles count={lowPower ? 350 : 900} animate={animate} />
      <Solids count={lowPower ? 4 : SOLIDS.length} animate={animate} />
      <CameraRig animate={animate} />
      <Ready onReady={onReady} />
    </Canvas>
  );
}
