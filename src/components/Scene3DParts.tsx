import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { Room } from '../types';
import { getPolygon, type Pt } from '../geometry';
import { FLOOR_MAT, SLAB_COLOR, WALL_COLOR, WALL_T, planEdges, type MatProps } from './scene3dKit';

/* ===== Детали сцены ===== */

/** Вертикальный бортик по контуру (для уровня или ниши). */
export function Skirt({ pts, y0, y1, W, H, color }: { pts: Pt[]; y0: number; y1: number; W: number; H: number; color: string }) {
  const geo = useMemo(() => {
    const pos: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const a0: [number, number, number] = [a.x - W / 2, y0, a.y - H / 2];
      const b0: [number, number, number] = [b.x - W / 2, y0, b.y - H / 2];
      const a1: [number, number, number] = [a.x - W / 2, y1, a.y - H / 2];
      const b1: [number, number, number] = [b.x - W / 2, y1, b.y - H / 2];
      pos.push(...a0, ...b0, ...b1, ...a0, ...b1, ...a1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return g;
  }, [pts, y0, y1, W, H]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} receiveShadow>
      <meshStandardMaterial color={color} roughness={0.7} side={THREE.DoubleSide} envMapIntensity={0.3} />
    </mesh>
  );
}

export function PlanarPolygon({
  pts,
  holes,
  y,
  W,
  H,
  mat,
  map = null,
  castShadow = false,
  receiveShadow = false,
  low = false,
}: {
  pts: Pt[];
  holes?: Pt[][];
  y: number;
  W: number;
  H: number;
  mat: MatProps;
  map?: THREE.Texture | null;
  castShadow?: boolean;
  receiveShadow?: boolean;
  low?: boolean;
}) {
  const geo = useMemo(() => {
    const shape = new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x, -p.y)));
    if (holes) {
      for (const hole of holes) {
        shape.holes.push(new THREE.Path(hole.map((p) => new THREE.Vector2(p.x, -p.y))));
      }
    }
    return new THREE.ShapeGeometry(shape);
  }, [pts, holes]);

  useEffect(() => () => geo.dispose(), [geo]);

  return (
    <mesh position={[-W / 2, y, -H / 2]} rotation={[-Math.PI / 2, 0, 0]} geometry={geo} castShadow={castShadow} receiveShadow={receiveShadow}>
      {map ? (
        <meshStandardMaterial map={map} color="#FFFFFF" roughness={FLOOR_MAT.roughness} metalness={0} envMapIntensity={FLOOR_MAT.envMapIntensity} side={THREE.DoubleSide} />
      ) : low ? (
        <meshStandardMaterial color={mat.color} roughness={mat.roughness} metalness={mat.metalness ?? 0} envMapIntensity={mat.envMapIntensity ?? 0.4} side={THREE.DoubleSide} />
      ) : (
        <meshPhysicalMaterial {...mat} side={THREE.DoubleSide} />
      )}
    </mesh>
  );
}

export function ribbonGeometry(pts: Pt[], width: number, W: number, H: number, y: number, closed: boolean) {
  const pos: number[] = [];
  const n = pts.length;
  const edges = closed ? n : n - 1;
  for (let i = 0; i < edges; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * (width / 2);
    const ny = (dx / len) * (width / 2);
    const ex = (dx / len) * (width / 2);
    const ey = (dy / len) * (width / 2);
    const raw = [
      { x: a.x - ex + nx, y: a.y - ey + ny },
      { x: a.x - ex - nx, y: a.y - ey - ny },
      { x: b.x + ex + nx, y: b.y + ey + ny },
      { x: a.x - ex - nx, y: a.y - ey - ny },
      { x: b.x + ex - nx, y: b.y + ey - ny },
      { x: b.x + ex + nx, y: b.y + ey + ny },
    ];
    for (const p of raw) pos.push(p.x - W / 2, y, p.y - H / 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

export function GlowRibbon({
  pts,
  width,
  y,
  W,
  H,
  color = '#FFE7BC',
  opacity = 1,
  halo = false,
  closed = true,
}: {
  pts: Pt[];
  width: number;
  y: number;
  W: number;
  H: number;
  color?: string;
  opacity?: number;
  halo?: boolean;
  closed?: boolean;
}) {
  const geo = useMemo(() => ribbonGeometry(pts, width, W, H, y, closed), [pts, width, W, H, y, closed]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} renderOrder={halo ? 1 : 2}>
      <meshBasicMaterial
        color={color}
        transparent={halo}
        opacity={opacity}
        blending={halo ? THREE.AdditiveBlending : THREE.NormalBlending}
        depthWrite={!halo}
        side={THREE.DoubleSide}
        toneMapped={false}
      />
    </mesh>
  );
}

export function Walls({ room, height, receiveShadow }: { room: Room; height: number; receiveShadow: boolean }) {
  const W = room.length;
  const H = room.width;
  const edges = useMemo(() => planEdges(room), [room]);
  return (
    <group>
      {edges.map((e, i) => (
        <mesh
          key={i}
          position={[e.mx - e.nx * (WALL_T / 2) - W / 2, height / 2, e.my - e.ny * (WALL_T / 2) - H / 2]}
          rotation={[0, e.angle, 0]}
          receiveShadow={receiveShadow}
        >
          <boxGeometry args={[e.len + WALL_T, height, WALL_T]} />
          <meshStandardMaterial color={WALL_COLOR} roughness={0.95} metalness={0} envMapIntensity={0.22} />
        </mesh>
      ))}
    </group>
  );
}

/** Плинтус вдоль стен — помогает глазу читать объём комнаты. */
export function Baseboards({ room, receiveShadow }: { room: Room; receiveShadow: boolean }) {
  const W = room.length;
  const H = room.width;
  const edges = useMemo(() => planEdges(room), [room]);
  return (
    <group>
      {edges.map((e, i) => (
        <mesh
          key={i}
          position={[e.mx + e.nx * 0.012 - W / 2, 0.045, e.my + e.ny * 0.012 - H / 2]}
          rotation={[0, e.angle, 0]}
          receiveShadow={receiveShadow}
        >
          <boxGeometry args={[Math.max(0.02, e.len - 0.02), 0.09, 0.028]} />
          <meshStandardMaterial color="#F8F5EF" roughness={0.55} metalness={0} envMapIntensity={0.4} />
        </mesh>
      ))}
    </group>
  );
}

/** Плита под полом — комната выглядит объёмной, а не плоской картинкой. */
export function Slab({ room }: { room: Room }) {
  const W = room.length;
  const H = room.width;
  const geo = useMemo(() => {
    const poly = getPolygon(room);
    const shape = new THREE.Shape(poly.map((p) => new THREE.Vector2(p.x, -p.y)));
    return new THREE.ExtrudeGeometry(shape, { depth: 0.18, bevelEnabled: false });
  }, [room]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} position={[-W / 2, -0.18, -H / 2]} rotation={[-Math.PI / 2, 0, 0]}>
      <meshStandardMaterial color={SLAB_COLOR} roughness={0.9} metalness={0} />
    </mesh>
  );
}

export function Spot3D({
  x,
  y,
  surfaceY,
  W,
  H,
  withLight,
  glowTex,
}: {
  x: number;
  y: number;
  surfaceY: number;
  W: number;
  H: number;
  withLight: boolean;
  glowTex: THREE.Texture | null;
}) {
  return (
    <group position={[x - W / 2, surfaceY, y - H / 2]}>
      <mesh position={[0, 0.014, 0]}>
        <cylinderGeometry args={[0.075, 0.088, 0.036, 28]} />
        <meshStandardMaterial color="#F3EFE7" metalness={0.25} roughness={0.35} />
      </mesh>
      {/* Светящаяся точка сверху — видна на обзорном виде */}
      <mesh position={[0, 0.035, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.052, 24]} />
        <meshBasicMaterial color="#FFE2A8" toneMapped={false} />
      </mesh>
      {/* Рассеиватель снизу */}
      <mesh position={[0, -0.006, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.06, 24]} />
        <meshBasicMaterial color="#FFF1D2" toneMapped={false} />
      </mesh>
      {glowTex && (
        <sprite position={[0, -0.035, 0]} scale={[0.5, 0.5, 1]}>
          <spriteMaterial map={glowTex} color="#FFD79E" transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </sprite>
      )}
      {withLight && <pointLight position={[0, -0.24, 0]} color="#FFD8A6" intensity={0.8} distance={4} decay={2} />}
    </group>
  );
}

export function Chandelier3D({
  x,
  y,
  surfaceY,
  W,
  H,
  glowTex,
  castShadow,
  withLight,
}: {
  x: number;
  y: number;
  surfaceY: number;
  W: number;
  H: number;
  glowTex: THREE.Texture | null;
  castShadow: boolean;
  withLight: boolean;
}) {
  const bulbs = useMemo(
    () =>
      Array.from({ length: 6 }, (_, i) => {
        const a = (i * Math.PI) / 3;
        return { x: Math.cos(a) * 0.3, z: Math.sin(a) * 0.3 };
      }),
    [],
  );
  return (
    <group position={[x - W / 2, surfaceY, y - H / 2]}>
      {/* Потолочная чашка */}
      <mesh position={[0, 0.016, 0]} castShadow={castShadow}>
        <cylinderGeometry args={[0.13, 0.17, 0.04, 32]} />
        <meshStandardMaterial color="#D8C29A" metalness={0.65} roughness={0.32} envMapIntensity={1} />
      </mesh>
      {/* Светящееся кольцо у потолка (видно сверху) */}
      <mesh position={[0, 0.04, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.05, 0.085, 24]} />
        <meshBasicMaterial color="#FFE0A2" toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      {/* Штанга */}
      <mesh position={[0, -0.2, 0]} castShadow={castShadow}>
        <cylinderGeometry args={[0.012, 0.012, 0.4, 10]} />
        <meshStandardMaterial color="#C9B48C" metalness={0.75} roughness={0.28} />
      </mesh>
      {/* Большое кольцо с лампами */}
      <mesh position={[0, -0.42, 0]} castShadow={castShadow}>
        <torusGeometry args={[0.3, 0.02, 12, 48]} />
        <meshStandardMaterial color="#D8C29A" metalness={0.7} roughness={0.3} envMapIntensity={1} />
      </mesh>
      <mesh position={[0, -0.4, 0]}>
        <sphereGeometry args={[0.06, 16, 12]} />
        <meshStandardMaterial color="#CDB88E" metalness={0.7} roughness={0.3} />
      </mesh>
      {bulbs.map((b, i) => (
        <mesh key={i} position={[b.x, -0.44, b.z]}>
          <sphereGeometry args={[0.05, 16, 12]} />
          <meshBasicMaterial color="#FFF0CC" toneMapped={false} />
        </mesh>
      ))}
      {glowTex && (
        <sprite position={[0, -0.44, 0]} scale={[0.85, 0.85, 1]}>
          <spriteMaterial map={glowTex} color="#FFCF92" transparent opacity={0.4} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </sprite>
      )}
      {withLight && (
        <pointLight
          position={[0, -0.62, 0]}
          color="#FFD3A0"
          intensity={1.6}
          distance={9}
          decay={2}
          castShadow={castShadow}
          shadow-bias={-0.004}
          shadow-radius={4}
          shadow-mapSize={[512, 512]}
          shadow-camera-near={0.05}
          shadow-camera-far={9}
        />
      )}
    </group>
  );
}
