import type { Draft, Lead } from './types';
import { DEFAULT_ROOM, normalizeRoom, sanitizeCornices, sanitizeFixtures } from './geometry';

export const DRAFT_KEY = 'potolki.draft.v1';
export const LEAD_KEY = 'potolki.lead.v1';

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

export function loadDraft(): Draft {
  const base = defaultDraft();
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<Draft>;
    const room = normalizeRoom({ ...base.room, ...(parsed.room ?? {}) });
    const ceiling = parsed.ceiling ?? base.ceiling;
    const fixtures = sanitizeFixtures(room, ceiling, Array.isArray(parsed.fixtures) ? parsed.fixtures : []);
    const cornices = sanitizeCornices(room, Array.isArray(parsed.cornices) ? parsed.cornices : []);
    const step = typeof parsed.step === 'number' ? Math.min(4, Math.max(0, Math.floor(parsed.step))) : 0;
    return {
      step,
      room,
      ceiling,
      fabric: parsed.fabric ?? base.fabric,
      fixtures,
      cornices,
      contact: { ...base.contact, ...(parsed.contact ?? {}), consent: Boolean(parsed.contact?.consent) },
      snapshot: typeof parsed.snapshot === 'string' ? parsed.snapshot : null,
    };
  } catch {
    return base;
  }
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
    const lead = JSON.parse(raw) as Lead;
    if (!lead || typeof lead.id !== 'string' || !lead.room) return null;
    return lead;
  } catch {
    return null;
  }
}

export function saveLead(lead: Lead): boolean {
  try {
    localStorage.setItem(LEAD_KEY, JSON.stringify(lead));
    return true;
  } catch {
    try {
      localStorage.setItem(LEAD_KEY, JSON.stringify({ ...lead, image: null }));
      return false;
    } catch {
      return false;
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
