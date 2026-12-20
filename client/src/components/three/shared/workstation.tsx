import { useFrame } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { createCodeScreen, E2E_SCRIPT, type CodeScreenScript } from "../codeTexture";

/** The workstation pieces shared by the hero, the About workspace and the closing scene. */

export const METAL = { titanium: "#8a909b", silver: "#cfd4db", gold: "#c9a96b", ink: "#0d0f13" };

export function Monitor({ animate, script = E2E_SCRIPT, glow = 2.4 }: { animate: boolean; script?: CodeScreenScript; glow?: number }) {
  const screen = useMemo(() => createCodeScreen(script), [script]);
  useEffect(() => () => screen.dispose(), [screen]);
  useFrame(({ clock }) => screen.draw(clock.elapsedTime * 1000, animate));

  return (
    <group position={[0, 1.02, -0.28]}>
      {/* Bezel */}
      <RoundedBox args={[2.1, 1.28, 0.07]} radius={0.03} smoothness={4} castShadow>
        <meshPhysicalMaterial color="#0b0c0f" metalness={0.6} roughness={0.25} clearcoat={1} clearcoatRoughness={0.15} />
      </RoundedBox>
      {/* Emissive screen */}
      <mesh position={[0, 0.02, 0.037]}>
        <planeGeometry args={[2.0, 1.18]} />
        <meshBasicMaterial map={screen.texture} toneMapped={false} />
      </mesh>
      {/* Back shell */}
      <RoundedBox args={[1.5, 0.8, 0.12]} radius={0.05} position={[0, 0, -0.08]}>
        <meshStandardMaterial color={METAL.titanium} metalness={0.9} roughness={0.35} />
      </RoundedBox>
      {/* Stand */}
      <mesh position={[0, -0.78, -0.12]} castShadow>
        <boxGeometry args={[0.12, 0.5, 0.05]} />
        <meshStandardMaterial color={METAL.silver} metalness={1} roughness={0.22} />
      </mesh>
      <RoundedBox args={[0.62, 0.025, 0.34]} radius={0.012} position={[0, -1.03, -0.05]} castShadow receiveShadow>
        <meshStandardMaterial color={METAL.silver} metalness={1} roughness={0.2} />
      </RoundedBox>
      {/* Screen glow spilling onto the desk */}
      <pointLight position={[0, -0.2, 0.6]} intensity={glow} distance={2.4} color="#7fb2ff" />
    </group>
  );
}

export function Keyboard() {
  const keys = useRef<THREE.InstancedMesh>(null);
  const cols = 15;
  const rows = 5;
  useEffect(() => {
    const m = new THREE.Matrix4();
    let i = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        m.setPosition(-0.63 + c * 0.09, 0.03, -0.16 + r * 0.08);
        keys.current?.setMatrixAt(i++, m);
      }
    }
    if (keys.current) keys.current.instanceMatrix.needsUpdate = true;
  }, []);
  return (
    <group position={[-0.1, 0.06, 0.5]} rotation={[0.04, 0, 0]}>
      <RoundedBox args={[1.42, 0.04, 0.46]} radius={0.015} castShadow receiveShadow>
        <meshStandardMaterial color="#1a1d23" metalness={0.7} roughness={0.35} />
      </RoundedBox>
      <instancedMesh ref={keys} args={[undefined, undefined, cols * rows]} castShadow>
        <boxGeometry args={[0.075, 0.025, 0.065]} />
        <meshStandardMaterial color="#2a2e36" metalness={0.3} roughness={0.55} />
      </instancedMesh>
    </group>
  );
}

export function Mouse() {
  return (
    <group position={[0.95, 0.06, 0.55]}>
      <RoundedBox args={[0.55, 0.01, 0.42]} radius={0.005} position={[0, -0.02, 0]} receiveShadow>
        <meshStandardMaterial color="#121418" roughness={0.9} />
      </RoundedBox>
      <mesh scale={[0.065, 0.035, 0.11]} castShadow>
        <sphereGeometry args={[1, 32, 24]} />
        <meshPhysicalMaterial color={METAL.silver} metalness={0.8} roughness={0.2} clearcoat={1} />
      </mesh>
    </group>
  );
}

export function Desk({ width = 3.2 }: { width?: number }) {
  return (
    <group>
      <RoundedBox args={[width, 0.08, 1.5]} radius={0.02} castShadow receiveShadow>
        <meshPhysicalMaterial color="#17191e" metalness={0.25} roughness={0.38} clearcoat={0.8} clearcoatRoughness={0.25} />
      </RoundedBox>
      {/* Gold inlay edge */}
      <mesh position={[0, -0.005, 0.752]}>
        <boxGeometry args={[width - 0.02, 0.012, 0.004]} />
        <meshStandardMaterial color={METAL.gold} metalness={1} roughness={0.25} emissive={METAL.gold} emissiveIntensity={0.15} />
      </mesh>
      {[-(width / 2 - 0.15), width / 2 - 0.15].map((x) => (
        <mesh key={x} position={[x, -0.62, 0]} castShadow>
          <boxGeometry args={[0.06, 1.18, 1.25]} />
          <meshStandardMaterial color={METAL.titanium} metalness={1} roughness={0.3} />
        </mesh>
      ))}
    </group>
  );
}
