import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { Suspense, use, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import * as THREE from "three";
import { getGlobalPointer, useGlobalPointerSubscription } from "../../lib/pointer";
import { TECH_LOGOS, type TechLogo } from "../skills/techLogos";
import { API_SCRIPT } from "./codeTexture";
import { configureRenderer, loadRoomEnvironment, useRoomEnvironment } from "./shared/env";
import { RoundedBox } from "./shared/geometry";
import { buildLogoModel, loadLogoModels } from "./shared/logoModels";
import { Warmup } from "./shared/regions";
import { Desk, Keyboard, METAL, Monitor, Mouse } from "./shared/workstation";

/**
 * The About section's 3D workspace: a compact developer desk (monitor running an API test,
 * keyboard, mouse), the real profile photo in a desk frame, holographic code panels, and tech
 * logos that join the scene as the section scrolls, then rise away toward the Skills section.
 *
 * Cost profile: no shadow maps, no reflections, one cached environment map, static code-panel
 * textures, one shared monitor texture updated only when its text changes.
 */

export interface AboutWorkspaceProps {
  /** Element whose passage through the viewport drives the scroll story (the About section). */
  track: RefObject<HTMLElement | null>;
  photo: string;
  active: boolean;
  reducedMotion: boolean;
  lowPower: boolean;
  onReady?: () => void;
}

const LOGO_NAMES = ["Playwright", "React.js", "TypeScript", "Python", "Node.js", "JIRA"];

/** Progress 0 → 1 as the tracked element travels from the bottom of the viewport to the top. */
function readProgress(el: HTMLElement | null) {
  if (!el) return 0.5;
  const r = el.getBoundingClientRect();
  const vh = window.innerHeight;
  return THREE.MathUtils.clamp((vh - r.top) / (vh + r.height), 0, 1);
}

const smooth = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b);

function holoTexture(title: string, lines: string[]) {
  const W = 512;
  const H = 320;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "rgba(40,110,255,0.10)";
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "rgba(139,188,255,0.75)";
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, W - 4, H - 4);
  ctx.fillStyle = "rgba(139,188,255,0.18)";
  ctx.fillRect(0, 0, W, 40);
  ctx.font = "600 20px 'JetBrains Mono', monospace";
  ctx.fillStyle = "#e2cc9c";
  ctx.fillText(title, 18, 27);
  ctx.font = "18px 'JetBrains Mono', monospace";
  lines.forEach((l, i) => {
    ctx.fillStyle = l.startsWith("✓") ? "#3fb68b" : l.startsWith("//") ? "#5d7fa8" : "#b9d4ff";
    ctx.fillText(l, 18, 74 + i * 30);
  });
  // Scanlines for the holographic look.
  ctx.fillStyle = "rgba(255,255,255,0.035)";
  for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const PANELS = [
  {
    title: "checkout.spec.ts",
    lines: ["test('pays with saved card', ...", "  await cart.checkout();", "  await expect(receipt)", "    .toBeVisible();", "✓ 12 passed  (4.1s)"],
    pos: [-1.75, 1.95, -0.35] as const,
    rot: [0, 0.42, 0] as const,
    appear: 0.12,
  },
  {
    title: "api/health",
    lines: ["GET /health/ready  200", "p95 latency   84 ms", "// contract: OpenAPI 3.1", "schema ✓  auth ✓  rate ✓", "✓ all checks green"],
    pos: [1.8, 2.05, -0.4] as const,
    rot: [0, -0.45, 0] as const,
    appear: 0.24,
  },
];

function HoloPanel({ panel, progress, animate }: { panel: (typeof PANELS)[number]; progress: RefObject<number>; animate: boolean }) {
  const tex = useMemo(() => holoTexture(panel.title, panel.lines), [panel]);
  useEffect(() => () => tex.dispose(), [tex]);
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m) return;
    const p = progress.current ?? 0;
    const k = smooth(panel.appear, panel.appear + 0.14, p);
    const mat = m.material as THREE.MeshBasicMaterial;
    mat.opacity = 0.85 * k;
    m.visible = k > 0.01;
    m.scale.setScalar(0.85 + 0.15 * k);
    m.position.y = panel.pos[1] + (1 - k) * -0.25 + (animate ? Math.sin(clock.elapsedTime * 0.8 + panel.appear * 10) * 0.03 : 0);
  });
  return (
    <mesh ref={ref} position={panel.pos as unknown as [number, number, number]} rotation={panel.rot as unknown as [number, number, number]}>
      <planeGeometry args={[1.25, 0.78]} />
      <meshBasicMaterial map={tex} transparent depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} toneMapped={false} />
    </mesh>
  );
}

function FloatingLogo({ logo, index, total, progress, animate, env }: { logo: TechLogo; index: number; total: number; progress: RefObject<number>; animate: boolean; env: THREE.Texture }) {
  const model = useMemo(() => buildLogoModel(logo), [logo]);
  const mats = useMemo(
    () =>
      model.parts.map(
        (p) =>
          new THREE.MeshStandardMaterial({
            color: p.color,
            emissive: p.color,
            emissiveIntensity: 0.15,
            metalness: 0.25,
            roughness: 0.3,
            envMap: env,
            envMapIntensity: 0.6,
            transparent: true,
          }),
      ),
    [model, env],
  );
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats]);
  const ref = useRef<THREE.Group>(null);
  // Arranged on an arc above and around the desk.
  const angle = (index / Math.max(1, total - 1)) * Math.PI * 0.9 - Math.PI * 0.45;
  const base = useMemo(() => new THREE.Vector3(Math.sin(angle) * 2.25, 2.15 + Math.cos(angle * 2) * 0.2, -0.9 - Math.cos(angle) * 0.4), [angle]);
  const appear = 0.3 + index * 0.06;

  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    const p = progress.current ?? 0;
    const t = clock.elapsedTime;
    const k = smooth(appear, appear + 0.12, p);
    // Past the middle of the section the logos lift away toward the Skills wall below.
    const rise = smooth(0.72, 1, p);
    g.visible = k > 0.01;
    g.scale.setScalar(0.32 * k);
    g.position.set(base.x * (1 + rise * 0.25), base.y + rise * 1.2 + (animate ? Math.sin(t * 0.9 + index) * 0.06 : 0), base.z);
    g.rotation.y = animate ? Math.sin(t * 0.6 + index) * 0.5 : 0;
    const o = k * (1 - rise * 0.85);
    for (const m of mats) m.opacity = o;
  });

  return (
    <group ref={ref}>
      <group scale={[model.scale, -model.scale, model.scale]}>
        {model.parts.map((p, i) => (
          <mesh key={i} geometry={p.geometry} material={mats[i]} />
        ))}
      </group>
    </group>
  );
}

function coverFit(tex: THREE.Texture, boxW: number, boxH: number) {
  const img = tex.image as { width: number; height: number } | undefined;
  if (!img?.width) return;
  const imgAspect = img.width / img.height;
  const boxAspect = boxW / boxH;
  if (imgAspect > boxAspect) {
    tex.repeat.set(boxAspect / imgAspect, 1);
    tex.offset.set((1 - tex.repeat.x) / 2, 0);
  } else {
    tex.repeat.set(1, imgAspect / boxAspect);
    // Keep the face: bias the crop toward the upper part of the photo (like object-position 50% 30%).
    tex.offset.set(0, (1 - tex.repeat.y) * 0.7);
  }
}

function DeskPhoto({ src }: { src: string }) {
  const tex = useLoader(THREE.TextureLoader, src);
  const W = 0.42;
  const H = 0.52;
  useEffect(() => {
    tex.colorSpace = THREE.SRGBColorSpace;
    coverFit(tex, W, H);
    tex.needsUpdate = true;
  }, [tex]);
  return (
    // A standing desk frame, angled toward the viewer.
    <group position={[1.12, 0.37, 0.05]} rotation={[-0.12, -0.42, 0]}>
      <RoundedBox args={[W + 0.07, H + 0.07, 0.035]} radius={0.015} smoothness={3}>
        <meshStandardMaterial color={METAL.gold} metalness={0.9} roughness={0.28} />
      </RoundedBox>
      <mesh position={[0, 0, 0.019]}>
        <planeGeometry args={[W, H]} />
        {/* Unlit and not tone-mapped: the photograph is shown exactly as it is. */}
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
      <mesh position={[0, -0.2, -0.09]} rotation={[0.5, 0, 0]}>
        <boxGeometry args={[0.04, 0.3, 0.02]} />
        <meshStandardMaterial color={METAL.titanium} metalness={0.9} roughness={0.3} />
      </mesh>
    </group>
  );
}

function SoftShadow() {
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const ctx = c.getContext("2d")!;
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(0,0,0,0.75)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }, []);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.4, 0]} scale={[4.2, 2.4, 1]}>
      <planeGeometry />
      <meshBasicMaterial map={tex} transparent depthWrite={false} />
    </mesh>
  );
}

function Rig({ track, progress, animate }: { track: RefObject<HTMLElement | null>; progress: RefObject<number>; animate: boolean }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const look = useMemo(() => new THREE.Vector3(), []);
  useEffect(() => useGlobalPointerSubscription(), []);
  useFrame((_, dt) => {
    const p = animate ? readProgress(track.current) : 0.55;
    (progress as { current: number }).current = p;
    const ptr = getGlobalPointer();
    // Narrower stages see less horizontally: back off so the side panels stay in frame.
    const fit = THREE.MathUtils.clamp(1.55 / (size.width / size.height), 1, 1.3);
    // Scroll story: a slow orbit from a wide establishing angle to a closer three-quarter view.
    const orbit = THREE.MathUtils.lerp(-0.42, 0.32, p);
    const dist = THREE.MathUtils.lerp(7.8, 6.3, smooth(0, 0.6, p)) * fit;
    const tx = Math.sin(orbit) * dist + (animate ? ptr.x * 0.35 : 0);
    const ty = THREE.MathUtils.lerp(2.7, 2.1, p) + (animate ? ptr.y * 0.2 : 0);
    const tz = Math.cos(orbit) * dist;
    const k = animate ? 1 - Math.exp(-5 * Math.min(dt, 0.1)) : 1;
    camera.position.x += (tx - camera.position.x) * k;
    camera.position.y += (ty - camera.position.y) * k;
    camera.position.z += (tz - camera.position.z) * k;
    look.set(0, 1.45 + smooth(0.7, 1, p) * 0.35, 0);
    camera.lookAt(look);
  });
  return null;
}

function SceneEnv() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const env = useRoomEnvironment(gl);
  if (scene.environment !== env) {
    scene.environment = env;
    scene.environmentIntensity = 0.5;
  }
  return null;
}

function Workspace({ track, photo, reducedMotion, lowPower }: Omit<AboutWorkspaceProps, "active" | "onReady">) {
  const animate = !reducedMotion;
  const gl = useThree((s) => s.gl);
  const progress = useRef(0);
  const logos = useMemo(() => {
    const names = lowPower ? LOGO_NAMES.slice(0, 4) : LOGO_NAMES;
    return names.map((n) => TECH_LOGOS.find((l) => l.name === n)).filter((l): l is TechLogo => Boolean(l?.svg));
  }, [lowPower]);
  // Environment and logo extrusion are prepared off the critical path (both started before either is
  // awaited); the scene suspends until they are ready instead of blocking the main thread on mount.
  const envReady = loadRoomEnvironment(gl);
  const modelsReady = loadLogoModels(logos);
  const env = use(envReady);
  use(modelsReady);

  return (
    <>
      <SceneEnv />
      <ambientLight intensity={0.45} />
      <hemisphereLight args={["#cfd8ff", "#0a0b0e", 0.4]} />
      <spotLight position={[2.5, 5, 3.5]} angle={0.5} penumbra={0.9} intensity={70} color="#fff4e2" />
      <pointLight position={[-3.5, 2.5, -1.5]} intensity={18} color="#3d8bff" />
      <pointLight position={[3, 1.2, -2]} intensity={10} color="#c9a96b" />
      <directionalLight position={[-1, 3, -4]} intensity={1.2} color="#8b6cff" />

      <group position={[0, 0.8, 0]}>
        <Desk width={2.8} />
        <group scale={0.82} position={[-0.1, 0, -0.05]}>
          <Monitor animate={animate} script={API_SCRIPT} glow={2} />
        </group>
        <group scale={0.82}>
          <Keyboard />
          <Mouse />
        </group>
        <DeskPhoto src={photo} />
      </group>
      <SoftShadow />
      {(lowPower ? PANELS.slice(0, 1) : PANELS).map((p) => (
        <HoloPanel key={p.title} panel={p} progress={progress} animate={animate} />
      ))}
      {logos.map((l, i) => (
        <FloatingLogo key={l.name} logo={l} index={i} total={logos.length} progress={progress} animate={animate} env={env} />
      ))}
      <Rig track={track} progress={progress} animate={animate} />
    </>
  );
}

function FirstFrame({ onReady }: { onReady?: () => void }) {
  const done = useRef(false);
  useFrame(() => {
    if (done.current || !onReady) return;
    done.current = true;
    requestAnimationFrame(() => onReady());
  });
  return null;
}

export default function AboutWorkspace({ track, photo, active, reducedMotion, lowPower, onReady }: AboutWorkspaceProps) {
  const [compiled, setCompiled] = useState(false);
  const onCompiled = useCallback(() => setCompiled(true), []);
  return (
    <Canvas
      frameloop={compiled && active ? (reducedMotion ? "demand" : "always") : "never"}
      dpr={[1, lowPower ? 1.25 : 1.5]}
      resize={{ offsetSize: true, scroll: false }}
      camera={{ position: [-2.6, 2.5, 6], fov: 32, near: 0.1, far: 40 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance", stencil: false }}
      onCreated={({ gl }) => {
        configureRenderer(gl);
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.2;
      }}
      style={{ pointerEvents: "none" }}
      aria-hidden="true"
    >
      <Suspense fallback={null}>
        <Workspace track={track} photo={photo} reducedMotion={reducedMotion} lowPower={lowPower} />
        <Warmup onReady={onCompiled} dryFrame />
      </Suspense>
      {compiled && <FirstFrame onReady={onReady} />}
    </Canvas>
  );
}
