import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkFixturePlacement,
  corniceSegment,
  distToBoundary,
  getInnerPolygon,
  getLightLinePolygon,
  getNicheRect,
  getPolygon,
  getTwoLevelPolygon,
  makeCornice,
  normalizeRoom,
  pointInPolygon,
  sanitizeCornices,
  sanitizeFixtures,
  type Pt,
} from '../src/geometry.ts';
import type { CeilingType, Fixture, Room } from '../src/types.ts';

const L_ROOMS: Array<{ name: string; room: Room }> = [
  { name: 'Г 6×5, вырез 2,2×2,2 (случай заказчика)', room: { shape: 'l', length: 6, width: 5, cutLength: 2.2, cutWidth: 2.2 } },
  { name: 'Г 6×5, вырез 2,5×2,2 (пресет)', room: { shape: 'l', length: 6, width: 5, cutLength: 2.5, cutWidth: 2.2 } },
  { name: 'Г 5,5×4, вырез 2×2 (пресет)', room: { shape: 'l', length: 5.5, width: 4, cutLength: 2, cutWidth: 2 } },
  { name: 'Г 5×4, широкий вырез 3×0,8', room: { shape: 'l', length: 5, width: 4, cutLength: 3, cutWidth: 0.8 } },
  { name: 'Г 3×5, узкий глубокий вырез 1,8×3,5', room: { shape: 'l', length: 3, width: 5, cutLength: 1.8, cutWidth: 3.5 } },
  { name: 'Г 10×2, длинная, вырез 8×0,9', room: { shape: 'l', length: 10, width: 2, cutLength: 8, cutWidth: 0.9 } },
  { name: 'Г 1,6×1,6, минимальная, вырез 0,6×0,6', room: { shape: 'l', length: 1.6, width: 1.6, cutLength: 0.6, cutWidth: 0.6 } },
  { name: 'Г 6×5, почти уголок, вырез 5×4', room: { shape: 'l', length: 6, width: 5, cutLength: 5, cutWidth: 4 } },
  { name: 'Г 4×3, глубокий вырез 2,9×2,1', room: { shape: 'l', length: 4, width: 3, cutLength: 2.9, cutWidth: 2.1 } },
  { name: 'Г 5×5, вырез у вертикальной стены 0,6×3,5', room: { shape: 'l', length: 5, width: 5, cutLength: 0.6, cutWidth: 3.5 } },
  { name: 'Г 5×5, вырез у горизонтальной стены 3,5×0,6', room: { shape: 'l', length: 5, width: 5, cutLength: 3.5, cutWidth: 0.6 } },
];

const RECT_ROOMS: Array<{ name: string; room: Room }> = [
  { name: 'Прямоугольная 4×3', room: { shape: 'rect', length: 4, width: 3, cutLength: 2, cutWidth: 1.6 } },
  { name: 'Прямоугольная 1,6×10', room: { shape: 'rect', length: 1.6, width: 10, cutLength: 2, cutWidth: 1.6 } },
  { name: 'Прямоугольная 1,5×1,5', room: { shape: 'rect', length: 1.5, width: 1.5, cutLength: 2, cutWidth: 1.6 } },
];

const CEILINGS: CeilingType[] = ['single', 'two-level', 'light-line', 'niche'];

/** Точки контура ниши (прямоугольник). */
function nichePoly(room: Room): Pt[] {
  const n = getNicheRect(room);
  return [
    { x: n.x0, y: n.y0 },
    { x: n.x1, y: n.y0 },
    { x: n.x1, y: n.y1 },
    { x: n.x0, y: n.y1 },
  ];
}

/** Контур потолка для каждого типа: по нему строятся план, 3D и подсветка. */
function ceilingContour(room: Room, ceiling: CeilingType): Pt[] {
  if (ceiling === 'two-level') return getTwoLevelPolygon(room);
  if (ceiling === 'light-line') return getLightLinePolygon(room);
  if (ceiling === 'niche') return nichePoly(room);
  return getPolygon(room);
}

/** Все точки контура через равные шаги по рёбрам. */
function sampleContour(poly: Pt[], perEdge = 12): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    for (let k = 0; k <= perEdge; k++) {
      const t = k / perEdge;
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  return out;
}

/** Точка лежит в вырезанном углу Г-образной комнаты (вне комнаты). */
function inCut(room: Room, p: Pt): boolean {
  if (room.shape !== 'l') return false;
  const cx = Math.min(room.cutLength, room.length - 1);
  const cy = Math.min(room.cutWidth, room.width - 1);
  const eps = 1e-6;
  return p.x > room.length - cx + eps && p.y < room.width - cy - eps;
}

function area(poly: Pt[]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s) / 2;
}

function segIntersect(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const cross = (o: Pt, p: Pt, q: Pt) => (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x);
  const d1 = cross(a, b, c);
  const d2 = cross(a, b, d);
  const d3 = cross(c, d, a);
  const d4 = cross(c, d, b);
  return ((d1 > 1e-9 && d2 < -1e-9) || (d1 < -1e-9 && d2 > 1e-9)) && ((d3 > 1e-9 && d4 < -1e-9) || (d3 < -1e-9 && d4 > 1e-9));
}

/** Контур без самопересечений. */
function assertSimple(poly: Pt[], label: string) {
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const hit = segIntersect(poly[i], poly[(i + 1) % n], poly[j], poly[(j + 1) % n]);
      assert.equal(hit, false, `${label}: контур пересекает сам себя (рёбра ${i} и ${j})`);
    }
  }
}

for (const { name, room: raw } of L_ROOMS) {
  const room = normalizeRoom(raw);
  const poly = getPolygon(room);

  test(`Г-комната ${name}: контур каждого типа потолка внутри комнаты и не заходит в вырез`, () => {
    for (const ceiling of CEILINGS) {
      const contour = ceilingContour(room, ceiling);
      const label = `${name} / ${ceiling}`;
      assert.ok(contour.length >= 4, `${label}: контур слишком короткий`);
      assert.ok(area(contour) > 0.01, `${label}: нулевая площадь контура`);
      assertSimple(contour, label);

      // У одноуровневого потолка контур совпадает со стенами комнаты — его проверяет сама getPolygon.
      if (ceiling !== 'single') {
        const margin = ceiling === 'niche' ? 0.15 : 0.2;
        for (const p of sampleContour(contour)) {
          assert.equal(pointInPolygon(p, poly), true, `${label}: точка (${p.x.toFixed(2)}, ${p.y.toFixed(2)}) вышла за стены комнаты`);
          assert.equal(inCut(room, p), false, `${label}: точка (${p.x.toFixed(2)}, ${p.y.toFixed(2)}) попала в вырез`);
          assert.ok(distToBoundary(p, poly) >= margin, `${label}: точка (${p.x.toFixed(2)}, ${p.y.toFixed(2)}) слишком близко к стене (${distToBoundary(p, poly).toFixed(2)} м)`);
        }
      }
    }
  });

  test(`Г-комната ${name}: световая линия и второй уровень идут ровно вдоль стен на своём отступе`, () => {
    const W = room.length;
    const H = room.width;
    const cx = Math.min(room.cutLength, W - 1);
    const cy = Math.min(room.cutWidth, H - 1);
    const cases: Array<{ ceiling: CeilingType; d: number; contour: Pt[] }> = [
      { ceiling: 'two-level', d: Math.min(0.55, Math.min(W, H) * 0.16), contour: getTwoLevelPolygon(room) },
      { ceiling: 'light-line', d: Math.min(0.4, Math.min(W, H) * 0.14), contour: getLightLinePolygon(room) },
    ];
    for (const c of cases) {
      const dd = Math.min(c.d, W * 0.22, H * 0.22, (W - cx) / 2 - 0.06, cy / 2 - 0.06);
      assert.ok(dd > 0.1, `${name} / ${c.ceiling}: отступ контура слишком мал (${dd.toFixed(2)} м)`);
      // Эталонный внутренний контур Г-образной комнаты: вырез в правом верхнем углу.
      const expected: Pt[] = [
        { x: dd, y: dd },
        { x: W - cx - dd, y: dd },
        { x: W - cx - dd, y: H - cy + dd },
        { x: W - dd, y: H - cy + dd },
        { x: W - dd, y: H - dd },
        { x: dd, y: H - dd },
      ];
      assert.equal(c.contour.length, expected.length, `${name} / ${c.ceiling}: у контура должно быть 6 углов, как у комнаты`);
      for (let i = 0; i < expected.length; i++) {
        assert.ok(Math.abs(c.contour[i].x - expected[i].x) < 0.02 && Math.abs(c.contour[i].y - expected[i].y) < 0.02,
          `${name} / ${c.ceiling}: угол ${i} контура (${c.contour[i].x.toFixed(2)}, ${c.contour[i].y.toFixed(2)}) не совпадает с ожидаемым (${expected[i].x.toFixed(2)}, ${expected[i].y.toFixed(2)})`);
      }
      // У внутреннего угла Г-образной комнаты расстояние до стены чуть больше dd (до угла по диагонали), но не меньше dd.
      for (const p of sampleContour(c.contour)) {
        const dist = distToBoundary(p, poly);
        assert.ok(dist >= dd - 0.02 && dist <= dd * 1.42 + 0.02, `${name} / ${c.ceiling}: точка (${p.x.toFixed(2)}, ${p.y.toFixed(2)}) на расстоянии ${dist.toFixed(2)} м от стены вместо ${dd.toFixed(2)} м`);
      }
      // Отдельно: ни одна точка контура не заходит на территорию выреза.
      const innerWallX = W - cx;
      const innerWallY = H - cy;
      for (const p of sampleContour(c.contour)) {
        if (p.x > innerWallX + 1e-6) {
          assert.ok(p.y > innerWallY + 0.05, `${name} / ${c.ceiling}: контур зашёл в вырез в точке (${p.x.toFixed(2)}, ${p.y.toFixed(2)})`);
        }
      }
    }
  });
}

test('Случай заказчика: Г 6×5, вырез 2,2 м — световая линия не выходит в вырез', () => {
  const room: Room = { shape: 'l', length: 6, width: 5, cutLength: 2.2, cutWidth: 2.2 };
  const poly = getPolygon(room);
  const line = getLightLinePolygon(room);
  for (const p of sampleContour(line)) {
    assert.equal(inCut(room, p), false, `световая линия в вырезе: (${p.x.toFixed(2)}, ${p.y.toFixed(2)})`);
    assert.equal(pointInPolygon(p, poly), true, `световая линия за стеной: (${p.x.toFixed(2)}, ${p.y.toFixed(2)})`);
  }
  // Все углы световой линии должны быть внутри комнаты.
  for (const p of line) {
    assert.equal(pointInPolygon(p, poly), true, `угол световой линии вне комнаты: (${p.x.toFixed(2)}, ${p.y.toFixed(2)})`);
  }
});

for (const { name, room: raw } of [...L_ROOMS, ...RECT_ROOMS]) {
  const room = normalizeRoom(raw);
  test(`Светильники ${name}: ни один допустимый светильник не встаёт в вырез и за стену`, () => {
    const poly = getPolygon(room);
    for (const ceiling of CEILINGS) {
      for (let x = 0.2; x < room.length; x += 0.3) {
        for (let y = 0.2; y < room.width; y += 0.3) {
          const pt = { x, y };
          for (const type of ['spot', 'chandelier'] as const) {
            const err = checkFixturePlacement(room, ceiling, [], type, pt);
            if (err === null) {
              assert.equal(pointInPolygon(pt, poly), true, `${name} / ${ceiling} / ${type}: светильник разрешён вне комнаты в (${x.toFixed(2)}, ${y.toFixed(2)})`);
              assert.equal(inCut(room, pt), false, `${name} / ${ceiling} / ${type}: светильник разрешён в вырезе в (${x.toFixed(2)}, ${y.toFixed(2)})`);
            }
          }
        }
      }
    }
  });
}

test('Светильники Г 6×5: в вырезе поставить нельзя, а в комнате можно; лишние убираются', () => {
  const room: Room = { shape: 'l', length: 6, width: 5, cutLength: 2.2, cutWidth: 2.2 };
  for (const ceiling of CEILINGS) {
    assert.notEqual(checkFixturePlacement(room, ceiling, [], 'spot', { x: 5, y: 1 }), null, `вырез / ${ceiling}: спот в вырезе должен быть запрещён`);
    assert.notEqual(checkFixturePlacement(room, ceiling, [], 'chandelier', { x: 5, y: 1 }), null, `вырез / ${ceiling}: люстра в вырезе должна быть запрещена`);
    assert.equal(checkFixturePlacement(room, ceiling, [], 'spot', { x: 1, y: 1.5 }), null, `комната / ${ceiling}: спот в комнате должен ставиться`);
  }
  const fixtures: Fixture[] = [
    { id: 'ok1', type: 'spot', x: 1, y: 1.5 },
    { id: 'bad', type: 'spot', x: 5, y: 1 },
    { id: 'ok2', type: 'chandelier', x: 2.4, y: 3.5 },
  ];
  const kept = sanitizeFixtures(room, 'light-line', fixtures);
  assert.deepEqual(kept.map((f) => f.id), ['ok1', 'ok2']);
});

test('Карнизы Г 6×5: отрезки на всех стенах, включая внутренние, лежат внутри комнаты', () => {
  const room: Room = { shape: 'l', length: 6, width: 5, cutLength: 2.2, cutWidth: 2.2 };
  const poly = getPolygon(room);
  const all: Array<{ wall: number; start: number; end: number }> = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    all.push(makeCornice(room, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }));
  }
  const clean = sanitizeCornices(room, all.map((c, i) => ({ ...c, id: `c${i}` })));
  assert.ok(clean.length >= 5, 'карнизы должны ставиться на стены Г-комнаты');
  for (const c of clean) {
    const seg = corniceSegment(room, c);
    assert.ok(seg, `карниз ${c.id} не построился`);
    for (const p of seg!) {
      assert.equal(pointInPolygon(p, poly), true, `карниз ${c.id} вышел за стену: (${p.x.toFixed(2)}, ${p.y.toFixed(2)})`);
      assert.equal(inCut(room, p), false, `карниз ${c.id} попал в вырез`);
    }
  }
});

test('Прямоугольные комнаты: контуры не сломались', () => {
  for (const { name, room: raw } of RECT_ROOMS) {
    const room = normalizeRoom(raw);
    const poly = getPolygon(room);
    for (const ceiling of CEILINGS) {
      const contour = ceilingContour(room, ceiling);
      assert.ok(area(contour) > 0.01, `${name} / ${ceiling}: нулевая площадь`);
      if (ceiling !== 'single') {
        for (const p of sampleContour(contour)) {
          assert.equal(pointInPolygon(p, poly), true, `${name} / ${ceiling}: контур вышел за стены`);
          assert.ok(distToBoundary(p, poly) >= 0.1, `${name} / ${ceiling}: контур слишком близко к стене`);
        }
      }
    }
    // getInnerPolygon с большим отступом не выходит за стены.
    for (const p of getInnerPolygon(room, 2)) {
      assert.equal(pointInPolygon(p, poly), true, `${name}: внутренний контур с большим отступом вне комнаты`);
    }
  }
});
