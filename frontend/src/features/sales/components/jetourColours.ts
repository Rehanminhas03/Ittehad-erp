/** The colours each Jetour model comes in (as offered on the manufacturer's order screen). */
const T1 = ['Carbon Crystal Black', 'Khaki White', 'Aero Silver', 'Sandy Gold'];
const T2 = ['Carbon Crystal Black', 'Aero Silver', 'Khaki White'];
const DASHING = ['Deep Ocean Blue', 'Galaxy Silver', 'Glacier White', 'Onyx Black', 'Royal Maroon', 'Slate Grey', 'Olive Green', 'Celestial Blue', 'Crimson Red'];
const X70_PLUS = ['Celestial Blue', 'Crimson Red', 'Deep Ocean Blue', 'Galaxy Silver', 'Glacier White', 'Onyx Black', 'Royal Maroon', 'Slate Grey'];

/** By the model (or variant) name; null: not one of these models, so the colour is typed. */
export function jetourColours(name: string): string[] | null {
  if (/dashing/i.test(name)) return DASHING;
  if (/x\s?70/i.test(name)) return X70_PLUS;
  if (/\bT1\b/i.test(name)) return T1;
  if (/\bT2\b/i.test(name)) return T2;
  return null;
}
