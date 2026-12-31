/** Mirrors backend PPF_COVERAGES / PPF_FINISHES (sales/models.ts). */
export const PPF_COVERAGES = [
  { value: 'full_body', label: 'Full body' },
  { value: 'front_package', label: 'Front package (bonnet, bumper, fenders, mirrors)' },
  { value: 'partial', label: 'Partial (selected panels)' },
  { value: 'custom', label: 'Custom' },
] as const;
export const PPF_FINISHES = [
  { value: 'gloss', label: 'Gloss' },
  { value: 'matte', label: 'Matte' },
] as const;
/** Mirrors backend PPF_PACKAGES: the protection packages (film products) offered. */
export const PPF_PACKAGES = [
  { value: 'nenotek_prime', label: 'Nanotek' },
  { value: 'proskin_platinum', label: 'ProSkin' },
] as const;
/** A listed choice by its name; one typed by hand as it was typed. */
export const ppfLabel = (list: readonly { value: string; label: string }[], v: string | null | undefined) => list.find((o) => o.value === v)?.label ?? v ?? null;
/**
 * The film brand as written: its name with the film ("Nanotek Prime", "ProSkin Hyper"; older Nanotek Gold/Platinum vouchers
 * name only the brand), and what is noted about it ("without …" follows a comma, anything added a plus).
 */
export const ppfPackageText = (pkg: string | null | undefined, details: string | null | undefined, film?: string | null) => {
  const listed = PPF_PACKAGES.some((p) => p.value === pkg);
  const name = [ppfLabel(PPF_PACKAGES, pkg), listed && film && !/^(gold|platinum)$/i.test(film.trim()) ? film.trim() : null].filter(Boolean).join(' ');
  return [name, details].filter(Boolean).join(details?.startsWith('without') ? ', ' : ' + ') || null;
};

/** The PPF voucher's standard fields, in print order, with their default labels (the dealership's PPF format can rename them). */
export const PPF_VOUCHER_FIELDS = [
  { key: 'pbo', label: 'PBO', hideable: false },
  { key: 'customerName', label: 'Customer Name', hideable: false },
  { key: 'cnic', label: 'CNIC / NTN', hideable: true },
  { key: 'email', label: 'Email', hideable: true },
  { key: 'address', label: 'Address', hideable: false },
  { key: 'phone', label: 'Phone #', hideable: true },
  { key: 'chassis', label: 'Chassis', hideable: false },
  { key: 'engine', label: 'Engine', hideable: false },
  { key: 'vehicle', label: 'Vehicle', hideable: true },
  { key: 'salesExecutive', label: 'Sales Executive', hideable: true },
  { key: 'startDate', label: 'Car Comes On', hideable: true },
  { key: 'promiseDate', label: 'Estimated Delivery Date', hideable: true },
  { key: 'ppf', label: 'PPF', hideable: true },
  { key: 'price', label: 'Price', hideable: false },
  { key: 'paid', label: 'Paid', hideable: false },
  { key: 'unpaid', label: 'Un-paid', hideable: false },
  { key: 'notes', label: 'Notes', hideable: true },
] as const;
export type PpfVoucherField = (typeof PPF_VOUCHER_FIELDS)[number]['key'];

/** A PPF voucher takes a CNIC (13 digits) or an NTN (7 or 8 digits). */
export const isCnicOrNtn = (v: string) => /^(\d{7,8}|\d{13})$/.test(v.replace(/[\s-]/g, ''));
