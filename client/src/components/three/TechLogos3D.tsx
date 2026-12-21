import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { createContext, Suspense, use, useCallback, useContext, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import * as THREE from "three";
import type { TechLogo } from "../skills/techLogos";
import { configureRenderer, loadRoomEnvironment, releaseRoomEnvironment } from "./shared/env";
import { RoundedBox } from "./shared/geometry";
import { buildLogoModel, loadLogoModels, LOGO_BEVEL } from "./shared/logoModels";
import { Region, RegionRoot, useRegion, Warmup } from "./shared/regions";

/**
 * Per-logo interaction state, written by DOM pointer/focus handlers and read every frame.
 * Kept in a mutable object (not React state) so pointer movement never re-renders React.
 */
export interface LogoInput {
  hover: boolean;
  /** Pointer position over the tile, -1..1 on each axis (0 when idle). */
  px: number;
  py: number;
  /** Accumulated spin target in radians; each hover-enter adds one full turn. */
  spin: number;
  selected: boolean;
}

export interface TechLogoTile {
  logo: TechLogo;
  track: RefObject<HTMLElement | null>;
  input: LogoInput;
}

interface Props {
  tiles: TechLogoTile[];
  /** Section is on screen: render. Off screen: stop the loop entirely. */
  active: boolean;
  reducedMotion: boolean;
  /** Called once every shader is compiled and the first frame can render; receives `invalidate` for on-demand mode. */
  onReady?: (invalidate: () => void) => void;
}

const PLATE = 1.42;
const PLATE_DEPTH = 0.2;
const BEVEL = LOGO_BEVEL;
/** Drawing room around each tile (fraction per side) so the hover zoom and halo are not cropped. */
const TILE_BLEED = 0.06;

const EnvContext = createContext<THREE.Texture | null>(null);
/** Glow halo and contact-shadow sprites, one pair shared by every tile (tinted per tile by material colour). */
const SpriteContext = createContext<{ halo: THREE.Texture; shadow: THREE.Texture } | null>(null);

/** Soft radial sprite used for both the glow halo and the contact shadow. */
function radialTexture(inner: string, outer: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ------------------------------------------------------------------ marks */

function ExtrudedMark({ logo, materials }: { logo: TechLogo; materials: RefObject<THREE.MeshPhysicalMaterial[]> }) {
  const env = useContext(EnvContext);
  const model = useMemo(() => buildLogoModel(logo), [logo]);
  const mats = useMemo(
    () =>
      model.parts.map(
        (p) =>
          new THREE.MeshPhysicalMaterial({
            color: p.color,
            emissive: p.color,
            emissiveIntensity: 0.08,
            metalness: 0.2,
            roughness: 0.3,
            clearcoat: 1,
            clearcoatRoughness: 0.08,
            envMap: env,
            envMapIntensity: 0.45,
          }),
      ),
    [model, env],
  );
  useEffect(() => {
    materials.current.push(...mats);
    return () => {
      materials.current = materials.current.filter((m) => !mats.includes(m));
      mats.forEach((m) => m.dispose());
    };
  }, [mats, materials]);

  // SVG space is y-down: mirror Y on the group (three flips face winding for negative scale automatically).
  const face = (
    <group scale={[model.scale, -model.scale, model.scale]}>
      {model.parts.map((p, i) => (
        <mesh key={i} geometry={p.geometry} material={mats[i]} />
      ))}
    </group>
  );
  return (
    <>
      <group position={[0, 0, PLATE_DEPTH / 2 + BEVEL * 0.5]}>{face}</group>
      <group position={[0, 0, -PLATE_DEPTH / 2 - BEVEL * 0.5]} rotation={[0, Math.PI, 0]}>
        {face}
      </group>
    </>
  );
}

/** SQL has no official logo: model the universal database symbol (stacked platters) in 3D. */
function DatabaseMark({ color, materials }: { color: string; materials: RefObject<THREE.MeshPhysicalMaterial[]> }) {
  const env = useContext(EnvContext);
  const mat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(color),
        emissive: new THREE.Color(color),
        emissiveIntensity: 0.08,
        metalness: 0.55,
        roughness: 0.22,
        clearcoat: 1,
        clearcoatRoughness: 0.06,
        envMap: env,
        envMapIntensity: 1.2,
      }),
    [color, env],
  );
  useEffect(() => {
    materials.current.push(mat);
    return () => {
      materials.current = materials.current.filter((m) => m !== mat);
      mat.dispose();
    };
  }, [mat, materials]);
  const platter = useMemo(() => new THREE.CylinderGeometry(0.36, 0.36, 0.2, 48, 1), []);
  useEffect(() => () => platter.dispose(), [platter]);
  return (
    <group position={[0, 0.02, PLATE_DEPTH / 2 + 0.08]} scale={[1, 1, 0.3]}>
      {[0.27, 0, -0.27].map((y) => (
        <mesh key={y} geometry={platter} material={mat} position={[0, y, 0]} />
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ one logo */

function LogoBadge({ tile, index, reducedMotion }: { tile: TechLogoTile; index: number; reducedMotion: boolean }) {
  const { logo, input } = tile;
  const env = useContext(EnvContext);
  const region = useRegion();
  useEffect(() => {
    region.camera.position.set(0, 0, 4.4 * (1 + 2 * TILE_BLEED));
    region.camera.lookAt(0, 0, 0);
  }, [region]);
  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const halo = useRef<THREE.Mesh>(null);
  const shadow = useRef<THREE.Mesh>(null);
  const materials = useRef<THREE.MeshPhysicalMaterial[]>([]);
  const tilt = useRef<THREE.Group>(null);
  const spin = useRef<THREE.Group>(null);
  const phase = useMemo(() => index * 0.83, [index]);
  const glow = useRef(0.25);

  const { halo: haloTex, shadow: shadowTex } = useContext(SpriteContext)!;

  useFrame((state, dt) => {
    const g = root.current;
    const b = body.current;
    const tl = tilt.current;
    const sp = spin.current;
    if (!g || !b || !tl || !sp || !region.visible) return; // off-screen tiles cost nothing
    const d = Math.min(dt, 1 / 20); // clamp after tab switches so damping never overshoots
    const t = state.clock.elapsedTime;
    const lambda = reducedMotion ? 14 : 7;

    // Pointer-follow X/Y tilt; returns smoothly to rest when the pointer leaves.
    const tx = input.hover ? -input.py * 0.5 : 0;
    const ty = input.hover ? input.px * 0.65 : 0;
    tl.rotation.x = THREE.MathUtils.damp(tl.rotation.x, tx, lambda, d);
    tl.rotation.y = THREE.MathUtils.damp(tl.rotation.y, ty, lambda, d);

    // One full 360° turn per hover; reduced motion keeps the tilt but drops the spin.
    const spinTarget = reducedMotion ? sp.rotation.y : input.spin;
    sp.rotation.y = THREE.MathUtils.damp(sp.rotation.y, spinTarget, 3.2, d);

    const targetScale = input.hover ? 1.16 : input.selected ? 1.07 : 1;
    const s = THREE.MathUtils.damp(b.scale.x, targetScale, lambda, d);
    b.scale.setScalar(s);

    // Continuous gentle float, phase-shifted per logo so the wall never moves in lockstep.
    const float = reducedMotion ? 0 : Math.sin(t * 1.15 + phase) * 0.07;
    g.position.y = float;
    g.rotation.z = reducedMotion ? 0 : Math.sin(t * 0.7 + phase) * 0.025;

    const targetGlow = input.hover ? 1 : input.selected ? 0.65 : 0.22;
    glow.current = THREE.MathUtils.damp(glow.current, targetGlow, 6, d);
    for (const m of materials.current) m.emissiveIntensity = 0.02 + glow.current * 0.26;
    if (halo.current) {
      (halo.current.material as THREE.MeshBasicMaterial).opacity = 0.16 + glow.current * 0.5;
      halo.current.scale.setScalar(1.9 + glow.current * 0.5);
    }
    if (shadow.current) {
      // Soft contact shadow: tightens and darkens as the badge sinks, spreads and fades as it rises.
      const lift = float + (s - 1) * 0.6;
      shadow.current.scale.set(1.45 + lift * 1.4, 0.26 + lift * 0.25, 1);
      (shadow.current.material as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.clamp(0.6 - lift * 1.6, 0.15, 0.7);
    }

    // In on-demand mode keep asking for frames only while something is still settling.
    if (reducedMotion) {
      const settling =
        Math.abs(tl.rotation.x - tx) > 1e-3 ||
        Math.abs(tl.rotation.y - ty) > 1e-3 ||
        Math.abs(s - targetScale) > 1e-3 ||
        Math.abs(glow.current - targetGlow) > 1e-3;
      if (settling) state.invalidate();
    }
  });

  return (
    <>
      <mesh ref={shadow} position={[0, -0.98, -0.35]} renderOrder={-1}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={shadowTex} transparent depthWrite={false} opacity={0.5} />
      </mesh>
      <group ref={root}>
        <mesh ref={halo} position={[0, 0, -0.45]} renderOrder={-1}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial map={haloTex} color={logo.color} transparent depthWrite={false} blending={THREE.AdditiveBlending} opacity={0.3} />
        </mesh>
        <group ref={body}>
          <group ref={tilt}>
            <group ref={spin}>
              <RoundedBox args={[PLATE, PLATE, PLATE_DEPTH]} radius={0.17} smoothness={5}>
                <meshPhysicalMaterial
                  color="#1a1e26"
                  metalness={0.88}
                  roughness={0.3}
                  clearcoat={1}
                  clearcoatRoughness={0.12}
                  envMap={env}
                  envMapIntensity={0.95}
                />
              </RoundedBox>
              {logo.svg ? <ExtrudedMark logo={logo} materials={materials} /> : <DatabaseMark color={logo.color} materials={materials} />}
            </group>
          </group>
        </group>
      </group>
    </>
  );
}

/* ------------------------------------------------------------------ stage */

/**
 * Everything the tiles share. Suspends (inside the canvas' <Suspense>) until the environment map is
 * prefiltered and every logo is extruded, both prepared off the main thread's critical path, so mounting
 * the wall never blocks scrolling.
 */
function SharedResources({ logos, children }: { logos: TechLogo[]; children: React.ReactNode }) {
  const gl = useThree((s) => s.gl);
  const envReady = loadRoomEnvironment(gl);
  const modelsReady = loadLogoModels(logos);
  const env = use(envReady);
  use(modelsReady);
  const sprites = useMemo(
    () => ({
      halo: radialTexture("rgba(255,255,255,0.9)", "rgba(255,255,255,0)"),
      shadow: radialTexture("rgba(0,0,0,0.75)", "rgba(0,0,0,0)"),
    }),
    [],
  );
  useEffect(
    () => () => {
      sprites.halo.dispose();
      sprites.shadow.dispose();
      releaseRoomEnvironment(gl);
    },
    [sprites, gl],
  );
  return (
    <EnvContext.Provider value={env}>
      <SpriteContext.Provider value={sprites}>{children}</SpriteContext.Provider>
    </EnvContext.Provider>
  );
}

/**
 * One WebGL context for every logo. The canvas sits in the page flow over the logo wall (it scrolls
 * with the tiles, so logos never lag behind during scroll) and draws each logo into its tile's
 * rectangle as a separate region. Pointer events stay on the accessible DOM tiles.
 */
export default function TechLogos3D({ tiles, active, reducedMotion, onReady }: Props) {
  const [compiled, setCompiled] = useState(false);
  const invalidateRef = useRef<() => void>(() => {});
  const handleCompiled = useCallback(() => setCompiled(true), []);
  const logos = useMemo(() => tiles.map((t) => t.logo).filter((l) => Boolean(l.svg)), [tiles]);

  return (
    <Canvas
      style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
      resize={{ offsetSize: true, scroll: false }}
      frameloop={compiled && active ? (reducedMotion ? "demand" : "always") : "never"}
      dpr={[1, 1.75]}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      onCreated={({ gl }) => configureRenderer(gl)}
      aria-hidden="true"
    >
      <InvalidateBridge target={invalidateRef} />
      <RegionRoot renderMain={false}>
        <Suspense fallback={null}>
          <SharedResources logos={logos}>
            {tiles.map((tile, i) => (
              <Region key={tile.logo.name} track={tile.track} bleed={TILE_BLEED} order={i}>
                <ambientLight intensity={0.35} />
                <directionalLight position={[2.5, 3, 4]} intensity={2.2} />
                <pointLight position={[-3, -1.5, 2.5]} intensity={12} color={tile.logo.color} />
                <LogoBadge tile={tile} index={i} reducedMotion={reducedMotion} />
              </Region>
            ))}
            <Warmup onReady={handleCompiled} dryFrame />
          </SharedResources>
        </Suspense>
      </RegionRoot>
      {compiled && <FirstFrame onReady={() => onReady?.(invalidateRef.current)} />}
    </Canvas>
  );
}

function InvalidateBridge({ target }: { target: React.MutableRefObject<() => void> }) {
  const invalidate = useThree((s) => s.invalidate);
  target.current = () => invalidate();
  return null;
}

/** Reports readiness after the first real frame has been drawn, so the 2D marks swap without a blank frame. */
function FirstFrame({ onReady }: { onReady: () => void }) {
  const done = useRef(false);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => invalidate(), [invalidate]);
  useFrame(() => {
    if (done.current) return;
    done.current = true;
    requestAnimationFrame(() => onReady());
  }, 2);
  return null;
}
