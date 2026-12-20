import { useFrame, useLoader, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type MutableRefObject, type RefObject } from "react";
import * as THREE from "three";
import { getRoomEnvironment } from "./shared/env";
import { useLayoutSize, useRegion } from "./shared/regions";

/**
 * WebGL presentation of the real profile photograph, drawn as a region of a shared canvas.
 *
 * Identity rule: the photo is drawn exactly as supplied. It is a flat, unlit, un-tone-mapped,
 * fully opaque texture (MeshBasicMaterial, toneMapped: false), so viewed face-on its pixels match
 * the source. All depth and lighting live in the physical object around it: a bevelled metal frame
 * with a gold rim, a glass pane with moving specular glare, halos and a soft shadow.
 */

export interface PortraitPointer {
  /** -1..1 across the viewport (or touch position over the card). */
  x: number;
  y: number;
  /** Pointer is close to the card: lift it toward the viewer. */
  near: boolean;
  /** Touch devices without an active touch use a slow automatic sway. */
  autoSway: boolean;
}

/** How far the region extends past the card on each side, as a fraction of the card size. */
export const PORTRAIT_BLEED = 0.14;
const FOV = 30;
const BEZEL_PX = 12; // matches the DOM card's p-3 frame, so the crossfade is seamless

/** Rounded rectangle centred on the origin. */
export function roundedRect(w: number, h: number, r: number) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** Flat rounded rectangle with UVs normalised to 0..1 over its bounds. */
export function flatRounded(w: number, h: number, r: number) {
  const g = new THREE.ShapeGeometry(roundedRect(w, h, r), 12);
  const pos = g.attributes.position!;
  const uv = g.attributes.uv!;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h + 0.5);
  uv.needsUpdate = true;
  return g;
}

function gradientTexture(draw: (ctx: CanvasRenderingContext2D, size: number) => void, size = 256) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d")!, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Soft radial sprite that is fully transparent well before the plane's edge, so it never shows a seam. */
export const radialSprite = (rgb: string, alpha: number) =>
  gradientTexture((ctx, n) => {
    const g = ctx.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n * 0.46);
    g.addColorStop(0, `rgba(${rgb},${alpha})`);
    g.addColorStop(0.45, `rgba(${rgb},${alpha * 0.45})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, n, n);
  });

/** Same cinematic grade as the DOM card: vignette and base fade around (not on) the subject. */
const gradeTexture = () =>
  gradientTexture((ctx, n) => {
    const v = ctx.createRadialGradient(n / 2, n * 0.35, n * 0.3, n / 2, n * 0.35, n * 0.75);
    v.addColorStop(0, "rgba(6,7,9,0)");
    v.addColorStop(1, "rgba(6,7,9,0.55)");
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, n, n);
    const b = ctx.createLinearGradient(0, n, 0, n * 0.66);
    b.addColorStop(0, "rgba(10,11,14,0.85)");
    b.addColorStop(1, "rgba(10,11,14,0)");
    ctx.fillStyle = b;
    ctx.fillRect(0, n * 0.66, n, n * 0.34);
  }, 512);

export function useDisposable<T extends { dispose: () => void }>(factory: () => T, deps: unknown[]): T {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const value = useMemo(factory, deps);
  useEffect(() => () => value.dispose(), [value]);
  return value;
}

/** Applies the DOM image's object-fit: cover crop (object-position 50% 30%, scale 1.06) to a texture: a crop, never a warp. */
export function coverCrop(tex: THREE.Texture, boxW: number, boxH: number) {
  const img = tex.image as { width: number; height: number };
  const imgAspect = img.width / img.height;
  const boxAspect = boxW / boxH;
  let rx = 1;
  let ry = 1;
  if (imgAspect > boxAspect) rx = boxAspect / imgAspect;
  else ry = imgAspect / boxAspect;
  let ox = (1 - rx) * 0.5;
  let oy = (1 - ry) * 0.7; // 30% from the top = 70% from the bottom in UV space
  const zx = rx / 1.06;
  const zy = ry / 1.06;
  ox += (rx - zx) / 2;
  oy += (ry - zy) / 2;
  tex.repeat.set(zx, zy);
  tex.offset.set(ox, oy);
  tex.needsUpdate = true;
}

interface ModelProps {
  src: string;
  /** The DOM card: its layout size shapes the frame, its viewport position drives the scroll motion. */
  anchor: RefObject<HTMLElement | null>;
  /** The DOM caption plate, moved every frame to follow the card in 3D. */
  caption: RefObject<HTMLElement | null>;
  pointer: MutableRefObject<PortraitPointer>;
  lowPower: boolean;
  animate: boolean;
}

const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();

export function PortraitModel({ src, anchor, caption, pointer, lowPower, animate }: ModelProps) {
  const gl = useThree((s) => s.gl);
  const region = useRegion();
  const camera = region.camera;
  const photo = useLoader(THREE.TextureLoader, src);
  const layout = useLayoutSize(anchor);

  // Card dimensions in world units: 1 unit = card width, height from the card's layout aspect.
  // Layout size ignores CSS transforms, so entrance animations never rebuild geometry.
  const cardPxW = Math.max(1, layout.width);
  const cardPxH = Math.max(1, layout.height || layout.width * 1.25);
  const cardW = 1;
  const cardH = Math.round((cardPxH / cardPxW) * 1000) / 1000;
  const bezel = BEZEL_PX / cardPxW;
  const photoW = cardW - 2 * bezel;
  const photoH = cardH - 2 * bezel;

  // Fit the camera so the card occupies exactly its DOM footprint inside the bled region.
  useEffect(() => {
    camera.fov = FOV;
    const viewH = cardH * (1 + 2 * PORTRAIT_BLEED);
    camera.position.set(0, 0, viewH / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  }, [camera, cardH]);

  useEffect(() => {
    photo.colorSpace = THREE.SRGBColorSpace;
    photo.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    coverCrop(photo, photoW, photoH);
  }, [photo, gl, photoW, photoH]);

  const env = useMemo(() => getRoomEnvironment(gl), [gl]);

  const radius = 32 / cardPxW; // rounded-[2rem] frame
  const photoRadius = 24 / cardPxW; // rounded-[1.5rem] photo
  const frameGeo = useDisposable(
    () =>
      // Inset by the bevel size so the bevelled outline lands exactly on the DOM card's edge.
      new THREE.ExtrudeGeometry(roundedRect(cardW - 0.02, cardH - 0.02, radius - 0.01), {
        depth: 0.05,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.01,
        bevelSegments: 4,
        curveSegments: 16,
      }),
    [cardH, radius],
  );
  const rimGeo = useDisposable(
    () =>
      new THREE.ExtrudeGeometry(roundedRect(cardW + 0.012, cardH + 0.012, radius + 0.006), {
        depth: 0.03,
        bevelEnabled: false,
        curveSegments: 16,
      }),
    [cardH, radius],
  );
  const photoGeo = useDisposable(() => flatRounded(photoW, photoH, photoRadius), [photoW, photoH, photoRadius]);
  const grade = useDisposable(gradeTexture, []);
  const glareTex = useDisposable(() => {
    const t = radialSprite("255,255,255", 0.55);
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; // transparent outside the sprite: glare stays on the glass
    return t;
  }, []);
  const haloTex = useDisposable(() => radialSprite("255,255,255", 1), []);
  const shadowTex = useDisposable(() => radialSprite("0,0,0", 0.85), []);

  const root = useRef<THREE.Group>(null);
  const card = useRef<THREE.Group>(null);
  const glare = useRef<THREE.Mesh>(null);
  const key = useRef<THREE.PointLight>(null);
  const shadow = useRef<THREE.Mesh>(null);
  const smooth = useRef({ x: 0, y: 0, lift: 0 });
  const born = useRef<number | null>(null);
  const captionAnchor = useMemo(() => new THREE.Vector3(), []);

  useFrame((state, dt) => {
    const g = root.current;
    const c = card.current;
    if (!g || !c || !region.visible) return;
    const d = Math.min(dt, 1 / 20);
    const t = state.clock.elapsedTime;
    born.current ??= t;
    const p = pointer.current;

    let tx = animate ? p.x : 0;
    let ty = animate ? p.y : 0;
    if (animate && p.autoSway) {
      tx = Math.sin(t * 0.6) * 0.45;
      ty = Math.cos(t * 0.5) * 0.3;
    }
    const s = smooth.current;
    s.x = THREE.MathUtils.damp(s.x, tx, 4.5, d);
    s.y = THREE.MathUtils.damp(s.y, ty, 4.5, d);
    s.lift = THREE.MathUtils.damp(s.lift, animate && p.near ? 1 : 0, 4, d);

    // Entrance: swing in from a turned, receded pose.
    const e = animate ? THREE.MathUtils.clamp((t - born.current) / 1.4, 0, 1) : 1;
    const ease = 1 - Math.pow(1 - e, 3);

    // Scroll: once the card's centre passes the middle of the viewport it tips back and settles.
    let scroll = 0;
    if (animate) {
      const rect = anchor.current?.getBoundingClientRect();
      const vh = Math.max(1, window.innerHeight);
      if (rect) scroll = THREE.MathUtils.clamp((vh / 2 - (rect.top + rect.height / 2)) / vh, 0, 1);
    }

    c.rotation.y = s.x * 0.3 + (1 - ease) * -0.75;
    c.rotation.x = -s.y * 0.22 + scroll * 0.32;
    c.rotation.z = -s.x * s.y * 0.04 + (animate ? Math.sin(t * 0.55) * 0.008 : 0);
    c.position.z = s.lift * 0.08 - (1 - ease) * 0.35 - scroll * 0.12;
    g.position.y = (animate ? Math.sin(t * 0.9) * 0.018 : 0) - scroll * 0.08;
    g.scale.setScalar(0.9 + ease * 0.1);

    // Specular glare tracks the light across the glass, like light moving over a framed print.
    // It is a texture on the photo-shaped pane, so it can never spill past the glass.
    if (glare.current) {
      const size = photoW * 1.3;
      const cx = 0.5 + s.x * 0.45;
      const cy = 0.5 - s.y * 0.4;
      const rx = photoW / size;
      const ry = photoH / size;
      glareTex.repeat.set(rx, ry);
      glareTex.offset.set(0.5 - cx * rx, 0.5 - cy * ry);
      (glare.current.material as THREE.MeshBasicMaterial).opacity = 0.16 + s.lift * 0.08;
    }
    if (key.current) key.current.position.set(1.2 + s.x * 1.2, 1 - s.y * 0.8, 1.6);
    if (shadow.current) {
      shadow.current.position.set(-s.x * 0.04, -0.05 - s.y * 0.03, -0.22 - s.lift * 0.05);
      (shadow.current.material as THREE.MeshBasicMaterial).opacity = 0.55 - s.lift * 0.15;
    }

    // Keep the DOM caption plate glued to the card: project its 3D anchor and offset the DOM node.
    const cap = caption.current;
    if (cap && region.width > 0) {
      g.updateMatrixWorld();
      captionAnchor.set(0, -cardH / 2 + 0.015, 0.12);
      tmpA.copy(captionAnchor).applyMatrix4(c.matrixWorld).project(camera);
      tmpB.copy(captionAnchor).project(camera);
      const dx = (tmpA.x - tmpB.x) * 0.5 * region.width;
      const dy = -(tmpA.y - tmpB.y) * 0.5 * region.height;
      cap.style.transform = `translate3d(calc(-50% + ${dx.toFixed(2)}px), ${dy.toFixed(2)}px, 0)`;
    }
  });

  const z0 = 0.062; // front face of the frame (depth + bevel)
  return (
    <group ref={root}>
      <ambientLight intensity={0.35} />
      <pointLight ref={key} intensity={6} distance={6} color="#ffffff" />
      <directionalLight position={[-2, 1.5, 1]} intensity={0.8} color="#3d8bff" />

      {/* Halos sit behind the card for depth against the page; sized to fade out inside the region. */}
      <mesh position={[-0.05, 0.05, -0.3]} scale={[cardW * (1 + 2 * PORTRAIT_BLEED) * 0.95, cardH * (1 + 2 * PORTRAIT_BLEED) * 0.95, 1]} renderOrder={-2}>
        <planeGeometry />
        <meshBasicMaterial map={haloTex} color="#3d8bff" transparent opacity={0.28} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
      <mesh position={[0.05, -cardH * 0.22, -0.3]} scale={[cardW * 1.1, cardH * 0.75, 1]} renderOrder={-2}>
        <planeGeometry />
        <meshBasicMaterial map={haloTex} color="#c9a96b" transparent opacity={0.16} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>

      <group ref={card}>
        <mesh ref={shadow} scale={[cardW * 1.2, cardH * 1.15, 1]} renderOrder={-1}>
          <planeGeometry />
          <meshBasicMaterial map={shadowTex} transparent opacity={0.55} depthWrite={false} />
        </mesh>

        {/* Gold rim, then the bevelled gunmetal frame. */}
        <mesh geometry={rimGeo} position={[0, 0, -0.006]}>
          <meshPhysicalMaterial color="#c9a96b" metalness={1} roughness={0.28} envMap={env} envMapIntensity={1.1} />
        </mesh>
        <mesh geometry={frameGeo}>
          <meshPhysicalMaterial color="#161a21" metalness={0.85} roughness={0.32} clearcoat={1} clearcoatRoughness={0.1} envMap={env} envMapIntensity={0.9} />
        </mesh>

        {/* The photograph: opaque, unlit and untouched. */}
        <mesh geometry={photoGeo} position={[0, 0, z0 + 0.001]}>
          <meshBasicMaterial map={photo} toneMapped={false} />
        </mesh>
        <mesh geometry={photoGeo} position={[0, 0, z0 + 0.002]}>
          <meshBasicMaterial map={grade} transparent toneMapped={false} depthWrite={false} />
        </mesh>

        {/* Glass pane: faint reflections of the environment, plus a moving glare. */}
        <mesh geometry={photoGeo} position={[0, 0, z0 + 0.008]}>
          <meshPhysicalMaterial
            transparent
            opacity={lowPower ? 0.05 : 0.07}
            color="#ffffff"
            metalness={0}
            roughness={0.04}
            clearcoat={1}
            envMap={env}
            envMapIntensity={1.4}
            depthWrite={false}
          />
        </mesh>
        <mesh ref={glare} geometry={photoGeo} position={[0, 0, z0 + 0.009]}>
          <meshBasicMaterial map={glareTex} transparent opacity={0.16} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}
