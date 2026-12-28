import type { CeilingType, Cornice, Fixture, Cornice as CorniceType, FixtureType, Room } from './types';

export interface Pt {
  x: number;
  y: number;
}

export const LIMITS = {
  minSide: 1.5,
  maxSide: 10,
  minCut: 0.6,
};

export const DEFAULT_ROOM: Room = { shape: 'rect', length: 4, width: 3, cutLength: 2, cutWidth: 1.6 };

export function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v));
}

export function round1(v: number) {
  return Math.round(v * 10) / 10;
}

export function normalizeRoom(room: Room): Room {
  // У Г-образной комнаты каждая сторона должна вмещать вырез (минимум 0,6 м) и остаток (минимум 1 м).
  const minSide = room.shape === 'l' ? LIMITS.minCut + 1 : LIMITS.minSide;
  const length = round1(clamp(round1(room.length), minSide, LIMITS.maxSide));
  const width = round1(clamp(round1(room.width), minSide, LIMITS.maxSide));
  const cutLength = round1(clamp(round1(room.cutLength), LIMITS.minCut, Math.max(LIMITS.minCut, length - 1)));
  const cutWidth = round1(clamp(round1(room.cutWidth), LIMITS.minCut, Math.max(LIMITS.minCut, width - 1)));
  return { shape: room.shape, length, width, cutLength, cutWidth };
}

/** Углы комнаты на плане: x вправо, y вниз, в метрах. */
export function getPolygon(room: Room): Pt[] {
  const { length: W, width: H } = room;
  if (room.shape === 'rect') {
    return [
      { x: 0, y: 0 },
      { x: W, y: 0 },
      { x: W, y: H },
      { x: 0, y: H },
    ];
  }
  const cx = Math.min(room.cutLength, W - 1);
  const cy = Math.min(room.cutWidth, H - 1);
  return [
    { x: 0, y: 0 },
    { x: W - cx, y: 0 },
    { x: W - cx, y: H - cy },
    { x: W, y: H - cy },
    { x: W, y: H },
    { x: 0, y: H },
  ];
}

/** Комната, сжатая внутрь на d метров по всем стенам.
 *  Для Г-образной формы отступ уменьшается, если вырез слишком большой:
 *  внутренний контур всегда остаётся внутри комнаты и повторяет её форму. */
export function getInnerPolygon(room: Room, d: number): Pt[] {
  const { length: W, width: H } = room;
  if (room.shape === 'rect') {
    const dd = Math.min(d, Math.min(W, H) * 0.22);
    return [
      { x: dd, y: dd },
      { x: W - dd, y: dd },
      { x: W - dd, y: H - dd },
      { x: dd, y: H - dd },
    ];
  }
  const cx = Math.min(room.cutLength, W - 1);
  const cy = Math.min(room.cutWidth, H - 1);
  // Вырез — правый верхний угол плана. Внутренний контур повторяет Г-форму:
  // слева идёт по левой полке (ширина W - cx), снизу — по нижней (высота cy).
  const armW = W - cx;
  const armH = cy;
  const dd = Math.min(d, W * 0.22, H * 0.22, armW / 2 - 0.06, armH / 2 - 0.06);
  const vx = W - cx - dd;
  // Внутренняя стена выреза (y = H - cy) смещается внутрь комнаты, то есть вниз, на dd.
  const hy = H - cy + dd;
  return [
    { x: dd, y: dd },
    { x: vx, y: dd },
    { x: vx, y: hy },
    { x: W - dd, y: hy },
    { x: W - dd, y: H - dd },
    { x: dd, y: H - dd },
  ];
}

/** Внутренний контур второго уровня. Общий для плана, 3D и картинки заявки. */
export function getTwoLevelPolygon(room: Room): Pt[] {
  return getInnerPolygon(room, Math.min(0.55, Math.min(room.length, room.width) * 0.16));
}

/** Линия света по периметру. Общая для плана, 3D и картинки заявки. */
export function getLightLinePolygon(room: Room): Pt[] {
  return getInnerPolygon(room, Math.min(0.4, Math.min(room.length, room.width) * 0.14));
}

/** Прямоугольник ниши внутри комнаты. */
export function getNicheRect(room: Room) {
  const { length: W, width: H } = room;
  // У Г-образной комнаты ниша живёт в левой полке: её ширина — W - cutLength.
  // Не подставляем сюда минимум 1,4 м: иначе на узкой полке ниша залезает в вырез.
  const safeW = room.shape === 'l' ? W - Math.min(room.cutLength, W - 1) : W;
  const d = Math.min(0.55, safeW * 0.2, H * 0.2);
  const x1 = room.shape === 'l' ? safeW - d : W - d;
  return { x0: d, y0: d, x1, y1: H - d };
}

/** Точка попала в вырезанный угол Г-образной комнаты (потолка там нет). */
export function isInCut(room: Room, pt: Pt): boolean {
  if (room.shape !== 'l') return false;
  const W = room.length;
  const H = room.width;
  const cx = Math.min(room.cutLength, W - 1);
  const cy = Math.min(room.cutWidth, H - 1);
  const eps = 1e-6;
  return pt.x > W - cx + eps && pt.y < H - cy - eps;
}

/** Центр площади многоугольника (для камеры и курсора на плане). */
export function polygonCentroid(poly: Pt[]): Pt | null {
  let a2 = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const cross = a.x * b.y - b.x * a.y;
    a2 += cross;
    cx += (a.x + b.x) * cross;
    cy += (a.y + b.y) * cross;
  }
  if (Math.abs(a2) < 1e-9) return null;
  return { x: cx / (3 * a2), y: cy / (3 * a2) };
}

/** Самая «просторная» точка комнаты: максимум расстояния до стен. */
export function bestInteriorPoint(room: Room): Pt {
  const poly = getPolygon(room);
  const W = room.length;
  const H = room.width;
  const step = Math.max(0.05, Math.min(W, H) / 24);
  let best: Pt = { x: W / 2, y: H / 2 };
  let bestDist = -1;
  for (let x = step / 2; x < W; x += step) {
    for (let y = step / 2; y < H; y += step) {
      const p = { x, y };
      if (!pointInPolygon(p, poly)) continue;
      const d = distToBoundary(p, poly);
      if (d > bestDist) {
        bestDist = d;
        best = p;
      }
    }
  }
  return best;
}

export function pointInPolygon(pt: Pt, poly: Pt[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    const intersects = a.y > pt.y !== b.y > pt.y && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x;
    if (intersects) inside = !inside;
  }
  return inside;
}

export function distToSegment(p: Pt, a: Pt, b: Pt) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy || 1;
  const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / len2, 0, 1);
  const px = a.x + dx * t;
  const py = a.y + dy * t;
  return { dist: Math.hypot(p.x - px, p.y - py), t, px, py, length: Math.sqrt(len2) };
}

export function distToBoundary(pt: Pt, poly: Pt[]) {
  let min = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const d = distToSegment(pt, poly[i], poly[(i + 1) % poly.length]).dist;
    if (d < min) min = d;
  }
  return min;
}

export function polygonBounds(poly: Pt[]) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of poly) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  return { minX, minY, maxX, maxY };
}

export function snap(v: number) {
  return Math.round(v * 20) / 20;
}

export function isInsideUsable(room: Room, pt: Pt, margin: number) {
  const poly = getPolygon(room);
  return pointInPolygon(pt, poly) && distToBoundary(pt, poly) >= margin;
}

/** Минимальный отступ от стены для светильника (м). */
export function fixtureWallMargin(type: FixtureType) {
  return type === 'chandelier' ? 0.45 : 0.3;
}

/** Минимальное расстояние между центрами светильников (м). */
export function fixtureSpacing(a: FixtureType, b: FixtureType) {
  return a === 'chandelier' || b === 'chandelier' ? 0.75 : 0.45;
}

/** Расстояние от точки до замкнутого контура (ломаной). */
export function distToPolyline(pt: Pt, poly: Pt[], closed = true) {
  let min = Infinity;
  const edges = closed ? poly.length : poly.length - 1;
  for (let i = 0; i < edges; i++) {
    const d = distToSegment(pt, poly[i], poly[(i + 1) % poly.length]).dist;
    if (d < min) min = d;
  }
  return min;
}

/** Зазор между светильником и линией второго уровня, световой линии или краем ниши (м). */
export const FIXTURE_GAP = 0.06;

/** Радиус значка светильника на плане (м). */
export const FIXTURE_RADIUS: Record<FixtureType, number> = { spot: 0.12, chandelier: 0.235 };

/** Проверяет, можно ли поставить светильник в точку. Возвращает текст ошибки или null. */
export function checkFixturePlacement(
  room: Room,
  ceiling: CeilingType,
  fixtures: Fixture[],
  type: FixtureType,
  pt: Pt,
  ignoreId?: string,
): string | null {
  const margin = fixtureWallMargin(type);
  if (!isInsideUsable(room, pt, margin)) return 'Слишком близко к стене. Сдвиньте немного внутрь.';

  const clear = FIXTURE_RADIUS[type] + FIXTURE_GAP;
  if (ceiling === 'two-level') {
    if (distToPolyline(pt, getTwoLevelPolygon(room)) < clear) {
      return 'Здесь проходит граница второго уровня. Поставьте светильник на уровень или на бортик подальше от линии.';
    }
  } else if (ceiling === 'light-line') {
    if (distToPolyline(pt, getLightLinePolygon(room)) < clear) {
      return 'Здесь проходит световая линия. Отступите от неё немного.';
    }
  } else if (ceiling === 'niche') {
    const n = getNicheRect(room);
    const rect: Pt[] = [
      { x: n.x0, y: n.y0 },
      { x: n.x1, y: n.y0 },
      { x: n.x1, y: n.y1 },
      { x: n.x0, y: n.y1 },
    ];
    if (distToPolyline(pt, rect) < clear) {
      return 'Здесь край ниши. Отступите от края ниши немного.';
    }
  }

  for (const f of fixtures) {
    if (f.id === ignoreId) continue;
    if (Math.hypot(f.x - pt.x, f.y - pt.y) < fixtureSpacing(type, f.type)) {
      return type === 'chandelier' || f.type === 'chandelier'
        ? 'Люстра стоит слишком близко к другому светильнику.'
        : 'Светильники стоят слишком близко друг к другу.';
    }
  }
  return null;
}

/** Ближайшая стена к точке плана. */
export function nearestWall(room: Room, pt: Pt) {
  const poly = getPolygon(room);
  let best = { wall: 0, dist: Infinity, t: 0, px: 0, py: 0, length: 1 };
  let acc = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const r = distToSegment(pt, a, b);
    if (r.dist < best.dist) best = { wall: i, dist: r.dist, t: acc + r.t * r.length, px: r.px, py: r.py, length: r.length };
    acc += r.length;
  }
  return best;
}

export function makeCornice(room: Room, pt: Pt): { wall: number; start: number; end: number } {
  const w = nearestWall(room, pt);
  const len = Math.min(2, w.length - 0.2);
  const center = clamp(w.t, len / 2, w.length - len / 2);
  return { wall: w.wall, start: center - len / 2, end: center + len / 2 };
}

/** Точки отрезка карниза на плане (с небольшим отступом от стены внутрь). */
export function corniceSegment(room: Room, cornice: Cornice): [Pt, Pt] | null {
  const poly = getPolygon(room);
  const a = poly[cornice.wall];
  const b = poly[(cornice.wall + 1) % poly.length];
  if (!a || !b) return null;
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len < 0.01) return null;
  const ux = (b.x - a.x) / len;
  const uy = (b.y - a.y) / len;
  const start = clamp(cornice.start, 0.05, len - 0.05);
  const end = clamp(cornice.end, start, len - 0.05);
  if (end - start < 0.1) return null;
  // внутренняя нормаль
  const nx = uy;
  const ny = -ux;
  const inset = 0.07;
  const s = { x: a.x + ux * start + nx * inset, y: a.y + uy * start + ny * inset };
  const e = { x: a.x + ux * end + nx * inset, y: a.y + uy * end + ny * inset };
  const mid = { x: (s.x + e.x) / 2, y: (s.y + e.y) / 2 };
  // если нормаль смотрит наружу — отражаем
  if (!pointInPolygon(mid, poly)) {
    return [
      { x: a.x + ux * start - nx * inset, y: a.y + uy * start - ny * inset },
      { x: a.x + ux * end - nx * inset, y: a.y + uy * end - ny * inset },
    ];
  }
  return [s, e];
}

export function sanitizeCornices(room: Room, cornices: CorniceType[]): CorniceType[] {
  const poly = getPolygon(room);
  const result: CorniceType[] = [];
  for (const c of cornices) {
    const a = poly[c.wall];
    const b = poly[(c.wall + 1) % poly.length];
    if (!a || !b) continue;
    if (room.shape === 'rect' && c.wall >= 4) continue;
    const edgeLen = Math.hypot(b.x - a.x, b.y - a.y);
    const len = Math.min(2, edgeLen - 0.2);
    if (len < 0.6) continue;
    const center = clamp((c.start + c.end) / 2, len / 2, edgeLen - len / 2);
    result.push({ ...c, start: center - len / 2, end: center + len / 2 });
  }
  return result;
}

/** Убирает светильники, которые больше не подходят комнате или потолку. */
export function sanitizeFixtures(room: Room, ceiling: CeilingType, fixtures: Fixture[]): Fixture[] {
  const kept: Fixture[] = [];
  for (const f of fixtures) {
    if (!f || (f.type !== 'spot' && f.type !== 'chandelier')) continue;
    if (!Number.isFinite(f.x) || !Number.isFinite(f.y)) continue;
    if (checkFixturePlacement(room, ceiling, kept, f.type, f, f.id) === null) kept.push(f);
  }
  return kept;
}

export function formatMeters(v: number) {
  const rounded = Math.round(v * 100) / 100;
  return String(rounded).replace('.', ',');
}

export function formatDims(room: Room) {
  const base = `${formatMeters(room.length)} × ${formatMeters(room.width)} м`;
  if (room.shape === 'l') {
    return `${base}, Г-образная (вырез ${formatMeters(room.cutLength)} × ${formatMeters(room.cutWidth)} м)`;
  }
  return `${base}, прямоугольная`;
}

export const ROOM_PRESETS: Array<{ label: string; room: Room }> = [
  { label: 'Спальня 3 × 3', room: { shape: 'rect', length: 3, width: 3, cutLength: 2, cutWidth: 1.5 } },
  { label: 'Кухня 2,5 × 3', room: { shape: 'rect', length: 3, width: 2.5, cutLength: 2, cutWidth: 1.5 } },
  { label: 'Комната 4 × 3', room: { shape: 'rect', length: 4, width: 3, cutLength: 2, cutWidth: 1.6 } },
  { label: 'Гостиная 5 × 4', room: { shape: 'rect', length: 5, width: 4, cutLength: 2, cutWidth: 1.6 } },
  { label: 'Кухня-гостиная Г', room: { shape: 'l', length: 5.5, width: 4, cutLength: 2, cutWidth: 2 } },
  { label: 'Г-образная 6 × 5', room: { shape: 'l', length: 6, width: 5, cutLength: 2.5, cutWidth: 2.2 } },
];

export function uid(prefix = 'id') {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}
