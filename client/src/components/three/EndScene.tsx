import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, use, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import * as THREE from "three";
import { getGlobalPointer, useGlobalPointerSubscription } from "../../lib/pointer";
import { TECH_LOGOS, type TechLogo } from "../skills/techLogos";
import { BUILD_SCRIPT } from "./codeTexture";
import { configureRenderer, loadRoomEnvironment } from "./shared/env";
import { buildLogoModel, loadLogoModels } from "./shared/logoModels";
import { Warmup } from "./shared/regions";
import { Monitor } from "./shared/workstation";

/**
 * Closing scene above the footer: a holographic grid floor running toward the horizon, a floating
 * monitor mid-build, and the tech stack orbiting it. Scrolling into the band moves the camera
 * forward, so the page ends by "entering" the developer environment.
 */

export interface EndSceneProps {
  track: RefObject<HTMLElement | null>;
  active: boolean;
  reducedMotion: boolean;
  lowPower: boolean;
  onReady?: () => void;
}

const ORBIT = ["React.js", "TypeScript", "Python", "Playwright", "Node.js", "MongoDB", "Figma", "JavaScript"];

const gridVertex = /* glsl */ `
  varying vec2 vWorld;
  varying float vDist;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xz;
    vec4 mv = viewMatrix * w;
    vDist = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

const gridFragment = /* glsl */ `
  uniform float uTime;
  varying vec2 vWorld;
  varying float vDist;
  float line(vec2 p, float scale) {
    vec2 g = abs(fract(p / scale - 0.5) - 0.5) / fwidth(p / scale);
    return 1.0 - min(min(g.x, g.y), 1.0);
  }
  void main() {
    vec2 p = vWorld + vec2(0.0, uTime * 0.6);
    float minor = line(p, 1.0);
    float major = line(p, 5.0);
    float fade = 1.0 - smoothstep(4.0, 26.0, vDist);
    vec3 blue = vec3(0.24, 0.55, 1.0);
    vec3 gold = vec3(0.79, 0.66, 0.42);
    vec3 col = blue * minor * 0.45 + gold * major * 0.8;
    float a = max(minor * 0.45, major * 0.9) * fade;
    gl_FragColor = vec4(col * fade, a);
  }
`;

function GridFloor({ animate }: { animate: boolean }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: gridVertex,
        fragmentShader: gridFragment,
        uniforms: { uTime: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );
  useEffect(() => () => mat.dispose(), [mat]);
  useFrame(({ clock }) => {
    mat.uniforms.uTime!.value = animate ? clock.elapsedTime : 0;
  });
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -8]} material={mat}>
      <planeGeometry args={[60, 40]} />
    </mesh>
  );
}

function OrbitLogo({ logo, index, total, env, animate }: { logo: TechLogo; index: number; total: number; env: THREE.Texture; animate: boolean }) {
  const model = useMemo(() => buildLogoModel(logo), [logo]);
  const mats = useMemo(
    () =>
      model.parts.map(
        (p) =>
          new THREE.MeshStandardMaterial({
            color: p.color,
            emissive: p.color,
            emissiveIntensity: 0.2,
            metalness: 0.3,
            roughness: 0.28,
            envMap: env,
            envMapIntensity: 0.6,
          }),
      ),
    [model, env],
  );
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats]);
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    const t = animate ? clock.elapsedTime : 0;
    const a = (index / total) * Math.PI * 2 + t * 0.18;
    g.position.set(Math.cos(a) * 2.6, 1.75 + Math.sin(a * 2 + index) * 0.22, Math.sin(a) * 1.5 - 1.2);
    g.rotation.y = -a + Math.PI / 2;
  });
  return (
    <group ref={ref} scale={0.36}>
      <group scale={[model.scale, -model.scale, model.scale]}>
        {model.parts.map((p, i) => (
          <mesh key={i} geometry={p.geometry} material={mats[i]} />
        ))}
      </group>
    </group>
  );
}

function Rig({ track, animate }: { track: RefObject<HTMLElement | null>; animate: boolean }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const look = useMemo(() => new THREE.Vector3(0, 1.3, -1.2), []);
  useEffect(() => useGlobalPointerSubscription(), []);
  useFrame((_, dt) => {
    let p = 0.6;
    if (animate && track.current) {
      const r = track.current.getBoundingClientRect();
      const vh = window.innerHeight;
      p = THREE.MathUtils.clamp((vh - r.top) / (vh + r.height), 0, 1);
    }
    const ptr = getGlobalPointer();
    const narrow = size.width / size.height < 1.1 ? 1.35 : 1;
    // Fly forward into the environment as the band scrolls into view.
    const tz = THREE.MathUtils.lerp(8.4, 4.9, p) * narrow;
    const ty = THREE.MathUtils.lerp(2.6, 1.75, p) + (animate ? ptr.y * 0.2 : 0);
    const tx = animate ? ptr.x * 0.5 : 0;
    const k = animate ? 1 - Math.exp(-5 * Math.min(dt, 0.1)) : 1;
    camera.position.x += (tx - camera.position.x) * k;
    camera.position.y += (ty - camera.position.y) * k;
    camera.position.z += (tz - camera.position.z) * k;
    camera.lookAt(look);
  });
  return null;
}

function SceneContent({ track, reducedMotion, lowPower }: Omit<EndSceneProps, "active" | "onReady">) {
  const animate = !reducedMotion;
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const logos = useMemo(() => {
    const names = lowPower ? ORBIT.slice(0, 5) : ORBIT;
    return names.map((n) => TECH_LOGOS.find((l) => l.name === n)).filter((l): l is TechLogo => Boolean(l?.svg));
  }, [lowPower]);
  // Environment and logo extrusion are prepared off the critical path (both started before either is
  // awaited); the scene suspends until they are ready instead of blocking the main thread on mount.
  const envReady = loadRoomEnvironment(gl);
  const modelsReady = loadLogoModels(logos);
  const env = use(envReady);
  use(modelsReady);
  if (scene.environment !== env) {
    scene.environment = env;
    scene.environmentIntensity = 0.5;
  }
  const monitor = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (monitor.current && animate) monitor.current.position.y = 0.35 + Math.sin(clock.elapsedTime * 0.8) * 0.06;
  });
  return (
    <>
      <fog attach="fog" args={["#060709", 9, 24]} />
      <ambientLight intensity={0.4} />
      <spotLight position={[0, 6, 4]} angle={0.6} penumbra={1} intensity={60} color="#fff4e2" />
      <pointLight position={[-4, 2, 1]} intensity={20} color="#3d8bff" />
      <pointLight position={[4, 2, 1]} intensity={14} color="#c9a96b" />
      <pointLight position={[0, 1, -4]} intensity={12} color="#8b6cff" />
      <GridFloor animate={animate} />
      <group ref={monitor} position={[0, 0.35, -1.2]}>
        <Monitor animate={animate} script={BUILD_SCRIPT} glow={3} />
      </group>
      {logos.map((l, i) => (
        <OrbitLogo key={l.name} logo={l} index={i} total={logos.length} env={env} animate={animate} />
      ))}
      <Rig track={track} animate={animate} />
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

export default function EndScene({ track, active, reducedMotion, lowPower, onReady }: EndSceneProps) {
  const [compiled, setCompiled] = useState(false);
  const onCompiled = useCallback(() => setCompiled(true), []);
  return (
    <Canvas
      frameloop={compiled && active ? (reducedMotion ? "demand" : "always") : "never"}
      dpr={[1, lowPower ? 1.25 : 1.5]}
      resize={{ offsetSize: true, scroll: false }}
      camera={{ position: [0, 2.6, 8.4], fov: 38, near: 0.1, far: 40 }}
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
        <SceneContent track={track} reducedMotion={reducedMotion} lowPower={lowPower} />
        <Warmup onReady={onCompiled} dryFrame />
      </Suspense>
      {compiled && <FirstFrame onReady={onReady} />}
    </Canvas>
  );
}
