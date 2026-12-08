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

/** What a full-body package comes with. Nano Cool is the heat rejection film. */
export const PPF_INCLUDED = ['PPF Coating', 'Trim Treat', 'Rain Coat'] as const;

/** Taken off the package price when the customer does not want the heat rejection film. */
export const PPF_WITHOUT_HEAT: Record<PpfVehicleType, number> = { sedan: 25000, sedan_large: 25000, crossover: 25000, suv: 35000, suv_large: 40000 };

/** Written on the voucher when the heat rejection film is left out. */
export const WITHOUT_HEAT_TEXT = 'without heat rejection film (Nano Cool)';

/** The salesperson's commission on one PPF (the server's ppfCommission): by the discount given, or 10,000 above the price. `above`: the extra amount and add-ons. */
export const ppfCommission = (discount: number, total: number, above = 0) => (total <= 0 ? 0 : above > discount ? 10000 : discount <= 0 ? 8000 : discount <= 30000 ? 6000 : 4000);

export const filmOf = (pkg: string, brand: string) => (pkg === 'nenotek_prime' || pkg === 'proskin_platinum' ? PPF_FILMS[pkg].find((f) => f.name.toLowerCase() === brand.trim().toLowerCase()) : undefined);

/**
 * The list price of a full-body package with its film, less the heat rejection film when it is left out of a package that
 * has it. This price is fixed. Null when the list has no price (it is typed by hand). The server keeps the same list.
 */
export function ppfListPrice(type: string, coverage: string, pkg: string, brand: string, withoutHeat = false) {
  const f = coverage === 'full_body' ? filmOf(pkg, brand) : undefined;
  if (!f || !PPF_VEHICLE_TYPES.some((t) => t.value === type)) return null;
  const t = type as PpfVehicleType;
  return f.price[t] - (withoutHeat && f.nanoCool ? PPF_WITHOUT_HEAT[t] : 0);
}
