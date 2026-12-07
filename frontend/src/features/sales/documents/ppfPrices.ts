/**
 * The PPF & protection price list (Ittehad Automotive, powered by Auto Extreme): the complete packages by vehicle type,
 * and the add-on services sold on their own. Prices are in rupees; the "save" figures on the printed list are not used.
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
    film('Gold', 6, [285000, 285000, 315000, 330000, 370000], { nanoCool: false }),
    film('Platinum', 6, [310000, 310000, 345000, 360000, 400000]),
  ],
  proskin_platinum: [
    film('Hyper', 5, [220000, 240000, 260000, 280000, 320000]),
    film('Ultra', 7, [250000, 270000, 290000, 320000, 360000]),
    film('Matte', 5, [280000, 300000, 310000, 350000, 390000], { finish: 'matte' }),
  ],
};

export const PPF_ADDONS = [
  { value: 'rain_coat', label: 'Rain Coat (front windscreen)', price: { sedan: 2600, sedan_large: 2600, crossover: 3100, suv: 3100, suv_large: 3500 } },
  { value: 'trim_treat', label: 'Trim Treat (all exterior plastic)', price: { sedan: 12500, sedan_large: 12500, crossover: 15000, suv: 20000, suv_large: 25000 } },
  { value: 'nano_cool', label: 'Nano Cool, without roof', price: { sedan: 24900, sedan_large: 27900, crossover: 32900, suv: 41900, suv_large: 45900 } },
  { value: 'nano_cool_roof', label: 'Nano Cool, with roof', price: { sedan: 28900, sedan_large: 31900, crossover: 36900, suv: 45900, suv_large: 49900 } },
] as const;
export type PpfAddon = (typeof PPF_ADDONS)[number]['value'];

/** The salesperson's commission on one PPF (the server's ppfCommission): by the discount given. */
export const ppfCommission = (discount: number, total: number) => (total <= 0 ? 0 : discount <= 0 ? 8000 : discount <= 30000 ? 6000 : 4000);

export const filmOf = (pkg: string, brand: string) => (pkg === 'nenotek_prime' || pkg === 'proskin_platinum' ? PPF_FILMS[pkg].find((f) => f.name === brand) : undefined);

/** The add-ons that can be added on top: those the chosen full-body package does not already include. */
export function addonsFor(coverage: string, pkg: string, brand: string) {
  const f = coverage === 'full_body' ? filmOf(pkg, brand) : undefined;
  if (!f) return [...PPF_ADDONS];
  return f.nanoCool ? [] : PPF_ADDONS.filter((a) => a.value.startsWith('nano_cool'));
}

/**
 * The list price of what is chosen, or null when the list has none (typed by hand): a full-body package with its film
 * and the add-ons ticked, or, with a custom package, the add-ons alone.
 */
export function ppfListPrice(type: string, coverage: string, pkg: string, brand: string, addons: readonly string[]) {
  if (!PPF_VEHICLE_TYPES.some((t) => t.value === type)) return null;
  const t = type as PpfVehicleType;
  const extras = addonsFor(coverage, pkg, brand)
    .filter((a) => addons.includes(a.value))
    .reduce((n, a) => n + a.price[t], 0);
  const f = coverage === 'full_body' ? filmOf(pkg, brand) : undefined;
  if (f) return f.price[t] + extras;
  return pkg === 'custom' && extras ? extras : null;
}
