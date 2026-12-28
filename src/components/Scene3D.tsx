import { Component, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { corniceSegment, distToBoundary, getLightLinePolygon, getNicheRect, getTwoLevelPolygon, getPolygon, pointInPolygon, type Pt } from '../geometry';
import {
  BASE_Y,
  FABRIC_MATS,
  FLOOR_MAT,
  LOWER_Y,
  NICHE_WALL_MAT,
  NICHE_Y,
  SKIRT_MAT,
  RECESS_MAT,
  TARGET_Y,
  UPPER_Y,
  VIEW_DIR,
  getFloorTexture,
  getGlowTexture,
  makeEnvScene,
  ribbonSamples,
  topDistance,
} from './scene3dKit';
import { roomCamera } from '../camera';
import { Baseboards, Chandelier3D, GlowRibbon, PlanarPolygon, Skirt, Slab, Spot3D, Walls } from './Scene3DParts';

import type { Scene3DProps } from './scene3dKit';

export type { SceneView, SceneQuality, Scene3DProps } from './scene3dKit';

/** Размер снимка для заявки: совпадает с рамкой карточки в картинке заявки. */
export const SNAPSHOT_W = 984;
export const SNAPSHOT_H = 580;

function PerfProbe({ active, onSlow }: { active: boolean; onSlow?: () => void }) {
  const acc = useRef({ t: 0, n: 0, done: false });
  useEffect(() => {
    acc.current = { t: 0, n: 0, done: false };
  }, [active]);
  useFrame((_, dt) => {
    if (!active || acc.current.done) return;
    if (dt > 0.2) return;
    acc.current.t += dt;
    acc.current.n += 1;
    if (acc.current.t >= 2.4) {
      acc.current.done = true;
      if (acc.current.n / acc.current.t < 19) onSlow?.();
    }
  });
  return null;
}

function SceneContent({ room, ceiling, fabric, fixtures, cornices, captureRef, autoRotate, onUserInteract, view, quality, onSlow }: Scene3DProps) {
  const { gl, scene, camera, size } = useThree();
  const controls = useRef<OrbitControlsImpl | null>(null);
  const low = quality === 'low';

  const W = room.length;
  const H = room.width;
  const span = Math.max(W, H);
  const aspect = size.width / Math.max(1, size.height);

  const poly = useMemo(() => getPolygon(room), [room]);
  const innerTwo = useMemo(() => getTwoLevelPolygon(room), [room]);
  const innerLine = useMemo(() => getLightLinePolygon(room), [room]);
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
  const topY = ceiling === 'two-level' ? UPPER_Y : BASE_Y;
  const wallH = ceiling === 'two-level' ? LOWER_Y : BASE_Y;
  const fabricMat = FABRIC_MATS[fabric];
  const roomCam = useMemo(() => roomCamera(room, ceiling, aspect), [room, ceiling, aspect]);
  // Тесная Г-комната показывается сверху под углом («дом без крыши»): потолок и вырез видны целиком.
  const dollhouse = roomCam.mode === 'dollhouse';
  // Сверху под углом освещение и управление — как у вида «Сверху».
  const topLike = view === 'top' || (view === 'room' && dollhouse);
  const glowTex = useMemo(() => getGlowTexture(), []);
  const floorTex = useMemo(() => getFloorTexture(), []);
  const shadow = !low && !topLike;

  // Фон: мягкий светлый градиент
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const c = document.createElement('canvas');
    c.width = 8;
    c.height = 256;
    const g = c.getContext('2d');
    if (!g) return;
    const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#F1EBE1');
    gr.addColorStop(0.55, '#E8E6E0');
    gr.addColorStop(1, '#CDD7D9');
    g.fillStyle = gr;
    g.fillRect(0, 0, 8, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    scene.background = tex;
    return () => {
      scene.background = null;
      tex.dispose();
    };
  }, [scene]);

  // Окружение для бликов на глянце и сатине
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = makeEnvScene();
    const envTex = pmrem.fromScene(env, low ? 0.06 : 0.03).texture;
    scene.environment = envTex;
    scene.environmentIntensity = low ? 0.85 : 1.0;
    return () => {
      scene.environment = null;
      envTex.dispose();
      pmrem.dispose();
      env.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else if (mat) mat.dispose();
      });
    };
  }, [gl, scene, low]);

  // Начальный ракурс для выбранного вида и комнаты
  const initKeyRef = useRef('');
  useEffect(() => {
    const ctrl = controls.current;
    const cam = camera as THREE.PerspectiveCamera;
    cam.fov = view === 'room' ? roomCam.fov : 40;
    cam.updateProjectionMatrix();
    const key = `${view}:${W}x${H}:${room.shape}:${room.cutLength}:${room.cutWidth}:${ceiling === 'two-level' ? 1 : 0}`;
    if (initKeyRef.current !== key) {
      initKeyRef.current = key;
      if (view === 'room') {
        cam.position.set(...roomCam.pos);
        ctrl?.target.set(...roomCam.target);
        ctrl?.update();
      } else {
        const d = topDistance(span, aspect);
        cam.position.set(VIEW_DIR.x * d, TARGET_Y + VIEW_DIR.y * d, VIEW_DIR.z * d);
        ctrl?.target.set(0, TARGET_Y, 0);
      }
    }
    ctrl?.update();
  }, [view, W, H, aspect, camera, span, ceiling, room.shape, room.cutLength, room.cutWidth, roomCam]);

  // В виде из комнаты камера не выходит за стены и не проваливается под пол
  useEffect(() => {
    const ctrl = controls.current;
    if (!ctrl || view !== 'room' || dollhouse) return;
    let busy = false;
    const clampCam = () => {
      if (busy) return;
      const cam = camera;
      const t = ctrl.target;
      let changed = false;
      const maxY = topY - 0.2;
      if (cam.position.y > maxY) {
        cam.position.y = maxY;
        changed = true;
      }
      if (cam.position.y < 0.35) {
        cam.position.y = 0.35;
        changed = true;
      }
      const margin = 0.16;
      const p = { x: cam.position.x + W / 2, y: cam.position.z + H / 2 };
      if (!pointInPolygon(p, poly) || distToBoundary(p, poly) < margin) {
        const tp = { x: t.x + W / 2, y: t.z + H / 2 };
        if (pointInPolygon(tp, poly)) {
          let lo = 0;
          let hi = 1;
          for (let i = 0; i < 16; i++) {
            const m = (lo + hi) / 2;
            const q = { x: tp.x + (p.x - tp.x) * m, y: tp.y + (p.y - tp.y) * m };
            if (pointInPolygon(q, poly) && distToBoundary(q, poly) >= margin) lo = m;
            else hi = m;
          }
          cam.position.x = tp.x + (p.x - tp.x) * lo - W / 2;
          cam.position.z = tp.y + (p.y - tp.y) * lo - H / 2;
          changed = true;
        }
      }
      if (changed) {
        busy = true;
        ctrl.update();
        busy = false;
      }
    };
    ctrl.addEventListener('change', clampCam);
    return () => ctrl.removeEventListener('change', clampCam);
  }, [view, camera, W, H, poly, topY, dollhouse]);

  // Снимок для заявки: всегда основной ракурс из комнаты в отдельном кадре 984×580,
  // чтобы картинка выглядела одинаково на телефоне и на компьютере.
  useEffect(() => {
    captureRef.current = () => {
      const ctrl = controls.current;
      const cam = camera as THREE.PerspectiveCamera;
      const prevPos = cam.position.clone();
      const prevQuat = cam.quaternion.clone();
      const prevFov = cam.fov;
      const prevAspect = cam.aspect;
      const prevTarget = ctrl ? ctrl.target.clone() : new THREE.Vector3(0, TARGET_Y, 0);
      const prevPixelRatio = gl.getPixelRatio();
      // Кадр для карточки заявки — горизонтальный, как рамка 984×580 в картинке заявки.
      const cardAspect = SNAPSHOT_W / SNAPSHOT_H;
      const cardCam = roomCamera(room, ceiling, cardAspect);
      cam.aspect = cardAspect;
      cam.fov = cardCam.fov;
      cam.updateProjectionMatrix();
      cam.position.set(...cardCam.pos);
      if (ctrl) {
        ctrl.enabled = false;
        ctrl.target.set(...cardCam.target);
        ctrl.update();
      } else {
        cam.lookAt(new THREE.Vector3(...cardCam.target));
      }
      cam.updateMatrixWorld();
      let url: string | null = null;
      try {
        // Временно меняем размер буфера холста под горизонтальный кадр.
        gl.setPixelRatio(1);
        gl.setSize(SNAPSHOT_W, SNAPSHOT_H, false);
        gl.render(scene, cam);
        url = gl.domElement.toDataURL('image/jpeg', 0.9);
      } catch {
        url = null;
      }
      // Возвращаем холст и камеру как было.
      gl.setPixelRatio(prevPixelRatio);
      gl.setSize(size.width, size.height, false);
      cam.fov = prevFov;
      cam.aspect = prevAspect;
      cam.updateProjectionMatrix();
      cam.position.copy(prevPos);
      cam.quaternion.copy(prevQuat);
      if (ctrl) {
        ctrl.target.copy(prevTarget);
        ctrl.enabled = true;
        ctrl.update();
      }
      gl.render(scene, cam);
      return url;
    };
    return () => {
      captureRef.current = null;
    };
  }, [captureRef, camera, gl, scene, room, ceiling, size.width, size.height]);

  const fixtureSurfaceY = (pt: Pt) => {
    if (ceiling === 'two-level') return pointInPolygon(pt, innerTwo) ? UPPER_Y : LOWER_Y;
    if (ceiling === 'niche' && pt.x > niche.x0 && pt.x < niche.x1 && pt.y > niche.y0 && pt.y < niche.y1) return NICHE_Y;
    return BASE_Y;
  };

  // Тёплые лампы подсветки вдоль ниши, световой линии или второго уровня
  const coveCount = low ? 2 : 4;
  const covePts = useMemo(() => {
    if (ceiling === 'two-level') return ribbonSamples(innerTwo, coveCount);
    if (ceiling === 'light-line') return ribbonSamples(innerLine, coveCount);
    if (ceiling === 'niche') return ribbonSamples(nichePts, coveCount);
    return [];
  }, [ceiling, innerTwo, innerLine, nichePts, coveCount]);
  const coveY = ceiling === 'two-level' ? LOWER_Y + 0.14 : ceiling === 'niche' ? baseY + 0.12 : baseY - 0.14;

  const maxSpotLights = low ? 2 : 5;
  const maxChandelierLights = low ? 1 : 2;
  let spotLightsUsed = 0;
  let chandelierLightsUsed = 0;

  return (
    <>
      {/* Общий свет */}
      <ambientLight intensity={!topLike ? 0.14 : 0.34} color="#FFF4E6" />
      <hemisphereLight args={['#FFF6EA', '#B9A48A', !topLike ? 0.24 : 0.46]} />
      {!topLike ? (
        <>
          {/* Мягкий «свет из окна»: даёт объём стенам и полу */}
          <directionalLight
            position={[span * 0.55, 1.9, span * 0.95]}
            intensity={0.52}
            color="#FFEFD9"
          />
          {!low && <directionalLight position={[-span * 0.8, 2.4, -span * 0.6]} intensity={0.2} color="#EAF2FF" />}
          {!low && <pointLight position={[-W * 0.25, 1.95, -H * 0.25]} color="#FFE7CC" intensity={1.8} distance={span * 2.2} decay={2} />}
        </>
      ) : (
        <>
          <directionalLight position={[span * 0.9, 9, span * 0.8]} intensity={0.8} color="#FFF5E8" />
          <directionalLight position={[span * 0.7, 2.6, span * 1.1]} intensity={0.5} color="#FFF3E4" />
          <directionalLight position={[-span * 0.8, 5, -span * 0.6]} intensity={0.25} color="#EAF2FF" />
        </>
      )}

      {/* Пол, плита, стены, плинтус */}
      <Slab room={room} />
      <PlanarPolygon pts={poly} y={0} W={W} H={H} mat={FLOOR_MAT} map={floorTex} receiveShadow />
      <Walls room={room} height={wallH} receiveShadow />
      <Baseboards room={room} receiveShadow />

      {/* Потолок */}
      <PlanarPolygon
        pts={poly}
        holes={ceiling === 'two-level' ? [innerTwo] : ceiling === 'niche' ? [nichePts] : undefined}
        y={baseY}
        W={W}
        H={H}
        mat={fabricMat}
        receiveShadow
        low={low}
      />

      {ceiling === 'two-level' && (
        <>
          <Skirt pts={innerTwo} y0={LOWER_Y} y1={UPPER_Y} W={W} H={H} color={SKIRT_MAT} />
          <PlanarPolygon pts={innerTwo} y={UPPER_Y} W={W} H={H} mat={fabricMat} receiveShadow low={low} />
          <GlowRibbon pts={innerTwo} width={0.34} y={LOWER_Y + 0.012} W={W} H={H} color="#FFC46B" opacity={0.4} halo />
          <GlowRibbon pts={innerTwo} width={0.09} y={LOWER_Y + 0.018} W={W} H={H} color="#FFE0A6" />
        </>
      )}

      {ceiling === 'light-line' && (
        <>
          <GlowRibbon pts={innerLine} width={0.36} y={baseY - 0.007} W={W} H={H} color="#FFC46B" opacity={0.42} halo />
          <GlowRibbon pts={innerLine} width={0.1} y={baseY - 0.009} W={W} H={H} color="#FFE0A6" />
        </>
      )}

      {ceiling === 'niche' && (
        <>
          <Skirt pts={nichePts} y0={baseY} y1={NICHE_Y} W={W} H={H} color={NICHE_WALL_MAT} />
          <PlanarPolygon pts={nichePts} y={NICHE_Y} W={W} H={H} mat={RECESS_MAT} receiveShadow low={low} />
          <GlowRibbon pts={nichePts} width={0.34} y={baseY - 0.007} W={W} H={H} color="#FFC46B" opacity={0.42} halo />
          <GlowRibbon pts={nichePts} width={0.09} y={baseY - 0.009} W={W} H={H} color="#FFE0A6" />
        </>
      )}

      {/* Лампы подсветки: светятся и подсвечивают стены и полотно */}
      {covePts.map((p, i) => (
        <pointLight
          key={i}
          position={[p.x - W / 2, coveY, p.y - H / 2]}
          color="#FFBE72"
          intensity={ceiling === 'niche' ? 0.85 : 0.6}
          distance={2.4}
          decay={2}
        />
      ))}

      {/* Карнизы для штор */}
      {cornices.map((c) => {
        const seg = corniceSegment(room, c);
        if (!seg) return null;
        return (
          <group key={c.id}>
            <GlowRibbon pts={seg} closed={false} width={0.22} y={baseY - 0.014} W={W} H={H} color="#FFC46B" opacity={0.4} halo />
            <GlowRibbon pts={seg} closed={false} width={0.065} y={baseY - 0.01} W={W} H={H} color="#FFE0A6" />
          </group>
        );
      })}

      {/* Светильники */}
      {fixtures.map((f) => {
        const sy = fixtureSurfaceY(f);
        if (f.type === 'chandelier') {
          const withLight = chandelierLightsUsed < maxChandelierLights;
          if (withLight) chandelierLightsUsed += 1;
          return <Chandelier3D key={f.id} x={f.x} y={f.y} surfaceY={sy} W={W} H={H} glowTex={glowTex} castShadow={shadow} withLight={withLight} />;
        }
        const withLight = spotLightsUsed < maxSpotLights;
        if (withLight) spotLightsUsed += 1;
        return <Spot3D key={f.id} x={f.x} y={f.y} surfaceY={sy} W={W} H={H} withLight={withLight} glowTex={glowTex} />;
      })}

      <OrbitControls
        ref={controls}
        makeDefault
        enablePan={false}
        enableDamping
        dampingFactor={0.08}
        rotateSpeed={view === 'room' && !dollhouse ? 0.55 : 0.75}
        zoomSpeed={0.6}
        autoRotate={autoRotate && view === 'top'}
        autoRotateSpeed={0.7}
        minDistance={!topLike ? 0.35 : 1.2}
        maxDistance={!topLike ? Math.max(2.2, span * 1.9) : Math.max(11, span * 3.8)}
        minPolarAngle={!topLike ? 0.7 : 0.14}
        maxPolarAngle={!topLike ? 2.35 : 1.42}
        onStart={onUserInteract}
      />

      <PerfProbe active={quality === 'high' && !low && !!onSlow} onSlow={onSlow} />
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
  const low = props.quality === 'low';
  const fallback = (
    <div className="scene-fallback">
      <strong>3D-вид не открылся на этом устройстве.</strong>
      <span>Так бывает на старых браузерах. Продолжайте — заявка всё равно сохранится, а консультант посмотрит план.</span>
    </div>
  );

  return (
    <SceneErrorBoundary fallback={fallback}>
      <Canvas
        dpr={low ? [1, 1.25] : [1, 2]}
        gl={{ antialias: true, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }}
        camera={{ fov: 50, near: 0.05, far: 80, position: [3.2, 3.6, 4.6] }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 0.96;
          gl.shadowMap.enabled = true;
          gl.shadowMap.type = THREE.PCFSoftShadowMap;
        }}
      >
        <SceneContent {...props} />
      </Canvas>
    </SceneErrorBoundary>
  );
}
