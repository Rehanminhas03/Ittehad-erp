/** What a phone field takes: a mobile of 11 digits, or a landline with its area code (051 and 7 digits). The server checks the same rule. */
export const PHONE_HINT = '11-digit mobile, e.g. 03001234567, or a landline with its area code, e.g. 0511234567';
export const PHONE_ERROR = 'Enter an 11-digit mobile number (03001234567) or a landline with its area code (0511234567)';

export function isValidPhone(input: string): boolean {
  const t = input.trim();
  const d = t.replace(/\D/g, '');
  // An international number (+… or 00…) keeps working.
  if (t.startsWith('+') || t.startsWith('00')) return d.length >= 9 && d.length <= 16;
  if (/^03\d{9}$/.test(d)) return true;
  // A landline: 0, the area code, then the number: 10 or 11 digits in all (051 + 7, 042 + 8).
  return /^0[^3]\d{8,9}$/.test(d);
}
