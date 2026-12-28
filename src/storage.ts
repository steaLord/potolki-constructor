import type { CeilingType, Contact, ContactMethod, Cornice, Draft, FabricType, Fixture, Lead, Room } from './types';
import { DEFAULT_ROOM, normalizeRoom, sanitizeCornices, sanitizeFixtures } from './geometry.ts';

export const DRAFT_KEY = 'potolki.draft.v1';
export const LEAD_KEY = 'potolki.lead.v1';

export const CEILING_VALUES: CeilingType[] = ['single', 'two-level', 'niche', 'light-line'];
export const FABRIC_VALUES: FabricType[] = ['matte', 'glossy', 'satin'];
export const METHOD_VALUES: ContactMethod[] = ['whatsapp', 'telegram', 'call'];

export function defaultDraft(): Draft {
  return {
    step: 0,
    room: { ...DEFAULT_ROOM },
    ceiling: 'single',
    fabric: 'matte',
    fixtures: [],
    cornices: [],
    contact: { name: '', phone: '', method: 'whatsapp', consent: false },
    snapshot: null,
  };
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function num(v: unknown, fallback: number) {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function str(v: unknown) {
  return typeof v === 'string' ? v : '';
}

function sanitizeRoomInput(raw: unknown): Room {
  const r = isRecord(raw) ? raw : {};
  return {
    shape: r.shape === 'l' ? 'l' : 'rect',
    length: num(r.length, DEFAULT_ROOM.length),
    width: num(r.width, DEFAULT_ROOM.width),
    cutLength: num(r.cutLength, DEFAULT_ROOM.cutLength),
    cutWidth: num(r.cutWidth, DEFAULT_ROOM.cutWidth),
  };
}

function sanitizeFixturesInput(raw: unknown): Fixture[] {
  if (!Array.isArray(raw)) return [];
  const out: Fixture[] = [];
  raw.forEach((item, i) => {
    if (!isRecord(item)) return;
    if (item.type !== 'spot' && item.type !== 'chandelier') return;
    const x = num(item.x, NaN);
    const y = num(item.y, NaN);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    out.push({ id: typeof item.id === 'string' && item.id ? item.id : `saved-${i}`, type: item.type, x, y });
  });
  return out;
}

function sanitizeCornicesInput(raw: unknown): Cornice[] {
  if (!Array.isArray(raw)) return [];
  const out: Cornice[] = [];
  raw.forEach((item, i) => {
    if (!isRecord(item)) return;
    const wall = num(item.wall, NaN);
    const start = num(item.start, NaN);
    const end = num(item.end, NaN);
    if (!Number.isInteger(wall) || wall < 0 || !Number.isFinite(start) || !Number.isFinite(end)) return;
    out.push({ id: typeof item.id === 'string' && item.id ? item.id : `cornice-saved-${i}`, wall, start, end });
  });
  return out;
}

function sanitizeContact(raw: unknown, base: Contact): Contact {
  const c = isRecord(raw) ? raw : {};
  const method = METHOD_VALUES.includes(c.method as ContactMethod) ? (c.method as ContactMethod) : base.method;
  return { name: str(c.name), phone: str(c.phone), method, consent: Boolean(c.consent) };
}

/** Читает и чинит сохранённый черновик: неизвестные значения заменяются дефолтными. */
export function parseDraft(raw: string | null): Draft {
  const base = defaultDraft();
  if (!raw) return base;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return base;
  }
  if (!isRecord(parsed)) return base;
  const room = normalizeRoom(sanitizeRoomInput(parsed.room));
  const ceiling = CEILING_VALUES.includes(parsed.ceiling as CeilingType) ? (parsed.ceiling as CeilingType) : base.ceiling;
  const fabric = FABRIC_VALUES.includes(parsed.fabric as FabricType) ? (parsed.fabric as FabricType) : base.fabric;
  const rawFixtures = sanitizeFixturesInput(parsed.fixtures);
  const rawCornices = sanitizeCornicesInput(parsed.cornices);
  const fixtures = sanitizeFixtures(room, ceiling, rawFixtures);
  const cornices = sanitizeCornices(room, rawCornices);
  const step = typeof parsed.step === 'number' && Number.isFinite(parsed.step) ? Math.min(4, Math.max(0, Math.floor(parsed.step))) : 0;
  return {
    step,
    room,
    ceiling,
    fabric,
    fixtures,
    cornices,
    contact: sanitizeContact(parsed.contact, base.contact),
    snapshot: typeof parsed.snapshot === 'string' && parsed.snapshot.startsWith('data:image/') ? parsed.snapshot : null,
  };
}

export function loadDraft(): Draft {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(DRAFT_KEY);
  } catch {
    return defaultDraft();
  }
  return parseDraft(raw);
}

export function saveDraft(draft: Draft) {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Если место в браузере закончилось, сохраняем без картинки 3D-вида.
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...draft, snapshot: null }));
    } catch {
      /* ignore */
    }
  }
}

export function loadLead(): Lead | null {
  try {
    const raw = localStorage.getItem(LEAD_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;
    if (typeof parsed.id !== 'string' || !isRecord(parsed.room)) return null;
    if (!CEILING_VALUES.includes(parsed.ceiling as CeilingType)) return null;
    if (!FABRIC_VALUES.includes(parsed.fabric as FabricType)) return null;
    if (!METHOD_VALUES.includes(parsed.method as ContactMethod)) return null;
    const room = normalizeRoom(sanitizeRoomInput(parsed.room));
    const lead: Lead = {
      id: parsed.id,
      createdAt: num(parsed.createdAt, Date.now()),
      name: str(parsed.name),
      phone: str(parsed.phone),
      method: parsed.method as ContactMethod,
      room,
      ceiling: parsed.ceiling as CeilingType,
      fabric: parsed.fabric as FabricType,
      fixtures: sanitizeFixtures(room, parsed.ceiling as CeilingType, sanitizeFixturesInput(parsed.fixtures)),
      cornices: sanitizeCornices(room, sanitizeCornicesInput(parsed.cornices)),
      message: str(parsed.message),
      image: typeof parsed.image === 'string' ? parsed.image : null,
    };
    if (parsed.saved === 'ok' || parsed.saved === 'no-image' || parsed.saved === 'failed') lead.saved = parsed.saved;
    return lead;
  } catch {
    return null;
  }
}

export type SaveLeadStatus = 'ok' | 'no-image' | 'failed';

export function saveLead(lead: Lead): SaveLeadStatus {
  try {
    localStorage.setItem(LEAD_KEY, JSON.stringify({ ...lead, saved: 'ok' }));
    return 'ok';
  } catch {
    try {
      localStorage.setItem(LEAD_KEY, JSON.stringify({ ...lead, image: null, saved: 'no-image' }));
      return 'no-image';
    } catch {
      return 'failed';
    }
  }
}

export function clearLead() {
  try {
    localStorage.removeItem(LEAD_KEY);
  } catch {
    /* ignore */
  }
}

export function clearDraft() {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    /* ignore */
  }
}
