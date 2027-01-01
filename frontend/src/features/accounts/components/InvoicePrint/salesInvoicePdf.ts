import type { Customer, Vehicle } from '@/features/crm/crmApi';
import { carName, drawTable, drawWorkshopLetterhead, fieldGrid, includedText, isScheduledServiceName, M, money, PERIODIC_NOTE, roNumber, rs, shortDate, W, type WorkshopBrand, writer } from '@/features/sales/documents/workshopPdf';
import type { Invoice, InvoiceLine, PaymentAllocation } from '../../accountsApi';
import { labelOf, PAYMENT_METHODS } from '../../permissions';
import type { InvoiceDocument } from './invoicePdf';

/**
 * How the invoice is settled, as chosen under "Paid / On credit": Credit until it is paid, else how the customer paid
 * (Cash, Bank transfer ...); a dash while nothing is chosen yet.
 */
export function paymentTerm(inv: Pick<Invoice, 'status' | 'onCredit'>, payments: Pick<PaymentAllocation, 'paymentStatus' | 'method'>[]): string {
  if (inv.onCredit && inv.status !== 'paid') return 'Credit';
  const methods = [...new Set(payments.filter((p) => p.paymentStatus === 'posted' && p.method).map((p) => labelOf(PAYMENT_METHODS, p.method)))];
  return methods.join(', ') || '—';
}

/**
 * "Sales Invoice" in the dealership's own layout: the customer, the car and the RO on top; the parts & lubricants and the
 * services, each with its value without and with sales tax and a sub-total; then the totals, the payment term, the
 * customer's signature and "Owners & Operators of". It is sized to fit one page.
 */
export async function buildSalesInvoicePdf(d: InvoiceDocument & { customer?: Customer; car?: Vehicle; brand: WorkshopBrand }): Promise<{ doc: import('jspdf').jsPDF; fileName: string }> {
  const { invoice: inv, lines, payments, customer, car, brand } = d;
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const text = writer(doc);
  let y = await drawWorkshopLetterhead(doc, brand);

  text('Sales Invoice', M + W, y - 4, { bold: true, size: 14, align: 'right' });
  text(inv.invoiceNo, M + W, y + 2, { bold: true, size: 11, align: 'right', color: [60, 60, 60] });
  y += 10;

  y = fieldGrid(doc, y, [
    [['Customer Name :', inv.customerName ?? ''], ['Vehicle :', carName(car?.modelName, car?.variant) || (d.vehicle ?? '')], ['Date :', shortDate(inv.invoiceDate)]],
    [['Mobile :', customer?.mobile ?? ''], ['Reg No :', car?.registrationNo ?? ''], ['RO No :', roNumber(inv.sourceNo)]],
    [['Address :', [customer?.address, customer?.city].filter(Boolean).join(', ')], ['NTN :', customer?.ntn ?? ''], ['KM :', d.odometerKm != null ? String(d.odometerKm) : '']],
  ]);
  y += 4;

  const colsOf = (taxHeader: string) => [
    { h: 'Description', w: 74, a: 'left' as const },
    { h: 'Qty', w: 12, a: 'center' as const },
    { h: 'Unit Price', w: 24, a: 'right' as const },
    { h: 'Value excl. GST', w: 26, a: 'right' as const },
    { h: taxHeader, w: 24, a: 'right' as const },
    { h: 'Value incl. GST', w: 26, a: 'right' as const },
  ];
  const rowOf = (l: InvoiceLine) => [l.description, String(Number(l.quantity)), money(Number(l.unitPrice)), money(Number(l.amount)), money(Number(l.taxAmount)), money(Number(l.amount) + Number(l.taxAmount))];
  const sum = (rows: InvoiceLine[]) => ({ ex: rows.reduce((n, l) => n + Number(l.amount), 0), tax: rows.reduce((n, l) => n + Number(l.taxAmount), 0) });

  // Services: the 5% is its own column; the "Sales tax" line of the job card is not a row. The no-charge checklist tasks
  // go inside the description cell of the service they belong to, in smaller text (in a row of their own without one).
  const isGoods = (l: InvoiceLine) => ['part', 'lubricant', 'accessory'].includes(l.kind);
  const work = lines.filter((l) => !isGoods(l) && !/^sales tax/i.test(l.description));
  const isService = (l: InvoiceLine) => Number(l.amount) > 0 || isScheduledServiceName(l.description);
  const serviceLines = work.filter(isService);
  const included = includedText(work.filter((l) => !isService(l)).map((l) => l.description));
  const serviceRow = serviceLines.find((l) => isScheduledServiceName(l.description)) ?? serviceLines[0];

  // Parts, accessories and lubricants are separate blocks (the last two only when the invoice has them).
  const ofKind = (kind: string) => lines.filter((l) => l.kind === kind);
  const groups = [
    { title: 'Parts', rows: ofKind('part'), label: 'Sub-total parts:', tax: 'Sales Tax 18%', show: true },
    { title: 'Accessories', rows: ofKind('accessory'), label: 'Sub-total accessories:', tax: 'Sales Tax 18%', show: ofKind('accessory').length > 0 },
    { title: 'Lubricants', rows: ofKind('lubricant'), label: 'Sub-total lubricants:', tax: 'Sales Tax 18%', show: ofKind('lubricant').length > 0 },
    { title: 'Services', rows: serviceLines, label: 'Sub-total services:', tax: 'Sales Tax 5%', show: true },
  ].filter((g) => g.show);
  const all = sum(groups.flatMap((g) => g.rows));
  const live = payments.filter((p) => p.paymentStatus === 'posted');

  /**
   * Everything under the customer and the car. `font` and `gap` scale the text and the spacing (1 = full size);
   * `paged` lets it run on to more pages. Returns the y of the signature line.
   */
  type Layout = { font: number; gap: number };
  const SIGN_BOTTOM = 284;
  const body = (target: import('jspdf').jsPDF, y0: number, { font, gap }: Layout, paged: boolean) => {
    const put = writer(target);
    let yy = y0;
    const room = (need: number) => {
      if (!paged || yy + need <= SIGN_BOTTOM) return;
      target.addPage();
      yy = 20;
    };
    for (const g of groups) {
      room(25);
      put(g.title, M, yy, { bold: true, size: 12 * font });
      const rows = g.rows.map(rowOf);
      const sub: (string | undefined)[] = g.rows.map((l) => (l === serviceRow && included ? included : undefined));
      if (g.title === 'Services' && included && !serviceRow) {
        rows.push(['', '', '', '', '', '']);
        sub.push(included);
      }
      yy = drawTable(target, yy + 3 * gap, colsOf(g.tax), rows, { size: 8.5 * font, headerSize: 8.5 * font, sub, bottom: paged ? SIGN_BOTTOM : 100_000 }) + 5 * Math.max(font, gap);
      room(0);
      const s = sum(g.rows);
      put(`${g.label} ${rs(s.ex)}`, M + 1, yy, { bold: true, size: 9 * font });
      put(`GST: ${rs(s.tax)}`, M + 80, yy, { bold: true, size: 9 * font });
      put(`Sub-total with GST: ${rs(s.ex + s.tax)}`, M + W, yy, { bold: true, size: 9 * font, align: 'right' });
      yy += 9 * gap;
    }
    room(80 * gap);
    const total = (label: string, v: string, big = false) => {
      put(label, M + 1, yy, { bold: true, size: (big ? 12 : 10.5) * font });
      put(v, M + W, yy, { bold: true, size: (big ? 12 : 10.5) * font, align: 'right' });
      yy += (big ? 7 : 6) * Math.max(font * 0.85, gap);
    };
    total('Total without GST:', rs(all.ex));
    total('Total GST:', rs(all.tax));
    total('Total with GST:', rs(all.ex + all.tax));
    total('Discount:', rs(0));
    total('Net Amount:', rs(all.ex + all.tax), true);
    // The payment term stands out: its value in a grey box with a border.
    const term = paymentTerm(inv, payments);
    const termSize = 10.5 * font;
    const boxH = 6.4 * font;
    yy += 1.2 * font;
    target.setFont('helvetica', 'bold');
    target.setFontSize(termSize);
    const boxW = target.getTextWidth(term) + 6 * font;
    target.setFillColor(230, 230, 230);
    target.setDrawColor(120, 120, 120);
    target.setLineWidth(0.3);
    target.rect(M + W - boxW, yy - boxH * 0.7, boxW, boxH, 'FD');
    target.setLineWidth(0.2);
    put('Payment Term:', M + 1, yy, { bold: true, size: termSize });
    put(term, M + W - boxW / 2, yy, { bold: true, size: termSize, align: 'center' });
    yy += 7 * Math.max(font * 0.85, gap);
    yy += 2 * gap;
    target.setFont('helvetica', 'bold');
    target.setFontSize(9 * font);
    const voice = target.splitTextToSize(`Voice of Customer : ${d.complaints ?? ''}`, W) as string[];
    voice.forEach((l, i) => put(l, M, yy + i * 4.2 * font, { bold: true, size: 9 * font }));
    yy += voice.length * 4.2 * font + 4 * gap;
    put('Dealership Observations:', M, yy, { size: 8.5 * font });
    yy += 8 * gap;
    put(`Note : ${PERIODIC_NOTE}`, M, yy, { size: 8 * font });
    yy += 6 * gap;
    if (inv.status === 'paid' && live.length) {
      put(`PAID: ${live.map((p) => `${p.paymentNo} (${shortDate(p.paymentDate)})`).join(', ')}`, M, yy, { bold: true, size: 9 * font, color: [22, 120, 60] });
      yy += 6 * gap;
    }
    // Room to sign above the line.
    room(14);
    yy = Math.max(yy + 12, 252);
    target.setDrawColor(40, 40, 40);
    target.line(M + 2, yy, M + 52, yy);
    put('Customer Signature', M + 2, yy + 5, { size: 9 });
    put('Owners & Operators of:', M + 110, yy + 1, { size: 8, color: [90, 90, 90] });
    put(brand.name, M + 110, yy + 6, { bold: true, size: 10 });
    return yy;
  };
  // One page: the roomiest layout that fits, measured on a scratch document. First the spacing closes up, then the text
  // gets smaller. Only an invoice too long to read on one page (dozens of lines) runs on to a second.
  const layouts: Layout[] = [
    ...[1, 0.9, 0.8, 0.7].map((gap) => ({ font: 1, gap })),
    ...[0.95, 0.9, 0.85, 0.8, 0.75, 0.7].map((font) => ({ font, gap: font * 0.7 })),
    ...[0.7, 0.65, 0.6, 0.55].map((font) => ({ font, gap: font * 0.5 })),
  ];
  const chosen = layouts.find((k) => body(new jsPDF({ unit: 'mm', format: 'a4' }), y, k, false) <= SIGN_BOTTOM);
  body(doc, y, chosen ?? { font: 0.9, gap: 0.7 }, !chosen);

  return { doc, fileName: `Invoice ${inv.invoiceNo}.pdf` };
}
