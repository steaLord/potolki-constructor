import type { Cornice, Fixture } from './types';

export function plural(n: number, one: string, few: string, many: string) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

export function lightsSummary(fixtures: Fixture[], cornices: Cornice[]) {
  const spots = fixtures.filter((f) => f.type === 'spot').length;
  const chandeliers = fixtures.filter((f) => f.type === 'chandelier').length;
  const parts: string[] = [];
  if (spots > 0) parts.push(`${spots} ${plural(spots, 'точечный', 'точечных', 'точечных')}`);
  if (chandeliers > 0) parts.push(`${chandeliers} ${plural(chandeliers, 'люстра', 'люстры', 'люстр')}`);
  if (cornices.length > 0) parts.push(`${cornices.length} ${plural(cornices.length, 'карниз', 'карниза', 'карнизов')}`);
  return parts.length ? parts.join(' · ') : 'пока не выбран';
}
