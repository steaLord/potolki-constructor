import { Component, useEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { CeilingType, Cornice, FabricType, Fixture, Room } from '../types';
import {
  corniceSegment,
  getInnerPolygon,
  getNicheRect,
  getPolygon,
  pointInPolygon,
  type Pt,
} from '../geometry';

export interface Scene3DProps {
  room: Room;
  ceiling: CeilingType;
  fabric: FabricType;
  fixtures: Fixture[];
  cornices: Cornice[];
  captureRef: RefObject<(() => string | null) | null>;
  autoRotate: boolean;
  onUserInteract: () => void;
}

const BASE_Y = 2.68;
const LOWER_Y = 2.6;
const UPPER_Y = 2.84;
const NICHE_Y = 2.86;
const TARGET_Y = 2.05;

interface MatProps {
  color: string;
  roughness: number;
  metalness?: number;
  clearcoat?: number;
  clearcoatRoughness?: number;
  envMapIntensity?: number;
}

const FABRIC_MATS: Record<FabricType, MatProps> = {
  matte: { color: '#ECE6DA', roughness: 0.95, metalness: 0, clearcoat: 0, envMapIntensity: 0.45 },
  glossy: { color: '#DDE8EC', roughness: 0.07, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.5 },
  satin: { color: '#EADFCB', roughness: 0.4, metalness: 0, clearcoat: 0.45, clearcoatRoughness: 0.28, envMapIntensity: 1.0 },
};

const RECESS_MAT: MatProps = { color: '#F7EEDB', roughness: 0.85, metalness: 0, clearcoat: 0, envMapIntensity: 0.5 };
const WALL_MAT: MatProps = { color: '#DFD5C5', roughness: 0.92, metalness: 0, envMapIntensity: 0.35 };
const FLOOR_MAT: MatProps = { color: '#B7A084', roughness: 0.8, metalness: 0, envMapIntensity: 0.4 };
const SKIRT_MAT = '#C7BDAE';
const NICHE_WALL_MAT = '#F1DFBF';

/** Направление камеры по умолчанию: сверху под углом, чтобы полотно было видно целиком. */
const VIEW_DIR = { x: 0.425, y: 0.697, z: 0.578 };

/** Вертикальный бортик по контуру (для уровня или ниши). */
function Skirt({ pts, y0, y1, W, H, color }: { pts: Pt[]; y0: number; y1: number; W: number; H: number; color: string }) {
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
    <mesh geometry={geo}>
      <meshStandardMaterial color={color} roughness={0.65} side={THREE.DoubleSide} />
    </mesh>
  );
}

function PlanarPolygon({
  pts,
  holes,
  y,
  W,
  H,
  mat,
}: {
  pts: Pt[];
  holes?: Pt[][];
  y: number;
  W: number;
  H: number;
  mat: MatProps;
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
    <mesh position={[-W / 2, y, -H / 2]} rotation={[-Math.PI / 2, 0, 0]} geometry={geo}>
      <meshPhysicalMaterial {...mat} side={THREE.DoubleSide} />
    </mesh>
  );
}

function ribbonGeometry(pts: Pt[], width: number, W: number, H: number, y: number, closed: boolean) {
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

function GlowRibbon({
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

function Walls({ room, height }: { room: Room; height: number }) {
  const W = room.length;
  const H = room.width;
  const wallData = useMemo(() => {
    const poly = getPolygon(room);
    return poly.map((a, i) => {
      const b = poly[(i + 1) % poly.length];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      let nx = -dy / len;
      let ny = dx / len;
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (pointInPolygon({ x: mid.x + nx * 0.08, y: mid.y + ny * 0.08 }, poly)) {
        nx = -nx;
        ny = -ny;
      }
      const cx = mid.x + nx * 0.055;
      const cy = mid.y + ny * 0.055;
      return { cx, cy, len, angle: -Math.atan2(dy, dx) };
    });
  }, [room]);

  return (
    <group>
      {wallData.map((w, i) => (
        <mesh key={i} position={[w.cx - W / 2, height / 2, w.cy - H / 2]} rotation={[0, w.angle, 0]}>
          <boxGeometry args={[w.len + 0.11, height, 0.11]} />
          <meshPhysicalMaterial {...WALL_MAT} />
        </mesh>
      ))}
    </group>
  );
}

function Spot3D({ x, y, surfaceY, W, H, withLight }: { x: number; y: number; surfaceY: number; W: number; H: number; withLight: boolean }) {
  return (
    <group position={[x - W / 2, surfaceY, y - H / 2]}>
      <mesh position={[0, 0.018, 0]}>
        <cylinderGeometry args={[0.075, 0.085, 0.036, 28]} />
        <meshStandardMaterial color="#F4F0E8" metalness={0.15} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.039, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.056, 28]} />
        <meshBasicMaterial color="#FFD07A" toneMapped={false} />
      </mesh>
      <mesh position={[0, -0.03, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.05, 24]} />
        <meshBasicMaterial color="#FFEDC6" toneMapped={false} />
      </mesh>
      {withLight && <pointLight position={[0, -0.28, 0]} color="#FFDFAE" intensity={2.4} distance={3.4} decay={2} />}
    </group>
  );
}

function Chandelier3D({ x, y, surfaceY, W, H }: { x: number; y: number; surfaceY: number; W: number; H: number }) {
  const bulbs = useMemo(
    () =>
      Array.from({ length: 6 }, (_, i) => {
        const a = (i * Math.PI) / 3;
        return { x: Math.cos(a) * 0.26, z: Math.sin(a) * 0.26 };
      }),
    [],
  );
  return (
    <group position={[x - W / 2, surfaceY, y - H / 2]}>
      {/* Вид сверху: потолочная розетка и светящееся кольцо */}
      <mesh position={[0, 0.02, 0]}>
        <cylinderGeometry args={[0.16, 0.19, 0.04, 36]} />
        <meshStandardMaterial color="#E9DCC2" metalness={0.55} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.048, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.26, 0.022, 10, 48]} />
        <meshBasicMaterial color="#FFD07A" toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.045, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.085, 24]} />
        <meshBasicMaterial color="#FFDF9E" toneMapped={false} />
      </mesh>

      {/* Подвесная люстра (видна, если смотреть снизу) */}
      <mesh position={[0, -0.1, 0]}>
        <cylinderGeometry args={[0.018, 0.018, 0.2, 12]} />
        <meshStandardMaterial color="#C9B48C" metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[0, -0.22, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.26, 0.018, 10, 48]} />
        <meshBasicMaterial color="#FFE3AE" toneMapped={false} />
      </mesh>
      {bulbs.map((b, i) => (
        <mesh key={i} position={[b.x, -0.245, b.z]}>
          <sphereGeometry args={[0.042, 16, 12]} />
          <meshBasicMaterial color="#FFEFCE" toneMapped={false} />
        </mesh>
      ))}
      <pointLight position={[0, -0.38, 0]} color="#FFDFAE" intensity={10} distance={7} decay={2} />
    </group>
  );
}

function SceneContent({ room, ceiling, fabric, fixtures, cornices, captureRef, autoRotate, onUserInteract }: Scene3DProps) {
  const { gl, scene, camera, size } = useThree();
  const controls = useRef<OrbitControlsImpl | null>(null);

  const W = room.length;
  const H = room.width;
  const span = Math.max(W, H);
  const aspect = size.width / Math.max(1, size.height);
  /** Дистанция камеры: на узком экране отодвигаем её, чтобы комната помещалась целиком. */
  const camDist = (a: number) => span * Math.min(3.1, Math.max(1.75, 1.95 / Math.max(0.45, a)));
  const fittedRef = useRef('');

  const poly = useMemo(() => getPolygon(room), [room]);
  const innerTwo = useMemo(() => getInnerPolygon(room, Math.min(0.55, Math.min(W, H) * 0.16)), [room, W, H]);
  const innerLine = useMemo(() => getInnerPolygon(room, Math.min(0.4, Math.min(W, H) * 0.14)), [room, W, H]);
  const niche = useMemo(() => getNicheRect(room), [room]);
  const nichePts = useMemo<Pt[]>(
    () => [
      { x: niche.x0, y: niche.y0 },
      { x: niche.x1, y: niche.y0 },
      { x: niche.x1, y: niche.y1 },
      { x: niche.x0, y: niche.y1 },
    ],
    [niche],
  );

  const baseY = ceiling === 'two-level' ? LOWER_Y : BASE_Y;
  const wallH = ceiling === 'two-level' ? LOWER_Y - 0.02 : BASE_Y - 0.02;
  const fabricMat = FABRIC_MATS[fabric];

  // Окружение для бликов на глянце и сатине
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.55;
    return () => {
      scene.environment = null;
      envTex.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);

  // Начальный ракурс (один раз для каждого размера комнаты)
  useEffect(() => {
    const key = `${W}x${H}`;
    if (fittedRef.current === key) return;
    fittedRef.current = key;
    const d = camDist(aspect);
    camera.position.set(VIEW_DIR.x * d, TARGET_Y + VIEW_DIR.y * d, VIEW_DIR.z * d);
    camera.lookAt(0, TARGET_Y, 0);
    if (controls.current) {
      controls.current.target.set(0, TARGET_Y, 0);
      controls.current.update();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, W, H, aspect]);

  // Функция снимка для заявки
  useEffect(() => {
    captureRef.current = () => {
      const ctrl = controls.current;
      const prevPos = camera.position.clone();
      const prevQuat = camera.quaternion.clone();
      const prevTarget = ctrl ? ctrl.target.clone() : new THREE.Vector3(0, TARGET_Y, 0);
      const d = camDist(aspect);
      camera.position.set(VIEW_DIR.x * d, TARGET_Y + VIEW_DIR.y * d, VIEW_DIR.z * d);
      if (ctrl) {
        ctrl.enabled = false;
        ctrl.target.set(0, TARGET_Y, 0);
        ctrl.update();
      } else {
        camera.lookAt(0, TARGET_Y, 0);
      }
      camera.updateMatrixWorld();
      gl.render(scene, camera);

      let url: string | null = null;
      try {
        url = gl.domElement.toDataURL('image/jpeg', 0.86);
      } catch {
        url = null;
      }

      camera.position.copy(prevPos);
      camera.quaternion.copy(prevQuat);
      if (ctrl) {
        ctrl.target.copy(prevTarget);
        ctrl.enabled = true;
        ctrl.update();
      }
      gl.render(scene, camera);
      return url;
    };
    return () => {
      captureRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [captureRef, camera, gl, scene, span, aspect]);

  const fixtureSurfaceY = (pt: Pt) => {
    if (ceiling === 'two-level') return pointInPolygon(pt, innerTwo) ? UPPER_Y : LOWER_Y;
    if (ceiling === 'niche' && pt.x > niche.x0 && pt.x < niche.x1 && pt.y > niche.y0 && pt.y < niche.y1) return NICHE_Y;
    return BASE_Y;
  };

  let spotLightsUsed = 0;

  return (
    <>
      <color attach="background" args={['#E1E9ED']} />
      <ambientLight intensity={0.28} />
      <hemisphereLight args={['#FFFFFF', '#D8C6AE', 0.45]} />
      <directionalLight position={[span * 0.9, 9, span * 0.8]} intensity={1.05} color="#FFF6EA" />
      <directionalLight position={[-span * 0.8, 5, -span * 0.6]} intensity={0.32} color="#EAF2FF" />

      {/* Пол и стены */}
      <PlanarPolygon pts={poly} y={0} W={W} H={H} mat={FLOOR_MAT} />
      <Walls room={room} height={wallH} />

      {/* Потолок */}
      <PlanarPolygon
        pts={poly}
        holes={ceiling === 'niche' ? [nichePts] : undefined}
        y={baseY}
        W={W}
        H={H}
        mat={fabricMat}
      />

      {ceiling === 'two-level' && (
        <>
          <Skirt pts={innerTwo} y0={LOWER_Y} y1={UPPER_Y} W={W} H={H} color={SKIRT_MAT} />
          <PlanarPolygon pts={innerTwo} y={UPPER_Y} W={W} H={H} mat={fabricMat} />
          <GlowRibbon pts={innerTwo} width={0.26} y={LOWER_Y + 0.012} W={W} H={H} color="#FFC46B" opacity={0.5} halo />
          <GlowRibbon pts={innerTwo} width={0.07} y={LOWER_Y + 0.016} W={W} H={H} color="#FFD88F" />
        </>
      )}

      {ceiling === 'light-line' && (
        <>
          <GlowRibbon pts={innerLine} width={0.26} y={baseY + 0.006} W={W} H={H} color="#FFC46B" opacity={0.45} halo />
          <GlowRibbon pts={innerLine} width={0.065} y={baseY + 0.009} W={W} H={H} color="#FFD88F" />
        </>
      )}

      {ceiling === 'niche' && (
        <>
          <Skirt pts={nichePts} y0={baseY} y1={NICHE_Y} W={W} H={H} color={NICHE_WALL_MAT} />
          <PlanarPolygon pts={nichePts} y={NICHE_Y} W={W} H={H} mat={RECESS_MAT} />
          <GlowRibbon pts={nichePts} width={0.28} y={baseY + 0.01} W={W} H={H} color="#FFC46B" opacity={0.5} halo />
          <GlowRibbon pts={nichePts} width={0.07} y={baseY + 0.014} W={W} H={H} color="#FFD88F" />
        </>
      )}

      {/* Карнизы для штор */}
      {cornices.map((c) => {
        const seg = corniceSegment(room, c);
        if (!seg) return null;
        return (
          <group key={c.id}>
            <GlowRibbon pts={seg} closed={false} width={0.18} y={baseY - 0.014} W={W} H={H} color="#FFC46B" opacity={0.42} halo />
            <GlowRibbon pts={seg} closed={false} width={0.055} y={baseY - 0.01} W={W} H={H} color="#FFD88F" />
          </group>
        );
      })}

      {/* Светильники */}
      {fixtures.map((f) => {
        const sy = fixtureSurfaceY(f);
        if (f.type === 'chandelier') {
          return <Chandelier3D key={f.id} x={f.x} y={f.y} surfaceY={sy} W={W} H={H} />;
        }
        const withLight = spotLightsUsed < 10;
        if (withLight) spotLightsUsed += 1;
        return <Spot3D key={f.id} x={f.x} y={f.y} surfaceY={sy} W={W} H={H} withLight={withLight} />;
      })}

      <OrbitControls
        ref={controls}
        makeDefault
        target={[0, TARGET_Y, 0]}
        enablePan={false}
        enableDamping
        dampingFactor={0.08}
        rotateSpeed={0.75}
        autoRotate={autoRotate}
        autoRotateSpeed={0.7}
        minDistance={1.2}
        maxDistance={Math.max(11, span * 3.8)}
        minPolarAngle={0.14}
        maxPolarAngle={1.42}
        onStart={onUserInteract}
      />
    </>
  );
}

class SceneErrorBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function Scene3D(props: Scene3DProps) {
  const fallback = (
    <div className="scene-fallback">
      <strong>3D-вид не открылся на этом устройстве.</strong>
      <span>Так бывает на старых браузерах. Продолжайте — заявка всё равно сохранится, а консультант посмотрит план.</span>
    </div>
  );

  return (
    <SceneErrorBoundary fallback={fallback}>
      <Canvas
        dpr={[1, 2]}
        gl={{ antialias: true, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }}
        camera={{ fov: 40, near: 0.1, far: 80, position: [2.5, 4.6, 3.6] }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.0;
        }}
      >
        <SceneContent {...props} />
      </Canvas>
    </SceneErrorBoundary>
  );
}
