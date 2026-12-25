import * as THREE from 'three';
import type { RefObject } from 'react';
import type { CeilingType, Cornice, FabricType, Fixture, Room } from '../types';
import { getPolygon, pointInPolygon, type Pt } from '../geometry';

export type SceneView = 'room' | 'top';
export type SceneQuality = 'high' | 'low';

export interface Scene3DProps {
  room: Room;
  ceiling: CeilingType;
  fabric: FabricType;
  fixtures: Fixture[];
  cornices: Cornice[];
  captureRef: RefObject<(() => string | null) | null>;
  autoRotate: boolean;
  onUserInteract: () => void;
  view: SceneView;
  quality: SceneQuality;
  onSlow?: () => void;
}

export const BASE_Y = 2.68;
export const LOWER_Y = 2.6;
export const UPPER_Y = 2.84;
export const NICHE_Y = 2.86;
export const TARGET_Y = 2.05;
export const WALL_T = 0.12;

/** Направление камеры обзорного вида: сверху под углом. */
export const VIEW_DIR = { x: 0.425, y: 0.697, z: 0.578 };

export interface MatProps {
  color: string;
  roughness: number;
  metalness?: number;
  clearcoat?: number;
  clearcoatRoughness?: number;
  envMapIntensity?: number;
}

/** Полотно: матовое почти без бликов, сатин с мягким блеском, глянец с чёткими отражениями. */
export const FABRIC_MATS: Record<FabricType, MatProps> = {
  matte: { color: '#E0D9CC', roughness: 0.97, metalness: 0, clearcoat: 0, clearcoatRoughness: 0, envMapIntensity: 0.08 },
  satin: { color: '#C9BBA0', roughness: 0.3, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.3, envMapIntensity: 1.1 },
  glossy: { color: '#B4C8D1', roughness: 0.03, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.6 },
};

export const FLOOR_MAT: MatProps = { color: '#DCC6A3', roughness: 0.62, metalness: 0, envMapIntensity: 0.4 };
export const RECESS_MAT: MatProps = { color: '#F7EEDB', roughness: 0.9, metalness: 0, envMapIntensity: 0.25 };
export const SKIRT_MAT = '#CFC4B4';
export const NICHE_WALL_MAT = '#F3E3C6';
export const WALL_COLOR = '#E3DCCE';
export const SLAB_COLOR = '#BCB0A0';

/* ===== Процедурные текстуры (без внешних файлов) ===== */

let floorTextureCache: THREE.CanvasTexture | null = null;
/** Светлое дерево: доски 1,28 × 1,28 м, текстура повторяется по полу. */
export function getFloorTexture(): THREE.CanvasTexture | null {
  if (floorTextureCache) return floorTextureCache;
  if (typeof document === 'undefined') return null;
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  if (!g) return null;
  let seed = 20261225;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const rows = 8;
  const rh = size / rows;
  const tones = ['#E6CEA8', '#DFC39B', '#EAD3AE', '#DBBF97', '#E4C9A2', '#DCC094', '#E2C79F', '#DDC197'];
  for (let r = 0; r < rows; r++) {
    g.fillStyle = tones[r % tones.length];
    g.fillRect(0, r * rh, size, rh);
    // прожилки дерева
    for (let i = 0; i < 30; i++) {
      const y = r * rh + 4 + rnd() * (rh - 8);
      const x0 = rnd() * size;
      const len = 50 + rnd() * 190;
      g.strokeStyle = rnd() > 0.5 ? 'rgba(158,118,68,0.16)' : 'rgba(255,246,228,0.22)';
      g.lineWidth = 1 + rnd() * 1.1;
      g.beginPath();
      g.moveTo(x0, y);
      g.bezierCurveTo(x0 + len * 0.33, y + (rnd() - 0.5) * 4, x0 + len * 0.66, y + (rnd() - 0.5) * 4, x0 + len, y);
      g.stroke();
    }
    // шов между досками
    g.fillStyle = 'rgba(122,90,54,0.3)';
    g.fillRect(0, r * rh, size, 1.6);
    g.fillStyle = 'rgba(255,248,236,0.35)';
    g.fillRect(0, r * rh + 1.6, size, 1);
    // стыки досок в ряду
    const j = Math.floor(rnd() * size);
    g.fillStyle = 'rgba(122,90,54,0.32)';
    g.fillRect(j, r * rh, 1.8, rh);
    g.fillRect((j + size / 2) % size, r * rh, 1.8, rh);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1 / 1.28, 1 / 1.28);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  floorTextureCache = tex;
  return tex;
}

let glowTextureCache: THREE.CanvasTexture | null = null;
/** Мягкое тёплое пятно света для светильников. */
export function getGlowTexture(): THREE.CanvasTexture | null {
  if (glowTextureCache) return glowTextureCache;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  if (!g) return null;
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,242,214,1)');
  gr.addColorStop(0.22, 'rgba(255,220,160,0.7)');
  gr.addColorStop(0.55, 'rgba(255,200,120,0.22)');
  gr.addColorStop(1, 'rgba(255,190,100,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  glowTextureCache = tex;
  return tex;
}

/* ===== Камеры ===== */

/** Угол обзора для вида из комнаты: на узком экране шире, чтобы комната помещалась. */
export function roomFov(aspect: number) {
  return aspect < 0.75 ? 70 : aspect < 1.2 ? 64 : 66;
}

export function topDistance(span: number, aspect: number) {
  return span * Math.min(3.1, Math.max(1.75, 1.95 / Math.max(0.45, aspect)));
}

/** Основной «человеческий» ракурс: из угла комнаты на уровне глаз, взгляд чуть вверх. */
export function interiorCamera(room: Room, ceiling: CeilingType) {
  const W = room.length;
  const H = room.width;
  const cx = Math.min(room.cutLength, W - 1);
  const cy = Math.min(room.cutWidth, H - 1);
  let C: Pt;
  let T: Pt;
  if (room.shape === 'rect') {
    const m = Math.min(0.55, Math.min(W, H) * 0.18);
    C = { x: W - m, y: H - m };
    T = { x: Math.min(0.4, W * 0.14), y: Math.min(0.4, H * 0.14) };
  } else {
    // Встаём в левый нижний угол: видны обе внутренние стены выреза и весь Г-образный потолок.
    C = { x: Math.min(0.7, W * 0.13), y: H - Math.min(0.7, H * 0.14) };
    const tx = W - cx - 0.8;
    const ty = H - cy - 0.8;
    T = { x: tx < 0.5 ? (W - cx) / 2 : tx, y: ty < 0.5 ? (H - cy) / 2 : ty };
  }
  const topY = ceiling === 'two-level' ? UPPER_Y : BASE_Y;
  const eyeY = Math.min(1.2, Math.max(0.95, topY * 0.4));
  const targetY = topY - 0.95;
  return {
    pos: [C.x - W / 2, eyeY, C.y - H / 2] as [number, number, number],
    target: [T.x - W / 2, targetY, T.y - H / 2] as [number, number, number],
  };
}

/* ===== Геометрия стен и подсветки ===== */

/** Рёбра комнаты на плане: середина, длина, угол и внутренняя нормаль. */
export function planEdges(room: Room) {
  const poly = getPolygon(room);
  return poly.map((a, i) => {
    const b = poly[(i + 1) % poly.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    let nx = -dy / len;
    let ny = dx / len;
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    if (!pointInPolygon({ x: mx + nx * 0.05, y: my + ny * 0.05 }, poly)) {
      nx = -nx;
      ny = -ny;
    }
    return { mx, my, len, nx, ny, angle: -Math.atan2(dy, dx) };
  });
}

/** Равномерные точки вдоль замкнутой ломаной. */
export function ribbonSamples(pts: Pt[], count: number): Pt[] {
  const segs: { a: Pt; b: Pt; len: number }[] = [];
  let total = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    segs.push({ a, b, len });
    total += len;
  }
  const out: Pt[] = [];
  if (total <= 0) return out;
  for (let k = 0; k < count; k++) {
    let d = ((k + 0.5) / count) * total;
    for (const s of segs) {
      if (d <= s.len) {
        const t = s.len ? d / s.len : 0;
        out.push({ x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t });
        break;
      }
      d -= s.len;
    }
  }
  return out;
}

/** Тёплое окружение для отражений на глянце и сатине. */
export function makeEnvScene() {
  const env = new THREE.Scene();
  const add = (color: string, w: number, h: number, x: number, y: number, z: number, rx: number, ry: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color }));
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, 0);
    env.add(m);
  };
  env.add(new THREE.Mesh(new THREE.BoxGeometry(24, 24, 24), new THREE.MeshBasicMaterial({ color: '#4A453E', side: THREE.BackSide })));
  add('#FFFFFF', 9, 5, 0, 1.0, -11.5, 0, 0); // большое «окно»
  add('#FFE3B4', 7, 1.8, -11.5, 3.4, 0, 0, Math.PI / 2); // тёплая полоса слева
  add('#FFF2DE', 4, 3, 11.5, 2.2, 0, 0, -Math.PI / 2); // светлая стена справа
  add('#FFD89C', 8, 1.4, 0, 6.5, 2, Math.PI / 2, 0); // тёплая полоса сверху
  return env;
}
