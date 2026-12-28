import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bestInteriorPoint,
  distToBoundary,
  getPolygon,
  isInCut,
  pointInPolygon,
  type Pt,
} from '../src/geometry.ts';
import { ceilingCoverage, ceilingVisibleShare, interiorCamera, isCrampedL, roomCamera } from '../src/camera.ts';
import { PLAN_MIN_FONT_PX, estimateTextWidth, minVisibleFontPx, planMetrics } from '../src/planLayout.ts';
import { leadMatchesDraft } from '../src/lead.ts';
import { defaultDraft, parseDraft, saveLead } from '../src/storage.ts';
import { formatPhone, isValidPhone } from '../src/phone.ts';
import type { CeilingType, Draft, FabricType, Lead, Room } from '../src/types.ts';

const L_ROOMS: Array<{ name: string; room: Room }> = [
  { name: 'Г 10×2, вырез 8×0,9', room: { shape: 'l', length: 10, width: 2, cutLength: 8, cutWidth: 0.9 } },
  { name: 'Г 6×5, вырез 5×4', room: { shape: 'l', length: 6, width: 5, cutLength: 5, cutWidth: 4 } },
  { name: 'Г 5×4, вырез 3×0,8', room: { shape: 'l', length: 5, width: 4, cutLength: 3, cutWidth: 0.8 } },
  { name: 'Г 6×5, вырез 2,5×2,2', room: { shape: 'l', length: 6, width: 5, cutLength: 2.5, cutWidth: 2.2 } },
  { name: 'Г 3×5, вырез 1,8×3,5', room: { shape: 'l', length: 3, width: 5, cutLength: 1.8, cutWidth: 3.5 } },
  { name: 'Г 1,6×1,6, вырез 0,6×0,6', room: { shape: 'l', length: 1.6, width: 1.6, cutLength: 0.6, cutWidth: 0.6 } },
];

/* ===== Пункт 3: ракурс камеры для Г-комнат ===== */

function ceilingSamples(room: Room, step = 0.3): Pt[] {
  const poly = getPolygon(room);
  const out: Pt[] = [];
  for (let x = step / 2; x < room.length; x += step) {
    for (let y = step / 2; y < room.width; y += step) {
      const p = { x, y };
      if (pointInPolygon(p, poly)) out.push(p);
    }
  }
  return out;
}

/** Доля потолка, которая видна из камеры: впереди в секторе обзора и без стены на пути. */
function visibleShare(room: Room, cam: Pt, target: Pt, halfAngleDeg = 48): number {
  const poly = getPolygon(room);
  const samples = ceilingSamples(room);
  const dx = target.x - cam.x;
  const dy = target.y - cam.y;
  const dl = Math.hypot(dx, dy) || 1;
  const cosMin = Math.cos((halfAngleDeg * Math.PI) / 180);
  let visible = 0;
  for (const s of samples) {
    const vx = s.x - cam.x;
    const vy = s.y - cam.y;
    const l = Math.hypot(vx, vy);
    if (l < 0.05) continue;
    if ((vx * dx + vy * dy) / (l * dl) < cosMin) continue;
    let clear = true;
    for (let i = 1; i < 30; i++) {
      const t = i / 30;
      if (!pointInPolygon({ x: cam.x + vx * t, y: cam.y + vy * t }, poly)) {
        clear = false;
        break;
      }
    }
    if (clear) visible += 1;
  }
  return samples.length ? visible / samples.length : 0;
}

for (const { name, room } of L_ROOMS) {
  test(`Камера 3D для ${name}: стоит внутри комнаты, цель на потолке, видно большую часть потолка`, () => {
    const W = room.length;
    const H = room.width;
    const poly = getPolygon(room);
    for (const ceiling of ['single', 'two-level', 'light-line'] as CeilingType[]) {
      const cam = interiorCamera(room, ceiling);
      const camPt: Pt = { x: cam.pos[0] + W / 2, y: cam.pos[2] + H / 2 };
      const targetPt: Pt = { x: cam.target[0] + W / 2, y: cam.target[2] + H / 2 };
      assert.equal(pointInPolygon(camPt, poly), true, `${name} / ${ceiling}: камера вне комнаты (${camPt.x.toFixed(2)}, ${camPt.y.toFixed(2)})`);
      assert.ok(distToBoundary(camPt, poly) >= 0.15, `${name} / ${ceiling}: камера слишком близко к стене (${distToBoundary(camPt, poly).toFixed(2)} м)`);
      assert.equal(pointInPolygon(targetPt, poly), true, `${name} / ${ceiling}: цель камеры вне комнаты (${targetPt.x.toFixed(2)}, ${targetPt.y.toFixed(2)})`);
      assert.ok(pointInPolygon({ x: camPt.x, y: camPt.y }, poly), `${name}: камера не в вырезе`);
      const share = visibleShare(room, camPt, targetPt);
      assert.ok(share >= 0.45, `${name} / ${ceiling}: из камеры видно только ${(share * 100).toFixed(0)}% потолка`);
      assert.ok(cam.pos[1] > 0.5 && cam.pos[1] < 1.5, `${name}: камера не на уровне глаз`);
    }
  });
}

/* ===== Пункт 3 (повтор): замер потолка в кадре по пикселям ===== */

const CARD_ASPECT = 984 / 580;
const PHONE_ASPECT = 1;

function camCoverage(room: Room, ceiling: CeilingType, aspect: number) {
  const cam = roomCamera(room, ceiling, aspect);
  return {
    mode: cam.mode,
    coverage: ceilingCoverage(room, ceiling, cam, aspect, 160),
    visible: ceilingVisibleShare(room, ceiling, cam, aspect, 40),
  };
}

test('Тесная Г-комната: кадр сверху под углом, в кадре видна вся форма потолка', () => {
  const cramped = L_ROOMS.filter(({ room }) => isCrampedL(room));
  assert.ok(cramped.length >= 5, 'тесные Г-комнаты должны определяться');
  for (const { name, room } of cramped) {
    for (const ceiling of ['single', 'two-level', 'niche', 'light-line'] as CeilingType[]) {
      const phone = camCoverage(room, ceiling, PHONE_ASPECT);
      const card = camCoverage(room, ceiling, CARD_ASPECT);
      assert.equal(phone.mode, 'dollhouse', `${name} / ${ceiling}: телефон должен снимать сверху под углом`);
      assert.equal(card.mode, 'dollhouse', `${name} / ${ceiling}: картинка заявки должна сниматься сверху под углом`);
      // По пикселям: потолок реально занимает место в кадре (не только камера стоит где надо).
      assert.ok(phone.coverage >= 0.08, `${name} / ${ceiling}: на телефоне потолок только ${(phone.coverage * 100).toFixed(1)}% кадра`);
      assert.ok(card.coverage >= 0.06, `${name} / ${ceiling}: в заявке потолок только ${(card.coverage * 100).toFixed(1)}% кадра`);
      // Вся форма потолка и границы выреза в кадре, ни один угол не обрезан.
      assert.ok(phone.visible >= 0.98, `${name} / ${ceiling}: на телефоне видно только ${(phone.visible * 100).toFixed(0)}% потолка`);
      assert.ok(card.visible >= 0.98, `${name} / ${ceiling}: в заявке видно только ${(card.visible * 100).toFixed(0)}% потолка`);
    }
  }
});

test('Просторная Г-комната 6×5 (вырез 2,5×2,2): остаётся ракурс из комнаты, потолок — большая часть кадра', () => {
  const room: Room = { shape: 'l', length: 6, width: 5, cutLength: 2.5, cutWidth: 2.2 };
  assert.equal(isCrampedL(room), false);
  for (const ceiling of ['single', 'two-level', 'niche', 'light-line'] as CeilingType[]) {
    const phone = camCoverage(room, ceiling, PHONE_ASPECT);
    const card = camCoverage(room, ceiling, CARD_ASPECT);
    assert.equal(phone.mode, 'interior', `${ceiling}: на телефоне должен остаться вид из комнаты`);
    assert.equal(card.mode, 'interior', `${ceiling}: в заявке должен остаться вид из комнаты`);
    assert.ok(phone.coverage >= 0.5, `${ceiling}: на телефоне потолок занимает только ${(phone.coverage * 100).toFixed(1)}% кадра`);
    assert.ok(card.coverage >= 0.5, `${ceiling}: в заявке потолок занимает только ${(card.coverage * 100).toFixed(1)}% кадра`);
  }
});

test('Камера 3D для прямоугольной комнаты не изменилась', () => {
  const room: Room = { shape: 'rect', length: 4, width: 3, cutLength: 2, cutWidth: 1.6 };
  const cam = interiorCamera(room, 'single');
  const m = Math.min(0.55, Math.min(room.length, room.width) * 0.18);
  assert.equal(cam.pos[0], room.length - m - room.length / 2);
  assert.equal(cam.pos[2], room.width - m - room.width / 2);
});

/* ===== Пункт 5: размеры подписей на плане ===== */

test('Подписи размеров на плане не мельче 11px даже на телефоне 320px', () => {
  for (const { name, room } of [...L_ROOMS, { name: 'Прямоугольная 4×3', room: { shape: 'rect' as const, length: 4, width: 3, cutLength: 2, cutWidth: 1.6 } }]) {
    const m = planMetrics(room, true);
    const px = minVisibleFontPx(m);
    assert.ok(px >= PLAN_MIN_FONT_PX, `${name}: подпись ${px.toFixed(1)}px меньше ${PLAN_MIN_FONT_PX}px`);
    if (m.cut.caption) {
      const width = estimateTextWidth(m.cut.caption, m.fontCaption);
      assert.ok(width <= m.vbW - 0.1, `${name}: строка «${m.cut.caption}» не помещается в план`);
      assert.match(m.cut.caption, /вырез \d+(,\d+)? × \d+(,\d+)? м/);
    }
  }
});

test('Подписи выреза: помещаются — на плане, не помещаются — одной строкой под планом', () => {
  const normal = planMetrics({ shape: 'l', length: 6, width: 5, cutLength: 2.5, cutWidth: 2.2 }, true);
  assert.equal(normal.cut.caption, null);
  assert.equal(normal.cut.inner, true);
  assert.equal(normal.cut.rightCut, true);
  assert.equal(normal.cut.rightRest, true);

  const extreme = planMetrics({ shape: 'l', length: 10, width: 2, cutLength: 8, cutWidth: 0.9 }, true);
  assert.equal(extreme.cut.caption, 'вырез 8 × 0,9 м');
  assert.equal(extreme.cut.inner, false);
  assert.equal(extreme.cut.rightCut, false);
  assert.equal(extreme.cut.rightRest, false);

  const deep = planMetrics({ shape: 'l', length: 3, width: 5, cutLength: 1.8, cutWidth: 3.5 }, true);
  assert.equal(deep.cut.caption, null);

  const tiny = planMetrics({ shape: 'l', length: 1.6, width: 1.6, cutLength: 0.6, cutWidth: 0.6 }, true);
  assert.equal(tiny.cut.caption, 'вырез 0,6 × 0,6 м');
});

/* ===== Пункт 9: клик в вырез Г-комнаты ===== */

test('isInCut: вырезанный угол Г-комнаты определяется, остальная комната — нет', () => {
  const l6: Room = { shape: 'l', length: 6, width: 5, cutLength: 2.5, cutWidth: 2.2 };
  assert.equal(isInCut(l6, { x: 5, y: 1 }), true);
  assert.equal(isInCut(l6, { x: 4, y: 2 }), true);
  assert.equal(isInCut(l6, { x: 3, y: 2 }), false);
  assert.equal(isInCut(l6, { x: 2, y: 2 }), false);
  assert.equal(isInCut(l6, { x: 5, y: 4 }), false);

  const l10: Room = { shape: 'l', length: 10, width: 2, cutLength: 8, cutWidth: 0.9 };
  assert.equal(isInCut(l10, { x: 9, y: 0.5 }), true);
  assert.equal(isInCut(l10, { x: 1.5, y: 0.5 }), false);
  assert.equal(isInCut(l10, { x: 9, y: 1.5 }), false);

  const rect: Room = { shape: 'rect', length: 4, width: 3, cutLength: 2, cutWidth: 1.6 };
  assert.equal(isInCut(rect, { x: 3.5, y: 0.2 }), false);
});

/* ===== Пункт 6: стартовая точка курсора для клавиатуры ===== */

test('bestInteriorPoint: стартовый курсор всегда внутри комнаты и не у стены', () => {
  for (const { name, room } of L_ROOMS) {
    const poly = getPolygon(room);
    const p = bestInteriorPoint(room);
    assert.equal(pointInPolygon(p, poly), true, `${name}: курсор вне комнаты`);
    assert.ok(distToBoundary(p, poly) >= 0.25, `${name}: курсор слишком близко к стене`);
  }
});

/* ===== Пункт 2: старая заявка после правок ===== */

function sampleDraft(): Draft {
  return {
    ...defaultDraft(),
    room: { shape: 'l', length: 6, width: 5, cutLength: 2.5, cutWidth: 2.2 },
    ceiling: 'light-line',
    fabric: 'satin',
    fixtures: [{ id: 's1', type: 'spot', x: 1, y: 1.5 }],
    cornices: [],
  };
}

function leadFrom(draft: Draft): Lead {
  return {
    id: 'P-TEST',
    createdAt: 1,
    name: draft.contact.name,
    phone: draft.contact.phone,
    method: draft.contact.method,
    room: { ...draft.room },
    ceiling: draft.ceiling,
    fabric: draft.fabric,
    fixtures: draft.fixtures.map((f) => ({ ...f })),
    cornices: draft.cornices.map((c) => ({ ...c })),
    message: 'текст',
    image: null,
  };
}

test('Заявка считается актуальной только при том же потолке, комнате и свете', () => {
  const draft = sampleDraft();
  const lead = leadFrom(draft);
  assert.equal(leadMatchesDraft(lead, draft), true);

  // Изменили контакты — заявка всё ещё про тот же потолок.
  assert.equal(leadMatchesDraft(lead, { ...draft, contact: { ...draft.contact, name: 'Другое имя' } }), true);

  // Добавили второй светильник — старая заявка устарела.
  const twoSpots: Draft = { ...draft, fixtures: [...draft.fixtures, { id: 's2', type: 'spot', x: 1, y: 2.5 }] };
  assert.equal(leadMatchesDraft(lead, twoSpots), false);

  // Убрали светильник.
  assert.equal(leadMatchesDraft(lead, { ...draft, fixtures: [] }), false);

  // Сменили потолок, полотно, размеры комнаты.
  assert.equal(leadMatchesDraft(lead, { ...draft, ceiling: 'single' }), false);
  assert.equal(leadMatchesDraft(lead, { ...draft, fabric: 'matte' as FabricType }), false);
  assert.equal(leadMatchesDraft(lead, { ...draft, room: { ...draft.room, cutLength: 2.2 } }), false);
  assert.equal(leadMatchesDraft(lead, { ...draft, room: { ...draft.room, width: 4 } }), false);
  assert.equal(leadMatchesDraft(lead, { ...draft, room: { ...draft.room, shape: 'rect' } }), false);

  // Добавили карниз.
  const withCornice: Draft = { ...draft, cornices: [{ id: 'c1', wall: 0, start: 1, end: 2.5 }] };
  assert.equal(leadMatchesDraft(lead, withCornice), false);
});

/* ===== Пункт 4: битый и старый черновик ===== */

test('Битый черновик не ломает приложение: неизвестные значения заменяются дефолтными', () => {
  const broken = JSON.stringify({
    step: 3,
    room: { shape: 'triangle', length: 'abc', width: null, cutLength: 999, cutWidth: -5 },
    ceiling: 'dome',
    fabric: 'velvet',
    fixtures: [
      null,
      'строка',
      { id: 'a', type: 'laser', x: 1, y: 1 },
      { id: 'b', type: 'spot', x: '1', y: 1 },
      { id: 'c', type: 'spot', x: 1, y: 1.5 },
      { id: 'd', type: 'spot', x: 999, y: 999 },
    ],
    cornices: [{ id: 'x', wall: 'abc', start: 0, end: 1 }, { id: 'y', wall: 99, start: NaN, end: 2 }, null],
    contact: { name: 42, phone: null, method: 'sms', consent: 'да' },
    snapshot: 'javascript:alert(1)',
  });
  const d = parseDraft(broken);
  assert.equal(d.ceiling, 'single');
  assert.equal(d.fabric, 'matte');
  assert.equal(d.contact.method, 'whatsapp');
  assert.equal(d.contact.name, '');
  assert.equal(d.contact.phone, '');
  assert.equal(d.contact.consent, true);
  assert.equal(d.snapshot, null);
  assert.equal(d.room.shape, 'rect');
  assert.ok(Number.isFinite(d.room.length) && d.room.length >= 1.5 && d.room.length <= 10);
  assert.ok(Number.isFinite(d.room.width) && d.room.width >= 1.5 && d.room.width <= 10);
  assert.equal(d.fixtures.length, 1);
  assert.equal(d.fixtures[0].id, 'c');
  assert.deepEqual(d.cornices, []);
  assert.equal(d.step, 3);
});

test('Старый или мусорный черновик читается без ошибок', () => {
  for (const raw of [null, '', 'не json', 'null', '[]', '"текст"', '123', '{}']) {
    const d = parseDraft(raw);
    assert.equal(d.step, 0);
    assert.equal(d.ceiling, 'single');
    assert.equal(d.fabric, 'matte');
    assert.equal(d.contact.method, 'whatsapp');
    assert.deepEqual(d.fixtures, []);
    assert.deepEqual(d.cornices, []);
    assert.equal(d.snapshot, null);
  }

  // Старый формат: нет contact, snapshot и cornices.
  const old = JSON.stringify({
    step: 2,
    room: { shape: 'l', length: 6, width: 5, cutLength: 2.5, cutWidth: 2.2 },
    ceiling: 'two-level',
    fabric: 'glossy',
    fixtures: [{ id: 'f1', type: 'chandelier', x: 2.5, y: 3.5 }],
  });
  const d = parseDraft(old);
  assert.equal(d.step, 2);
  assert.equal(d.ceiling, 'two-level');
  assert.equal(d.fabric, 'glossy');
  assert.equal(d.fixtures.length, 1);
  assert.deepEqual(d.contact, { name: '', phone: '', method: 'whatsapp', consent: false });
  assert.equal(d.snapshot, null);

  // Странный шаг приводится к 0..4.
  assert.equal(parseDraft(JSON.stringify({ step: 99 })).step, 4);
  assert.equal(parseDraft(JSON.stringify({ step: -3 })).step, 0);
  assert.equal(parseDraft(JSON.stringify({ step: 2.9 })).step, 2);
});

/* ===== Пункт 10: казахстанский номер ===== */

test('Телефон: казахстанский пример +7 (701) 123-45-67 принимается и форматируется', () => {
  assert.equal(formatPhone('7011234567'), '+7 (701) 123-45-67');
  assert.equal(formatPhone('+7 701 123 45 67'), '+7 (701) 123-45-67');
  assert.equal(formatPhone('87011234567'), '+7 (701) 123-45-67');
  assert.equal(formatPhone('9001234567'), '+7 (900) 123-45-67');
  assert.equal(isValidPhone('+7 (701) 123-45-67'), true);
  assert.equal(isValidPhone('123'), false);
});

/* ===== Пункт 11: честный статус сохранения заявки ===== */

test('saveLead возвращает честный статус: ok, no-image или failed', () => {
  const store = new Map<string, string>();
  const original = (globalThis as { localStorage?: unknown }).localStorage;
  const makeStorage = (mode: 'ok' | 'no-image' | 'failed') => ({
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (mode === 'failed') throw new Error('quota');
      if (mode === 'no-image' && v.length > 300) throw new Error('quota');
      store.set(k, v);
    },
    removeItem: (k: string) => void store.delete(k),
  });

  const lead = leadFrom(sampleDraft());
  try {
    (globalThis as { localStorage?: unknown }).localStorage = makeStorage('ok');
    assert.equal(saveLead({ ...lead, image: 'data:image/jpeg;base64,' + 'a'.repeat(50) }), 'ok');
    assert.equal(JSON.parse(store.get('potolki.lead.v1')!).saved, 'ok');

    store.clear();
    (globalThis as { localStorage?: unknown }).localStorage = makeStorage('no-image');
    assert.equal(saveLead({ ...lead, image: 'data:image/jpeg;base64,' + 'a'.repeat(1000) }), 'no-image');
    const partial = JSON.parse(store.get('potolki.lead.v1')!);
    assert.equal(partial.saved, 'no-image');
    assert.equal(partial.image, null);

    store.clear();
    (globalThis as { localStorage?: unknown }).localStorage = makeStorage('failed');
    assert.equal(saveLead(lead), 'failed');
  } finally {
    (globalThis as { localStorage?: unknown }).localStorage = original;
  }
});
