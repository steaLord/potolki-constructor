import { CONFIG } from './config';
import { CEILING_LABELS, CONTACT_LABELS, FABRIC_LABELS } from './labels';
import {
  corniceSegment,
  formatDims,
  formatMeters,
  getLightLinePolygon,
  getNicheRect,
  getTwoLevelPolygon,
  getPolygon,
  type Pt,
} from './geometry';
import type { CeilingType, ContactMethod, Cornice, FabricType, Fixture, Room } from './types';

export interface LeadData {
  name: string;
  phone: string;
  method: ContactMethod;
  room: Room;
  ceiling: CeilingType;
  fabric: FabricType;
  fixtures: Fixture[];
  cornices: Cornice[];
}

export function buildMessage(data: LeadData) {
  const spots = data.fixtures.filter((f) => f.type === 'spot').length;
  const chandeliers = data.fixtures.filter((f) => f.type === 'chandelier').length;
  return [
    'Заявка на натяжной потолок',
    `Имя: ${data.name}`,
    `Телефон: ${data.phone}`,
    `Удобная связь: ${CONTACT_LABELS[data.method]}`,
    '',
    `Комната: ${formatDims(data.room)}`,
    `Потолок: ${CEILING_LABELS[data.ceiling].title.toLowerCase()}`,
    `Полотно: ${FABRIC_LABELS[data.fabric].title.toLowerCase()}`,
    `Точечных светильников: ${spots}`,
    `Люстр: ${chandeliers}`,
    `Карнизов для штор: ${data.cornices.length}`,
    '',
    'Стоимость назовёт консультант.',
  ].join('\n');
}

const FONT = '"Manrope Variable", "Manrope", system-ui, "Segoe UI", sans-serif';
const FABRIC_FILL: Record<FabricType, string> = {
  matte: '#F8F5EF',
  glossy: '#EDF4F6',
  satin: '#F8F2E7',
};

function font(ctx: CanvasRenderingContext2D, weight: number, size: number) {
  ctx.font = `${weight} ${size}px ${FONT}`;
}

/** Рисует строку в одну линию: уменьшает шрифт, а если не хватает места — ставит многоточие. */
function drawFitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  weight: number,
  size: number,
  minSize: number,
) {
  let s = size;
  font(ctx, weight, s);
  while (s > minSize && ctx.measureText(text).width > maxWidth) {
    s -= 1;
    font(ctx, weight, s);
  }
  let out = text;
  if (ctx.measureText(out).width > maxWidth) {
    while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) out = out.slice(0, -1);
    out = `${out.trimEnd()}…`;
  }
  ctx.fillText(out, x, y);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
}

function drawPlanCard(
  ctx: CanvasRenderingContext2D,
  data: LeadData,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const { room, ceiling, fabric, fixtures, cornices } = data;
  const W = room.length;
  const H = room.width;
  const poly = getPolygon(room);

  const isL = room.shape === 'l';
  // Справа от плана оставляем место для подписи ширины выреза.
  const padLeft = 0.7;
  const padRight = isL ? 1.9 : 0.3;
  const padTop = isL ? 0.34 : 0.05;
  const padBottom = 0.9;
  const scale = Math.min((w - 8) / (W + padLeft + padRight), (h - 8) / (H + padTop + padBottom));
  const ox = x + (w - (W + padLeft + padRight) * scale) / 2 + padLeft * scale;
  const oy = y + (h - (H + padTop + padBottom) * scale) / 2 + padTop * scale;
  const P = (p: Pt) => ({ x: ox + p.x * scale, y: oy + p.y * scale });

  const pathPoly = (pts: Pt[]) => {
    ctx.beginPath();
    pts.forEach((p, i) => {
      const q = P(p);
      if (i === 0) ctx.moveTo(q.x, q.y);
      else ctx.lineTo(q.x, q.y);
    });
    ctx.closePath();
  };

  // полотно
  pathPoly(poly);
  ctx.fillStyle = FABRIC_FILL[fabric];
  ctx.fill();
  ctx.save();
  ctx.clip();

  if (ceiling === 'two-level') {
    const inner = getTwoLevelPolygon(room);
    pathPoly(inner);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fill();
    pathPoly(inner);
    ctx.strokeStyle = '#E9A53A';
    ctx.lineWidth = Math.max(1.5, 0.05 * scale);
    ctx.stroke();
    pathPoly(inner);
    ctx.strokeStyle = 'rgba(240,176,74,0.25)';
    ctx.lineWidth = Math.max(4, 0.2 * scale);
    ctx.stroke();
  }
  if (ceiling === 'niche') {
    const n = getNicheRect(room);
    const a = P({ x: n.x0, y: n.y0 });
    const b = P({ x: n.x1, y: n.y1 });
    roundRect(ctx, a.x, a.y, b.x - a.x, b.y - a.y, 6);
    ctx.fillStyle = '#FFF6E6';
    ctx.fill();
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = '#E39B2E';
    ctx.lineWidth = Math.max(1.5, 0.04 * scale);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (ceiling === 'light-line') {
    const inner = getLightLinePolygon(room);
    pathPoly(inner);
    ctx.strokeStyle = 'rgba(244,184,83,0.3)';
    ctx.lineWidth = Math.max(5, 0.18 * scale);
    ctx.stroke();
    pathPoly(inner);
    ctx.strokeStyle = '#E9A53A';
    ctx.lineWidth = Math.max(2, 0.06 * scale);
    ctx.stroke();
  }

  for (const c of cornices) {
    const seg = corniceSegment(room, c);
    if (!seg) continue;
    const a = P(seg[0]);
    const b = P(seg[1]);
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(5, 0.16 * scale);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.strokeStyle = '#0E7C6B';
    ctx.lineWidth = Math.max(3, 0.09 * scale);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.restore();

  // стены
  pathPoly(poly);
  ctx.strokeStyle = '#2B3540';
  ctx.lineWidth = Math.max(2, 0.08 * scale);
  ctx.lineJoin = 'round';
  ctx.stroke();

  // светильники
  for (const f of fixtures) {
    const q = P(f);
    if (f.type === 'spot') {
      ctx.beginPath();
      ctx.arc(q.x, q.y, Math.max(5, 0.12 * scale), 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = '#2B3540';
      ctx.lineWidth = Math.max(1.5, 0.032 * scale);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(q.x, q.y, Math.max(2.5, 0.055 * scale), 0, Math.PI * 2);
      ctx.fillStyle = '#F4AE3C';
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(q.x, q.y, Math.max(9, 0.235 * scale), 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = '#2B3540';
      ctx.lineWidth = Math.max(1.8, 0.036 * scale);
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const ang = (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.arc(q.x + Math.cos(ang) * 0.145 * scale, q.y + Math.sin(ang) * 0.145 * scale, Math.max(2.5, 0.048 * scale), 0, Math.PI * 2);
        ctx.fillStyle = '#F4AE3C';
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(q.x, q.y, Math.max(2.5, 0.058 * scale), 0, Math.PI * 2);
      ctx.fillStyle = '#2B3540';
      ctx.fill();
    }
  }

  // размеры
  const a0 = P({ x: 0, y: H + 0.34 });
  const a1 = P({ x: W, y: H + 0.34 });
  ctx.strokeStyle = '#B8C0C9';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(a0.x, a0.y);
  ctx.lineTo(a1.x, a1.y);
  ctx.moveTo(P({ x: 0, y: H + 0.05 }).x, P({ x: 0, y: H + 0.44 }).y);
  ctx.lineTo(a0.x, P({ x: 0, y: H + 0.05 }).y);
  ctx.moveTo(a1.x, P({ x: W, y: H + 0.44 }).y);
  ctx.lineTo(a1.x, P({ x: W, y: H + 0.05 }).y);
  ctx.stroke();
  ctx.fillStyle = '#2B3540';
  font(ctx, 700, 21);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const bottomLabel = P({ x: W / 2, y: H + 0.64 });
  ctx.fillText(`${formatMeters(W)} м`, bottomLabel.x, bottomLabel.y);

  const l0 = P({ x: -0.34, y: 0 });
  const l1 = P({ x: -0.34, y: H });
  ctx.strokeStyle = '#B8C0C9';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(l0.x, l0.y);
  ctx.lineTo(l1.x, l1.y);
  ctx.moveTo(P({ x: -0.05, y: 0 }).x, l0.y);
  ctx.lineTo(P({ x: -0.44, y: 0 }).x, l0.y);
  ctx.moveTo(P({ x: -0.05, y: H }).x, l1.y);
  ctx.lineTo(P({ x: -0.44, y: H }).x, l1.y);
  ctx.stroke();
  const leftLabel = P({ x: -0.56, y: H / 2 });
  ctx.save();
  ctx.translate(leftLabel.x, leftLabel.y);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText(`${formatMeters(H)} м`, 0, 0);
  ctx.restore();

  // Подписи выреза Г-образной комнаты: длина над внутренней стеной и ширина справа.
  if (isL) {
    const cutL = Math.min(room.cutLength, W - 1);
    const cutW = Math.min(room.cutWidth, H - 1);
    const lineY = H - cutW - 0.26;
    const cx0 = P({ x: W - cutL, y: lineY });
    const cx1 = P({ x: W, y: lineY });
    ctx.strokeStyle = '#B8C0C9';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx0.x, cx0.y);
    ctx.lineTo(cx1.x, cx1.y);
    ctx.moveTo(cx0.x, cx0.y + 0.1 * scale);
    ctx.lineTo(cx0.x, cx0.y - 0.1 * scale);
    ctx.moveTo(cx1.x, cx1.y + 0.1 * scale);
    ctx.lineTo(cx1.x, cx1.y - 0.1 * scale);
    ctx.stroke();
    ctx.fillStyle = '#2B3540';
    font(ctx, 700, 18);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${formatMeters(cutL)} м`, (cx0.x + cx1.x) / 2, cx0.y - 0.3 * scale);

    const cw = P({ x: W + 0.14, y: H - cutW / 2 });
    ctx.textAlign = 'left';
    ctx.fillText(`${formatMeters(cutW)} м`, cw.x, cw.y);
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

export async function buildLeadImage(data: LeadData, snapshot: string | null, createdAt: number): Promise<string | null> {
  try {
    if (typeof document !== 'undefined' && 'fonts' in document) {
      await document.fonts.ready;
    }
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1440;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const W = canvas.width;
    const H = canvas.height;
    const INK = '#1B2430';
    const MUTED = '#6B7280';
    const ACCENT = '#0E7C6B';

    ctx.fillStyle = '#F6F4EF';
    ctx.fillRect(0, 0, W, H);

    // Шапка
    roundRect(ctx, 56, 46, 68, 68, 18);
    ctx.fillStyle = ACCENT;
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(72, 76);
    ctx.lineTo(90, 65);
    ctx.lineTo(108, 76);
    ctx.moveTo(77, 86);
    ctx.lineTo(103, 86);
    ctx.stroke();
    ctx.strokeStyle = '#FFD79A';
    ctx.beginPath();
    ctx.moveTo(72, 94);
    ctx.lineTo(90, 105);
    ctx.lineTo(108, 94);
    ctx.stroke();

    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillStyle = INK;
    font(ctx, 800, 42);
    ctx.fillText(CONFIG.companyName, 144, 82);
    font(ctx, 600, 23);
    ctx.fillStyle = MUTED;
    ctx.fillText(CONFIG.tagline, 144, 112);

    const date = new Date(createdAt);
    const dateStr = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' }).format(date);
    ctx.textAlign = 'right';
    font(ctx, 600, 24);
    ctx.fillStyle = MUTED;
    ctx.fillText(`Заявка от ${dateStr}`, W - 56, 96);

    // Заголовок
    ctx.textAlign = 'left';
    ctx.fillStyle = INK;
    font(ctx, 800, 58);
    ctx.fillText('Натяжной потолок', 56, 204);
    font(ctx, 600, 28);
    ctx.fillStyle = MUTED;
    ctx.fillText('Предварительный вид и параметры заявки', 56, 250);

    // 3D-вид
    const ix = 48;
    const iy = 272;
    const iw = W - 96;
    const ih = 580;
    ctx.save();
    roundRect(ctx, ix, iy, iw, ih, 36);
    ctx.clip();
    ctx.fillStyle = '#E7EDF0';
    ctx.fillRect(ix, iy, iw, ih);
    if (snapshot) {
      await new Promise<void>((resolve) => {
        const img = new Image();
        img.onload = () => {
          const ir = img.width / img.height;
          const tr = iw / ih;
          let dw = iw;
          let dh = ih;
          if (ir > tr) {
            dh = ih;
            dw = ih * ir;
          } else {
            dw = iw;
            dh = iw / ir;
          }
          ctx.drawImage(img, ix + (iw - dw) / 2, iy + (ih - dh) / 2 - 12, dw, dh);
          resolve();
        };
        img.onerror = () => resolve();
        img.src = snapshot;
      });
    } else {
      ctx.fillStyle = MUTED;
      font(ctx, 600, 28);
      ctx.textAlign = 'center';
      ctx.fillText('3D-вид не сохранился на этом устройстве', ix + iw / 2, iy + ih / 2);
      ctx.textAlign = 'left';
    }
    ctx.restore();
    roundRect(ctx, ix, iy, iw, ih, 36);
    ctx.strokeStyle = 'rgba(27,36,48,0.10)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Плашка на 3D-виде
    roundRect(ctx, ix + 24, iy + 24, 172, 50, 25);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fill();
    ctx.fillStyle = INK;
    font(ctx, 700, 24);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('3D-вид', ix + 24 + 86, iy + 24 + 26);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    // План
    const px = 48;
    const py = 878;
    const pw = 408;
    const ph = 368;
    roundRect(ctx, px, py, pw, ph, 30);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = 'rgba(27,36,48,0.08)';
    ctx.lineWidth = 2;
    ctx.stroke();
    drawPlanCard(ctx, data, px + 8, py + 8, pw - 16, ph - 16);

    // Параметры
    const sx = 500;
    let sy = 910;
    const label = (text: string) => {
      font(ctx, 700, 21);
      ctx.fillStyle = MUTED;
      ctx.fillText(text, sx, sy);
      sy += 42;
    };
    const value = (text: string, color = INK, size = 31) => {
      font(ctx, 700, size);
      ctx.fillStyle = color;
      ctx.fillText(text, sx, sy);
      sy += 44;
    };

    label('КОМНАТА');
    const dims = `${formatMeters(data.room.length)} × ${formatMeters(data.room.width)} м, ${
      data.room.shape === 'l' ? 'Г-образная' : 'прямоугольная'
    }`;
    value(dims);
    if (data.room.shape === 'l') {
      sy -= 6;
      value(`вырез ${formatMeters(data.room.cutLength)} × ${formatMeters(data.room.cutWidth)} м`, MUTED, 26);
    }

    sy += 10;
    label('ПОТОЛОК И ПОЛОТНО');
    value(`${CEILING_LABELS[data.ceiling].title} · ${FABRIC_LABELS[data.fabric].title.toLowerCase()}`, INK, 29);

    sy += 10;
    label('СВЕТ');
    const spots = data.fixtures.filter((f) => f.type === 'spot').length;
    const chand = data.fixtures.filter((f) => f.type === 'chandelier').length;
    const lightParts = [`Точечных: ${spots}`];
    if (chand > 0) lightParts.push(`Люстр: ${chand}`);
    if (data.cornices.length > 0) lightParts.push(`Карнизов: ${data.cornices.length}`);
    const lightsTotal = spots + chand + data.cornices.length;
    value(lightParts.join(' · '), INK, lightsTotal === 0 ? 27 : 29);
    if (lightsTotal === 0) {
      font(ctx, 600, 24);
      ctx.fillStyle = MUTED;
      ctx.fillText('Свет пока не расставлен', sx, sy - 10);
    }

    // Контакты
    const cy = 1302;
    ctx.strokeStyle = 'rgba(27,36,48,0.10)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx, cy - 74);
    ctx.lineTo(W - 56, cy - 74);
    ctx.stroke();

    font(ctx, 700, 21);
    ctx.fillStyle = MUTED;
    ctx.fillText('КЛИЕНТ', sx, cy - 34);
    ctx.fillStyle = INK;
    drawFitText(ctx, data.name || '—', sx, cy + 14, W - 56 - sx, 800, 40, 24);
    ctx.fillStyle = ACCENT;
    drawFitText(ctx, `${data.phone} · ${CONTACT_LABELS[data.method]}`, sx, cy + 62, W - 56 - sx, 700, 33, 20);

    // Подвал
    ctx.fillStyle = MUTED;
    font(ctx, 600, 23);
    ctx.fillText('Стоимость назовёт консультант. Цены на сайте нет.', 56, 1412);
    ctx.textAlign = 'right';
    font(ctx, 700, 23);
    ctx.fillStyle = ACCENT;
    ctx.fillText('Конструктор потолка', W - 56, 1412);
    ctx.textAlign = 'left';

    return canvas.toDataURL('image/jpeg', 0.86);
  } catch {
    return null;
  }
}

export function dataUrlToFile(dataUrl: string, filename: string): File | null {
  try {
    const [head, body] = dataUrl.split(',');
    const mime = /data:([^;]+)/.exec(head)?.[1] ?? 'image/jpeg';
    const bin = atob(body);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new File([bytes], filename, { type: mime });
  } catch {
    return null;
  }
}

export function whatsappLink(message: string) {
  const num = CONFIG.whatsappNumber.replace(/\D/g, '');
  const base = num ? `https://wa.me/${num}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(message)}`;
}

export function telegramLink(message: string) {
  const user = CONFIG.telegramUsername.replace(/^@/, '');
  if (user) {
    return `https://t.me/share/url?url=${encodeURIComponent(`https://t.me/${user}`)}&text=${encodeURIComponent(message)}`;
  }
  const url = typeof window !== 'undefined' ? window.location.origin : 'https://potolki-constructor.pages.dev';
  return `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(message)}`;
}
