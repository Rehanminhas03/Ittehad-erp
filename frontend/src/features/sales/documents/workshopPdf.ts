import type { jsPDF } from 'jspdf';
import { loadImage } from './pdf';

/**
 * The workshop documents (the repair order / job card and the sales invoice) in the dealership's own layout, from
 * Hyundai Islamabad's: "Ittehad Motors (An Ittehad Steel Company)" with the address on the left and the brand logo on
 * the right. Jetour Ittehad has it now; the terms below are Hyundai's with the dealership's name, to be changed later.
 */
export interface WorkshopBrand {
  /** The dealership as the terms name it, e.g. "Jetour Ittehad". */
  name: string;
  logo: string;
  addressLines: string[];
  appointmentLine: string;
  /** The number printed under "For service appointments, please call" on the repair order (job card), when it differs from appointmentLine. */
  serviceAppointmentLine?: string;
  /** The service stamp and the signature printed on the gate pass (transparent PNGs), if the dealership has them. */
  gatePassStamp?: string;
  gatePassSignature?: string;
}

const BRANDS: [prefix: string, brand: WorkshopBrand][] = [
  [
    'JET',
    {
      name: 'Jetour Ittehad',
      logo: '/logo/jetour-ittehad-logo.png',
      addressLines: ['Plot # 415, off 9th Avenue, Sector I-9/3 Islamabad', 'UAN: +92 (51) 111 500 100', 'Email: info@ittehadmotors.com', 'www.ittehadmotors.com'],
      appointmentLine: '+92 (51) 111 500 100',
      serviceAppointmentLine: '0333-0106224',
      gatePassStamp: '/logo/jetour-ittehad-service-stamp.png',
      gatePassSignature: '/logo/jetour-ittehad-service-signature.png',
    },
  ],
];

/** The dealership's workshop format, or null (those dealerships keep the plain layout for now). */
export const workshopBrand = (dealershipCode: string | undefined | null) => BRANDS.find(([prefix]) => (dealershipCode ?? '').startsWith(prefix))?.[1] ?? null;

/** Remarks / Notes / Terms & Conditions of the repair order (Hyundai's, with the dealership's name). */
export const repairOrderTerms = (name: string): { text: string; sub?: boolean }[] => [
  { text: '1. All estimate(s) is valid for ONE Week only.' },
  { text: '2. In case of non-agreement, dismantled parts will be handed over, as they cannot be reassembled.' },
  { text: '3. Non agreement shall be notified within 2 working days of the Estimate.' },
  { text: '4. In case the owner resorts to not getting the work done as per Estimate, and/or move the vehicle, 5.0 % of the total estimate amount will have to be paid by the customer before taking delivery of the vehicle.' },
  { text: `5. Outside Parts, not from ${name}, are not allowed.` },
  { text: `6. Customer confirms that any personal belongings have been taken out before handing over vehicle to ${name}. ${name} will not be responsible for any personal items left in the vehicle before handing over vehicle to us.` },
  { text: `7. Customer confirms the vehicle is insured for the length of the stay and or work being carried out at ${name}.` },
  { text: `8. At all times while vehicle is at ${name}, vehicle will remain at the owner’s risk, including but not limited to while being parked, driven with in the premises, road tests, during works, and/or storage. Insurance of vehicles is the responsibility of the customer for the entire length of the time the vehicle is at ${name}. ${name} will not be responsible for any damage caused to the vehicle during the time at ${name}, including but not limited to Acts of God, occurrences/accidents beyond our control and others.` },
  { text: `9. ${name} will charge Storage charges @ Rs. 750/day, to be paid before taking delivery, for any vehicle left at, or not collected from ${name} past 2 days of:` },
  { text: 'a. Estimate Issued, and no Work Order or action taken, and/or', sub: true },
  { text: 'b. Work completed, and/or', sub: true },
  { text: `c. For vehicle(s) received by ${name}, and no further instruction is passed regarding works related to it`, sub: true },
  { text: '10. In case there is change in prices of parts or labor after Estimate has been provided, customer will have to pay the difference. Any such change(s) will be notified to customer. Prices at the time of handing over of vehicle shall be deemed final.' },
  { text: `11. Customer/Insurance Company/Surveyor is responsible to collect all salvage parts within one week of delivery of vehicle, after which ${name} will not be responsible for the said parts.` },
  { text: '12. Customer confirms the vehicle has not been involved in any illegal activity that has resulted in it being brought to us.' },
  { text: '13. No claim of unsatisfactory work will be entertained after 3 calendar days of taking delivery of vehicle.' },
];

/** The car's items checked at handover (ticked by hand on the printed repair order). */
export const VEHICLE_CHECKLIST = [
  'MONOGRAMS',
  'WHEEL / HUB CAPS',
  'MUD FLAPS',
  'RADIO ANTENNA',
  'WIPER BLADES',
  'SPARE WHEEL',
  'TRUNK MATS',
  'TOP COVER',
  'TOOLS',
  'JACK & HANDLE',
  'FLOOR MATS',
  'SEAT COVERS',
  'REAR VIEW MIRROR',
  'LIGHTER',
  'ASHTRAY',
  'AUDIO VIDEO PLAYER / CDs',
  'STEERING LOCK',
  'NO. OF KEYS ________',
  'OTHERS ________',
];

/** "CHECKLIST": a black title bar and an empty box before each item, in columns across the page. Returns the y under it. */
export function drawVehicleChecklist(doc: jsPDF, y: number, opts: { columns?: number } = {}): number {
  const text = writer(doc);
  const columns = opts.columns ?? 4;
  const rows = Math.ceil(VEHICLE_CHECKLIST.length / columns);
  const rowH = 6;
  const colW = W / columns;
  doc.setFillColor(20, 20, 20);
  doc.rect(M, y, W, 6.5, 'F');
  text('CHECKLIST', M + W / 2, y + 4.5, { bold: true, size: 9.5, color: [255, 255, 255], align: 'center' });
  y += 6.5;
  doc.setDrawColor(60, 60, 60);
  doc.setLineWidth(0.3);
  doc.rect(M, y, W, rows * rowH + 2);
  // One size for every item, small enough for the longest to stay inside its column.
  let size = 8;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(size);
  while (size > 6 && Math.max(...VEHICLE_CHECKLIST.map((s) => doc.getTextWidth(s))) > colW - 10) doc.setFontSize((size -= 0.25));
  VEHICLE_CHECKLIST.forEach((item, i) => {
    // Down each column, then across.
    const x = M + Math.floor(i / rows) * colW + 2.5;
    const yy = y + 1.5 + (i % rows) * rowH;
    doc.rect(x, yy + 0.6, 4, 4);
    text(item, x + 6, yy + 3.8, { size });
  });
  doc.setLineWidth(0.2);
  return y + rows * rowH + 2;
}

/**
 * A handwritten-style font (Great Vibes, SIL Open Font License: public/fonts) for a name printed as a signature.
 * Added to the given document; returns its font name, or null when the font file cannot be loaded (then a plain
 * italic is used).
 */
let signatureFontData: Promise<string | null> | null = null;
export async function loadSignatureFont(doc: jsPDF): Promise<string | null> {
  signatureFontData ??= (async () => {
    try {
      const res = await fetch('/fonts/GreatVibes-Regular.ttf');
      if (!res.ok) return null;
      const bytes = new Uint8Array(await res.arrayBuffer());
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(bin);
    } catch {
      return null;
    }
  })();
  const data = await signatureFontData;
  if (!data) {
    signatureFontData = null; // try again next time
    return null;
  }
  doc.addFileToVFS('GreatVibes-Regular.ttf', data);
  doc.addFont('GreatVibes-Regular.ttf', 'GreatVibes', 'normal');
  return 'GreatVibes';
}

export const PERIODIC_NOTE ='Periodic Maintenance as per Manual / Warranty Book is mandatory for initiating any warranty claim.';

export const M = 12;
export const W = 186;
export type Rgb = [number, number, number];
const INK: Rgb = [17, 17, 17];

export const money = (n: number) => n.toLocaleString('en-PK', { maximumFractionDigits: 2 });
export const rs = (n: number) => `Rs.${money(n)}`;
/** The RO number without the dealership and series: JET-ITH-JC-2027-0001 prints as 2027-0001 (older numbers, JET-ITH-JC-2026-00003, as 00003). */
export const roNumber = (jobCardNo: string | null | undefined) => {
  const s = jobCardNo ?? '';
  return /-(\d{4}-\d{4})$/.exec(s)?.[1] ?? s.split('-').pop() ?? '';
};
/** A mobile number as 0333-1212123, however it was typed (03331212123, +92 333 1212123); any other number (a landline) as written. */
export const mobileNo = (v: string | null | undefined) => {
  const s = (v ?? '').trim();
  const m = /^(?:0092|92|0)?(3\d{2})(\d{7})$/.exec(s.replace(/[\s()+-]/g, ''));
  return m ? `0${m[1]}-${m[2]}` : s;
};
/** A registration number with a dash between its letters and digits: CCB37 or "CCB 37" prints as CCB-37; any other form as written. */
export const regNo = (v: string | null | undefined) => {
  const s = (v ?? '').trim();
  const m = /^([a-z]+)[\s-]*(\d+)$/i.exec(s);
  return m ? `${m[1]!.toUpperCase()}-${m[2]}` : s;
};
export const shortDate =(v: string | Date) => new Date(v).toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });

export function writer(doc: jsPDF) {
  return (s: string, x: number, y: number, o: { bold?: boolean; size?: number; color?: Rgb; align?: 'left' | 'right' | 'center'; max?: number } = {}) => {
    doc.setFont('helvetica', o.bold ? 'bold' : 'normal');
    doc.setFontSize(o.size ?? 9);
    doc.setTextColor(...(o.color ?? INK));
    doc.text(s, x, y, { align: o.align ?? 'left', maxWidth: o.max });
  };
}
export type Writer = ReturnType<typeof writer>;

/** A service of the schedule ("2nd service (5,000 km)"): always its own row, even when it is free, never folded into the included text. */
export const isScheduledServiceName = (d: string) => /^\d+(st|nd|rd|th) service\b/i.test(d.trim());

/** "a • b • c" for the checks and work a service includes (no charge), or '' when there are none. */
export function includedText(items: string[]): string {
  const names = [...new Set(items.map((i) => i.replace(/\s*\(free of charge\)\s*$/i, '').replace(/\s*\(included\)\s*$/i, '').trim()).filter(Boolean))];
  return names.length ? names.join(' • ') : '';
}

/** The checks and work a service includes (no charge): one line of text under the services, not a row each with zeros. Returns the next y. */
export function drawIncluded(doc: jsPDF, y: number, items: string[]): number {
  const names = includedText(items);
  if (!names) return y;
  const included = `Included in the service: ${names}`;
  const text = writer(doc);
  const lines = doc.splitTextToSize(included, W - 2) as string[];
  lines.forEach((l, i) => text(l, M + 1, y + i * 4.2, { size: 8.6, color: [70, 70, 70] }));
  return y + lines.length * 4.2 + 3;
}

/** "Ittehad Motors (An Ittehad Steel Company)", the address block and the brand logo on the right. Returns the next y. */
export async function drawWorkshopLetterhead(doc: jsPDF, brand: WorkshopBrand, width = W, opts: { service?: boolean } = {}): Promise<number> {
  const text = writer(doc);
  const logo = await loadImage(brand.logo);
  text('Ittehad Motors', M, 20, { bold: true, size: 21 });
  text('(An Ittehad Steel Company)', M, 28, { bold: true, size: 13 });
  let y = 36;
  for (const l of brand.addressLines) {
    text(l, M, y, { size: 8.5 });
    y += 4;
  }
  y += 3;
  text('For service appointments, please call', M, y, { bold: true, size: 8.5 });
  // The repair order (opts.service) gives the workshop's own appointment number.
  text((opts.service && brand.serviceAppointmentLine) || brand.appointmentLine, M, y + 4, { bold: true, size: 8.5 });
  if (logo) {
    const w = 70;
    const h = Math.min((logo.h / logo.w) * w, 22);
    const iw = (logo.w / logo.h) * h;
    doc.addImage(logo.data, 'JPEG', M + width - iw, 12, iw, h);
  }
  return y + 12;
}

export interface Col {
  h: string;
  w: number;
  a: 'left' | 'right' | 'center';
}

/**
 * A bordered table with a grey header row; returns the y under it. `rows` are plain cells (the first column wraps).
 * `size` is the font size of the cells (8.5) and `headerSize` of the header row (8.5); `sub` gives a row a second, smaller grey text under its first cell.
 */
export function drawTable(doc: jsPDF, y: number, cols: Col[], rows: string[][], opts: { pageTop?: number; bottom?: number; size?: number; headerSize?: number; sub?: (string | undefined)[]; /** Long text in the left-aligned columns goes on more lines (the first column always does). */ wrap?: boolean } = {}): number {
  const text = writer(doc);
  const bottom = opts.bottom ?? 280;
  const top = opts.pageTop ?? 16;
  const size = opts.size ?? 8.5;
  const headerSize = opts.headerSize ?? 8.5;
  const headerH = (headerSize / 8.5) * 6;
  // The space in a cell shrinks with the table.
  const pad = (headerSize / 8.5) * 1.6;
  const lineH = size * 0.46;
  const subSize = size - 0.5;
  const subLineH = subSize * 0.46;
  doc.setDrawColor(150, 150, 150);
  doc.setLineWidth(0.2);
  const header = () => {
    doc.setFillColor(238, 238, 238);
    doc.rect(M, y, W, headerH, 'FD');
    let x = M;
    for (const c of cols) {
      text(c.h, c.a === 'right' ? x + c.w - 1.5 : c.a === 'center' ? x + c.w / 2 : x + 1.5, y + headerH * 0.7, { bold: true, size: headerSize, align: c.a });
      x += c.w;
    }
    y += headerH;
  };
  header();
  rows.forEach((r, k) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(size);
    const first = doc.splitTextToSize(r[0] ?? '', cols[0]!.w - 3) as string[];
    const subText = opts.sub?.[k];
    doc.setFontSize(subSize);
    const second = subText ? (doc.splitTextToSize(subText, cols[0]!.w - 3) as string[]) : [];
    doc.setFontSize(size);
    const cells = cols.map((c, i) => (opts.wrap && i > 0 && c.a === 'left' ? (doc.splitTextToSize(r[i] ?? '', c.w - 3) as string[]) : [r[i] ?? '']));
    const h = Math.max(size * 0.61, Math.max(...cells.map((c) => c.length)) * lineH + (opts.wrap ? pad : 0), first.length * lineH + (second.length ? second.length * subLineH + 0.8 : 0) + pad);
    if (y + h > bottom) {
      doc.addPage();
      y = top;
      header();
    }
    const firstY = y + size * 0.45;
    let x = M;
    cols.forEach((c, i) => {
      doc.rect(x, y, c.w, h);
      if (i === 0) {
        first.forEach((l, n) => text(l, x + 1.5, firstY + n * lineH, { size }));
        const subY = firstY + (first.length - 1) * lineH + 0.8 + subLineH;
        second.forEach((l, n) => text(l, x + 1.5, subY + n * subLineH, { size: subSize, color: [125, 125, 125] }));
      } else cells[i]!.forEach((l, n) => text(l, c.a === 'right' ? x + c.w - 1.5 : c.a === 'center' ? x + c.w / 2 : x + 1.5, firstY + n * lineH, { size, align: c.a }));
      x += c.w;
    });
    y += h;
  });
  if (!rows.length) {
    doc.rect(M, y, W, 5.2);
    text('None', M + 1.5, y + 3.8, { size: 8.5, color: [120, 120, 120] });
    y += 5.2;
  }
  return y;
}

/** "Jetour Dashing 1.5 TCI": the model and variant without repeating the model name ("Jetour Dashing" + "Dashing 1.5 TCI"). */
export function carName(modelName: string | null | undefined, variant: string | null | undefined) {
  const name = (modelName ?? '').trim();
  const v = (variant ?? '').trim();
  if (!v) return name;
  const base = name.split(/\s+/).slice(-1)[0] ?? '';
  const prefix = name.slice(0, name.length - base.length).trim();
  // The variant names the model already: keep the brand in front of it.
  if (base && v.toLowerCase().startsWith(base.toLowerCase())) return [prefix, v].filter(Boolean).join(' ');
  return `${name} ${v}`.trim();
}

/**
 * Label / value pairs in columns, the value right after its label and wrapped inside its column: a long value (a car name,
 * a VIN) goes to a second line instead of running into the next column or row. Returns the y under the grid.
 */
export function fieldGrid(doc: jsPDF, y: number, rows: ([string, string] | null)[][], opts: { cols?: number; size?: number } = {}): number {
  const cols = opts.cols ?? 3;
  const colW = W / cols;
  const size = opts.size ?? 8.5;
  const text = writer(doc);
  for (const row of rows) {
    const laid = row.map((cell, i) => {
      if (!cell) return null;
      const [label, value] = cell;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(size);
      const labelW = doc.getTextWidth(label) + 2;
      const avail = colW - labelW - 4;
      doc.setFont('helvetica', 'normal');
      // A single long word (a VIN) is set a little smaller rather than cut.
      let s = size;
      const shown = value || '—';
      while (s > 6.5 && shown.split(/\s+/).some((w) => (doc.setFontSize(s), doc.getTextWidth(w)) > avail)) s -= 0.5;
      doc.setFontSize(s);
      const lines = doc.splitTextToSize(shown, avail) as string[];
      return { x: M + i * colW, label, labelW, lines, s };
    });
    const most = Math.max(1, ...laid.map((c) => c?.lines.length ?? 0));
    for (const c of laid) {
      if (!c) continue;
      text(c.label, c.x, y, { bold: true, size });
      c.lines.forEach((l, n) => text(l, c.x + c.labelW, y + n * 4, { size: c.s }));
    }
    y += most * 4 + 2.2;
  }
  return y;
}
