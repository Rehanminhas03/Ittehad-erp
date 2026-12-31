/**
 * The PPF & protection price list (Ittehad Automotive, powered by Auto Extreme): the complete packages by vehicle type.
 * Prices are in rupees; the "save" figures on the printed list are not used.
 */
export const PPF_VEHICLE_TYPES = [
  { value: 'sedan', label: 'Sedan' },
  { value: 'sedan_large', label: 'Sedan (Large)' },
  { value: 'crossover', label: 'Crossover' },
  { value: 'suv', label: 'Crossover (Large) / SUV' },
  { value: 'suv_large', label: 'SUV (Large)' },
] as const;
export type PpfVehicleType = (typeof PPF_VEHICLE_TYPES)[number]['value'];

/** Which type each model is priced as. A model that is not listed (Porter, the Capital Smart Motors cars) is chosen on the form. */
const MODEL_TYPES: [RegExp, PpfVehicleType][] = [
  [/\bx70\b/i, 'crossover'],
  [/\bdashing\b/i, 'crossover'],
  [/\bt[12]\b/i, 'suv'],
  [/\belantra\b/i, 'sedan'],
  [/\bsonata\b/i, 'sedan_large'],
  [/\btucson\b/i, 'crossover'],
  [/\bsanta ?fe\b/i, 'suv'],
  [/\bpalisade\b/i, 'suv_large'],
];
export const ppfTypeOfModel = (name: string | null | undefined): PpfVehicleType | '' => MODEL_TYPES.find(([re]) => re.test(name ?? ''))?.[1] ?? '';

type Film = {
  name: string;
  years: number;
  finish: 'gloss' | 'matte';
  /** Heat-rejection film is part of the package (all but Nanotek Gold). */
  nanoCool: boolean;
  /** Only on older vouchers: no longer offered on a new one. */
  legacy?: boolean;
  price: Record<PpfVehicleType, number>;
};
const film = (name: string, years: number, [sedan, sedan_large, crossover, suv, suv_large]: number[], extra: Partial<Film> = {}): Film => ({
  name,
  years,
  finish: 'gloss',
  nanoCool: true,
  price: { sedan: sedan!, sedan_large: sedan_large!, crossover: crossover!, suv: suv!, suv_large: suv_large! },
  ...extra,
});

/** The film brands of each protection package. */
export const PPF_FILMS: Record<'nenotek_prime' | 'proskin_platinum', Film[]> = {
  nenotek_prime: [
    film('Prime', 6, [310000, 310000, 345000, 360000, 400000]),
    // Older vouchers: Gold and Platinum were chosen as films before the package followed the ticks.
    film('Gold', 6, [285000, 285000, 315000, 330000, 370000], { nanoCool: false, legacy: true }),
    film('Platinum', 6, [310000, 310000, 345000, 360000, 400000], { legacy: true }),
  ],
  proskin_platinum: [
    film('Hyper', 5, [220000, 240000, 260000, 280000, 320000]),
    film('Ultra', 7, [250000, 270000, 290000, 320000, 360000]),
    film('Matte', 5, [280000, 300000, 310000, 350000, 390000], { finish: 'matte' }),
  ],
};

/** What a full-body package always comes with. Trim Treat, Rain Coat and Nano Cool (the heat rejection film) can be left out. */
export const PPF_INCLUDED = ['PPF Coating'] as const;

/** The add-ons in a package that the customer may leave out, each taken off the package price (the add-on price list). */
export const PPF_OPTIONAL = [
  { key: 'heat', label: 'Nano Cool (heat rejection film)', text: 'heat rejection film (Nano Cool)', re: /heat rejection/i },
  // Nano Cool kept, but not on the roof: only where the list has a price for it (Crossover (Large) / SUV).
  { key: 'roof', label: 'Nano Cool on the roof', text: 'Nano Cool on the roof', re: /on the roof/i },
  { key: 'trim', label: 'Trim Treat', text: 'Trim Treat', re: /trim treat/i },
  { key: 'rain', label: 'Rain Coat', text: 'Rain Coat', re: /rain coat/i },
] as const;
export type PpfOptional = (typeof PPF_OPTIONAL)[number]['key'];
export const PPF_LEFT_OUT_PRICE: Record<PpfOptional, Record<PpfVehicleType, number>> = {
  heat: { sedan: 25000, sedan_large: 25000, crossover: 31900, suv: 41900, suv_large: 46500 },
  roof: { sedan: 0, sedan_large: 0, crossover: 0, suv: 4000, suv_large: 0 },
  trim: { sedan: 12500, sedan_large: 12500, crossover: 15000, suv: 15000, suv_large: 25000 },
  rain: { sedan: 2600, sedan_large: 2600, crossover: 3100, suv: 3100, suv_large: 3500 },
};
/** Kept for the heat film alone. */
export const PPF_WITHOUT_HEAT = PPF_LEFT_OUT_PRICE.heat;

/** Written on the voucher for what is left out, e.g. "without heat rejection film (Nano Cool), Trim Treat". */
export const leftOutText = (out: readonly PpfOptional[]) => (out.length ? `without ${PPF_OPTIONAL.filter((o) => out.includes(o.key)).map((o) => o.text).join(', ')}` : null);
/** What a voucher's note says is left out. */
export const leftOutOf = (details: string | null | undefined): PpfOptional[] => {
  const d = String(details ?? '');
  return /^\s*without\b/i.test(d) ? PPF_OPTIONAL.filter((o) => o.re.test(d)).map((o) => o.key) : [];
};
/** Written on the voucher when the heat rejection film is left out. */
export const WITHOUT_HEAT_TEXT = leftOutText(['heat'])!;

/** The films offered on a new voucher, by brand: "Nanotek Prime", "ProSkin Hyper", … (value: "package|film"). */
export const PPF_FILM_CHOICES = (['nenotek_prime', 'proskin_platinum'] as const).flatMap((pkg) =>
  PPF_FILMS[pkg].filter((f) => !f.legacy).map((f) => ({ value: `${pkg}|${f.name}`, label: `${pkg === 'nenotek_prime' ? 'Nanotek' : 'ProSkin'} ${f.name}` })),
);

/**
 * The protection package of a voucher: Platinum with everything in it, Silver with all of Nano Cool, Trim Treat and Rain Coat
 * left out, Gold with some of them (or the roof) left out. Older Nanotek vouchers keep the Gold or Platinum chosen on them; a typed brand, what was typed.
 */
export function ppfTier(pkg: string | null | undefined, film: string | null | undefined, details: string | null | undefined) {
  const f = (film ?? '').trim();
  if (pkg === 'nenotek_prime' && /^(gold|platinum)$/i.test(f)) return f[0]!.toUpperCase() + f.slice(1).toLowerCase();
  if (pkg !== 'nenotek_prime' && pkg !== 'proskin_platinum') return f || null;
  const out = leftOutOf(details);
  if (!out.length) return 'Platinum';
  return out.includes('heat') && out.includes('trim') && out.includes('rain') ? 'Silver' : 'Gold';
}

export const filmOf = (pkg: string, brand: string) => (pkg === 'nenotek_prime' || pkg === 'proskin_platinum' ? PPF_FILMS[pkg].find((f) => f.name.toLowerCase() === brand.trim().toLowerCase()) : undefined);

/**
 * The list price of a full-body package with its film, less each add-on left out (the heat rejection film only from a package
 * that has it). This price is fixed. Null when the list has no price (it is typed by hand). The server keeps the same list.
 * `leftOut`: true means the heat film alone (older callers).
 */
export function ppfListPrice(type: string, coverage: string, pkg: string, brand: string, leftOut: boolean | readonly PpfOptional[] = []) {
  const out: readonly PpfOptional[] = leftOut === true ? ['heat'] : leftOut === false ? [] : leftOut;
  const f = coverage === 'full_body' ? filmOf(pkg, brand) : undefined;
  if (!f || !PPF_VEHICLE_TYPES.some((t) => t.value === type)) return null;
  const t = type as PpfVehicleType;
  // The roof comes off only while the film itself is kept.
  return f.price[t] - out.reduce((s, k) => s + ((k === 'heat' || k === 'roof') && !f.nanoCool ? 0 : k === 'roof' && out.includes('heat') ? 0 : PPF_LEFT_OUT_PRICE[k][t]), 0);
}
