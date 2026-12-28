import type { Draft, Lead, Room } from './types.ts';

function sameRoom(a: Room, b: Room) {
  if (a.shape !== b.shape) return false;
  if (Math.abs(a.length - b.length) > 1e-6 || Math.abs(a.width - b.width) > 1e-6) return false;
  if (a.shape === 'l') {
    return Math.abs(a.cutLength - b.cutLength) < 1e-6 && Math.abs(a.cutWidth - b.cutWidth) < 1e-6;
  }
  return true;
}

/**
 * Совпадает ли сохранённая заявка с текущим черновиком.
 * Контакты сюда не входят: они меняются прямо в форме заявки.
 */
export function leadMatchesDraft(lead: Lead, draft: Draft): boolean {
  if (!sameRoom(lead.room, draft.room)) return false;
  if (lead.ceiling !== draft.ceiling || lead.fabric !== draft.fabric) return false;

  const leadFixtures = Array.isArray(lead.fixtures) ? lead.fixtures : [];
  if (leadFixtures.length !== draft.fixtures.length) return false;
  for (let i = 0; i < draft.fixtures.length; i++) {
    const a = leadFixtures[i];
    const b = draft.fixtures[i];
    if (!a || a.type !== b.type) return false;
    if (Math.abs(a.x - b.x) > 1e-6 || Math.abs(a.y - b.y) > 1e-6) return false;
  }

  const leadCornices = Array.isArray(lead.cornices) ? lead.cornices : [];
  if (leadCornices.length !== draft.cornices.length) return false;
  for (let i = 0; i < draft.cornices.length; i++) {
    const a = leadCornices[i];
    const b = draft.cornices[i];
    if (!a || a.wall !== b.wall) return false;
    if (Math.abs(a.start - b.start) > 1e-6 || Math.abs(a.end - b.end) > 1e-6) return false;
  }
  return true;
}
