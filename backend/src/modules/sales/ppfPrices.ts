/**
 * The PPF price list, as on the forms (frontend features/sales/documents/ppfPrices.ts: keep the two the same).
 * A full-body package with a listed film is sold at this price; only a discount or an extra amount changes what is paid.
 */
const TYPES: [RegExp, number][] = [
  // 0 sedan · 1 sedan (large) · 2 crossover · 3 crossover (large) / SUV · 4 SUV (large)
  [/\bx70\b/i, 2],
  [/\bdashing\b/i, 2],
  [/\bt[12]\b/i, 3],
  [/\belantra\b/i, 0],
  [/\bsonata\b/i, 1],
  [/\btucson\b/i, 2],
  [/\bsanta ?fe\b/i, 3],
  [/\bpalisade\b/i, 4],
];

type Film = { price: number[]; heatFilm: boolean };
const film = (price: number[], heatFilm = true): Film => ({ price, heatFilm });

const FILMS: Record<string, Record<string, Film>> = {
  nenotek_prime: {
    // Prime: the one Nanotek film now offered (the package, Platinum or Gold, follows what is left out).
    prime: film([310000, 310000, 345000, 360000, 400000]),
    gold: film([285000, 285000, 315000, 330000, 370000], false),
    platinum: film([310000, 310000, 345000, 360000, 400000]),
  },
  proskin_platinum: {
    hyper: film([220000, 240000, 260000, 280000, 320000]),
    ultra: film([250000, 270000, 290000, 320000, 360000]),
    matte: film([280000, 300000, 310000, 350000, 390000]),
  },
};

/** Taken off when the customer leaves an add-on out (frontend PPF_LEFT_OUT_PRICE), by type. */
const LEFT_OUT: [RegExp, number[], 'heat' | null][] = [
  [/heat rejection/i, [25000, 25000, 31900, 41900, 46500], 'heat'],
  [/trim treat/i, [12500, 12500, 15000, 15000, 25000], null],
  [/rain coat/i, [2600, 2600, 3100, 3100, 3500], null],
  // Nano Cool kept, but not on the roof (Crossover (Large) / SUV); never with the film itself left out.
  [/on the roof/i, [0, 0, 0, 4000, 0], 'heat'],
];
/** Which add-ons a voucher's note ("without …") leaves out, as a comparable key. */
export const ppfLeftOutKey = (details: unknown) => {
  const d = String(details ?? '');
  return /^\s*without\b/i.test(d) ? LEFT_OUT.map(([re], i) => (re.test(d) ? i : '')).join('') : '';
};

/** Null when the list has no price for it: another coverage, package or film, or a car whose type is not known. */
export function ppfListPrice(car: string | null | undefined, coverage: string, pkg: string | null | undefined, brand: string | null | undefined, details: string | null | undefined) {
  const type = TYPES.find(([re]) => re.test(car ?? ''))?.[1];
  const f = coverage === 'full_body' ? FILMS[pkg ?? '']?.[(brand ?? '').trim().toLowerCase()] : undefined;
  if (!f || type === undefined) return null;
  const d = details ?? '';
  if (!/^\s*without\b/i.test(d)) return f.price[type]!;
  const noFilm = /heat rejection/i.test(d);
  return f.price[type]! - LEFT_OUT.reduce((s, [re, price, kind]) => s + (re.test(d) && (kind !== 'heat' || f.heatFilm) && !(noFilm && re.source === 'on the roof') ? price[type]! : 0), 0);
}
