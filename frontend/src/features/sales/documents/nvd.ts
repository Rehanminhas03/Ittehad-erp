import { formatCnic } from '@/features/crm';
import type { AcceptanceForm, BuildOpts } from './acceptanceNote';
import type { BuiltPdf } from './pdf';

/**
 * Jetour's "New Vehicle Delivery" form (customer handover, i-DM operating advisory and acceptance; 2 pages, Letter size).
 * The two pages are the manufacturer's own sheet (public/forms), so its design is exactly theirs; only the blanks and
 * boxes are written on. Whatever is left empty stays blank, to be written by hand.
 */
export const NVD_KEYS = [
  'ownerCnic', 'nvdDealer', 'nvdDate', 'nvdOdometer', 'nvdSoc', 'nvdFuel',
  'nvdPdi', 'nvdPdiRef', 'nvdPdiBy', 'nvdPdiDate',
  'nvdInvoice', 'nvdChallan', 'nvdRegistration', 'nvdManual', 'nvdKeys', 'nvdKeyQty', 'nvdCable', 'nvdTools', 'nvdAccessories',
  'nvdO1', 'nvdO2', 'nvdO3', 'nvdO4', 'nvdO5', 'nvdO6', 'nvdO7', 'nvdO8',
  'nvdWarranty', 'nvdBatteryWarranty', 'nvdServiceKm', 'nvdServiceTime', 'nvdServiceContact',
  'nvdItem1', 'nvdAction1', 'nvdTarget1', 'nvdItem2', 'nvdAction2', 'nvdTarget2', 'nvdNoPending',
  'nvdStatus', 'nvdCustomerName', 'nvdCustomerDate', 'nvdRepName', 'nvdRepDate',
] as const;
export type NvdKey = (typeof NVD_KEYS)[number];
export type NvdForm = Record<NvdKey, string>;

/** Jetour's terms, printed unless changed. */
const STANDARD = {
  nvdDealer: 'Jetour Ittehad',
  nvdWarranty: '150,000 km or 5 years',
  nvdBatteryWarranty: '160,000 km or 6 years',
  nvdServiceKm: '1,000',
  nvdServiceTime: '1 month',
} satisfies Partial<NvdForm>;

export function blankNvd(): NvdForm {
  return { ...(Object.fromEntries(NVD_KEYS.map((k) => [k, ''])) as NvdForm), ...STANDARD };
}

/** What the order knows: the CNIC, the delivery day (today until the car is handed over), the odometer and the customer's name. */
export function nvdFrom(n: { owner: string | null; ownerCnic: string | null; odometerKm: number | null; dealership: { name: string } }, deliveryDate: string): NvdForm {
  return {
    ...blankNvd(),
    ownerCnic: n.ownerCnic ? formatCnic(n.ownerCnic) : '',
    nvdDealer: n.dealership.name || STANDARD.nvdDealer,
    nvdDate: deliveryDate,
    nvdOdometer: n.odometerKm != null ? n.odometerKm.toLocaleString('en-GB') : '',
    nvdCustomerName: n.owner ?? '',
    nvdCustomerDate: deliveryDate,
    nvdRepDate: deliveryDate,
  };
}

type Key = NvdKey | 'owner' | 'contact' | 'model' | 'variant' | 'color' | 'chassis' | 'engine';
type FieldDef = [key: Key, label: string, hint?: string];

/** Filled from the order and locked there (the CNIC opens when the order has none). */
export const NVD_LOCKED: Key[] = ['owner', 'contact', 'ownerCnic', 'nvdDealer', 'model', 'variant', 'color', 'chassis', 'engine'];

/** Everything decided or checked at hand-over, in the order of the form. */
export const NVD_FIELDS: FieldDef[] = [
  ['nvdDate', 'Delivery date'],
  ['nvdOdometer', 'Odometer (km)'],
  ['nvdSoc', 'Battery SOC (%)'],
  ['nvdFuel', 'Fuel level'],
  ['nvdPdi', 'PDI checked & cleared?'],
  ['nvdPdiRef', 'PDI reference'],
  ['nvdPdiBy', 'PDI checked by'],
  ['nvdPdiDate', 'PDI date'],
  ['nvdInvoice', 'Sales invoice / payment receipt'],
  ['nvdChallan', 'Delivery challan / handover record'],
  ['nvdRegistration', 'Registration / number-plate status'],
  ['nvdManual', "Owner's Manual & warranty information"],
  ['nvdKeys', 'Smart keys / remote keys'],
  ['nvdKeyQty', 'Keys quantity'],
  ['nvdCable', 'Charging cable / charger'],
  ['nvdTools', 'Vehicle tools / tyre repair'],
  ['nvdAccessories', 'Accessories / complimentary items'],
  ['nvdO1', 'Start/stop, selector & parking brake'],
  ['nvdO2', 'Keys, locks & basic controls'],
  ['nvdO3', 'EV / HEV / SMART modes'],
  ['nvdO4', 'Battery SOC, petrol & warnings'],
  ['nvdO5', 'Charging port & safe charging demo'],
  ['nvdO6', 'Display, camera & safety functions'],
  ['nvdO7', 'Warranty, service & support contacts'],
  ['nvdO8', 'Questions answered / next steps'],
  ['nvdWarranty', 'Vehicle warranty'],
  ['nvdBatteryWarranty', 'Battery warranty'],
  ['nvdServiceKm', 'First service (km)'],
  ['nvdServiceTime', 'First service (time)'],
  ['nvdServiceContact', 'Service contact', 'Typed at hand-over'],
  ['nvdItem1', 'Pending item 1'],
  ['nvdAction1', 'Action / responsible person 1'],
  ['nvdTarget1', 'Target date 1'],
  ['nvdItem2', 'Pending item 2'],
  ['nvdAction2', 'Action / responsible person 2'],
  ['nvdTarget2', 'Target date 2'],
  ['nvdNoPending', 'No pending items or concerns'],
  ['nvdStatus', 'Final delivery status'],
  ['nvdCustomerName', 'Customer name (signature box)'],
  ['nvdCustomerDate', 'Customer signing date'],
  ['nvdRepName', 'Dealership representative'],
  ['nvdRepDate', 'Representative signing date'],
];

export const NVD_HEADINGS: Partial<Record<Key, string>> = {
  nvdDate: '01 Delivery details',
  nvdPdi: '02 Pre-delivery inspection (PDI)',
  nvdInvoice: '03 Documents, keys & accessories',
  nvdO1: '04 Customer vehicle orientation',
  nvdWarranty: '06 Warranty & aftersales',
  nvdItem1: '07 Pending items (if any)',
  nvdStatus: '09 Final release & signatures',
};

const BLANK_CHOICE: [string, string] = ['', 'Leave blank'];
const givenPending: [string, string][] = [BLANK_CHOICE, ['given', 'Given'], ['pending', 'Pending']];
const givenPendingNa: [string, string][] = [...givenPending, ['na', 'N/A']];
const done: [string, string][] = [BLANK_CHOICE, ['yes', 'Ticked']];
export const NVD_SELECTS: Partial<Record<Key, [string, string][]>> = {
  nvdPdi: [BLANK_CHOICE, ['yes', 'YES'], ['no', 'NO']],
  nvdInvoice: givenPending,
  nvdChallan: givenPending,
  nvdRegistration: givenPendingNa,
  nvdManual: givenPending,
  nvdKeys: givenPending,
  nvdCable: givenPendingNa,
  nvdTools: givenPendingNa,
  nvdAccessories: givenPendingNa,
  nvdO1: done,
  nvdO2: done,
  nvdO3: done,
  nvdO4: done,
  nvdO5: done,
  nvdO6: done,
  nvdO7: done,
  nvdO8: done,
  nvdNoPending: done,
  nvdStatus: [BLANK_CHOICE, ['released', 'RELEASED'], ['hold', 'ON HOLD']],
};

const PAGES = ['/forms/nvd-page-1.jpg', '/forms/nvd-page-2.jpg'];
const pictures = new Map<string, string>();
async function picture(url: string): Promise<string> {
  const had = pictures.get(url);
  if (had) return had;
  const res = await fetch(url);
  if (!res.ok) throw new Error('The delivery form could not be loaded');
  const blob = await res.blob();
  const data = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
  pictures.set(url, data);
  return data;
}

export async function buildNvdPdf(f: AcceptanceForm, fileLabel: string, opts?: BuildOpts): Promise<BuiltPdf> {
  const { jsPDF } = await import('jspdf');
  const doc = opts?.into ?? new jsPDF({ unit: 'mm', format: 'letter', compress: true });
  if (opts?.into && opts.newPage) doc.addPage('letter', 'portrait');
  // Positions are the original sheet's own, in points on a 612 x 792 page.
  const k = 25.4 / 72;
  const [first, second] = await Promise.all(PAGES.map(picture));

  /** A value written on a blank: shrunk until it fits the room it has. */
  const text = (value: string, x: number, y: number, room: number, size = 8.6) => {
    const v = value.trim();
    if (!v) return;
    doc.setFont('times', 'normal');
    doc.setTextColor(20, 40, 45);
    let s = size;
    doc.setFontSize(s);
    while (s > 5 && doc.getTextWidth(v) > room * k) doc.setFontSize((s -= 0.4));
    doc.text(v, x * k, (y - 1.2) * k);
  };
  /** A tick inside one of the sheet's boxes (x, y: where the box's glyph sits). */
  const tick = (x: number, y: number) => {
    doc.setDrawColor(20, 40, 45);
    doc.setLineWidth(1.1 * k);
    doc.line((x + 1.2) * k, (y - 3) * k, (x + 2.8) * k, (y - 1) * k);
    doc.line((x + 2.8) * k, (y - 1) * k, (x + 6.2) * k, (y - 6) * k);
  };

  // ---- page 1 ----
  doc.addImage(first!, 'JPEG', 0, 0, 612 * k, 792 * k, 'nvd1');
  const model = f.model.trim();
  const variant = f.variant.trim();
  const car = model && variant.toLowerCase().includes(model.toLowerCase()) ? variant : [model, variant].filter(Boolean).join(' ');
  const rows: [string, string][] = [
    [f.owner, f.contact],
    [f.ownerCnic, f.nvdDealer],
    [car, f.color],
    [f.chassis, f.engine],
  ];
  [170.9, 190.1, 209.1, 228.3].forEach((y, i) => {
    text(rows[i]![0], 148, y, 145);
    text(rows[i]![1], 392, y, 160);
  });
  text(f.nvdDate, 148, 247.3, 145);
  text(f.nvdOdometer, 393, 247.3, 31);
  text(f.nvdSoc.replace(/%/g, ''), 149, 266.2, 27);
  text(f.nvdFuel, 392, 266.2, 160);

  if (f.nvdPdi === 'yes') tick(181.3, 318.1);
  if (f.nvdPdi === 'no') tick(222.1, 318.1);
  text(f.nvdPdiRef, 117, 332.5, 52, 7.6);
  text(f.nvdPdiBy, 215, 332.5, 56, 7.6);
  text(f.nvdPdiDate, 298, 332.5, 80, 7.6);

  const handover: [string, number][] = [
    [f.nvdInvoice, 429],
    [f.nvdChallan, 447.2],
    [f.nvdRegistration, 465.5],
    [f.nvdManual, 484],
    [f.nvdKeys, 502.2],
    [f.nvdCable, 520.5],
    [f.nvdTools, 538.9],
    [f.nvdAccessories, 557.2],
  ];
  const column: Record<string, number> = { given: 381, pending: 446.6, na: 515.2 };
  for (const [v, y] of handover) if (column[v]) tick(column[v]!, y);
  text(f.nvdKeyQty, 178, 502.2, 20, 8);

  [f.nvdO1, f.nvdO3, f.nvdO5, f.nvdO7].forEach((v, i) => v === 'yes' && tick(66.3, [604.7, 622.5, 640, 657.8][i]!));
  [f.nvdO2, f.nvdO4, f.nvdO6, f.nvdO8].forEach((v, i) => v === 'yes' && tick(310.4, [604.7, 622.5, 640, 657.8][i]!));

  // ---- page 2 ----
  doc.addPage('letter', 'portrait');
  doc.addImage(second!, 'JPEG', 0, 0, 612 * k, 792 * k, 'nvd2');
  text(f.nvdWarranty, 148, 366.6, 145);
  text(f.nvdBatteryWarranty, 392, 366.6, 160);
  text(f.nvdServiceKm, 149, 385.8, 32);
  text(f.nvdServiceTime, 203, 385.8, 85);
  text(f.nvdServiceContact, 392, 385.8, 160);
  text(f.nvdItem1, 67, 457.6, 215);
  text(f.nvdAction1, 290, 457.6, 142);
  text(f.nvdTarget1, 440, 457.6, 110);
  text(f.nvdItem2, 67, 475.6, 215);
  text(f.nvdAction2, 290, 475.6, 142);
  text(f.nvdTarget2, 440, 475.6, 110);
  if (f.nvdNoPending === 'yes') tick(56.9, 495.3);
  if (f.nvdStatus === 'released') tick(166.8, 586.5);
  if (f.nvdStatus === 'hold') tick(223, 586.5);
  text(f.nvdCustomerName, 92, 618.4, 200);
  text(f.nvdCustomerDate, 89, 645.3, 200);
  text(f.nvdRepName, 336, 618.4, 200);
  text(f.nvdRepDate, 333, 645.3, 200);

  return { doc, fileName: `New Vehicle Delivery - ${fileLabel}.pdf`.replace(/[\\/:*?"<>|]/g, '') };
}
