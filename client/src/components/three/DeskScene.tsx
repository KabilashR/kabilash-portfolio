import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  ContactShadows,
  Float,
  MeshReflectorMaterial,
  PerformanceMonitor,
} from "@react-three/drei";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject, type RefObject } from "react";
import * as THREE from "three";
import { getGlobalPointer, useGlobalPointerSubscription } from "../../lib/pointer";
import { PORTRAIT_BLEED, PortraitModel, type PortraitPointer } from "./PortraitScene";
import { configureRenderer, useRoomEnvironment } from "./shared/env";
import { Desk, Keyboard, METAL, Monitor, Mouse } from "./shared/workstation";
import { Region, RegionRoot, Warmup } from "./shared/regions";
import { ErrorBoundary } from "../ui/ErrorBoundary";

/**
 * The hero: the 3D workstation AND the 3D portrait in ONE WebGL context.
 *
 * Draw order per frame: desk scene → legibility grade (a screen-space quad replicating the old CSS
 * gradients, so text stays readable) → the portrait as its own region on top. The portrait is
 * therefore never darkened by the grade and never fights the desk for depth.
 */

export interface HeroPortrait {
  src: string;
  track: RefObject<HTMLElement | null>;
  caption: RefObject<HTMLElement | null>;
  pointer: MutableRefObject<PortraitPointer>;
}

export interface DeskSceneProps {
  /** Pauses rendering entirely when the hero is off-screen. */
  active: boolean;
  reducedMotion: boolean;
  /** 0 → 1 as the hero scrolls out of view; drives the cinematic dolly. */
  scrollProgress: RefObject<number>;
  /** Lower-cost path for small or low-power devices. */
  lowPower: boolean;
  /** When set, the portrait is rendered in this canvas. */
  portrait: HeroPortrait | null;
  /** First frame (desk and portrait) is on screen. */
  onReady: () => void;
  /** The portrait could not be rendered in 3D (the desk keeps running; the DOM photo takes over). */
  onPortraitError?: () => void;
}

function Mug() {
  return (
    <group position={[-1.12, 0.14, 0.18]}>
      <mesh castShadow>
        <cylinderGeometry args={[0.08, 0.07, 0.2, 32]} />
        <meshPhysicalMaterial color="#e9e6df" roughness={0.3} clearcoat={0.6} />
      </mesh>
      <mesh position={[0.09, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <torusGeometry args={[0.045, 0.012, 12, 24, Math.PI]} />
        <meshPhysicalMaterial color="#e9e6df" roughness={0.3} />
      </mesh>
    </group>
  );
}

/** Decorative objects: no shadow casting (so the shadow map can stay static) and no transmission pass. */
function FloatingObjects({ animate }: { animate: boolean }) {
  const speed = animate ? 1 : 0;
  return (
    <group>
      <Float speed={1.4 * speed} rotationIntensity={0.8 * speed} floatIntensity={0.9 * speed} position={[0.95, 2.95, -1.6]}>
        <mesh>
          <icosahedronGeometry args={[0.28, 0]} />
          <meshStandardMaterial color={METAL.titanium} metalness={1} roughness={0.18} flatShading />
        </mesh>
      </Float>
      <Float speed={1.1 * speed} rotationIntensity={1 * speed} floatIntensity={1.2 * speed} position={[2.45, 2.35, -1.1]}>
        <mesh>
          <torusKnotGeometry args={[0.2, 0.06, 128, 20]} />
          <meshStandardMaterial color={METAL.gold} metalness={1} roughness={0.2} />
        </mesh>
      </Float>
      <Float speed={1.7 * speed} rotationIntensity={0.6 * speed} floatIntensity={0.8 * speed} position={[1.75, 0.75, 0.9]}>
        <mesh>
          <octahedronGeometry args={[0.16, 0]} />
          {/* Glass look from clearcoat + reflections instead of a full-scene transmission pass. */}
          <meshPhysicalMaterial color="#9cc4ff" metalness={0.1} roughness={0.04} clearcoat={1} transparent opacity={0.78} envMapIntensity={2} />
        </mesh>
      </Float>
      <Float speed={1.2 * speed} rotationIntensity={0.5 * speed} floatIntensity={0.7 * speed} position={[0.5, 0.45, 1.75]}>
        <mesh rotation={[0.6, 0.4, 0]}>
          <torusGeometry args={[0.15, 0.035, 20, 48]} />
          <meshStandardMaterial color={METAL.silver} metalness={1} roughness={0.15} />
        </mesh>
      </Float>
      <Float speed={0.9 * speed} rotationIntensity={0.7 * speed} floatIntensity={1 * speed} position={[-0.55, 2.95, -2]}>
        <mesh>
          <dodecahedronGeometry args={[0.14, 0]} />
          <meshStandardMaterial color="#3d8bff" metalness={0.6} roughness={0.25} emissive="#3d8bff" emissiveIntensity={0.35} />
        </mesh>
      </Float>
    </group>
  );
}

function CameraRig({ animate, scrollProgress }: { animate: boolean; scrollProgress: RefObject<number> }) {
  const { camera, size } = useThree();
  const intro = useRef(animate ? 0 : 1);
  const target = useMemo(() => new THREE.Vector3(0.15, 1.45, 0), []);
  useEffect(() => useGlobalPointerSubscription(), []);

  useFrame((_, delta) => {
    intro.current = Math.min(1, intro.current + delta * 0.45);
    const e = 1 - Math.pow(1 - intro.current, 3); // ease-out cubic
    const s = scrollProgress.current ?? 0;
    const pointer = getGlobalPointer();
    const px = animate ? pointer.x : 0;
    const py = animate ? pointer.y : 0;

    // Intro dolly from a wide establishing shot, then pointer parallax and scroll push-in.
    const x = THREE.MathUtils.lerp(-2.5, 0, e) + px * 0.55;
    const y = THREE.MathUtils.lerp(3.6, 2.15, e) + py * 0.3 - s * 0.5;
    // Portrait screens see less horizontally: pull back so the workspace still frames well.
    const fit = size.width / size.height < 1 ? 1.6 : 1;
    const z = (THREE.MathUtils.lerp(11, 7.4, e) - s * 2.2) * fit;
    const k = animate ? 1 - Math.pow(0.001, Math.min(delta, 0.1)) : 1;
    camera.position.x += (x - camera.position.x) * k;
    camera.position.y += (y - camera.position.y) * k;
    camera.position.z += (z - camera.position.z) * k;
    camera.lookAt(target);
  });
  return null;
}

/**
 * Text-legibility grade drawn in screen space right after the desk: the same three gradients the
 * hero used to apply in CSS (vignette, left text shade, bottom fade). Done in-canvas so the
 * portrait region, drawn afterwards, is never darkened.
 */
function GradeOverlay() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const mesh = useRef<THREE.Mesh>(null);
  const tex = useMemo(() => {
    const W = Math.max(1, Math.round(size.width / 3));
    const H = Math.max(1, Math.round(size.height / 3));
    const px = 1 / 3; // canvas px per CSS px
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const ctx = c.getContext("2d")!;
    // radial-gradient(75% 70% at 60% 45%, transparent, rgba(6,7,9,.55))
    const rx = 0.75 * W;
    const ry = 0.7 * H;
    ctx.save();
    ctx.translate(0.6 * W, 0.45 * H);
    ctx.scale(1, ry / rx);
    const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    rg.addColorStop(0, "rgba(6,7,9,0)");
    rg.addColorStop(1, "rgba(6,7,9,0.55)");
    ctx.fillStyle = rg;
    ctx.fillRect(-W * 2, -H * 4, W * 4, H * 8);
    ctx.restore();
    // Left text shade: full width on small screens, 52% from the lg breakpoint.
    const lw = window.innerWidth >= 1024 ? W * 0.52 : W;
    const lg = ctx.createLinearGradient(0, 0, lw, 0);
    lg.addColorStop(0, "rgba(6,7,9,0.95)");
    lg.addColorStop(0.5, "rgba(6,7,9,0.55)");
    lg.addColorStop(1, "rgba(6,7,9,0)");
    ctx.fillStyle = lg;
    ctx.fillRect(0, 0, lw, H);
    // Bottom fade (h-48 = 192 px).
    const bh = Math.min(H, 192 * px);
    const bg = ctx.createLinearGradient(0, H, 0, H - bh);
    bg.addColorStop(0, "rgba(6,7,9,1)");
    bg.addColorStop(1, "rgba(6,7,9,0)");
    ctx.fillStyle = bg;
    ctx.fillRect(0, H - bh, W, bh);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [size.width, size.height]);
  useEffect(() => () => tex.dispose(), [tex]);

  // Hidden while the floor reflection and contact shadows render their own passes (priority 0)…
  useFrame(() => {
    if (mesh.current) mesh.current.visible = false;
  }, -1);
  // …then shown and glued to the camera after the rig has moved it, just before the main render.
  useFrame(() => {
    const m = mesh.current;
    if (!m) return;
    m.visible = true;
    const d = 0.5;
    const h = 2 * d * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    m.position.copy(camera.position);
    m.quaternion.copy(camera.quaternion);
    m.translateZ(-d);
    m.scale.set(h * camera.aspect, h, 1);
  }, 0.5);

  return (
    <mesh ref={mesh} renderOrder={1000} frustumCulled={false}>
      <planeGeometry />
      <meshBasicMaterial map={tex} transparent depthTest={false} depthWrite={false} toneMapped={false} fog={false} />
    </mesh>
  );
}

function SceneEnvironment() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  // Suspends until the environment is prefiltered (shaders compiled in the background). Sits in the
  // same Suspense boundary as <Warmup>, and is set during render (not in an effect), so it is in place
  // before <Warmup> compiles.
  const env = useRoomEnvironment(gl);
  if (scene.environment !== env) {
    scene.environment = env;
    scene.environmentIntensity = 0.55;
  }
  useEffect(
    () => () => {
      scene.environment = null;
    },
    [scene],
  );
  return null;
}

/**
 * The degraded floor's material, compiled up front with everything else but never seen (far outside the
 * view, near-zero size): switching the floor to it under load then needs no shader compile.
 */
function PrewarmFallbackFloor() {
  return (
    <mesh position={[0, -50, 0]} scale={1e-4}>
      <planeGeometry args={[1, 1]} />
      <meshStandardMaterial color="#08090b" roughness={0.45} metalness={0.5} />
    </mesh>
  );
}

/** The shadow map is rendered once (everything that casts is static), not every frame. */
function StaticShadows({ enabled }: { enabled: boolean }) {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
  }, [gl, enabled]);
  return null;
}

function FirstFrame({ onReady }: { onReady: () => void }) {
  const done = useRef(false);
  useFrame(() => {
    if (done.current) return;
    done.current = true;
    requestAnimationFrame(() => onReady());
  }, 2);
  return null;
}

export default function DeskScene({ active, reducedMotion, scrollProgress, lowPower, portrait, onReady, onPortraitError }: DeskSceneProps) {
  // Never render more pixels than the screen has; cap dense screens at 1.5 (phones need ~1.5 or the
  // photo frame's edges visibly stair-step).
  const maxDpr = Math.min(1.5, window.devicePixelRatio || 1);
  const [dpr, setDpr] = useState<number>(maxDpr);
  // Shadows are decided once at mount. Turning them off later (as the degrade path used to) changes the
  // shader of every lit material and forced a synchronous recompile of the whole scene mid-scroll, the
  // very moment the frame rate was already low. The shadow map is static, so keeping it costs little.
  const shadowsOn = !lowPower;
  const [degraded, setDegraded] = useState(lowPower);
  const [compiled, setCompiled] = useState(false);
  const handleCompiled = useCallback(() => setCompiled(true), []);
  const animate = !reducedMotion;

  return (
    <Canvas
      // Explicit PCF: three.js silently swaps deprecated PCFSoft (R3F's default) for PCF at the first
      // shadow pass, which changes every shader and forces a synchronous recompile of the whole scene.
      shadows={shadowsOn ? "percentage" : false}
      dpr={dpr}
      resize={{ offsetSize: true, scroll: false }}
      frameloop={compiled && active ? (animate ? "always" : "demand") : "never"}
      camera={{ position: [0, 2.15, 7.4], fov: 34, near: 0.1, far: 60 }}
      gl={{ antialias: true, powerPreference: "high-performance", alpha: true }}
      onCreated={({ gl }) => {
        configureRenderer(gl);
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.25;
      }}
      aria-hidden="true"
    >
      <PerformanceMonitor
        // Under sustained load: fewer pixels, and the plain floor instead of the reflection pass (its shader
        // is pre-compiled, see PrewarmFallbackFloor). Nothing else changes, so nothing recompiles.
        onDecline={() => {
          setDpr(Math.min(maxDpr, lowPower ? 1.25 : 1));
          setDegraded(true);
        }}
        onIncline={() => !lowPower && setDpr(maxDpr)}
      />
      <RegionRoot renderMain>
        <fog attach="fog" args={["#060709", 10, 22]} />
        <ambientLight intensity={0.4} />
        <hemisphereLight args={["#cfd8ff", "#0a0b0e", 0.35]} />
        <spotLight
          position={[3.5, 6, 4]}
          angle={0.42}
          penumbra={0.9}
          intensity={160}
          color="#fff4e2"
          castShadow={shadowsOn}
          shadow-mapSize={[2048, 2048]}
          shadow-bias={-0.0004}
        />
        <pointLight position={[-4, 2.5, -2]} intensity={40} color="#3d8bff" />
        <pointLight position={[3, 1.5, -2.5]} intensity={22} color="#c9a96b" />
        <pointLight position={[0, 3, 3]} intensity={14} color="#ffffff" />
        {/* Cool rim from behind separates the desk silhouette from the dark background. */}
        <directionalLight position={[-1.5, 3.5, -5]} intensity={1.6} color="#8fb4ff" />

        <FloatingObjects animate={animate} />

        {/* Reflective studio floor (one reduced-resolution reflection pass; plain gloss when degraded). */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[40, 40]} />
          {degraded ? (
            <meshStandardMaterial color="#08090b" roughness={0.45} metalness={0.5} />
          ) : (
            <MeshReflectorMaterial
              resolution={384}
              mixBlur={1}
              mixStrength={18}
              blur={[320, 100]}
              roughness={0.85}
              depthScale={1.1}
              minDepthThreshold={0.4}
              maxDepthThreshold={1.3}
              color="#08090b"
              metalness={0.55}
              mirror={0.5}
            />
          )}
        </mesh>
        {/* Contact shadows are baked once: the desk never moves. */}
        {/* Bakes again after warm-up: drei keeps its frame count per render, and this component re-renders
            when warm-up completes. (Not remounted: unmounting would free the programs warm-up compiled.) */}
        <ContactShadows position={[0, 0.005, 0]} opacity={0.7} scale={9} blur={2.4} far={2.5} resolution={lowPower ? 256 : 1024} frames={1} />
        <StaticShadows enabled={shadowsOn} />
        {!lowPower && <PrewarmFallbackFloor />}

        <CameraRig animate={animate} scrollProgress={scrollProgress} />
        <GradeOverlay />

        {/* Everything that is prepared off the main thread (environment map, workstation geometry, the
            portrait) suspends here, in the same boundary as <Warmup>, so warm-up compiles the full scene. */}
        <Suspense fallback={null}>
          <group position={[0, 0.82, 0]}>
            <Desk />
            <Monitor animate={animate} />
            <Keyboard />
            <Mouse />
            <Mug />
          </group>
          {/* Studio reflections: one locally prefiltered environment shared with the portrait (no network HDRs).
              Attached before the first compile, so pre-compiled shaders match what renders. */}
          <SceneEnvironment />
          {portrait && (
            <ErrorBoundary fallback={null} onError={onPortraitError}>
              <Region track={portrait.track} bleed={PORTRAIT_BLEED} order={10}>
                <PortraitModel
                  src={portrait.src}
                  anchor={portrait.track}
                  caption={portrait.caption}
                  pointer={portrait.pointer}
                  lowPower={lowPower}
                  animate={animate}
                />
              </Region>
            </ErrorBoundary>
          )}
          <Warmup onReady={handleCompiled} offscreenVariants={shadowsOn} dryFrame />
        </Suspense>
      </RegionRoot>
      {compiled && <FirstFrame onReady={onReady} />}
    </Canvas>
  );
}
