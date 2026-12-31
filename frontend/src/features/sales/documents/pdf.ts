import type { jsPDF } from 'jspdf';
import type { DeliveryNote, DocumentTemplate, LeaveDocument, PpfDocument, QuotationDocument } from '../salesApi';
import { PPF_COVERAGES, PPF_FINISHES, PPF_VOUCHER_FIELDS, ppfPackageText, type PpfVoucherField } from './labels';
import { ppfTier } from './ppfPrices';

/** Jetour Ittehad's logo ("JETOUR — Ittehad —"), which already carries the dealership's name. */
const JETOUR_LOGO = '/logo/jetour-ittehad-logo.png';
/** Dealership brand logos (public/logo), by dealership code prefix. */
const BRAND_LOGOS: [prefix: string, file: string][] = [
  ['HYD', '/logo/Hyundai-logo.png'],
  ['JET', JETOUR_LOGO],
  ['CSM', '/logo/CSM-Logo.png'],
];
/** Hyundai's blue horizontal logo (ellipse and wordmark side by side), for the quotation header. */
const HYUNDAI_WIDE_LOGO = '/logo/Hyundai-logo-wide.png';
/** The group's logo, top right on every document. */
const GROUP_LOGO = '/logo/Ittehad-logo.png';

/** 12240000 -> "12,240,000"; paisa only when there are any. */
const num = (v: string | number | null | undefined) => Number(v ?? 0).toLocaleString('en-PK', { maximumFractionDigits: 2 });
const pkr = (v: string | number | null | undefined) => `PKR ${num(v)}`;
/** dd-mm-yy, as on the dealership's forms (Pakistan time). */
const shortDate = (d: string | Date) => {
  const date = typeof d === 'string' && d.length === 10 ? new Date(`${d}T00:00:00+05:00`) : new Date(d);
  const [y, m, day] = date.toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' }).split('-');
  return `${day}-${m}-${y!.slice(2)}`;
};
const labelOf = (list: readonly { value: string; label: string }[], v: string) => list.find((o) => o.value === v)?.label ?? v;

// ---- Amount in words, Pakistani style (lakh / crore) ---------------------------------------
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
function below100(n: number) {
  return n < 20 ? ONES[n]! : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ''}`;
}
function below1000(n: number) {
  const h = Math.floor(n / 100);
  const r = n % 100;
  return [h ? `${ONES[h]} Hundred` : '', r ? below100(r) : ''].filter(Boolean).join(' ');
}
/** 9,350,000 -> "Ninety Three Lakh Fifty Thousand Rupees Only". */
export function amountInWords(amount: string | number): string {
  let rupees = Math.floor(Number(amount));
  const paisa = Math.round((Number(amount) - rupees) * 100);
  if (!rupees && !paisa) return 'Zero Rupees Only';
  const parts: string[] = [];
  for (const [size, name] of [
    [10_000_000, 'Crore'],
    [100_000, 'Lakh'],
    [1_000, 'Thousand'],
  ] as const) {
    const q = Math.floor(rupees / size);
    if (q) parts.push(`${q >= 100 ? amountInWords(q).replace(' Rupees Only', '') : below100(q)} ${name}`);
    rupees %= size;
  }
  if (rupees) parts.push(below1000(rupees));
  return `${parts.join(' ')} Rupees${paisa ? ` and ${below100(paisa)} Paisa` : ''} Only`;
}

// ---- Template text: **bold**, placeholders, "[Hybrid only]" lines ---------------------------------
export interface TemplateContext {
  vehicle: string;
  nonFilerTax: string | null;
  validityDays: number;
  deliveryStation: string;
  dealership: string;
  hybrid: boolean;
  /** The quotation's payment mode (Jetour's clauses). */
  paymentMode?: string;
  /** CSM's quotation: the advance (amount), the delivery period and the advance / balance percentages. */
  advance?: string;
  deliveryPeriod?: string;
  advancePercent?: string | null;
  balancePercent?: string | null;
}
const HYBRID_ONLY = /^\[hybrid only\]\s*/i;
/**
 * A template line ready to print, or null when it does not apply: "[Hybrid only]" lines for other
 * vehicles, and lines quoting {nonFilerTax} when no non-filer amount is set.
 */
export function fillTemplateLine(line: string, c: TemplateContext): string | null {
  if (HYBRID_ONLY.test(line) && !c.hybrid) return null;
  if (line.includes('{nonFilerTax}') && !c.nonFilerTax) return null;
  if ((line.includes('{advancePercent}') && !c.advancePercent) || (line.includes('{advance}') && !c.advance)) return null;
  return line
    .replace(HYBRID_ONLY, '')
    .replaceAll('{vehicle}', c.vehicle)
    .replaceAll('{nonFilerTax}', c.nonFilerTax ?? '')
    .replaceAll('{validityDays}', String(c.validityDays).padStart(2, '0'))
    .replaceAll('{validityDaysPlain}', String(c.validityDays))
    .replaceAll('{deliveryStation}', c.deliveryStation)
    .replaceAll('{dealership}', c.dealership)
    .replaceAll('{advancePercent}', c.advancePercent ?? '')
    .replaceAll('{balancePercent}', c.balancePercent ?? '')
    .replaceAll('{advance}', c.advance ?? '')
    .replaceAll('{deliveryPeriod}', c.deliveryPeriod ?? '')
    .replaceAll('{paymentMode}', c.paymentMode ?? '');
}

export type Img = { data: string; w: number; h: number };
/**
 * A logo ready for the PDF: scaled down to print size and flattened onto white as a JPEG, so
 * documents stay small (tens of KB) for WhatsApp / email. Null if the file is missing.
 */
export async function loadImage(src: string, crop?: { x: number; y: number; w: number; h: number }): Promise<Img | null> {
  try {
    const blob = await (await fetch(src)).blob();
    if (!blob.type.startsWith('image/')) return null;
    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((res, rej) => {
        const i = new Image();
        i.onload = () => res(i);
        i.onerror = rej;
        i.src = url;
      });
      // Optional crop (fractions of the image), e.g. a wordmark inside a square logo file.
      const sx = (crop?.x ?? 0) * img.naturalWidth;
      const sy = (crop?.y ?? 0) * img.naturalHeight;
      const sw = (crop?.w ?? 1) * img.naturalWidth;
      const sh = (crop?.h ?? 1) * img.naturalHeight;
      const scale = Math.min(1, 360 / Math.max(sw, sh));
      const w = Math.max(1, Math.round(sw * scale));
      const h = Math.max(1, Math.round(sh * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const g = canvas.getContext('2d')!;
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, w, h);
      g.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
      return { data: canvas.toDataURL('image/jpeg', 0.9), w, h };
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return null;
  }
}

const W = 210;
const M = 14; // page margin
const CW = W - 2 * M;
const ink = [17, 24, 39] as const;
const muted = [100, 116, 139] as const;
const rule = [120, 120, 120] as const;

/** A drawn document: its jsPDF and the file name to save it as. */
export interface BuiltPdf {
  doc: jsPDF;
  fileName: string;
}
const fileNameOf = (kind: string, no: string, customer: string) => `${kind} ${no} - ${customer}.pdf`.replace(/[\\/:*?"<>|]/g, '');

/** A page with a running cursor, a page-break helper and **bold** rich text. */
async function newPage(bottom = 284) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  doc.setTextColor(...ink);
  doc.setLineWidth(0.25);
  const page = {
    doc,
    y: 0,
    ensure(h: number) {
      if (page.y + h > bottom) {
        doc.addPage();
        page.y = 16;
      }
    },
    font(size: number, style: 'normal' | 'bold' | 'italic' = 'normal') {
      doc.setFont('helvetica', style);
      doc.setFontSize(size);
    },
    /** Wraps text with **bold** runs to `width`; returns the height used. */
    rich(text: string, x: number, width: number, size: number, lineH: number, baseBold = false) {
      const words: { t: string; b: boolean }[] = [];
      text.split('**').forEach((part, i) => {
        const b = baseBold !== (i % 2 === 1);
        for (const w of part.split(/\s+/).filter(Boolean)) words.push({ t: w, b });
      });
      const lines: { t: string; b: boolean }[][] = [[]];
      let lineW = 0;
      for (const w of words) {
        page.font(size, w.b ? 'bold' : 'normal');
        const ww = doc.getTextWidth(`${w.t} `);
        if (lineW + ww > width && lines.at(-1)!.length) {
          lines.push([]);
          lineW = 0;
        }
        lines.at(-1)!.push(w);
        lineW += ww;
      }
      for (const line of lines) {
        page.ensure(lineH);
        let cx = x;
        for (const w of line) {
          page.font(size, w.b ? 'bold' : 'normal');
          doc.text(w.t, cx, page.y);
          cx += doc.getTextWidth(`${w.t} `);
        }
        page.y += lineH;
      }
    },
  };
  return page;
}
type Page = Awaited<ReturnType<typeof newPage>>;

/**
 * The dealership's own stamp & signature (one image, from its quotations), used on the full page
 * until a stamp and signature are uploaded under Document formats.
 */
const DEFAULT_STAMP_SIGNATURE: [prefix: string, file: string][] = [
  ['HYD', '/logo/hyundai-islamabad-stamp-signature.png'],
  ['JET', '/logo/jetour-ittehad-stamp-signature.png'],
];
const defaultStampSignature = (code: string) => DEFAULT_STAMP_SIGNATURE.find(([prefix]) => code.startsWith(prefix))?.[1] ?? null;

/**
 * The full-page quotation (e.g. sent on WhatsApp): the dealership stamp with the Manager's signature
 * beside it, their top at `y` (or their bottom, with `fromBottom`), starting at `x` (side 'left') or
 * ending at it (side 'right'). Without uploaded images, `fallback` (a combined stamp & signature) is
 * used. Returns the height used.
 */
async function stampAndSignature(p: Page, t: DocumentTemplate, x: number, y: number, side: 'left' | 'right' = 'right', fallback: string | null = null, fromBottom = false, scale = 1): Promise<number> {
  const uploaded = !!(t.signatureImage || t.stampImage);
  const [sig, stamp] = await Promise.all([
    t.signatureImage ? loadImage(t.signatureImage) : null,
    t.stampImage ? loadImage(t.stampImage) : !uploaded && fallback ? loadImage(fallback) : null,
  ]);
  const fit = (img: Img | null, maxW: number, maxH: number) => {
    if (!img) return null;
    const s = Math.min(maxW / img.w, maxH / img.h);
    return { img, w: img.w * s, h: img.h * s };
  };
  // Stamp first, then the signature beside it (a fallback image already holds both).
  const parts = [fit(stamp, (uploaded ? 26 : 58) * scale, 26 * scale), fit(sig, 40 * scale, 15 * scale)].filter((v) => v !== null);
  if (!parts.length) return 0;
  const gap = 3;
  const total = parts.reduce((s, v) => s + v.w, 0) + gap * (parts.length - 1);
  const tallest = Math.max(...parts.map((v) => v.h));
  let left = side === 'left' ? x : x - total;
  if (fromBottom) y -= tallest;
  for (const v of parts) {
    // Bottom-aligned, like a signature over a stamp line.
    p.doc.addImage(v.img.data, 'JPEG', left, y + tallest - v.h, v.w, v.h);
    left += v.w + gap;
  }
  return tallest;
}

/**
 * The dealership's brand logo top left with the company name under it; the Ittehad logo top right
 * with the tagline and address under it (the dealership's format).
 */
async function letterhead(p: Page, code: string, t: DocumentTemplate, opts: { website?: boolean } = {}) {
  const { doc } = p;
  const file = BRAND_LOGOS.find(([prefix]) => code.startsWith(prefix))?.[1];
  const [logo, group] = await Promise.all([file ? loadImage(file) : null, loadImage(GROUP_LOGO)]);
  if (logo) {
    const s = Math.min(50 / logo.w, 14 / logo.h);
    doc.addImage(logo.data, 'JPEG', M, 8 + (14 - logo.h * s) / 2, logo.w * s, logo.h * s);
  }
  if (group) {
    const s = Math.min(44 / group.w, 14 / group.h);
    doc.addImage(group.data, 'JPEG', W - M - group.w * s, 8 + (14 - group.h * s) / 2, group.w * s, group.h * s);
  }
  // Jetour Ittehad's logo already names the dealership: no name under it.
  if (!(logo && code.startsWith('JET'))) {
    p.font(13, 'bold');
    doc.text(t.companyName, M, 30);
  }
  const x = 120;
  let y = group ? 27 : 20;
  // A tagline that is a web address (Jetour's www.ittehadmotors.com) is left off where not wanted.
  const tagline = opts.website === false && t.tagline && /(www\.|https?:\/\/|\.com\b)/i.test(t.tagline) ? null : t.tagline;
  if (tagline) {
    p.font(12);
    doc.text(tagline, x, y);
    y += 5;
  }
  p.font(8);
  for (const l of [t.address, t.phone && `Tel: ${t.phone}`, t.email && `E-mail: ${t.email}`].filter(Boolean) as string[]) {
    for (const part of doc.splitTextToSize(l, W - M - x) as string[]) {
      doc.text(part, x + 2, y);
      y += 3.8;
    }
  }
  p.y = Math.max(38, y + 2);
}

/**
 * Hyundai Islamabad's quotation header: the Hyundai logo top left; top right the company name, "(An Ittehad Steel Company)"
 * and the address, phone and e-mail. Leaves the cursor below it.
 */
async function hyundaiHeader(p: Page, t: DocumentTemplate) {
  const { doc } = p;
  const file = HYUNDAI_WIDE_LOGO;
  const logo = file ? await loadImage(file) : null;
  if (logo) {
    const s = Math.min(55 / logo.w, 11 / logo.h);
    doc.addImage(logo.data, 'JPEG', M, 12, logo.w * s, logo.h * s);
  }
  const x = 131;
  p.font(19, 'bold');
  doc.text(t.companyName, x, 21);
  let y = 28;
  if (t.tagline) {
    p.font(14);
    doc.text(t.tagline, x, y);
    y += 4.7;
  }
  p.font(9);
  for (const l of [t.address, t.phone && `Tel: ${t.phone}`, t.email && `E-mail: ${t.email}`].filter(Boolean) as string[]) {
    for (const part of doc.splitTextToSize(l, W - M - x + 4) as string[]) {
      doc.text(part, x, y);
      y += 4.1;
    }
  }
  p.y = Math.max(46, y + 3);
}

/** Small reference and page numbers at the foot of every page. */
function footer(p: Page, ref: string) {
  const pages = p.doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    p.doc.setPage(i);
    p.font(7);
    p.doc.setTextColor(...muted);
    p.doc.text(`${ref}${pages > 1 ? `   ·   Page ${i} of ${pages}` : ''}`, W / 2, 292, { align: 'center' });
    p.doc.setTextColor(...ink);
  }
}

/**
 * The Ref on the quotation: Hyundai's "HI/<variant code>/<dd-mm-yy>" when the format has a Ref prefix
 * and a variant code was picked; otherwise the quotation number.
 */
export function quotationRef(q: Pick<QuotationDocument, 'template' | 'variantCode' | 'issuedAt' | 'quotationNo'>) {
  const prefix = q.template.refPrefix?.trim();
  return prefix && q.variantCode ? `${prefix}/${q.variantCode}/${shortDate(q.issuedAt)}` : q.quotationNo;
}

/**
 * Hyundai's quotation layout, used by every dealership with its own logo and format. Always one page,
 * like the dealership's own quotation: when a format has more terms than fit, the terms text is set
 * a little smaller until it does.
 */
/**
 * Printing on the dealership's pre-printed letterhead (Hyundai Islamabad, Jetour Ittehad): no logos,
 * address or footer; the content sits between the paper's printed header (top LETTERHEAD_TOP mm) and
 * its printed footer (from LETTERHEAD_BOTTOM mm).
 */
export const LETTERHEAD_TOP = 52;
export const LETTERHEAD_BOTTOM = 255;
/** Whether the dealership prints its quotations on letterhead paper. */
export const usesLetterhead = (code: string) => code.startsWith('HYD') || code.startsWith('JET') || code.startsWith('CSM');

export async function buildQuotationPdf(q: QuotationDocument, opts: { letterhead?: boolean } = {}): Promise<BuiltPdf> {
  let built: BuiltPdf | null = null;
  const letterheadPaper = opts.letterhead ?? false;
  // Jetour Ittehad prints its own quotation layout (one format for every Jetour model).
  const draw = isJetour(q) ? drawJetourQuotation : isCsm(q) ? drawCsmQuotation : drawQuotation;
  // Hyundai's: the clauses are in sections and keep their size; when the page is too full the table is made smaller, step by step.
  if ((draw === drawQuotation || draw === drawJetourQuotation) && hasSectionedTerms(q)) {
    // 1. the table gets smaller; 2. then the stamp and signature; 3. only then the clause text.
    const steps: [number, number, number][] = [
      ...[1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1, 0].map((ts): [number, number, number] => [ts, 1, 1]),
      [0, 0.9, 1], [0, 0.8, 1], [0, 0.7, 1], [0, 0.6, 1],
      ...[0.97, 0.94, 0.91, 0.88, 0.85, 0.82].map((k): [number, number, number] => [0, 0.6, k]),
    ];
    // Jetour: when the page has room, the clause text is set a little larger (the largest size that still fits one page).
    if (draw === drawJetourQuotation) steps.unshift([1, 1, 1.3], [1, 1, 1.24], [1, 1, 1.2], [1, 1, 1.16], [1, 1, 1.12], [1, 1, 1.08], [1, 1, 1.04]);
    for (const [ts, stamp, k] of steps) {
      built = await draw(q, k, letterheadPaper, ts, stamp);
      if (built.doc.getNumberOfPages() === 1) break;
    }
    return built!;
  }
  for (const k of [1, 0.94, 0.88, 0.82, 0.76, 0.7, 0.64]) {
    built = await draw(q, k, letterheadPaper);
    if (built.doc.getNumberOfPages() === 1) break;
  }
  return built!;
}

/** Draws the quotation; `k` scales the terms text (1 = normal size). */
async function drawQuotation(q: QuotationDocument, k: number, letterheadPaper = false, ts = 1, stampScale = 1): Promise<BuiltPdf> {
  const p = await newPage(letterheadPaper ? LETTERHEAD_BOTTOM : 284);
  const { doc } = p;
  const t = q.template;
  // On letterhead paper the header is already printed: start below it.
  if (letterheadPaper) p.y = LETTERHEAD_TOP;
  else if (q.dealership.code.startsWith('HYD')) await hyundaiHeader(p, t);
  else await letterhead(p, q.dealership.code, t);

  const modelName = q.vehicle.model.replace(new RegExp(`^${q.dealership.brand}\\s+`, 'i'), '');
  // A variant code's description is already the full vehicle line (e.g. "TUCSON HEV 1598CC 6A/T AWD SIGNATURE").
  const description = q.variantCode && q.vehicle.variant ? q.vehicle.variant : [modelName, q.vehicle.variant].filter(Boolean).join(' ').toUpperCase();
  const issued = new Date(q.issuedAt);
  const validityDays = Math.max(1, Math.round((Date.parse(`${q.validUntil}T00:00:00+05:00`) - Date.parse(`${issued.toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' })}T00:00:00+05:00`)) / 86400_000));
  const ctx: TemplateContext = {
    vehicle: description,
    nonFilerTax: q.pricing.withholdingTaxNonFiler ? num(q.pricing.withholdingTaxNonFiler) : null,
    validityDays,
    deliveryStation: t.deliveryStation ?? q.dealership.name,
    dealership: q.dealership.name,
    hybrid: /HYBRID|\bHEV\b/i.test(`${q.vehicle.model} ${q.vehicle.variant ?? ''}`),
  };

  // ---- Title row and table -----------------------------------------------------------------------
  const cols = [16, 86, 18, 31, 31];
  const xs = cols.reduce<number[]>((a, w, i) => [...a, a[i]! + w], [M]);
  // "QUOTATION" and the date are above the table, not in it.
  p.y = Math.max(p.y, 40);
  p.font(16, 'bold');
  doc.text('QUOTATION', W / 2, p.y + 5, { align: 'center' });
  p.font(9, 'bold');
  doc.text(`Date: ${shortDate(q.issuedAt)}`, W - M - 1, p.y + 5, { align: 'right' });
  p.y += 8 + 2 * ts;

  const centre = (text: string, col: number, y: number, span = 1) => doc.text(text, (xs[col]! + xs[col + span]!) / 2, y, { align: 'center' });
  const rowBox = (h: number, merge: number[] = []) => {
    doc.rect(M, p.y, CW, h);
    for (let i = 1; i < cols.length; i++) if (!merge.includes(i)) doc.line(xs[i]!, p.y, xs[i]!, p.y + h);
  };

  doc.setDrawColor(175, 175, 175);
  // To / Ref
  p.font(10, 'bold');
  const toLines = doc.splitTextToSize(q.billTo || q.customer.name, cols[1]! - 4) as string[];
  const toH = Math.max(7 + 4 * ts, 3 + toLines.length * 4.6 * (0.6 + 0.4 * ts));
  rowBox(toH, [4]);
  p.font(8);
  doc.text('To:', xs[0]! + 2, p.y + toH - 3);
  doc.text('Ref:', xs[2]! + 2, p.y + toH - 3);
  p.font(10, 'bold');
  toLines.forEach((l, i) => centre(l, 1, p.y + (toH - toLines.length * 4.6) / 2 + 3.6 + i * 4.6));
  p.font(8.5, 'bold');
  doc.text(quotationRef(q), W - M - 2, p.y + toH - 3, { align: 'right' });
  p.y += toH;

  // Header
  const hh = 4.5 + 2.5 * ts;
  rowBox(hh);
  p.font(7.5, 'bold');
  ['SR', 'VEHICLE DESCRIPTION', 'QTY', 'UNIT PRICE (Rs.)', 'TOTAL PRICE (Rs.)'].forEach((h, i) => centre(h, i, p.y + hh / 2 + 1.3));
  p.y += hh;

  // Items: the vehicle, then discount / freight / withholding tax when quoted.
  const qty = q.pricing.quantity;
  const items: [string, number][] = [[description, Number(q.pricing.unitPrice)]];
  if (Number(q.pricing.discount) > 0) items.push(['LESS: DISCOUNT', -Number(q.pricing.discount)]);
  // A charge left empty has no row; one entered as 0 prints with 0.
  if (q.pricing.freightInsurance != null && q.pricing.freightInsurance !== '') items.push([freightLabel(q), Number(q.pricing.freightInsurance)]);
  if (q.pricing.nevLevy != null && q.pricing.nevLevy !== '') items.push(['NEV LEVY', Number(q.pricing.nevLevy)]);
  if (q.pricing.withholdingTax != null && q.pricing.withholdingTax !== '') items.push([q.pricing.taxStatus === 'non_filer' ? 'Withholding Tax (Non-Filer)' : 'Withholding Tax (Filer)', Number(q.pricing.withholdingTax)]);
  if (q.pricing.cvt != null && q.pricing.cvt !== '') items.push(['CVT (1%)', Number(q.pricing.cvt)]);
  items.forEach(([label, unit], i) => {
    p.font(8.5);
    const lines = doc.splitTextToSize(label, cols[1]! - 4) as string[];
    const sub = i === 0 && q.vehicle.color ? `Colour: ${q.vehicle.color}` : null;
    const h = Math.max(5.2 + 3.3 * ts, 1 + 2.5 * ts + (lines.length + (sub ? 1 : 0)) * 4);
    rowBox(h);
    const mid = p.y + h / 2 + 1.2;
    centre(String(i + 1), 0, mid);
    lines.forEach((l, k) => centre(l, 1, mid - ((lines.length + (sub ? 1 : 0) - 1) * 4) / 2 + k * 4));
    if (sub) {
      p.font(7.5);
      doc.setTextColor(...muted);
      centre(sub, 1, mid - ((lines.length) * 4) / 2 + lines.length * 4);
      doc.setTextColor(...ink);
      p.font(8.5);
    }
    centre(String(qty), 2, mid);
    centre(num(unit), 3, mid);
    centre(num(unit * qty), 4, mid);
    p.y += h;
  });
  const th = 5.2 + 2.8 * ts;
  rowBox(th);
  p.font(9, 'bold');
  centre('TOTAL', 1, p.y + th / 2 + 1.5);
  centre(num(items.reduce((s, [, u]) => s + u, 0)), 3, p.y + th / 2 + 1.5);
  centre(num(q.pricing.total), 4, p.y + th / 2 + 1.5);
  p.y += th;
  if (t.standardEquipment) {
    p.font(8, 'bold');
    doc.text(`Standard Equipment: ${t.standardEquipment}`, W - M, p.y + 4, { align: 'right' });
  }
  p.y += 4 + 4 * ts;

  // ---- Terms & conditions ------------------------------------------------------------------------
  if (hasSectionedTerms(q)) {
    drawSectionedTerms(p, q, ctx, k, true);
    if (q.notes) {
      p.font(9 * k);
      p.rich(`**Note:** ${q.notes}`, M + 4, CW - 8, 9 * k, 4 * k);
    }
  } else {
  p.font(8.5 * k, 'bold');
  doc.text('TERMS & CONDITIONS:', M, p.y);
  p.y += 4.4 * k;
  const deliveryDays = q.deliveryDays ?? t.defaultDeliveryDays;
  if (deliveryDays != null) {
    doc.text(`Tentative Delivery Period: ${deliveryDays} Days`, M, p.y);
    p.y += 4 * k;
  }
  for (const l of t.deliveryNotes) {
    const line = fillTemplateLine(l, ctx);
    if (line) p.rich(line, M + 10, CW - 10, 7.8 * k, 3.6 * k);
  }
  const boldLines = [
    `Validity of Quotation: ${String(validityDays).padStart(2, '0')} Calendar days`,
    ctx.deliveryStation && `Delivery Station: ${ctx.deliveryStation}`,
    (q.paymentMode || t.defaultPaymentMode) && `Payment Mode: ${q.paymentMode || t.defaultPaymentMode}`,
    t.highlightLine,
  ].filter(Boolean) as string[];
  for (const l of boldLines) p.rich(l, M + 3, CW - 3, 8.3 * k, 4.1 * k, true);
  p.y += 0.6 * k;

  const bullet = (text: string, bold = false) => {
    p.ensure(4);
    p.font(8 * k, 'bold');
    doc.text('•', M + 1, p.y);
    p.rich(text, M + 5, CW - 5, (bold ? 8.3 : 7.5) * k, (bold ? 4 : 3.35) * k, bold);
    p.y += 0.45 * k;
  };
  for (const l of t.terms) {
    const line = fillTemplateLine(l, ctx);
    if (line) bullet(line);
  }
  if (q.notes) bullet(`**Note:** ${q.notes}`);
  for (const l of t.closingLines) {
    const line = fillTemplateLine(l, ctx);
    if (line) bullet(line, true);
  }
  }

  // ---- Sign-off (and who prepared it) -------------------------------------------------------------
  p.y += 4.5;
  // Full page: the stamp and the Manager's signature, a rule, then the sign-off under them (on
  // letterhead paper the sign-off is printed and the stamp and signature are added by hand).
  const fallback = defaultStampSignature(q.dealership.code);
  const withStamp = !letterheadPaper && !!(t.signatureImage || t.stampImage || fallback);
  p.ensure(withStamp ? 48 * stampScale : 12);
  const top = p.y;
  p.font(8);
  doc.setTextColor(...muted);
  doc.text(`Prepared by: ${q.salesperson.name}${q.salesperson.phone ? `  ·  ${q.salesperson.phone}` : ''}`, W - M, top, { align: 'right' });
  if (q.orderNo) doc.text(`Order: ${q.orderNo}`, W - M, top + 4.5, { align: 'right' });
  doc.setTextColor(...ink);
  if (withStamp) {
    const used = await stampAndSignature(p, t, M + 2, top, 'left', fallback, false, stampScale);
    p.y = top + used + 5;
    doc.setDrawColor(200, 200, 200);
    doc.line(M, p.y, W - M, p.y);
    doc.setDrawColor(0, 0, 0);
    p.y += 6;
  }
  if (!letterheadPaper) {
    t.signOff.forEach((l, i) => {
      p.font(i === 0 ? 9 : 10, i === 0 ? 'normal' : 'bold');
      doc.text(l, M, p.y);
      p.y += 4.5;
    });
  }

  if (!letterheadPaper) footer(p, q.quotationNo);
  doc.setProperties({ title: `Quotation ${q.quotationNo}`, subject: `${description} for ${q.billTo || q.customer.name}`, author: t.companyName });
  return { doc, fileName: fileNameOf('Quotation', q.quotationNo, q.customer.name) };
}

// ---- Jetour Ittehad's quotation ------------------------------------------------------------------
const isJetour = (q: QuotationDocument) => q.dealership.brand === 'Jetour' || q.dealership.code.startsWith('JET');
/** The format is written as sections ("# Heading", "- bullet" clauses): Jetour's and Hyundai's, drawn in the same layout. */
export const hasSectionedTerms = (q: QuotationDocument) => isJetour(q) || q.template.terms.some((l) => l.startsWith('# '));
/** The vehicle as the new quotation writes it: Jetour's own line, or the brand and the variant's description ("HYUNDAI PORTER H-100 2.6L DIESEL DECKLESS (WITH AC)"). */
export function quotationVehicleLine(q: QuotationDocument) {
  if (isJetour(q)) return jetourVehicleLine(q.vehicle.model, q.vehicle.variant, q.dealership.brand);
  const modelName = q.vehicle.model.replace(new RegExp(`^${q.dealership.brand}\\s+`, 'i'), '');
  const text = (q.variantCode && q.vehicle.variant ? q.vehicle.variant : [modelName, q.vehicle.variant].filter(Boolean).join(' ')).toUpperCase();
  const brand = q.dealership.brand.toUpperCase();
  return text.startsWith(brand) ? text : `${brand} ${text}`;
}
/** Jetour: the "Standard Equipment" line goes inside the vehicle cell only when an interior colour is entered; otherwise it stays under the table, on the right. */
export const standardEquipmentInTable = (q: Pick<QuotationDocument, 'interiorColor'>) => !!q.interiorColor;

/** Jetour: "Exterior: White, Interior: Black" when a colour was entered (either or both), else null. */
export function quotationColourLine(q: Pick<QuotationDocument, 'vehicle' | 'interiorColor'>) {
  const parts = [q.vehicle.color && `Exterior: ${q.vehicle.color}`, q.interiorColor && `Interior: ${q.interiorColor}`].filter(Boolean) as string[];
  return parts.length ? parts.join(', ') : null;
}
/** "Employee Name: X | Employee ID: Y" for a customer who asked for it on the quotation (either part may be missing); else null. */
export function quotationEmployeeLine(q: Pick<QuotationDocument, 'employeeName' | 'employeeNo'>) {
  const parts = [q.employeeName && `Employee Name: ${q.employeeName}`, q.employeeNo && `Employee ID: ${q.employeeNo}`].filter(Boolean) as string[];
  return parts.length ? parts.join('   |   ') : null;
}
/** The freight row: a truck's is its transportation charges. */
export const freightLabel = (q: QuotationDocument) => (/porter/i.test(q.vehicle.model) ? 'TRANSPORTATION CHARGES' : 'FREIGHT AND TRANSIT INSURANCE');
/**
 * The clauses of a format written in sections: "# Heading" lines, "- bullet" lines and plain lines (all **bold**-aware),
 * under "TERMS & CONDITIONS:". {deliveryPeriod} is the delivery period typed on the quotation (the line is left out when
 * empty) and {paymentMode} its payment mode.
 */
function drawSectionedTerms(p: Page, q: QuotationDocument, ctx: TemplateContext, k: number, big = false) {
  const { doc } = p;
  const t = q.template;
  ctx.paymentMode = (q.paymentMode || t.defaultPaymentMode || '').trim();
  ctx.deliveryPeriod = q.deliveryPeriod?.trim() || undefined;
  const [head, body, headGap, bodyGap] = big ? [10.6, 10, 4.6, 4.0] : [8.8, 8.6, 4.3, 3.9];
  p.font((big ? 11 : 9) * k, 'bold');
  doc.text('TERMS & CONDITIONS:', M + 1, p.y);
  p.y += 5.4 * k;
  for (const raw of t.terms) {
    if (raw.includes('{deliveryPeriod}') && !ctx.deliveryPeriod) continue;
    const line = fillTemplateLine(raw, ctx);
    if (!line) continue;
    if (line.startsWith('# ')) {
      p.y += 0.6 * k;
      p.rich(line.slice(2), M + 4, CW - 8, head * k, headGap * k, true);
    } else if (line.startsWith('- ')) {
      p.ensure(4 * k);
      p.font(body * k);
      doc.text('\u2022', M + 10, p.y);
      p.rich(line.slice(2), M + 15, CW - 19, body * k, bodyGap * k);
    } else {
      p.rich(line, M + 4, CW - 8, head * k, (headGap + 0.2) * k);
    }
  }
  p.y += 2 * k;
}
/** The green of the Ittehad Motors logo, for the dealership name on the letterhead. */
const ITTEHAD_GREEN = [16, 118, 56] as const;
/** dd-mm-yyyy, as on Jetour's quotations (Pakistan time). */
const longDate = (d: string | Date) => {
  const [y, m, day] = new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' }).split('-');
  return `${day}-${m}-${y}`;
};

/**
 * The vehicle line as Jetour writes it: "JETOUR DASHING 1.5 TCI", "JETOUR T2 i-DM PHEV" (the variant,
 * with the model when the variant does not name it; "i-DM" keeps its case).
 */
export function jetourVehicleLine(model: string, variant: string | null | undefined, brand = 'Jetour') {
  const name = model.replace(new RegExp(`^${brand}\\s+`, 'i'), '');
  const v = variant?.trim();
  const base = !v ? name : v.toLowerCase().startsWith(name.toLowerCase()) ? v : `${name} ${v}`;
  return `JETOUR ${base.toUpperCase().replace(/\bI-DM\b/g, 'i-DM')}`;
}

/** The small dark icons before the letterhead's address, phone and e-mail lines (drawn with shapes, about 3.4 mm). */
function jetourIcon(doc: Page['doc'], kind: 'pin' | 'phone' | 'mail' | 'dot', cx: number, cy: number) {
  doc.setFillColor(70, 70, 70);
  doc.setDrawColor(70, 70, 70);
  if (kind === 'pin') {
    doc.circle(cx, cy - 0.5, 1.35, 'F');
    doc.triangle(cx - 1.2, cy + 0.25, cx + 1.2, cy + 0.25, cx, cy + 1.95, 'F');
    doc.setFillColor(255, 255, 255);
    doc.circle(cx, cy - 0.5, 0.5, 'F');
  } else if (kind === 'phone') {
    doc.roundedRect(cx - 1, cy - 1.6, 2, 3.2, 0.4, 0.4, 'F');
    doc.setFillColor(255, 255, 255);
    doc.rect(cx - 0.7, cy - 1.15, 1.4, 1.9, 'F');
    doc.circle(cx, cy + 1.05, 0.2, 'F');
  } else if (kind === 'mail') {
    doc.rect(cx - 1.6, cy - 1.05, 3.2, 2.1, 'F');
    doc.setDrawColor(255, 255, 255);
    doc.setLineWidth(0.25);
    doc.line(cx - 1.6, cy - 1.05, cx, cy + 0.25);
    doc.line(cx + 1.6, cy - 1.05, cx, cy + 0.25);
    doc.setLineWidth(0.25);
  } else {
    doc.circle(cx, cy, 1.5, 'F');
  }
  doc.setFillColor(0, 0, 0);
  doc.setDrawColor(0, 0, 0);
}

/**
 * Jetour Ittehad's layout (its Dashing / X70 and T2 i-DM quotations): letterhead with the contact
 * lines and the JETOUR logo, QUOTATION with the date, the quotation's note under it, the bill-to name
 * heading the table, "EX FACTORY (colour)" under the vehicle, an optional booking price row, the terms
 * as paragraphs and "Owned & Operated by: Ittehad Motors" with a stamp & signature space (no stamp).
 */
async function drawJetourQuotation(q: QuotationDocument, k: number, letterheadPaper = false, ts = 1, stampScale = 1): Promise<BuiltPdf> {
  const p = await newPage(letterheadPaper ? LETTERHEAD_BOTTOM : 284);
  const { doc } = p;
  const t = q.template;
  const [wordmark, group] = letterheadPaper ? [null, null] : await Promise.all([loadImage(BRAND_LOGOS.find(([prefix]) => q.dealership.code.startsWith(prefix))?.[1] ?? JETOUR_LOGO), loadImage(GROUP_LOGO)]);

  // ---- Letterhead (printed on the paper when using letterhead paper) -------------------------------
  let ruleY = LETTERHEAD_TOP - 12;
  if (!letterheadPaper) {
  p.font(17, 'bold');
  doc.setTextColor(...ITTEHAD_GREEN);
  doc.text(t.companyName, M + 1, 17);
  doc.setTextColor(...ink);
  let y = 23;
  const contact = [t.address, t.phone, t.email, t.tagline].filter(Boolean) as string[];
  for (const line of contact) {
    // An icon for the address (location pin), the phone and the e-mail; any other line keeps the dot.
    jetourIcon(doc, line === t.address ? 'pin' : line === t.phone ? 'phone' : line === t.email ? 'mail' : 'dot', M + 2.6, y - 1.1);
    p.font(8.5, 'bold');
    const parts = doc.splitTextToSize(line, 72) as string[];
    parts.forEach((part, i) => doc.text(part, M + 6, y + i * 3.9));
    y += parts.length * 3.9 + 0.8;
  }
  // Top right: the Jetour Ittehad logo.
  if (wordmark) {
    const w = 58;
    const h = (wordmark.h / wordmark.w) * w;
    doc.addImage(wordmark.data, 'JPEG', W - M - w, 13, w, h);
  }
  ruleY = Math.max(y, 38);
  doc.setDrawColor(...rule);
  doc.line(M, ruleY, W - M, ruleY);
  doc.setDrawColor(0, 0, 0);
  }

  // ---- Title, date and the quotation's note -------------------------------------------------------------
  p.y = ruleY + 8 + 6 * ts;
  p.font(16, 'bold');
  doc.text('QUOTATION', W / 2, p.y, { align: 'center' });
  p.y += 8 + 4 * ts;
  p.font(9, 'bold');
  // The date sits a little lower than the customer name line, nearer the table.
  doc.text(`Date: ${longDate(q.issuedAt)}`, W - M - 2, p.y + 3.5, { align: 'right' });
  // Left, level with the date: the customer, and the name the quotation is required for (when typed).
  // "Customer Name:" in dark grey, the name itself in black and underlined.
  p.font(10.5, 'bold');
  const label = 'Customer Name: ';
  doc.setTextColor(85, 85, 85);
  // A little lower than the date line's start, so the name sits further from the QUOTATION title.
  const nameY = p.y + 2;
  doc.text(label, M + 1, nameY);
  doc.setTextColor(...ink);
  const nameX = M + 1 + doc.getTextWidth(label);
  // A long name never runs into the date or off the page: the first line stops before the date, the rest wrap below.
  const nameLines = (() => {
    const first = (doc.splitTextToSize(q.customer.name, W - M - 40 - nameX) as string[])[0] ?? '';
    const rest = q.customer.name.slice(first.length).trim();
    return [first, ...(rest ? (doc.splitTextToSize(rest, CW - 2) as string[]) : [])];
  })();
  doc.setLineWidth(0.3);
  nameLines.forEach((line, i) => {
    const x = i === 0 ? nameX : M + 1;
    const y = nameY + i * 5;
    doc.text(line, x, y);
    doc.line(x, y + 1, x + doc.getTextWidth(line), y + 1);
  });
  doc.setLineWidth(0.25);
  p.y += (nameLines.length - 1) * 5;
  if (q.billTo && q.billTo.trim() && q.billTo.trim() !== q.customer.name.trim()) {
    p.y += 5;
    const forLabel = 'Quotation required for: ';
    doc.setTextColor(85, 85, 85);
    doc.text(forLabel, M + 1, p.y + 2);
    doc.setTextColor(...ink);
    doc.text(q.billTo.trim(), M + 1 + doc.getTextWidth(forLabel), p.y + 2);
  }
  p.y += 6 + 3 * ts;
  if (q.notes) {
    p.font(11.5);
    for (const l of doc.splitTextToSize(`Note: ${q.notes}`, CW - 20) as string[]) {
      doc.text(l, W / 2, p.y, { align: 'center' });
      p.y += 5;
    }
    p.y += 1;
  }

  // ---- Table ---------------------------------------------------------------------------------------------
  const cols = [14, 82, 18, 34, 34];
  const xs = cols.reduce<number[]>((a, w, i) => [...a, a[i]! + w], [M]);
  const centre = (text: string, col: number, yy: number) => doc.text(text, (xs[col]! + xs[col + 1]!) / 2, yy, { align: 'center' });
  const rowBox = (h: number) => {
    doc.rect(M, p.y, CW, h);
    for (let i = 1; i < cols.length; i++) doc.line(xs[i]!, p.y, xs[i]!, p.y + h);
  };

  // Header: the bill-to name (e.g. the bank on the customer's account) heads the description column.
  // A larger text size (k above 1) also makes the table rows a little taller.
  const grow = Math.max(1, k);
  const headH = (6.2 + 3 * ts) * grow;
  rowBox(headH);
  p.font(9, 'bold');
  const hMid = p.y + headH / 2 + 1.4;
  centre('SR', 0, hMid);
  centre('VEHICLE DESCRIPTION', 1, hMid);
  centre('QTY', 2, hMid);
  centre('UNIT PRICE (Rs.)', 3, hMid);
  centre('TOTAL PRICE (Rs.)', 4, hMid);
  p.y += headH;

  const vehicleLine = quotationVehicleLine(q);
  const qty = q.pricing.quantity;
  const items: [string, number][] = [[vehicleLine, Number(q.pricing.unitPrice)]];
  if (Number(q.pricing.discount) > 0) items.push(['LESS: DISCOUNT', -Number(q.pricing.discount)]);
  // A charge left empty has no row; one entered as 0 prints with 0.
  if (q.pricing.freightInsurance != null && q.pricing.freightInsurance !== '') items.push([freightLabel(q), Number(q.pricing.freightInsurance)]);
  if (q.pricing.nevLevy != null && q.pricing.nevLevy !== '') items.push(['NEV LEVY', Number(q.pricing.nevLevy)]);
  if (q.pricing.withholdingTax != null && q.pricing.withholdingTax !== '') items.push([q.pricing.taxStatus === 'non_filer' ? `WITH HOLDING TAX (Non-Filer)${q.taxPaidByCustomer ? ' Will be paid by customer' : ''}` : `WITH HOLDING TAX (Filer)${q.taxPaidByCustomer ? ' Will be paid by customer' : ''}`, Number(q.pricing.withholdingTax)]);
  if (q.pricing.cvt != null && q.pricing.cvt !== '') items.push(['CVT (1%)', Number(q.pricing.cvt)]);
  items.forEach(([label, unit], i) => {
    p.font(9);
    const lines = doc.splitTextToSize(label, cols[1]! - 4) as string[];
    const exFactory = i === 0; // the colours, the standard equipment and "EX FACTORY" under the vehicle
    const colourLine = quotationColourLine(q);
    const sub: string[] = exFactory ? [...(colourLine ? [colourLine] : []), ...(colourLine && standardEquipmentInTable(q) && t.standardEquipment ? [`Standard Equipment: ${t.standardEquipment}`] : []), 'EX FACTORY'] : [];
    const n = lines.length + sub.length;
    const h = Math.max((5.8 + 2.6 * ts) * grow, 2.4 + 1.4 * ts + n * 4);
    rowBox(h);
    const top = p.y + h / 2 - ((n - 1) * 4) / 2 + 1.2;
    lines.forEach((l, j) => doc.text(l, xs[1]! + 3, top + j * 4));
    p.font(9.5);
    sub.forEach((l, j) => doc.text(l, xs[1]! + 3, top + (lines.length + j) * 4));
    const mid = p.y + h / 2 + 1.2;
    centre(String(i + 1), 0, mid);
    centre(String(qty), 2, mid);
    centre(num(unit), 3, mid - (exFactory ? 1.6 : 0));
    centre(num(unit * qty), 4, mid - (exFactory ? 1.6 : 0));
    if (exFactory) {
      p.font(7);
      doc.setTextColor(...muted);
      centre('(ex factory)', 3, mid + 2.4);
      centre('(ex factory)', 4, mid + 2.4);
      doc.setTextColor(...ink);
      p.font(9);
    }
    p.y += h;
  });
  if (q.pricing.bookingAmount && Number(q.pricing.bookingAmount) > 0) {
    rowBox(8);
    p.font(10, 'bold');
    centre(`Booking Price (${num(q.pricing.bookingAmount)})`, 1, p.y + 5.4);
    p.y += 8;
  }
  const th = (5.8 + 2 * ts) * grow;
  rowBox(th);
  p.font(10, 'bold');
  centre('TOTAL', 1, p.y + th / 2 + 1.45);
  centre(num(items.reduce((s, [, u]) => s + u, 0)), 3, p.y + th / 2 + 1.45);
  centre(num(q.pricing.total), 4, p.y + th / 2 + 1.45);
  p.y += th + 1.8 + 1.5 * ts;
  // The employee name and ID (when the customer asked for them), bold under the table.
  const employeeLine = quotationEmployeeLine(q);
  let lineY = p.y + 3.6 * k;
  if (employeeLine) {
    p.font(8.6 * k, 'bold');
    doc.text(employeeLine, M, lineY);
  }
  // The standard equipment is in the table only with an interior colour; otherwise it stays under the table.
  if (t.standardEquipment && !standardEquipmentInTable(q)) {
    p.font(8.6 * k, 'bold');
    doc.text(`*Standard Equipment: ${t.standardEquipment}`, W - M, p.y + 3.6 * k, { align: 'right' });
  }
  p.y += (employeeLine ? 12.5 : 10) * k;

  // ---- Terms & conditions ------------------------------------------------------------------------------
  const issued = new Date(q.issuedAt);
  const validityDays = Math.max(1, Math.round((Date.parse(`${q.validUntil}T00:00:00+05:00`) - Date.parse(`${issued.toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' })}T00:00:00+05:00`)) / 86400_000));
  const ctx: TemplateContext = {
    vehicle: vehicleLine,
    nonFilerTax: q.pricing.withholdingTaxNonFiler ? num(q.pricing.withholdingTaxNonFiler) : null,
    validityDays,
    deliveryStation: t.deliveryStation ?? q.dealership.name,
    dealership: q.dealership.name,
    // The battery warranty ("[Hybrid only]") is for the i-DM PHEV.
    hybrid: /PHEV|\bi-DM\b|HYBRID|\bHEV\b/i.test(`${q.vehicle.model} ${q.vehicle.variant ?? ''}`),
  };
  drawSectionedTerms(p, q, ctx, k, true);

  // ---- Owned & operated by, and the stamp & signature space --------------------------------------------
  // Full page: room above "STAMP & SIGNATURE" for the stamp and the Manager's signature.
  const fallback = letterheadPaper ? null : defaultStampSignature(q.dealership.code);
  const withStamp = !letterheadPaper && !!(t.signatureImage || t.stampImage || fallback);
  p.y += withStamp ? 26 : 5;
  // On letterhead paper only the stamp & signature line is drawn (the rest is printed on the paper).
  p.ensure(letterheadPaper ? 1 : withStamp ? 38 * stampScale : 30);
  const top = p.y;
  const cx = M + 22;
  // "Owned & Operated by: Ittehad Motors" is printed on the letterhead paper.
  if (group && !letterheadPaper) {
    const s = Math.min(24 / group.w, 11 / group.h);
    // A little above the stamp's line, so the logo and the sign-off sit higher than "STAMP & SIGNATURE".
    const gTop = top - (withStamp ? 10 : 0);
    doc.addImage(group.data, 'JPEG', cx - (group.w * s) / 2, gTop, group.w * s, group.h * s);
    p.y = gTop + group.h * s + 4;
  }
  if (!letterheadPaper) {
    t.signOff.forEach((l, i) => {
      p.font(i === 0 ? 8.5 : i === 1 ? 11.5 : 9.5, i === 0 ? 'italic' : 'normal');
      doc.text(l, cx, p.y, { align: 'center' });
      p.y += i === 0 ? 4.4 : 4.8;
    });
  }
  // Full page: the stamp and the Manager's signature just above "STAMP & SIGNATURE", as signed by hand.
  if (withStamp) await stampAndSignature(p, t, W - M - 4, top + 14, 'right', fallback, true, stampScale * 1.45);
  p.font(12);
  // On letterhead paper the line sits in the footer area of the page (right side, beside the printed Owned & Operated by), with the blank page above it to sign and stamp; the text above it keeps its size.
  doc.text('STAMP & SIGNATURE', W - M - 8, letterheadPaper ? Math.max(top + 10, LETTERHEAD_BOTTOM + 22) : top + 16, { align: 'right' });

  if (!letterheadPaper) footer(p, q.quotationNo);
  doc.setProperties({ title: `Quotation ${q.quotationNo}`, subject: `${vehicleLine} for ${q.billTo || q.customer.name}`, author: t.companyName });
  return { doc, fileName: fileNameOf('Quotation', q.quotationNo, q.customer.name) };
}

// ---- CSM Ittehad's quotation ---------------------------------------------------------------------
const isCsm = (q: QuotationDocument) => q.dealership.code.startsWith('CSM') || q.dealership.brand === 'Capital Smart Motors';
/** 7-July-2026, as on CSM's quotations (Pakistan time). */
const monthDate = (d: string | Date) => {
  const [y, m, day] = new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' }).split('-');
  const month = new Date(Date.UTC(2000, Number(m) - 1, 1)).toLocaleString('en-GB', { month: 'long', timeZone: 'UTC' });
  return `${Number(day)}-${month}-${y}`;
};
const rs = (v: string | number) => `Rs. ${num(v)}/-`;

/**
 * The vehicle as CSM writes it: "CSM – JMEV EV3 PREMIUM" (the variant, with the model when the variant does
 * not name it). `plain` keeps the case ("CSM – JMEV EV3 Premium") for the sentence above the table.
 */
export function csmVehicleLine(model: string, variant: string | null | undefined, brand = 'Capital Smart Motors', plain = false) {
  const name = model.replace(new RegExp(`^${brand}\\s+`, 'i'), '');
  const v = variant?.trim();
  const base = !v ? name : v.toLowerCase().startsWith(name.toLowerCase()) ? v : `${name} ${v}`;
  return `CSM – ${plain ? base : base.toUpperCase()}`;
}

/**
 * CSM Ittehad's layout (its Word quotation): CSM and Ittehad logos with the phone and email, "Quotation",
 * To / Date, the thank-you sentence, a table (vehicle with its unit price, specifications and CVT, total in
 * figures and words), the advance / validity / delivery / balance rows and the terms as dashes.
 */
async function drawCsmQuotation(q: QuotationDocument, k: number, letterheadPaper = false): Promise<BuiltPdf> {
  const p = await newPage(letterheadPaper ? LETTERHEAD_BOTTOM : 270);
  const { doc } = p;
  const t = q.template;
  const [logo, group] = letterheadPaper ? [null, null] : await Promise.all([loadImage('/logo/CSM-Logo.png'), loadImage(GROUP_LOGO)]);

  // ---- Header: CSM logo, "ITTEHAD ISLAMABAD" and the contact lines (printed on the letterhead paper) ----
  if (!letterheadPaper) {
    if (logo) {
      const s = Math.min(52 / logo.w, 15 / logo.h);
      doc.addImage(logo.data, 'JPEG', M, 9, logo.w * s, logo.h * s);
    }
    if (t.tagline) {
      p.font(14, 'italic');
      doc.text(t.tagline.toUpperCase(), W - M, 17, { align: 'right' });
    }
    p.font(8.5);
    let hy = 29;
    for (const l of [t.phone && `PHONE : ${t.phone}`, t.email && `Email:${t.email}`, ...(doc.splitTextToSize(t.address ? `Address: ${t.address}` : '', 64) as string[])].filter(Boolean) as string[]) {
      doc.text(l, W - M, hy, { align: 'right' });
      hy += 4;
    }
  }

  // ---- Title, To, Date, thank-you ----------------------------------------------------------------------
  p.y = letterheadPaper ? LETTERHEAD_TOP : 52;
  p.font(15, 'bold');
  doc.text('Quotation', W / 2, p.y, { align: 'center' });
  p.y += 11;
  p.font(10, 'bold');
  doc.text('To:', M, p.y);
  p.y += 7;
  for (const l of doc.splitTextToSize(q.billTo || q.customer.name, CW - 70) as string[]) {
    doc.text(l, M, p.y);
    p.y += 5;
  }
  doc.text(`Date: ${monthDate(q.issuedAt)}`, M, p.y);
  p.y += 9;
  const plainLine = csmVehicleLine(q.vehicle.model, q.vehicle.variant, q.dealership.brand, true);
  const vehicleLine = csmVehicleLine(q.vehicle.model, q.vehicle.variant, q.dealership.brand);
  p.rich(`Thank you for your interest in the ${plainLine}. We are pleased to quote below for your kind consideration.`, M, CW, 9.5, 4.8, true);
  p.y += 3;

  // ---- Table: description, qty, unit price -------------------------------------------------------------
  const cols = [CW - 18 - 40, 18, 40];
  const xs = cols.reduce<number[]>((a, w, i) => [...a, a[i]! + w], [M]);
  const qty = q.pricing.quantity;
  const unit = Number(q.pricing.unitPrice);
  const has = (v: string | null | undefined) => v != null && v !== '';
  const cvtNum = has(q.pricing.cvt) ? Number(q.pricing.cvt) : null;
  // The lines under the vehicle name: unit price, specifications, then whatever else is quoted.
  const lines: { text: string; bold?: boolean }[] = [{ text: '' }, { text: `${String(qty).padStart(2, '0')} Unit Price is ${rs(unit)}`, bold: true }];
  for (const s of (q.specs ?? '').split('\n').map((l) => l.trim()).filter(Boolean)) lines.push({ text: s });
  if (Number(q.pricing.discount) > 0) lines.push({ text: `Less: Discount ${rs(q.pricing.discount)}` });
  if (cvtNum !== null) lines.push({ text: cvtNum === 0 ? 'CVT 0%' : `CVT 1%: ${rs(cvtNum)}` });
  if (has(q.pricing.nevLevy)) lines.push({ text: `NEV Levy: ${rs(q.pricing.nevLevy!)}` });
  if (has(q.pricing.withholdingTax)) lines.push({ text: `Withholding Tax (${q.pricing.taxStatus === 'non_filer' ? 'Non-Filer' : 'Filer'}): ${rs(q.pricing.withholdingTax!)}` });
  lines.push({ text: has(q.pricing.freightInsurance) ? `Freight and Insurance: ${rs(q.pricing.freightInsurance!)}` : 'Freight and Insurance will be decided at the time of delivery.' });

  const box = (x: number, y: number, w: number, h: number) => doc.rect(x, y, w, h);
  // header row
  p.font(9, 'bold');
  box(xs[0]!, p.y, cols[0]!, 8);
  box(xs[1]!, p.y, cols[1]!, 8);
  box(xs[2]!, p.y, cols[2]!, 8);
  doc.text('Description', (xs[0]! + xs[1]!) / 2, p.y + 5.4, { align: 'center' });
  doc.text('Qty', (xs[1]! + xs[2]!) / 2, p.y + 5.4, { align: 'center' });
  doc.text(qty > 1 ? `${qty} Units Price` : '1 Unit Price', (xs[2]! + xs[3]!) / 2, p.y + 5.4, { align: 'center' });
  p.y += 8;
  // the vehicle row
  const lineH = 4.6 * k;
  const bodyH = 6 + (1 + lines.length) * lineH;
  box(xs[0]!, p.y, cols[0]!, bodyH);
  box(xs[1]!, p.y, cols[1]!, bodyH);
  box(xs[2]!, p.y, cols[2]!, bodyH);
  p.font(9.5 * k, 'bold');
  let ly = p.y + 5.5;
  doc.text(vehicleLine + (q.vehicle.color ? ` (${q.vehicle.color})` : ''), xs[0]! + 2, ly, { maxWidth: cols[0]! - 4 });
  for (const l of lines) {
    ly += lineH;
    p.font(9 * k, l.bold ? 'bold' : 'normal');
    doc.text(l.text, xs[0]! + 2, ly, { maxWidth: cols[0]! - 4 });
  }
  p.font(9.5 * k);
  doc.text(String(qty), (xs[1]! + xs[2]!) / 2, p.y + 5.5, { align: 'center' });
  p.font(9.5 * k, 'bold');
  doc.text(`Rs.${num(unit)}/-`, (xs[2]! + xs[3]!) / 2, p.y + 5.5, { align: 'center' });
  p.y += bodyH;
  // total in figures
  box(xs[0]!, p.y, cols[0]! + cols[1]!, 8);
  box(xs[2]!, p.y, cols[2]!, 8);
  p.font(9.5, 'bold');
  doc.text('Total Company Price', xs[0]! + 2, p.y + 5.4);
  doc.text(`Rs. ${num(q.pricing.total)}/-`, (xs[2]! + xs[3]!) / 2, p.y + 5.4, { align: 'center' });
  p.y += 8;

  // ---- Label / text rows -------------------------------------------------------------------------------
  const labelW = 58;
  const row = (label: string, text: string, bold = false, size = 9) => {
    p.font(size * k, bold ? 'bold' : 'normal');
    const parts = doc.splitTextToSize(text, CW - labelW - 4) as string[];
    const h = Math.max(8, 3.4 + parts.length * 4.2 * k);
    p.ensure(h);
    box(M, p.y, labelW, h);
    box(M + labelW, p.y, CW - labelW, h);
    p.font(size * k, label.startsWith('Total') ? 'bold' : 'normal');
    doc.text(label, M + 2, p.y + h / 2 + 1.3, { maxWidth: labelW - 4 });
    p.font(size * k, bold ? 'bold' : 'normal');
    parts.forEach((l, i) => doc.text(l, M + labelW + 2, p.y + 5.3 + i * 4.2 * k));
    p.y += h;
  };
  row('Total Company Price in words', amountInWords(q.pricing.total), true, 9.5);

  const issued = new Date(q.issuedAt);
  const validityDays = Math.max(1, Math.round((Date.parse(`${q.validUntil}T00:00:00+05:00`) - Date.parse(`${issued.toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' })}T00:00:00+05:00`)) / 86400_000));
  const total = Number(q.pricing.total);
  const advance = q.pricing.bookingAmount != null && Number(q.pricing.bookingAmount) > 0 ? Number(q.pricing.bookingAmount) : null;
  const advancePercent = advance !== null && total > 0 ? Math.round((advance / total) * 100) : null;
  const deliveryDays = q.deliveryDays ?? t.defaultDeliveryDays;
  const ctx: TemplateContext = {
    vehicle: plainLine.replace(/^CSM – /, ''),
    nonFilerTax: null,
    validityDays,
    deliveryStation: t.deliveryStation ?? q.dealership.name,
    dealership: q.dealership.name,
    hybrid: false,
    advance: advance !== null ? num(advance) : '',
    deliveryPeriod: q.deliveryPeriod?.trim() || (deliveryDays != null ? `${deliveryDays} days` : '60 to 90 days'),
    advancePercent: advancePercent !== null ? String(advancePercent) : null,
    balancePercent: advancePercent !== null ? String(100 - advancePercent) : null,
  };
  const advanceText = q.paymentMode?.trim() || (advance !== null ? fillTemplateLine(t.defaultPaymentMode ?? '', ctx) : null);
  if (advanceText) row('Advance Payment', advanceText, true);
  row('Validity', `This quote is valid from the date of the issuance to a maximum of ${validityDays}-Days.`);
  const [delivery, balance] = t.deliveryNotes.map((l) => fillTemplateLine(l, ctx));
  if (delivery) row('Delivery Time', delivery);
  if (balance) row('Balance Payment', balance);

  // ---- Terms & conditions ------------------------------------------------------------------------------
  p.y += 7;
  p.font(10 * k, 'bold');
  doc.text('Terms & Conditions', M, p.y);
  doc.line(M, p.y + 1, M + doc.getTextWidth('Terms & Conditions'), p.y + 1);
  p.y += 5.5 * k;
  const dash = (text: string) => {
    p.ensure(5);
    p.font(9 * k);
    doc.text('-', M + 1, p.y);
    p.rich(text, M + 8, CW - 8, 9 * k, 4.3 * k);
  };
  for (const l of t.terms) {
    const line = fillTemplateLine(l, ctx);
    if (line) dash(line);
  }
  if (q.notes) dash(`**Note:** ${q.notes}`);

  // ---- Owned & Operated by, with the stamp and signature beside it (full page only) -------------------
  if (!letterheadPaper) {
    p.y += 5;
    p.ensure(30);
    const top = p.y;
    let ly2 = top;
    if (group) {
      const s = Math.min(24 / group.w, 8 / group.h);
      doc.addImage(group.data, 'JPEG', W / 2 - (group.w * s) / 2, top, group.w * s, group.h * s);
      ly2 = top + group.h * s + 3;
    }
    t.signOff.forEach((l, i) => {
      p.font(i === 0 ? 7.5 : i === 1 ? 10.5 : 8, i === 0 ? 'italic' : 'normal');
      doc.text(l, W / 2, ly2, { align: 'center' });
      ly2 += i === 0 ? 3.8 : 4.4;
    });
    // Once uploaded under Document formats, the stamp and the Manager's signature sit left of it.
    if (t.signatureImage || t.stampImage) await stampAndSignature(p, t, M + 4, top, 'left');

    // The contact strip printed at the foot of CSM's letterhead.
    doc.setFillColor(70, 70, 70);
    doc.rect(M - 4, 276, CW + 8, 6, 'F');
    p.font(8, 'bold');
    doc.setTextColor(...ink);
    doc.text('+92 (51) 111 500 100', M, 288);
    doc.text('Plot # 423, off 9th Avenue I-9/3 Islamabad', W / 2, 288, { align: 'center' });
    doc.text('info@ittehadmotors.com', W - M, 286, { align: 'right' });
    doc.text('www.ittehadmotors.com', W - M, 290, { align: 'right' });
  }

  if (!letterheadPaper) footer(p, q.quotationNo);
  doc.setProperties({ title: `Quotation ${q.quotationNo}`, subject: `${vehicleLine} for ${q.billTo || q.customer.name}`, author: t.companyName });
  return { doc, fileName: fileNameOf('Quotation', q.quotationNo, q.customer.name) };
}

/** The standard PPF terms and conditions, printed on the voucher's second page (a format's own terms replace them). */
const PPF_STANDARD_TERMS = [
  'IN CONSIDERATION OF THE MUTUAL UNDERSTANDING, THE CUSTOMER AGREES UPON ALL THE FACTORS/TERMS STATED BELOW:',
  'CUSTOMER IS OBLIGED TO REMOVE ANY SORT OF PERSONAL BELONGINGS (MONEY AND OTHER SIGNIFICANT ITEMS) FROM THEIR VEHICLE PRIOR TO HANDING OVER THE VEHICLE.',
  'TIMINGS PROVIDED, FOR THE INSTALLATION OF PPF, BY THE REPRESENTATIVE(S) ARE SPECULATED TIMES ONLY. EACH VEHICLE IS UNIQUE AND IT MAY TAKE MORE OR LESS TIME TO COMPLETE THE SERVICE.',
  'CUSTOMER IS OBLIGED TO CHECK/INSPECT THE PHYSICAL CONDITION OF THE VEHICLE BEFORE TAKING DELIVERY. ITTEHAD AUTOMOTIVE X AUTOEXTREME WILL NOT BE LIABLE TO ANY CLAIMS OF PHYSICAL DAMAGES PERPETUATED AFTER THE VEHICLE HAS LEFT THE BUSINESS PREMISES.',
  'CUSTOMER IS RESTRICTED TO ENTER THE PPF ROOM WHEN THE WORK IS IN PROGRESS. IF THE CUSTOMER MAY DEEM IT NECESSARY TO ENTER THE ROOM, HE/SHE MAY WISH TO DO SO UPON THE PERMISSION PROVIDED BY THE RELEVANT REPRESENTATIVE.',
  'RIMS, CHROME PANELS, WINDOWS, HEADLIGHTS, TAILLIGHTS, FOG COVERS, NON-PAINTED TRIMS ARE NOT INCLUDED FOR THE INSTALLATION OF PPF.',
  'THE PRICE ONCE AGREED UPON WILL NOT BE FURTHER AMENDED.',
  'NO WARRANTY OR DAMAGE CAN BE CLAIMED FOR REPAINTED PANELS.',
  'ITTEHAD AUTOMOTIVE X AUTOEXTREME WILL NOT BE LIABLE IF THE DAMAGE IS CAUSED THROUGH NATURAL DISASTERS.',
  'IT IS MANDATORY UPON THE CUSTOMER TO GET THE CAR INSPECTED AND SIMULTANEOUSLY MAINTAINED AFTER EVERY 6 MONTHS.',
  'IT IS COMPULSORY UPON THE CLIENT TO GET THE FIRST 2 MAINTENANCE DONE FOR OPTIMAL PERFORMANCE.',
  '100% LIMESCALE REMOVAL AND PAINT SPECS REMOVAL IS NOT POSSIBLE.',
  'MOISTURE/AIR BUBBLES ARE PART OF INSTALLATION PROCESS AND THEY WILL GET REMOVED ON 1ST MAINTENANCE OF VEHICLE, AFTER 10-14 DAYS.',
  'THERE IS NO WARRANTY OF SLIGHT LIFTING OF PPF FROM EDGES, EITHER THROUGH BAD WASHING TECHNIQUES OR ACCUMULATION OF DUST.',
  'IF RAINWATER REMAINS ON YOUR CAR FOR A LONG TIME AND THE CAR IS NOT CLEANED, YOU WILL BE RESPONSIBLE FOR ANY WATER SPOTS THAT FORM ON IT.',
  '7% TO 10% MARGIN OF CONTAMINATION IS ALWAYS ACCEPTED. THIS PRIMARILY INCLUDES DUST PARTICLES, NEGLIGIBLE DISTORTION IN FILM, LIFT LINES, PAINT DEFECTS PROMINENT AFTER APPLICATION OF FILM.',
  'WITH REGARDS TO WINDOWFILM, 10% MARGIN OF CONTAMINATION IS ACCEPTED. THIS PRIMARILY INCLUDES DUST BUBBLES.',
];

/** The PPF voucher: customer, vehicle, sales executive, estimated delivery date, price / paid / un-paid, manager sign. */
export async function buildPpfPdf(f: PpfDocument): Promise<BuiltPdf> {
  const p = await newPage();
  const { doc } = p;
  // No website on the voucher.
  await letterhead(p, f.dealership.code, f.template, { website: false });

  // The voucher's own format: title, labels, fields left off, the dealership's own fields, sign lines.
  const t = f.ppfTemplate;
  const title = t.title || 'PPF Voucher';
  const hidden = new Set<string>(t.hiddenFields ?? []);
  const label = (key: PpfVoucherField) => t.fieldLabels?.[key] || PPF_VOUCHER_FIELDS.find((x) => x.key === key)!.label;

  p.y = Math.max(p.y, 46) + 4;
  p.font(18, 'bold');
  doc.text(title, W / 2, p.y, { align: 'center' });
  p.font(8.5);
  doc.setTextColor(...muted);
  doc.text(`Voucher No: ${f.formNo}`, M, p.y + 7);
  doc.text(`Date: ${shortDate(f.issuedAt)}`, W - M, p.y + 7, { align: 'right' });
  doc.setTextColor(...ink);
  p.y += 18;

  // Coverage, the protection package (older vouchers: the panels written in), finish and film brand.
  const film = [
    labelOf(PPF_COVERAGES, f.coverage).replace(/ \(.*\)$/, ''),
    // The film and its package only: what is left out ("without …") is not printed; older notes (panels written in) still are.
    ppfPackageText(f.protectionPackage, /^\s*without\b/i.test(f.coverageDetails ?? '') ? null : f.coverageDetails, f.filmBrand),
    // Platinum with everything in it, Gold once anything is left out.
    ppfTier(f.protectionPackage, f.filmBrand, f.coverageDetails) ? `${ppfTier(f.protectionPackage, f.filmBrand, f.coverageDetails)} package` : null,
    labelOf(PPF_FINISHES, f.finish),
  ]
    .filter((x, i, all) => !!x && all.findIndex((y) => y?.toLowerCase() === x.toLowerCase()) === i)
    .join(' · ');
  // How the total is made up, when it is not simply the price.
  const parts = [
    Number(f.pricing.discount) > 0 ? ` less discount ${pkr(f.pricing.discount)}` : '',
    ...f.pricing.addOns.map((a) => ` + ${a.name} ${pkr(a.amount)}`),
    Number(f.pricing.extra) > 0 ? ` + extra ${pkr(f.pricing.extra)}` : '',
  ].join('');
  const breakdown = parts ? `   (${pkr(f.pricing.amount)}${parts})` : '';
  const values: Record<PpfVoucherField, [string | null, boolean?]> = {
    pbo: [f.pboNo],
    customerName: [f.customer.name],
    cnic: [f.customer.cnic ?? null],
    email: [f.customer.email],
    address: [f.customer.address ?? null],
    phone: [f.customer.mobile],
    chassis: [f.vehicle.vin],
    engine: [f.vehicle.engineNo],
    vehicle: [[f.vehicle.model, f.vehicle.variant, f.vehicle.color].filter(Boolean).join(' · ')],
    salesExecutive: [[f.salesperson.name, f.salesperson.phone].filter(Boolean).join('  ·  ')],
    startDate: [f.startDate ? shortDate(f.startDate) : null],
    promiseDate: [f.installationDate ? shortDate(f.installationDate) : null],
    ppf: [film],
    price: [`${pkr(f.pricing.total)}${breakdown}`, true],
    paid: [pkr(f.pricing.advancePaid)],
    unpaid: [pkr(f.pricing.balance), true],
    notes: [f.notes],
  };
  // Rows in print order; the dealership's own fields come after the PPF details, before the amounts.
  const rows: { label: string; value: string | null; bold?: boolean; gapBefore?: number }[] = [];
  for (const { key } of PPF_VOUCHER_FIELDS) {
    if (hidden.has(key) || (key === 'notes' && !f.notes) || (key === 'startDate' && !f.startDate)) continue;
    if (key === 'price') for (const name of t.customFields ?? []) rows.push({ label: name, value: f.extraFields[name] ?? null });
    const [value, bold] = values[key];
    rows.push({ label: label(key), value, bold, gapBefore: key === 'customerName' ? 2 : key === 'price' ? 3 : 0 });
  }
  // The sign lines are the first page's footer; the rows above them get tighter (and a little smaller) when there is a lot
  // to print (e.g. long notes), so the whole voucher and its signatures stay on page 1.
  const labelW = 46;
  // The sign rows sit at the foot of the page, the last one just above the page number.
  const SIGN_STEP = 11;
  const firstSign = 280 - (t.signOff.length - 1) * SIGN_STEP;
  const rowsEnd = t.signOff.length ? firstSign - 12 : 280;
  const valueW = CW - labelW - 2;
  const styles = [
    { size: 10.5, lh: 5, step: 8.5 },
    { size: 10.5, lh: 5, step: 6.6 },
    { size: 10, lh: 4.6, step: 5.4 },
    { size: 9.5, lh: 4.3, step: 4.6 },
    { size: 9, lh: 4, step: 3.9 },
    { size: 8.5, lh: 3.7, step: 3.3 },
  ];
  const heightWith = (st: (typeof styles)[number]) => {
    let y = p.y;
    for (const r of rows) {
      p.font(st.size, r.bold ? 'bold' : 'normal');
      const n = r.value ? (doc.splitTextToSize(r.value, valueW) as string[]).length : 1;
      y += (r.gapBefore ?? 0) + (n - 1) * st.lh + 1.8 + st.step;
    }
    return y - st.step;
  };
  const style = styles.find((st) => heightWith(st) <= rowsEnd) ?? styles[styles.length - 1]!;

  const field = (text: string, value: string | null | undefined, bold = false) => {
    p.ensure(11);
    // A long label (e.g. "Estimated Delivery Date") is printed a little smaller so it fits in full.
    let labelSize = Math.min(10.5, style.size);
    p.font(labelSize, 'bold');
    while (labelSize > 8 && doc.getTextWidth(text) > labelW - 3) p.font((labelSize -= 0.5), 'bold');
    const labelLines = doc.splitTextToSize(text, labelW - 3) as string[];
    doc.text(labelLines[0] ?? '', M, p.y);
    p.font(style.size, bold ? 'bold' : 'normal');
    const lines = (value ? doc.splitTextToSize(value, valueW) : ['']) as string[];
    lines.forEach((l, i) => doc.text(l, M + labelW + 1, p.y + i * style.lh));
    const bottom = p.y + (lines.length - 1) * style.lh + 1.8;
    doc.setDrawColor(...rule);
    doc.line(M + labelW, bottom, W - M, bottom);
    p.y = bottom + style.step;
  };
  for (const r of rows) {
    p.y += r.gapBefore ?? 0;
    field(r.label, r.value, r.bold);
  }

  // The footer of page 1: each sign line (e.g. Manager Sign) with its label on the left and the line to sign on beside it.
  if (t.signOff.length) {
    const now = doc.getCurrentPageInfo().pageNumber;
    doc.setPage(1);
    t.signOff.forEach((sign, i) => {
      const y = firstSign + i * SIGN_STEP;
      p.font(10.5, 'bold');
      doc.text(sign, M, y);
      doc.setDrawColor(...rule);
      doc.line(M + labelW, y + 1.8, W - M, y + 1.8);
    });
    doc.setPage(now);
  }

  // Page 2: the customer, the car, the PPF and the price agreed (after discount), then the terms and conditions
  // (the format's own, else the standard PPF ones) and the signatures.
  doc.addPage();
  p.y = 20;
  for (const [text, value, bold] of [
    [label('customerName'), values.customerName[0]],
    ['Contact', f.customer.mobile],
    [label('vehicle'), values.vehicle[0]],
    [label('ppf'), film],
    [label('price'), `${pkr(f.pricing.total)}${breakdown}`, true],
  ] as [string, string | null, boolean?][]) {
    p.font(10, 'bold');
    doc.text((doc.splitTextToSize(text, labelW - 3) as string[])[0] ?? '', M, p.y);
    p.font(10, bold ? 'bold' : 'normal');
    const lines = (value ? doc.splitTextToSize(value, CW - labelW - 2) : ['']) as string[];
    lines.forEach((l, i) => doc.text(l, M + labelW + 1, p.y + i * 4.6));
    const bottom = p.y + (lines.length - 1) * 4.6 + 1.8;
    doc.setDrawColor(...rule);
    doc.line(M + labelW, bottom, W - M, bottom);
    p.y = bottom + 5.2;
  }
  p.y += 4;
  p.font(12, 'bold');
  doc.text('Terms & Conditions', M, p.y);
  p.y += 6;
  p.font(8.5);
  const terms = t.terms.length ? t.terms : PPF_STANDARD_TERMS;
  for (const line of terms) {
    const clause = line.replace(/^[-•]\s*/, '');
    p.font(8.5);
    const intro = /^IN CONSIDERATION/i.test(clause);
    if (!intro) doc.text('\u2022', M + 2, p.y);
    p.rich(clause, intro ? M : M + 7, intro ? CW : CW - 8, 8.5, 4.1);
    p.y += 1.2;
  }
  p.y = Math.max(p.y + 14, 262);
  doc.setDrawColor(40, 40, 40);
  doc.line(M, p.y, M + 70, p.y);
  doc.line(W - M - 70, p.y, W - M, p.y);
  p.font(9.5, 'bold');
  doc.text('Customer signature', M, p.y + 5);
  doc.text('Representative signature', W - M - 70, p.y + 5);
  footer(p, f.formNo);
  doc.setProperties({ title: `${title} ${f.formNo}`, subject: `Paint Protection Film for ${f.customer.name}`, author: f.template.companyName });
  return { doc, fileName: fileNameOf('PPF Voucher', f.formNo, f.customer.name) };
}

// ---- Delivery note (each dealership's own; signed by the customer at hand-over) ----------------------
/**
 * The dealership's delivery note on one page: its own letterhead (brand logo and name, the Ittehad
 * logo), who takes delivery (name, CNIC, on behalf of) against which PBO, the vehicle, the
 * confirmation, signature and date & time; then, for the office, the authority letter / invoice
 * checks and the managers' sign-offs. Known values are filled in; the rest are lines to write on.
 */
export async function buildDeliveryNotePdf(n: DeliveryNote): Promise<BuiltPdf> {
  const p = await newPage();
  const { doc } = p;
  const L = 18;
  const R = W - L;
  /** A fill-in line from x to x + w with the value (if any) written on it, set smaller to fit. */
  const blank = (x: number, y: number, w: number, value?: string | null) => {
    doc.setDrawColor(60, 60, 60);
    doc.line(x, y + 1.2, x + w, y + 1.2);
    if (value) {
      let size = 10;
      p.font(size, 'bold');
      while (size > 6.5 && doc.getTextWidth(value) > w - 3) p.font((size -= 0.5), 'bold');
      doc.text((doc.splitTextToSize(value, w - 2) as string[])[0]!, x + 1.5, y);
    }
    doc.setDrawColor(0, 0, 0);
  };
  const say = (text: string, x: number, y: number, style: 'normal' | 'bold' = 'normal', size = 10.5) => {
    p.font(size, style);
    doc.text(text, x, y);
    return x + doc.getTextWidth(text) + 2;
  };
  const para = (text: string, y: number) => {
    p.font(10.5);
    for (const part of doc.splitTextToSize(text, R - L) as string[]) {
      doc.text(part, L, y);
      y += 4.9;
    }
    return y;
  };

  // ---- The dealership's letterhead ----
  const file = BRAND_LOGOS.find(([prefix]) => n.dealership.code.startsWith(prefix))?.[1];
  const isJetour = n.dealership.code.startsWith('JET') || n.dealership.brand === 'Jetour';
  const [logo, group] = await Promise.all([file ? loadImage(file) : null, loadImage(GROUP_LOGO)]);
  if (logo) {
    const s = Math.min(46 / logo.w, 13 / logo.h);
    doc.addImage(logo.data, 'JPEG', L, 10 + (13 - logo.h * s) / 2, logo.w * s, logo.h * s);
  }
  if (group) {
    const s = Math.min(34 / group.w, 13 / group.h);
    doc.addImage(group.data, 'JPEG', R - group.w * s, 10 + (13 - group.h * s) / 2, group.w * s, group.h * s);
  }
  // Jetour Ittehad's logo already names the dealership.
  if (!(logo && isJetour)) {
    p.font(12, 'bold');
    doc.text(n.dealership.name.toUpperCase(), L, 29);
  }
  doc.setDrawColor(...rule);
  doc.line(L, 32, R, 32);
  doc.setDrawColor(0, 0, 0);

  // ---- The customer's confirmation ----
  p.font(17, 'bold');
  doc.text('Delivery Note', W / 2, 43, { align: 'center' });
  p.font(8.5);
  doc.setTextColor(...muted);
  doc.text(`${n.deliveryNo}${n.orderNo ? `  ·  ${n.orderNo}` : ''}`, W / 2, 49, { align: 'center' });
  doc.setTextColor(...ink);

  let y = 60;
  let x = say('This is to certify that I', L, y);
  blank(x, y, 72, n.customer.name);
  x = say('CNIC #', x + 74, y);
  blank(x, y, R - x, n.customer.cnic);
  y += 9;
  x = say('on behalf of', L, y);
  blank(x, y, R - x, n.onBehalfOf ?? undefined);
  y += 9;
  x = say('have thoroughly inspected and taken delivery of the vehicle against PBO #', L, y);
  blank(x, y, R - x, n.pboNo);
  y += 9;
  say('of the following vehicle:', L, y);

  y += 11;
  const col2 = W / 2 + 4;
  const pair = (l1: string, v1: string | null | undefined, l2: string, v2: string | null | undefined) => {
    let a = say(l1, L, y);
    blank(a, y, col2 - a - 6, v1);
    a = say(l2, col2, y);
    blank(a, y, R - a, v2);
    y += 10;
  };
  pair('Model:', [n.vehicle.brand, n.vehicle.model].filter(Boolean).join(' ') || null, 'Variant:', n.vehicle.variant);
  pair('Engine #:', n.vehicle.engineNo, 'Chassis #:', n.vehicle.chassisNo);
  pair('Color:', n.vehicle.color, 'Misc:', n.accessories.length ? n.accessories.join(', ') : null);

  y += 2;
  y = para('I hereby confirm that I have found the above vehicle and the accessories etc in proper order in all aspects.', y);
  y = para(`Dealership will not be responsible for any claims once the vehicle leaves ${n.dealership.name} Premises.`, y + 2);

  y += 12;
  x = say('Signature:', L, y, 'bold');
  blank(x, y, 64);
  x = say('Date & Time:', col2 + 4, y, 'bold');
  blank(x, y, R - x);

  // ---- For the office (the back of the printed form) ----
  y += 12;
  doc.setDrawColor(...rule);
  doc.setLineDashPattern([1.2, 1.2], 0);
  doc.line(L, y, R, y);
  doc.setLineDashPattern([], 0);
  doc.setDrawColor(0, 0, 0);
  y += 9;
  const choices = (label: string, options: string[], x0: number) => {
    const a = say(label, x0, y);
    p.font(10.5);
    doc.text(options.join('   /   '), a + 3, y);
  };
  choices('Authority Letter & CNIC:', ['YES', 'NO', 'NA'], L);
  choices('Invoice Attached:', ['YES', 'Undertaking'], col2);
  y += 13;
  for (const who of ['Sales Manager:', 'Finance Manager:', 'Service Manager:']) {
    x = say(who, L, y);
    blank(x, y, 66 - (x - L), null);
    x = say('Date:', L + 72, y);
    blank(x, y, 40);
    x = say('Time:', x + 44, y);
    blank(x, y, R - x);
    y += 12;
  }

  doc.setProperties({ title: `Delivery Note ${n.deliveryNo}`, subject: `${[n.vehicle.brand, n.vehicle.model].filter(Boolean).join(' ')} for ${n.customer.name ?? ''}`, author: n.dealership.name });
  return { doc, fileName: fileNameOf('Delivery Note', n.deliveryNo, n.customer.name ?? 'customer') };
}

// ---- Leave application form (every dealership's own: Document formats → Leave form) ----------------
/**
 * Urdu (right-to-left, joined script) drawn on a canvas, which shapes it with the system's Urdu
 * font, and returned as an image for the PDF (jsPDF's built-in fonts cannot shape Urdu).
 */
function urduImage(text: string, widthMm: number, sizePx = 30): { data: string; heightMm: number } | null {
  if (typeof document === 'undefined') return null;
  const pxPerMm = 8;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const font = `${sizePx}px "Noto Nastaliq Urdu", "Jameel Noori Nastaleeq", "Urdu Typesetting", "Noto Naskh Arabic", "Segoe UI", Tahoma, Arial, sans-serif`;
  const width = Math.round(widthMm * pxPerMm);
  ctx.font = font;
  // Wrap the words to the width (right to left).
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > width && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  const lineH = Math.round(sizePx * 1.9);
  canvas.width = width;
  canvas.height = lineH * lines.length + Math.round(sizePx * 0.4);
  ctx.font = font;
  ctx.fillStyle = '#111827';
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  lines.forEach((l, i) => ctx.fillText(l, width, i * lineH + Math.round(sizePx * 0.2)));
  return { data: canvas.toDataURL('image/png'), heightMm: canvas.height / pxPerMm };
}

/** The printed leave application: the dealership's heading, the details, signatures, then the rules (English and Urdu). */
export async function buildLeavePdf(l: LeaveDocument): Promise<BuiltPdf> {
  const p = await newPage();
  const { doc } = p;
  const t = l.template;
  const L = 22;
  const R = W - 22;
  // A label, then the value on a line to the given width.
  const fieldAt = (label: string, value: string | null | undefined, x: number, y: number, w: number) => {
    p.font(9.5);
    doc.text(`${label}:`, x, y);
    const lx = x + doc.getTextWidth(`${label}: `) + 1;
    doc.setDrawColor(...rule);
    doc.line(lx, y + 1, x + w, y + 1);
    if (value) {
      p.font(10.5, 'bold');
      doc.text(value, lx + 1, y - 0.4);
    }
  };
  const d = (s: string) => shortDate(s);

  p.y = 34;
  p.font(16);
  doc.text(t.companyName || l.dealershipName.toUpperCase(), W / 2, p.y, { align: 'center' });
  p.y += 14;
  p.font(13);
  doc.text(t.title || 'APPLICATION FORM', W / 2, p.y, { align: 'center' });
  p.y += 14;

  const half = (R - L) / 2 - 6;
  fieldAt('APPLICATION NO', l.applicationNo, L, p.y, half);
  fieldAt('DATE', d(l.createdAt), L + half + 12, p.y, half);
  p.y += 11;
  fieldAt('EMPLOYEE NAME', l.employeeName, L, p.y, half);
  fieldAt('EMPLOYEE NO', l.employeeNo ?? '', L + half + 12, p.y, half);
  p.y += 11;
  fieldAt('DEPARTMENT', l.department, L, p.y, half);
  fieldAt('STATUS', l.status === 'approved' ? 'Approved' : l.status === 'rejected' ? 'Rejected' : 'Submitted', L + half + 12, p.y, half);
  p.y += 15;

  // The leave asked for: only its own line is filled in (as ticked on the paper form).
  const leaveLine = (label: string, on: boolean) => {
    const third = (R - L - 60) / 2;
    p.font(10.5, on ? 'bold' : 'normal');
    doc.text(label, L, p.y);
    fieldAt('FROM', on ? d(l.fromDate) : '', L + 52, p.y, third);
    fieldAt('TO', on ? d(l.toDate) : '', L + 56 + third, p.y, third - 4);
    fieldAt('DAYS', on ? String(l.days) : '', R - 22, p.y, 22);
    p.y += 11;
  };
  leaveLine('SICK LEAVE', l.leaveType === 'sick');
  leaveLine('EMERGENCY LEAVE', l.leaveType === 'emergency');
  if (l.reason) {
    p.y += 1;
    p.font(9.5);
    doc.text('REASON:', L, p.y);
    p.rich(l.reason, L + 18, R - L - 18, 10, 5);
  }
  if (l.decisionNote || l.decidedByName) {
    p.font(9);
    doc.setTextColor(...muted);
    doc.text(`${l.status === 'approved' ? 'Approved' : 'Decided'} by ${l.decidedByName ?? '—'}${l.decidedAt ? ` on ${d(l.decidedAt)}` : ''}${l.decisionNote ? ` — ${l.decisionNote}` : ''}`, L, p.y + 2);
    doc.setTextColor(...ink);
    p.y += 6;
  }

  // Signature lines, side by side.
  p.y += 24;
  const signs = t.signOff.length ? t.signOff : ["Applicant's Signature", 'Department Head', 'Manager'];
  const colW = (R - L) / signs.length;
  signs.forEach((s, i) => {
    const x = L + i * colW;
    doc.setDrawColor(...ink);
    doc.line(x + 2, p.y, x + colW - 6, p.y);
    p.font(9.5);
    doc.text(s.toUpperCase(), x + 2, p.y + 5);
  });
  p.y += 22;

  // The rules: English, then Urdu.
  for (const line of t.terms) {
    p.rich(line, L, R - L, 10.5, 5.6);
    p.y += 4;
  }
  p.y += 2;
  for (const line of t.closingLines) {
    const img = urduImage(line, R - L);
    if (!img) continue;
    p.ensure(img.heightMm);
    doc.addImage(img.data, 'PNG', L, p.y - 3, R - L, img.heightMm);
    p.y += img.heightMm + 2;
  }

  doc.setProperties({ title: `Leave application ${l.applicationNo}`, subject: `Leave application of ${l.employeeName}` });
  return { doc, fileName: fileNameOf('Leave Application', l.applicationNo, l.employeeName) };
}
