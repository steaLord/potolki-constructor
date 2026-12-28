/** Форматирует казахстанский номер: +7 (701) 123-45-67 */
export function formatPhone(raw: string) {
  let digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits[0] === '8') digits = '7' + digits.slice(1);
  // 10 цифр с семёркой — это местный казахстанский номер (701 123 45 67): добавляем код страны.
  if (digits[0] !== '7' || (digits.length === 10 && digits[0] === '7')) digits = '7' + digits;
  digits = digits.slice(0, 11);
  const p = digits.slice(1);
  let out = '+7';
  if (p.length > 0) out += ' (' + p.slice(0, 3);
  if (p.length >= 3) out += ')';
  if (p.length > 3) out += ' ' + p.slice(3, 6);
  if (p.length > 6) out += '-' + p.slice(6, 8);
  if (p.length > 8) out += '-' + p.slice(8, 10);
  return out;
}

export function phoneDigits(raw: string) {
  return raw.replace(/\D/g, '');
}

export function isValidPhone(raw: string) {
  const d = phoneDigits(raw);
  return d.length === 11 && d[0] === '7';
}
