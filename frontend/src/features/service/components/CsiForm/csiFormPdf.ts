import type { jsPDF } from 'jspdf';
import { GREY_CELLS, RULES } from './csiFormLayout';

/** What the system knows about the job card, written on the form; anything empty stays a blank line to fill in by hand. */
export interface CsiFormData {
  jobCardNo: string;
  customerName: string;
  address: string;
  /** The customer's other phone number. */
  phone: string;
  mobile: string;
  email: string;
  city: string;
  /** The registration number, or the PBO number of a car not registered yet. */
  regNo: string;
  /** The car's model and variant, e.g. "Jetour T2 T2 i-DM PHEV": ticks its box. */
  car: string;
  modelYear: string;
  mileage: string;
  sellingDealer: string;
  purchaseDate: string;
}

export const CSI_VARIANTS = ['Dashing', 'X70 Plus', 'T2 i-DM'] as const;

/** The form's box for a car; none for a model the form does not list. */
export const csiVariant = (car: string): (typeof CSI_VARIANTS)[number] | null => {
  if (/\bdashing\b/i.test(car)) return 'Dashing';
  if (/\bx70\s*plus\b/i.test(car)) return 'X70 Plus';
  return /\bt2\b/i.test(car) && /\bi-?\s?dm\b/i.test(car) ? 'T2 i-DM' : null;
};

/**
 * Carlito (SIL Open Font License, public/fonts): the free font with Calibri's letter widths, the font of the Excel form.
 * Without it (the file cannot be loaded) the form is drawn in Helvetica.
 */
const fontData = new Map<string, string>();
async function loadFont(doc: jsPDF, style: 'normal' | 'bold'): Promise<boolean> {
  const file = `Carlito-${style === 'bold' ? 'Bold' : 'Regular'}.ttf`;
  try {
    if (!fontData.has(file)) {
      const res = await fetch(`/fonts/${file}`);
      if (!res.ok) return false;
      const bytes = new Uint8Array(await res.arrayBuffer());
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      fontData.set(file, btoa(bin));
    }
    doc.addFileToVFS(file, fontData.get(file)!);
    doc.addFont(file, 'Carlito', style);
    return true;
  } catch {
    return false;
  }
}

// The sheet was measured on a print 685.68 pt wide; on A4 landscape with the sheet's own margins (0.7" and 0.75") it is 741.09 wide.
const PAGE_W = 841.89;
const LEFT = 50.4;
const TOP = 54;
const K = (PAGE_W - 2 * LEFT) / 686.16;
const X = (x: number) => LEFT + (x - LEFT) * K;
const Y = (y: number) => TOP + (558 - y) * K;

// The sheet's text sizes as measured: 12 pt, 11 pt and 8 pt cells at the sheet's print scale.
const S12 = 6.36;
const S11 = 5.88;
const S8 = 4.2;

// The edges of the score columns (J to T of the sheet).
const COLS = [439.27, 465.19, 491.11, 522.67, 549.31, 575.98, 602.62, 629.26, 655.9, 682.54, 709.44, 736.2] as const;
const QUESTIONS_MID = (64.44 + 439.27) / 2;

/** The dealership's "CSI Form" (customer satisfaction interview), as its Excel sheet prints, with the customer and the car filled in. */
export async function buildCsiFormPdf(d: CsiFormData): Promise<{ doc: jsPDF; fileName: string }> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'landscape', compress: true });
  const loaded = await Promise.all([loadFont(doc, 'normal'), loadFont(doc, 'bold')]);
  const family = loaded.every(Boolean) ? 'Carlito' : 'helvetica';

  const font = (size: number, bold = false) => {
    doc.setFont(family, bold ? 'bold' : 'normal');
    doc.setFontSize(size * K);
  };
  const put = (s: string, x: number, y: number, o: { size?: number; bold?: boolean; align?: 'left' | 'center' | 'right' } = {}) => {
    font(o.size ?? S12, o.bold);
    doc.text(s, X(x), Y(y), { align: o.align ?? 'left' });
  };

  doc.setFillColor(191, 191, 191);
  for (const [x, y, w, h] of GREY_CELLS) doc.rect(X(x), Y(y + h), w * K, h * K, 'F');
  doc.setFillColor(0, 0, 0);
  for (const [x, y, w, h] of RULES) doc.rect(X(x), Y(y + h), w * K, h * K, 'F');
  doc.setTextColor(0, 0, 0);
  doc.setDrawColor(0, 0, 0);

  /** A label with its line of underscores (cut at `right`, as the sheet does) and the value written on the line. */
  const line = (label: string, underscores: number, x: number, y: number, value: string, right = Infinity) => {
    font(S12);
    const start = X(x) + doc.getTextWidth(label);
    const room = Math.min(underscores, Math.floor((X(right) - start) / doc.getTextWidth('_')));
    doc.text(label + '_'.repeat(room), X(x), Y(y));
    const text = value.replace(/\s+/g, ' ').trim();
    if (!text) return;
    const width = doc.getTextWidth('_') * room - 3;
    // A long value is set smaller to stay on its line, then on two lines, and only then cut.
    let size = S12;
    while (size > 4.6 && doc.getTextWidth(text) > width) font((size -= 0.1));
    if (doc.getTextWidth(text) <= width) return void doc.text(text, start + 2, Y(y) - 0.3);
    font(3.6);
    const lines = doc.splitTextToSize(text, width) as string[];
    if (lines.length === 1) return void doc.text(text, start + 2, Y(y) - 0.3);
    let second = lines[1] ?? '';
    if (lines.length > 2) {
      while (second && doc.getTextWidth(`${second}…`) > width) second = second.slice(0, -1);
      second += '…';
    }
    doc.text(lines[0]!, start + 2, Y(y + 3.5));
    doc.text(second, start + 2, Y(y) - 0.3);
  };
  /** An empty box (ticked when `on`) with its text. */
  const box = (label: string, x: number, y: number, o: { on?: boolean; size?: number; gap?: number } = {}) => {
    const s = 3.9 * K;
    const [bx, by] = [X(x + 0.95), Y(y + 3.35)];
    doc.setLineWidth(0.55 * K);
    doc.roundedRect(bx, by, s, s, 0.4, 0.4, 'S');
    if (o.on) {
      doc.setLineWidth(0.8 * K);
      doc.lines([[s * 0.28, s * 0.3], [s * 0.5, -s * 0.72]], bx + s * 0.12, by + s * 0.52);
    }
    put(label, x + (o.gap ?? 9.6), y, { size: o.size ?? S8 });
  };

  put('Aftersales', 132.12, 551.04);
  line('Dealership Name ', 47, 179.06, 551.04, '', 248);
  put('JETOUR ITTEHAD ISLAMABAD', 248.18, 551.04);
  put('Customer Information', 162.67, 534.24, { bold: true, align: 'center' });
  put('Vehicle Information', 505.24, 534.24, { bold: true, align: 'center' });

  const [c, v] = [65.76, 274.82];
  line('Customer Name: ', 44, c, 525.6, d.customerName, 219.9);
  line('Customer Address: ', 46, c, 516.84, d.address, 219.9);
  line('Customer Phone (Res): ', 29, c, 508.56, d.phone, 219.9);
  line('Office: ', 15, c, 500.28, '');
  line('Mobile: ', 20, c, 491.98, d.mobile);
  line('Email: ', 38, c, 483.7, d.email);
  put('Preferred Method of Contact', c, 475.42);
  const five = [65.52, 112.32, 150.62, 178.82, 221.3];
  ['Call', 'SMS', 'Land Line', 'Email', 'Direct Mail'].forEach((s, i) => box(s, five[i]!, 467.14));
  put('Preferred Time for Service Reminder', c, 458.86);
  // The third one is set smaller: its column is too narrow for it (the sheet cuts it off).
  ['10 AM', '10 AM  - 1 PM', '1 PM  - 5 PM', '5 PM  - 9 PM', 'Direct Mail'].forEach((s, i) => box(s, five[i]!, 450.58, { size: i === 2 ? 3.45 : S8 }));
  put('Customer Type', 247.28, 525.6, { align: 'center' });
  box('Walk In', 236.06, 516.84);
  box('Appointment', 231.26, 508.56);

  line('City of Interview:', 16, v, 525.6, d.city);
  line('Reg No/PBO No: ', 13, v, 516.84, d.regNo);
  line('Job Card No (Please attach a copy of RO Form): ', 33, v, 508.56, d.jobCardNo);
  put('Variant:', v, 500.28);
  const variant = csiVariant(d.car);
  CSI_VARIANTS.forEach((s, i) => box(s, 426.07, [500.28, 491.98, 483.7][i]!, { on: s === variant, size: S12, gap: 14.52 }));
  line('Model Year: ', 17, v, 491.98, d.modelYear);
  line('Mileage: ', 19, v, 483.7, d.mileage);
  line('Selling Dealer: ', 30, v, 475.42, d.sellingDealer);
  line('Purchase Date (Optional) ', 17, v, 467.14, d.purchaseDate);

  // The questions: number, text, then the scores across.
  const section = (s: string, y: number) => put(s, QUESTIONS_MID - 6.5, y, { bold: true, align: 'center' });
  const scale = (range: string, y: number, heads: [string, from: number, to: number][]) => {
    put(`I will ask a series of questions in which you requested to grade question on a scale of ${range}`, 245.08, y, { bold: true, align: 'center' });
    for (const [s, from, to] of heads) put(s, (COLS[from]! + COLS[to]!) / 2, y + 0.12, { bold: true, align: 'center' });
  };
  const question = (no: string, y: number, lines: string[], o: { size?: number; numberY?: number } = {}) => {
    put(no, 63.12, o.numberY ?? y, { size: S11, align: 'right' });
    lines.forEach((s, i) => put(s, c, y - i * (o.size === S12 ? 8.28 : 7.68), { size: o.size ?? S11 }));
  };
  /** The scores from `first` to 10, one to a column (the last takes what is left); on the right of the cell or in its middle, as on the sheet. */
  const scores = (first: 0 | 1, y: number, align: 'center' | 'right' = 'center') => {
    for (let n: number = first; n <= 10; n++) {
      const i = n - first;
      const to = n === 10 ? COLS[11] : COLS[i + 1]!;
      put(String(n), align === 'right' ? to - 1.4 : (COLS[i]! + to) / 2 - 0.1, y, { bold: true, align });
    }
  };

  scale('0-10', 428.38, [['Very Poor', 0, 3], ['Fair', 3, 5], ['Good', 5, 7], ['Very Good', 7, 9], ['Excellent', 9, 11]]);
  section('A - Loyalty Towards Service', 415.9);
  question('1', 408.46, ['How likely is it that you would recommend our outlet/ dealer to your family, friends or colleagues? '], { numberY: 407.62 });
  scores(0, 407.62, 'right');
  question('1.1a', 399.7, ['If your rating is between 7-10, do you have any heart touching experience/ positive experience during your recent visit that you would like to share with us?', 'If YES, please write below'], { numberY: 380.47 });
  question('1.1b', 352.15, ['If your rating is between 0-6, please tell us why you gave this score'], { numberY: 339.79 });
  question('2', 318.43, ['Likelihood of visiting the dealership again?']);
  scores(0, 318.07);
  scale('1-10', 310.27, [['Very Poor', 0, 2], ['Fair', 2, 4], ['Good', 4, 6], ['Very Good', 6, 8], ['Excellent', 8, 11]]);
  section('B - Service Initiation', 301.51);
  question('3', 288.67, ['Timeliness of handover process (time waiting to be greeted, time communicating with advisor, handover keys and complete initial paper work)']);
  scores(1, 288.31, 'right');
  section('C - Service Advisor', 274.75);
  question('4', 266.45, ['Attention and Courtesy of Service Advisor']);
  question('5', 258.17, ['Thoroughness of explanations by Service Advisor on work to be performed and charges before commencement of work']);
  question('6', 249.89, ['Thoroughness of explanations by Service Advisor on actual work performed and charges at the time of delivery']);
  put('D - Service Facility', 194.76, 241.61, { bold: true });
  question(
    '7',
    229.25,
    [
      'Comfort of waiting area / customer lounge at dealership/Can you tell us about any improvement in service area? (improvements are only asked',
      'when the rating is below 6) otherwise what did they like the most is being aksed from the customer',
    ],
    { size: S12, numberY: 215.93 },
  );
  section('E - Service Quality', 207.65);
  question('8', 199.37, ['How would you rate the overall quality of the repair work?']);
  section('F - Vehicle Delivery Experience', 191.09);
  question('9', 183.29, ['Was the Vehicle delivered on time?'], { size: S12, numberY: 182.93 });
  for (const y of [266.45, 258.17, 249.89, 215.93, 199.37, 182.93]) scores(1, y);

  return { doc, fileName: `CSI form ${d.jobCardNo}.pdf` };
}
