/**
 * Exports of the sales orders and the leads: a CSV file (opens in Excel; every detail, one named
 * column each) and a PDF table (the main columns, landscape). Built in the browser from the export
 * endpoints, which return every row of the chosen period within the user's own scope.
 */
type Row = Record<string, unknown>;
export type Column = {
  header: string;
  value: (r: Row) => string | number | null | undefined;
  /** PDF only: the column's share of the width (default 1). */
  w?: number;
};

const LABELS: Record<string, string> = {
  pay_order: 'Pay order',
  bank_draft: 'Bank draft',
  cheque: 'Cheque',
  online_transfer: 'Online transfer',
  cash: 'Cash',
  booking: 'Booking',
  partial: 'Partial payment',
  final: 'Final payment',
  full: 'Full payment',
  emi: 'EMI',
  down_payment: 'Down payment',
  installment: 'EMI instalment',
  individual: 'Individual',
  corporate: 'Corporate',
};
const label = (v: unknown) => (typeof v === 'string' ? (LABELS[v] ?? v.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())) : v == null ? '' : String(v));
const money = (v: unknown) => (v == null || v === '' ? '' : Number(v).toLocaleString('en-PK', { maximumFractionDigits: 2 }));
const date = (v: unknown) => {
  if (typeof v !== 'string' || !v) return '';
  const d = new Date(v.length === 10 ? `${v}T12:00:00+05:00` : v);
  return Number.isNaN(d.getTime()) ? v : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Karachi' }).replace(/ /g, '-');
};
const cnic = (v: unknown) => (typeof v === 'string' && v.length === 13 ? `${v.slice(0, 5)}-${v.slice(5, 12)}-${v.slice(12)}` : (v as string) ?? '');

type Payment = { kind: string; amount: string; instrument: string; reference: string | null; bank: string | null; receivedOn: string };
const paymentsText = (r: Row) =>
  ((r.payments as Payment[]) ?? [])
    .map((p) => `${date(p.receivedOn)}: Rs ${money(p.amount)} ${label(p.kind)} (${[label(p.instrument), p.reference, p.bank].filter(Boolean).join(' / ')})`)
    .join('; ');

/** Every column of a sales order (CSV). */
export const ORDER_COLUMNS: Column[] = [
  { header: 'PBO No.', value: (r) => r.pboNo as string },
  { header: 'Order No.', value: (r) => r.orderNo as string },
  { header: 'Order type', value: (r) => r.orderType as string },
  { header: 'Dealership', value: (r) => r.dealership as string },
  { header: 'Booked on', value: (r) => date(r.bookedOn) },
  { header: 'Order status', value: (r) => label(r.status) },
  { header: 'Customer name', value: (r) => r.customerName as string },
  { header: 'Phone', value: (r) => r.phone as string },
  { header: 'Email', value: (r) => r.email as string },
  { header: 'CNIC', value: (r) => cnic(r.cnic) },
  { header: 'Address', value: (r) => r.address as string },
  { header: 'Customer type', value: (r) => label(r.customerType ?? 'individual') },
  { header: 'Company', value: (r) => r.companyName as string },
  { header: 'Contact designation', value: (r) => r.contactDesignation as string },
  { header: 'Purchase order No.', value: (r) => r.purchaseOrderNo as string },
  { header: 'Brand', value: (r) => r.brand as string },
  { header: 'Car (model)', value: (r) => r.model as string },
  { header: 'Variant', value: (r) => r.variant as string },
  { header: 'Colour', value: (r) => r.color as string },
  { header: 'Chassis No.', value: (r) => r.chassisNo as string },
  { header: 'Engine No.', value: (r) => r.engineNo as string },
  { header: 'Car status', value: (r) => label(r.carStatus) },
  { header: 'Salesperson', value: (r) => r.salesperson as string },
  { header: 'Price (PKR)', value: (r) => money(r.price) },
  { header: 'Discount (PKR)', value: (r) => money(r.discount) },
  { header: 'Total (PKR)', value: (r) => money(r.total) },
  { header: 'Payment type', value: (r) => label(r.paymentType) },
  { header: 'Received (PKR)', value: (r) => money(r.received) },
  { header: 'Balance (PKR)', value: (r) => money(r.balance) },
  { header: 'Payments (date: amount, kind, instrument)', value: paymentsText },
  { header: 'Expected delivery', value: (r) => (r.expectedDeliveryByMonth ? new Date(`${r.expectedDelivery}T12:00:00+05:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) : date(r.expectedDelivery)) },
  { header: 'Delivery clearance', value: (r) => label(r.clearance) },
  { header: 'Delivery scheduled', value: (r) => date(r.deliveryScheduled) },
  { header: 'Delivered on', value: (r) => date(r.deliveredOn) },
  { header: 'Vehicle invoice no.', value: (r) => r.invoiceNo as string },
  { header: 'Vehicle invoice received on', value: (r) => date(r.invoiceReceivedOn) },
  { header: 'Notes', value: (r) => r.notes as string },
];
/** The PDF's columns (a page is narrower than a spreadsheet). */
export const ORDER_PDF_COLUMNS: Column[] = [
  { header: 'PBO / Order', value: (r) => [r.pboNo, r.orderNo].filter(Boolean).join('\n') },
  { header: 'Booked', value: (r) => date(r.bookedOn) },
  { header: 'Customer', value: (r) => [r.companyName, r.customerName, r.phone].filter(Boolean).join('\n') },
  { header: 'Car', value: (r) => [r.model, r.variant, r.color].filter(Boolean).join('\n') },
  { header: 'Chassis / Engine', value: (r) => [r.chassisNo, r.engineNo].filter(Boolean).join('\n') },
  { header: 'Salesperson', value: (r) => r.salesperson as string },
  { header: 'Total', value: (r) => money(r.total) },
  { header: 'Received', value: (r) => money(r.received) },
  { header: 'Balance', value: (r) => money(r.balance) },
  { header: 'Status', value: (r) => [label(r.status), r.deliveredOn ? `Delivered ${date(r.deliveredOn)}` : ''].filter(Boolean).join('\n') },
];

/** Every column of a lead (CSV). */
export const LEAD_COLUMNS: Column[] = [
  { header: 'Lead ID', value: (r) => r.leadId as number },
  { header: 'Dealership', value: (r) => r.dealership as string },
  { header: 'Logged on', value: (r) => date(r.loggedOn) },
  { header: 'Status', value: (r) => label(r.status) },
  { header: 'Source', value: (r) => label(r.source) },
  { header: 'Campaign (Meta ad)', value: (r) => r.campaign as string },
  { header: 'Ad', value: (r) => r.ad as string },
  { header: 'City', value: (r) => r.city as string },
  { header: 'Customer name', value: (r) => r.customerName as string },
  { header: 'Phone', value: (r) => r.phone as string },
  { header: 'Email', value: (r) => r.email as string },
  { header: 'Address', value: (r) => r.address as string },
  { header: 'CNIC', value: (r) => cnic(r.cnic) },
  { header: 'Customer type', value: (r) => label(r.customerType ?? 'individual') },
  { header: 'Company', value: (r) => r.companyName as string },
  { header: 'Contact designation', value: (r) => r.contactDesignation as string },
  { header: 'Car (model)', value: (r) => r.model as string },
  { header: 'Variant', value: (r) => r.variant as string },
  { header: 'Colour', value: (r) => r.color as string },
  { header: 'Salesperson', value: (r) => r.salesperson as string },
  { header: 'Logged by', value: (r) => r.loggedBy as string },
  { header: 'Interest (hot / warm / cold)', value: (r) => label(r.interest) },
  { header: 'Test drive', value: (r) => String(r.testDrive ?? '') },
  { header: 'Follow-ups', value: (r) => r.followUps as number },
  { header: 'Last follow-up', value: (r) => date(r.lastFollowUp) },
  { header: 'Next follow-up', value: (r) => date(r.nextFollowUp) },
  { header: 'Remarks (every follow-up)', value: (r) => r.remarks as string },
  { header: 'Appointment', value: (r) => (r.appointment ? new Date(r.appointment as string).toLocaleString('en-GB', { timeZone: 'Asia/Karachi', dateStyle: 'medium', timeStyle: 'short' }) : '') },
  { header: 'Converted on', value: (r) => date(r.convertedOn) },
  { header: 'Payment type', value: (r) => label(r.paymentType) },
  { header: 'Amount paid (PKR)', value: (r) => money(r.amountPaid) },
  { header: 'Car total (PKR)', value: (r) => money(r.carPrice) },
  { header: 'Instrument', value: (r) => label(r.instrument) },
  { header: 'Instrument No.', value: (r) => r.instrumentNo as string },
  { header: 'Bank', value: (r) => r.bank as string },
  { header: 'Order No.', value: (r) => r.orderNo as string },
  { header: 'PBO No.', value: (r) => r.pboNo as string },
  { header: 'Lost on', value: (r) => date(r.lostOn) },
  { header: 'Lost reason', value: (r) => r.lostReason as string },
  { header: 'Notes', value: (r) => r.notes as string },
];
export const LEAD_PDF_COLUMNS: Column[] = [
  { header: 'Logged', value: (r) => date(r.loggedOn) },
  { header: 'Customer', value: (r) => [r.companyName, r.customerName, r.phone].filter(Boolean).join('\n') },
  { header: 'Car', value: (r) => [r.model, r.variant, r.color].filter(Boolean).join('\n') },
  { header: 'Source', value: (r) => [label(r.source), r.campaign, r.city].filter(Boolean).join('\n') },
  { header: 'Salesperson', value: (r) => r.salesperson as string },
  { header: 'Interest', value: (r) => label(r.interest) },
  { header: 'Follow-ups', value: (r) => r.followUps as number },
  { header: 'Status', value: (r) => label(r.status) },
  // What the salesperson / CRO entered with each follow-up.
  { header: 'Remarks', value: (r) => r.remarks as string, w: 3 },
  { header: 'Payment', value: (r) => (r.paymentType ? `${label(r.paymentType)}\nRs ${money(r.amountPaid)}` : '') },
  { header: 'Order / PBO', value: (r) => [r.orderNo, r.pboNo].filter(Boolean).join('\n') },
];

const csvCell = (v: unknown) => {
  const s = v == null ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export type CsvPreview = { fileName: string; columns: Column[]; rows: Row[] };
let previewHandler: ((p: CsvPreview) => void) | null = null;
/** The app shows every Excel export in a preview first (view, then print or download); the shell registers its dialog here. */
export const setCsvPreviewHandler = (h: ((p: CsvPreview) => void) | null) => {
  previewHandler = h;
};
/** "Export to Excel": opens the preview (view, then print or download); the file is saved from there. */
export function downloadCsv(fileName: string, columns: Column[], rows: Row[]) {
  if (previewHandler) previewHandler({ fileName, columns, rows });
  else saveCsv(fileName, columns, rows);
}

/** Saves the rows as a CSV file (with a byte-order mark so Excel reads Urdu / special characters). */
export function saveCsv(fileName: string, columns: Column[], rows: Row[]) {
  const lines = [columns.map((c) => csvCell(c.header)).join(','), ...rows.map((r) => columns.map((c) => csvCell(c.value(r))).join(','))];
  const blob = new Blob([`﻿${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = fileName.endsWith('.csv') ? fileName : `${fileName}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}


/** The dealership whose letterhead the report PDFs carry; the app shell sets it from the signed-in user's dealership(s). */
let reportDealershipCode: string | null = null;
export const setReportDealership = (code: string | null) => {
  reportDealershipCode = code;
};

/**
 * The letterhead of a landscape report: "Ittehad Motors (An Ittehad Steel Company)" with the dealership's address on the left
 * and its logo on the right, a line under it. Returns the y where the report starts (a plain start without a known dealership).
 */
export async function reportLetterhead(doc: import('jspdf').jsPDF, W: number, M: number): Promise<number> {
  const code = reportDealershipCode ?? '';
  const [{ loadImage }, { workshopBrand }] = await Promise.all([import('../documents/pdf'), import('../documents/workshopPdf')]);
  const known = workshopBrand(code);
  const logoFile = known?.logo ?? (code.startsWith('HYD') ? '/logo/Hyundai-logo-wide.png' : code.startsWith('CSM') ? '/logo/CSM-Logo.png' : null);
  if (!known && !logoFile) return 14;
  const logo = logoFile ? await loadImage(logoFile) : null;
  doc.setTextColor(17, 24, 39);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('Ittehad Motors', M, 14);
  doc.setFontSize(9);
  doc.text('(An Ittehad Steel Company)', M, 19.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  let y = 24.5;
  for (const l of known?.addressLines ?? []) {
    doc.text(l, M, y);
    y += 3.6;
  }
  if (logo) {
    const h = Math.min(16, 12 + 0);
    const w = Math.min((logo.w / logo.h) * h, 60);
    doc.addImage(logo.data, 'JPEG', W - M - w, 8, w, w / (logo.w / logo.h));
  }
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);
  doc.line(M, y + 0.5, W - M, y + 0.5);
  return y + 7;
}

/** The heading row of a report table: the headings wrap to as many lines as they need, so none is cut off. Returns its height. */
function drawHeadRow(doc: import('jspdf').jsPDF, columns: Column[], colX: number[], colWs: number[], y: number, M: number, CW: number): number {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  const lines = columns.map((c, i) => doc.splitTextToSize(c.header, colWs[i]! - 3) as string[]);
  const h = Math.max(...lines.map((l) => l.length)) * 3.5 + 3.6;
  doc.setFillColor(30, 58, 138);
  doc.rect(M, y, CW, h, 'F');
  doc.setTextColor(255, 255, 255);
  lines.forEach((l, i) => l.forEach((t, k) => doc.text(t, colX[i]! + 1.5, y + 4.4 + k * 3.5)));
  doc.setTextColor(17, 24, 39);
  return h;
}

/** A landscape PDF table: title, period, the rows (wrapped, repeated header on each page), a total line. Drawn, not saved (to preview first). */
export async function buildTablePdf(fileName: string, title: string, subtitle: string, columns: Column[], rows: Row[], footnote?: string) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape', compress: true });
  const W = 297;
  const M = 10;
  const CW = W - 2 * M;
  const totalW = columns.reduce((n, c) => n + (c.w ?? 1), 0);
  const colWs = columns.map((c) => (CW * (c.w ?? 1)) / totalW);
  const colX = colWs.map((_, i) => M + colWs.slice(0, i).reduce((a, b) => a + b, 0));
  let y = await reportLetterhead(doc, W, M);
  const header = () => {
    y += drawHeadRow(doc, columns, colX, colWs, y, M, CW);
  };
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(title, M, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(subtitle, M, y + 5.5);
  doc.setTextColor(17, 24, 39);
  y += 10;
  header();
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  rows.forEach((r, n) => {
    const cells = columns.map((c, i) => doc.splitTextToSize(String(c.value(r) ?? ''), colWs[i]! - 3) as string[]);
    const h = Math.max(...cells.map((l) => l.length)) * 3.4 + 2.6;
    if (y + h > 200) {
      doc.addPage();
      y = 12;
      header();
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
    }
    if (n % 2) {
      doc.setFillColor(241, 245, 249);
      doc.rect(M, y, CW, h, 'F');
    }
    cells.forEach((lines, i) => lines.forEach((l, k) => doc.text(l, colX[i]! + 1.5, y + 3.8 + k * 3.4)));
    y += h;
  });
  if (footnote) {
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'bold');
    if (y + 8 > 200) {
      doc.addPage();
      y = 12;
    }
    doc.text(footnote, M, y + 6);
  }
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(`${title} · Page ${i} of ${pages}`, W - M, 205, { align: 'right' });
  }
  return { doc, fileName: fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf` };
}

export type PdfSection = { title: string; columns: Column[]; rows: Row[]; totals: Row; summary: string };

/** A landscape PDF with several tables one after another, each with its own heading, a total line and a summary under it. */
export async function buildSectionedPdf(fileName: string, title: string, subtitle: string, sections: PdfSection[], footnote?: string) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape', compress: true });
  const W = 297;
  const M = 10;
  const CW = W - 2 * M;
  let y = await reportLetterhead(doc, W, M);
  const room = (h: number) => {
    if (y + h > 200) {
      doc.addPage();
      y = 12;
      return true;
    }
    return false;
  };
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(title, M, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(subtitle, M, y + 5.5);
  doc.setTextColor(17, 24, 39);
  y += 12;
  for (const s of sections) {
    const totalW = s.columns.reduce((n, c) => n + (c.w ?? 1), 0);
    const colWs = s.columns.map((c) => (CW * (c.w ?? 1)) / totalW);
    const colX = colWs.map((_, i) => M + colWs.slice(0, i).reduce((a, b) => a + b, 0));
    const header = () => {
      y += drawHeadRow(doc, s.columns, colX, colWs, y, M, CW);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
    };
    room(30);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(s.title, M, y);
    y += 3;
    header();
    const draw = (r: Row, n: number, bold = false) => {
      const cells = s.columns.map((c, i) => doc.splitTextToSize(String(c.value(r) ?? ''), colWs[i]! - 3) as string[]);
      const h = Math.max(...cells.map((l) => l.length)) * 3.4 + 2.6;
      if (room(h)) header();
      if (bold) {
        doc.setFillColor(226, 232, 240);
        doc.rect(M, y, CW, h, 'F');
      } else if (n % 2) {
        doc.setFillColor(241, 245, 249);
        doc.rect(M, y, CW, h, 'F');
      }
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.setFontSize(7.5);
      cells.forEach((lines, i) => lines.forEach((l, k) => doc.text(l, colX[i]! + 1.5, y + 3.8 + k * 3.4)));
      y += h;
    };
    if (!s.rows.length) {
      doc.setFontSize(8);
      doc.text('Nothing in this period.', M + 1.5, y + 4.5);
      y += 7;
    }
    s.rows.forEach((r, n) => draw(r, n));
    if (s.rows.length) draw(s.totals, 0, true);
    room(10);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(s.summary, M, y + 6);
    y += 16;
  }
  if (footnote) {
    room(8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(footnote, M, y, { maxWidth: CW });
    doc.setTextColor(17, 24, 39);
  }
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(`${title} · Page ${i} of ${pages}`, W - M, 205, { align: 'right' });
  }
  return { doc, fileName: fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf` };
}

/** The same PDF table, saved straight away. */
export async function downloadTablePdf(fileName: string, title: string, subtitle: string, columns: Column[], rows: Row[], footnote?: string) {
  const { doc, fileName: name } = await buildTablePdf(fileName, title, subtitle, columns, rows, footnote);
  doc.save(name);
}
