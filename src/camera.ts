import { bestInteriorPoint, distToBoundary, getPolygon, pointInPolygon, polygonCentroid, type Pt } from './geometry.ts';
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
  // У Г-образной комнаты целимся выше, ближе к потолку: так камера показывает потолок,
  // а не упирается в стену. У прямоугольной ракурс остаётся прежним.
  const targetY = room.shape === 'l' ? topY - 0.42 : topY - 0.95;
  return {
    pos: [C.x - W / 2, eyeY, C.y - H / 2] as [number, number, number],
    target: [T.x - W / 2, targetY, T.y - H / 2] as [number, number, number],
  };
}
