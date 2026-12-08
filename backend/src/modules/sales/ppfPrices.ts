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
    gold: film([285000, 285000, 315000, 330000, 370000], false),
    platinum: film([310000, 310000, 345000, 360000, 400000]),
  },
  proskin_platinum: {
    hyper: film([220000, 240000, 260000, 280000, 320000]),
    ultra: film([250000, 270000, 290000, 320000, 360000]),
    matte: film([280000, 300000, 310000, 350000, 390000]),
  },
};

const WITHOUT_HEAT = [25000, 25000, 25000, 35000, 40000];

/** Null when the list has no price for it: another coverage, package or film, or a car whose type is not known. */
export function ppfListPrice(car: string | null | undefined, coverage: string, pkg: string | null | undefined, brand: string | null | undefined, details: string | null | undefined) {
  const type = TYPES.find(([re]) => re.test(car ?? ''))?.[1];
  const f = coverage === 'full_body' ? FILMS[pkg ?? '']?.[(brand ?? '').trim().toLowerCase()] : undefined;
  if (!f || type === undefined) return null;
  return f.price[type]! - (f.heatFilm && /without heat rejection/i.test(details ?? '') ? WITHOUT_HEAT[type]! : 0);
}
