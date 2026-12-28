import { bestInteriorPoint, distToBoundary, getNicheRect, getPolygon, getTwoLevelPolygon, pointInPolygon, polygonCentroid, type Pt } from './geometry.ts';
import type { CeilingType, Room } from './types.ts';

export const BASE_Y = 2.68;
export const LOWER_Y = 2.6;
export const UPPER_Y = 2.84;
export const NICHE_Y = 2.86;
export const TARGET_Y = 2.05;

/** Угол обзора для вида из комнаты: на узком экране шире, чтобы комната помещалась. */
export function roomFov(aspect: number) {
  return aspect < 0.75 ? 70 : aspect < 1.2 ? 64 : 66;
}

export function topDistance(span: number, aspect: number) {
  return span * Math.min(3.1, Math.max(1.75, 1.95 / Math.max(0.45, aspect)));
}

/** Минимальный зазор камеры от стен, м. */
const CAMERA_CLEARANCE = 0.22;
/** Половина горизонтального угла обзора, в котором считаем видимые точки потолка. */
const HALF_ANGLE = (50 * Math.PI) / 180;

/** Отрезок на плане не пересекает стены и не заходит в вырез. */
function segmentClear(a: Pt, b: Pt, poly: Pt[]) {
  const n = 24;
  for (let i = 1; i < n; i++) {
    const t = i / n;
    if (!pointInPolygon({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, poly)) return false;
  }
  return true;
}

/** Равномерная сетка точек потолка внутри комнаты. */
function ceilingSamples(room: Room, poly: Pt[]): Pt[] {
  const W = room.length;
  const H = room.width;
  const step = Math.max(0.2, Math.min(0.45, Math.min(W, H) / 7));
  const pts: Pt[] = [];
  for (let x = step / 2; x < W; x += step) {
    for (let y = step / 2; y < H; y += step) {
      const p = { x, y };
      if (pointInPolygon(p, poly)) pts.push(p);
    }
  }
  return pts;
}

/** Точки потолка, которые видны из камеры: впереди и без стены на пути. */
function visibleSamples(cam: Pt, target: Pt, poly: Pt[], samples: Pt[]): Pt[] {
  const dx = target.x - cam.x;
  const dy = target.y - cam.y;
  const dl = Math.hypot(dx, dy);
  if (dl < 1e-6) return [];
  const cosMin = Math.cos(HALF_ANGLE);
  const out: Pt[] = [];
  for (const s of samples) {
    const vx = s.x - cam.x;
    const vy = s.y - cam.y;
    const l = Math.hypot(vx, vy);
    if (l < 0.05) continue;
    if ((vx * dx + vy * dy) / (l * dl) < cosMin) continue;
    if (!segmentClear(cam, s, poly)) continue;
    out.push(s);
  }
  return out;
}

/** Сдвигает точку к центру комнаты, пока она не окажется внутри с нужным зазором от стен. */
function fitCandidate(center: Pt, cam: Pt, poly: Pt[]): Pt | null {
  const need = Math.max(0.16, Math.min(CAMERA_CLEARANCE, distToBoundary(center, poly) * 0.9));
  if (!pointInPolygon(center, poly)) return null;
  const inside = (p: Pt) => pointInPolygon(p, poly) && distToBoundary(p, poly) >= need;
  if (inside(cam)) return cam;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 22; i++) {
    const m = (lo + hi) / 2;
    const p = { x: center.x + (cam.x - center.x) * m, y: center.y + (cam.y - center.y) * m };
    if (inside(p)) lo = m;
    else hi = m;
  }
  if (lo < 0.05) return null;
  return { x: center.x + (cam.x - center.x) * lo, y: center.y + (cam.y - center.y) * lo };
}

function meanPoint(pts: Pt[]): Pt | null {
  if (pts.length === 0) return null;
  let x = 0;
  let y = 0;
  for (const p of pts) {
    x += p.x;
    y += p.y;
  }
  return { x: x / pts.length, y: y / pts.length };
}

/**
 * Основной «человеческий» ракурс: из угла комнаты на уровне глаз, взгляд чуть вверх.
 * У прямоугольной комнаты угол фиксированный. У Г-образной перебираем углы и выбираем тот,
 * откуда видно больше всего потолка: камера не встаёт в узкую полку и смотрит вдоль длинной части.
 */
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
    const poly = getPolygon(room);
    const centroid = polygonCentroid(poly);
    const center = centroid && pointInPolygon(centroid, poly) ? centroid : bestInteriorPoint(room);
    const samples = ceilingSamples(room, poly);
    let best: { cam: Pt; target: Pt; score: number; away: number } | null = null;
    const fractions = [0.5, 0.66, 0.82];
    for (const v of poly) {
      for (const f of fractions) {
        const raw = { x: center.x + f * (v.x - center.x), y: center.y + f * (v.y - center.y) };
        const cam = fitCandidate(center, raw, poly);
        if (!cam) continue;
        let target = center;
        let vis = visibleSamples(cam, target, poly, samples);
        // Дважды уточняем цель по центру видимой зоны потолка.
        for (let i = 0; i < 2; i++) {
          const m = meanPoint(vis);
          if (!m) break;
          if (!pointInPolygon(m, poly) || distToBoundary(m, poly) < 0.14) break;
          target = m;
          vis = visibleSamples(cam, target, poly, samples);
        }
        const score = vis.length;
        const away = Math.hypot(cam.x - center.x, cam.y - center.y);
        if (!best || score > best.score || (score === best.score && away > best.away)) {
          best = { cam, target, score, away };
        }
      }
    }
    if (best) {
      C = best.cam;
      T = best.target;
    } else {
      const m = Math.min(0.55, Math.min(W, H) * 0.16);
      C = { x: m, y: H - m };
      T = { x: W - cx - 0.8 > 0.5 ? W - cx - 0.8 : (W - cx) / 2, y: H - cy - 0.8 > 0.5 ? H - cy - 0.8 : (H - cy) / 2 };
    }
  }
  const topY = ceiling === 'two-level' ? UPPER_Y : BASE_Y;
  const eyeY = Math.min(1.2, Math.max(0.95, topY * 0.4));
  // У Г-образной комнаты целимся выше, ближе к потолку: так потолок занимает больше половины
  // кадра и на телефоне, и в картинке заявки. У прямоугольной ракурс остаётся прежним.
  const targetY = room.shape === 'l' ? topY - 0.2 : topY - 0.95;
  return {
    pos: [C.x - W / 2, eyeY, C.y - H / 2] as [number, number, number],
    target: [T.x - W / 2, targetY, T.y - H / 2] as [number, number, number],
  };
}

/* ===== Кадр, ракурс и замер потолка по пикселям ===== */

export type RoomCameraMode = 'interior' | 'dollhouse';

export interface RoomCam {
  mode: RoomCameraMode;
  pos: [number, number, number];
  target: [number, number, number];
  fov: number;
}

/** Минимальная доля кадра с потолком: если ракурс из комнаты даёт меньше — снимаем сверху под углом. */
export const MIN_CEILING_COVERAGE = 0.45;
/** Ракурс «дом без крыши»: сверху под углом, потолок виден целиком. */
const DOLLHOUSE_FOV = 42;
const DOLLHOUSE_DIR = (() => {
  const d = Math.hypot(0.3, 0.85, 0.42);
  return { x: 0.3 / d, y: 0.85 / d, z: 0.42 / d };
})();
/** Доля площади комнаты, которую вырез оставил потолку: меньше — комната тесная. */
const MIN_L_SHARE = 0.4;
/** Ширина самой узкой ножки Г-комнаты, м: уже — комната тесная. */
const MIN_L_LEG = 2.01;

interface CeilingSurface {
  poly: Pt[];
  holes: Pt[][];
  y: number;
}

function rectPoly(x0: number, y0: number, x1: number, y1: number): Pt[] {
  return [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
  ];
}

/** Плоскости потолка и полотна так, как их строит 3D-сцена. */
function ceilingSurfaces(room: Room, ceiling: CeilingType): CeilingSurface[] {
  const poly = getPolygon(room);
  if (ceiling === 'two-level') {
    const inner = getTwoLevelPolygon(room);
    return [
      { poly, holes: [inner], y: LOWER_Y },
      { poly: inner, holes: [], y: UPPER_Y },
    ];
  }
  if (ceiling === 'niche') {
    const n = getNicheRect(room);
    const hole = rectPoly(n.x0, n.y0, n.x1, n.y1);
    return [
      { poly, holes: [hole], y: BASE_Y },
      { poly: hole, holes: [], y: NICHE_Y },
    ];
  }
  return [{ poly, holes: [], y: BASE_Y }];
}

function inSurface(p: Pt, s: CeilingSurface) {
  if (!pointInPolygon(p, s.poly)) return false;
  for (const h of s.holes) if (pointInPolygon(p, h)) return false;
  return true;
}

function ceilingTopY(ceiling: CeilingType) {
  return ceiling === 'two-level' ? UPPER_Y : ceiling === 'niche' ? NICHE_Y : BASE_Y;
}

function normalize3(v: [number, number, number]): [number, number, number] {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
function cross3(a: number[], b: number[]): [number, number, number] {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function dot3(a: number[], b: number[]) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

/**
 * Доля пикселей кадра, в которых луч камеры попадает в потолок или полотно.
 * Это замер по геометрии сцены: тот же FOV, ракурс и форма комнаты, что в 3D-виде.
 * Лучи, которые упираются в стену или проходят через вырез, потолком не считаются.
 */
export function ceilingCoverage(
  room: Room,
  ceiling: CeilingType,
  cam: { pos: [number, number, number]; target: [number, number, number]; fov: number },
  aspect: number,
  width = 160,
): number {
  const W = room.length;
  const H = room.width;
  const poly = getPolygon(room);
  const surfaces = ceilingSurfaces(room, ceiling);
  const topY = ceilingTopY(ceiling);
  const height = Math.max(1, Math.round(width / Math.max(0.2, aspect)));
  const origin = cam.pos;
  const forward = normalize3([cam.target[0] - origin[0], cam.target[1] - origin[1], cam.target[2] - origin[2]]);
  const right = normalize3(cross3(forward, [0, 1, 0]));
  const up = cross3(right, forward);
  const tanV = Math.tan((cam.fov * Math.PI) / 360);
  const tanH = tanV * aspect;
  // Камера внутри комнаты: луч не должен пройти сквозь стену или вырез до потолка.
  const inside = origin[1] < topY && pointInPolygon({ x: origin[0] + W / 2, y: origin[2] + H / 2 }, poly);

  let hits = 0;
  const total = width * height;
  for (let py = 0; py < height; py++) {
    const ny = 1 - ((py + 0.5) / height) * 2;
    for (let px = 0; px < width; px++) {
      const nx = ((px + 0.5) / width) * 2 - 1;
      const dir = normalize3([
        forward[0] + right[0] * nx * tanH + up[0] * ny * tanV,
        forward[1] + right[1] * nx * tanH + up[1] * ny * tanV,
        forward[2] + right[2] * nx * tanH + up[2] * ny * tanV,
      ]);
      if (Math.abs(dir[1]) < 1e-6) continue;
      let tHit = Infinity;
      for (const s of surfaces) {
        const t = (s.y - origin[1]) / dir[1];
        if (t <= 0.02 || t >= tHit) continue;
        const p = { x: origin[0] + dir[0] * t + W / 2, y: origin[2] + dir[2] * t + H / 2 };
        if (inSurface(p, s)) tHit = t;
      }
      if (!Number.isFinite(tHit)) continue;
      let blocked = false;
      if (inside) {
        const n = 10;
        for (let i = 1; i < n; i++) {
          const t = (tHit * i) / n;
          const p = { x: origin[0] + dir[0] * t + W / 2, y: origin[2] + dir[2] * t + H / 2 };
          if (!pointInPolygon(p, poly)) {
            blocked = true;
            break;
          }
        }
      }
      if (!blocked) hits += 1;
    }
  }
  return hits / total;
}

/**
 * Доля площади потолка, которая реально попала в кадр: точка внутри кадра и не закрыта стеной.
 * Для ракурса сверху должно быть близко к 1: видна вся форма потолка, включая границы выреза.
 */
export function ceilingVisibleShare(
  room: Room,
  ceiling: CeilingType,
  cam: { pos: [number, number, number]; target: [number, number, number]; fov: number },
  aspect: number,
  grid = 40,
): number {
  const W = room.length;
  const H = room.width;
  const poly = getPolygon(room);
  const surfaces = ceilingSurfaces(room, ceiling);
  const topY = ceilingTopY(ceiling);
  const origin = cam.pos;
  const forward = normalize3([cam.target[0] - origin[0], cam.target[1] - origin[1], cam.target[2] - origin[2]]);
  const right = normalize3(cross3(forward, [0, 1, 0]));
  const up = cross3(right, forward);
  const tanV = Math.tan((cam.fov * Math.PI) / 360);
  const tanH = tanV * aspect;
  const inside = origin[1] < topY && pointInPolygon({ x: origin[0] + W / 2, y: origin[2] + H / 2 }, poly);
  let total = 0;
  let visible = 0;
  for (const s of surfaces) {
    for (let i = 0; i < grid; i++) {
      for (let j = 0; j < grid; j++) {
        const plan = { x: ((i + 0.5) / grid) * W, y: ((j + 0.5) / grid) * H };
        if (!inSurface(plan, s)) continue;
        total += 1;
        const p: [number, number, number] = [plan.x - W / 2, s.y, plan.y - H / 2];
        // Точка перед камерой?
        const v = [p[0] - origin[0], p[1] - origin[1], p[2] - origin[2]];
        const z = dot3(v, forward);
        if (z <= 0.05) continue;
        const ndcX = dot3(v, right) / (z * tanH);
        const ndcY = dot3(v, up) / (z * tanV);
        if (Math.abs(ndcX) > 0.98 || Math.abs(ndcY) > 0.98) continue;
        let blocked = false;
        if (inside) {
          for (let k = 1; k < 14; k++) {
            const q = { x: origin[0] + v[0] * (k / 14) + W / 2, y: origin[2] + v[2] * (k / 14) + H / 2 };
            if (!pointInPolygon(q, poly)) {
              blocked = true;
              break;
            }
          }
        }
        if (!blocked) visible += 1;
      }
    }
  }
  return total ? visible / total : 0;
}

/** Камера сверху под углом: в кадр целиком попадает форма потолка (и вырез тоже). */
export function dollhouseCamera(room: Room, ceiling: CeilingType, aspect: number): RoomCam {
  const W = room.length;
  const H = room.width;
  const poly = getPolygon(room);
  const topY = ceilingTopY(ceiling);
  const fov = DOLLHOUSE_FOV;
  const target: [number, number, number] = [0, topY - 0.4, 0];
  const tanV = Math.tan((fov * Math.PI) / 360);
  const tanH = tanV * aspect;
  const corners = poly.map((p) => [p.x - W / 2, topY, p.y - H / 2] as [number, number, number]);
  const fits = (d: number) => {
    const pos: [number, number, number] = [
      target[0] + DOLLHOUSE_DIR.x * d,
      target[1] + DOLLHOUSE_DIR.y * d,
      target[2] + DOLLHOUSE_DIR.z * d,
    ];
    const f = normalize3([target[0] - pos[0], target[1] - pos[1], target[2] - pos[2]]);
    const r = normalize3(cross3(f, [0, 1, 0]));
    const u = cross3(r, f);
    for (const c of corners) {
      const v = [c[0] - pos[0], c[1] - pos[1], c[2] - pos[2]];
      const z = dot3(v, f);
      if (z <= 0.1) return false;
      const ndcX = dot3(v, r) / (z * tanH);
      const ndcY = dot3(v, u) / (z * tanV);
      if (Math.abs(ndcX) > 0.94 || Math.abs(ndcY) > 0.86) return false;
    }
    return true;
  };
  let lo = 1;
  let hi = 80;
  if (!fits(hi)) return { mode: 'dollhouse', pos: [target[0] + DOLLHOUSE_DIR.x * hi, target[1] + DOLLHOUSE_DIR.y * hi, target[2] + DOLLHOUSE_DIR.z * hi], target, fov };
  for (let i = 0; i < 28; i++) {
    const m = (lo + hi) / 2;
    if (fits(m)) hi = m;
    else lo = m;
  }
  const d = hi;
  return {
    mode: 'dollhouse',
    pos: [target[0] + DOLLHOUSE_DIR.x * d, target[1] + DOLLHOUSE_DIR.y * d, target[2] + DOLLHOUSE_DIR.z * d],
    target,
    fov,
  };
}

/**
 * Тесная Г-комната: одна ножка уже ~2 м или вырез съел почти всю комнату.
 * В такой комнате ракурс из угла смотрит вдоль узкой полки и показывает стены вместо потолка.
 */
export function isCrampedL(room: Room): boolean {
  if (room.shape !== 'l') return false;
  const W = room.length;
  const H = room.width;
  const cx = Math.min(room.cutLength, W - 1);
  const cy = Math.min(room.cutWidth, H - 1);
  const armW = W - cx;
  const armH = H - cy;
  const share = (W * H - cx * cy) / (W * H);
  return Math.min(armW, armH) <= MIN_L_LEG || share < MIN_L_SHARE;
}

function interiorRoomCamera(room: Room, ceiling: CeilingType, aspect: number): RoomCam {
  const cam = interiorCamera(room, ceiling);
  // У просторной Г-комнаты в горизонтальном кадре заявки чуть уже угол: потолок занимает больше половины кадра.
  const fov = room.shape === 'l' && aspect > 1.35 ? 60 : roomFov(aspect);
  return { mode: 'interior', pos: cam.pos, target: cam.target, fov };
}

/**
 * Основной ракурс для 3D-вида и снимка заявки.
 * Прямоугольная комната и просторная Г-комната — из комнаты.
 * Тесная Г-комната или ракурс, где потолок занимает меньше половины кадра, — сверху под углом.
 */
export function roomCamera(room: Room, ceiling: CeilingType, aspect: number): RoomCam {
  if (room.shape !== 'l') return interiorRoomCamera(room, ceiling, aspect);
  if (!isCrampedL(room)) {
    // Решение о ракурсе не зависит от пропорций экрана, чтобы телефон и компьютер показывали одно и то же.
    const probe = interiorRoomCamera(room, ceiling, 1);
    if (ceilingCoverage(room, ceiling, probe, 1, 120) >= MIN_CEILING_COVERAGE) {
      return interiorRoomCamera(room, ceiling, aspect);
    }
  }
  return dollhouseCamera(room, ceiling, aspect);
}
