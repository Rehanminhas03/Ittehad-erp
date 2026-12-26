import { drawTable, drawWorkshopLetterhead, M, money, rs, shortDate, W, type WorkshopBrand, writer } from '@/features/sales/documents/workshopPdf';
import { GOODS_TAX_PERCENT, goodsTax, withGoodsTax } from '@/shared/lib';
import { linesTax } from '../../lib/tax';
import type { GoodsReceipt, GoodsReceiptLine } from '../../partsApi';

export interface GoodsReceiptDocument {
  grn: GoodsReceipt;
  lines: GoodsReceiptLine[];
  dealershipName: string;
  brand: WorkshopBrand | null;
}

const dateTime = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Karachi' });

/** The goods receipt (GRN): what came in against a purchase order, with the date and time it was received. The format will be replaced by the dealership's own. */
export async function buildGoodsReceiptPdf(d: GoodsReceiptDocument): Promise<{ doc: import('jspdf').jsPDF; fileName: string }> {
  const { grn, lines, brand } = d;
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const text = writer(doc);
  let y: number;
  if (brand) y = await drawWorkshopLetterhead(doc, brand);
  else {
    text(d.dealershipName, M, 20, { bold: true, size: 18 });
    y = 30;
  }
  text('GOODS RECEIPT', M + W, y - 4, { bold: true, size: 16, align: 'right' });
  text(grn.grnNo, M + W, y + 3, { bold: true, size: 11, align: 'right', color: [60, 60, 60] });
  y += 12;

  const left = (label: string, value: string, yy: number) => {
    text(label, M, yy, { bold: true, size: 9.5 });
    text(value || '—', M + 34, yy, { size: 9.5, max: 70 });
  };
  const right = (label: string, value: string, yy: number) => {
    text(label, M + 108, yy, { bold: true, size: 9.5 });
    text(value || '—', M + 134, yy, { size: 9.5, max: 52 });
  };
  left('Supplier :', grn.supplierName ?? '', y);
  right('Received :', dateTime(grn.createdAt), y);
  y += 6;
  left('Purchase order :', grn.poNo ?? 'None (straight from head office)', y);
  right('Received by :', grn.receivedByName ?? '', y);
  y += 6;
  left('Supplier invoice :', grn.supplierInvoiceNo ?? '', y);
  right('Date :', shortDate(grn.receivedDate), y);
  y += 10;

  const cols = [
    { h: '#', w: 8, a: 'center' as const },
    { h: 'Part no.', w: 28, a: 'left' as const },
    { h: 'Description', w: 47, a: 'left' as const },
    { h: 'Qty', w: 11, a: 'center' as const },
    { h: 'Unit cost', w: 22, a: 'right' as const },
    { h: 'Amount', w: 24, a: 'right' as const },
    { h: `Tax ${GOODS_TAX_PERCENT}%`, w: 21, a: 'right' as const },
    { h: 'With tax', w: 25, a: 'right' as const },
  ];
  y = drawTable(doc, y, cols, lines.map((l, i) => [String(i + 1), l.partNo, l.description, String(Number(l.quantity)), money(Number(l.unitCost)), money(Number(l.amount)), money(goodsTax(Number(l.amount))), money(withGoodsTax(Number(l.amount)))]), { wrap: true }) + 6;
  text(`${lines.length} items · total quantity ${lines.reduce((n, l) => n + Number(l.quantity), 0)}`, M + 1, y, { size: 9.5 });
  // The totals and the signatures stay together, on a new page when this one is full.
  if (y > 235) {
    doc.addPage();
    y = 24;
  }
  const totals = linesTax(lines);
  const line = (label: string, value: number, bold = false) => {
    text(label, M + W - 42, y, { bold, size: bold ? 12 : 9.5, align: 'right' });
    text(rs(value), M + W, y, { bold, size: bold ? 12 : 9.5, align: 'right' });
    y += 6;
  };
  line('Total without tax:', totals.net);
  line(`Sales tax (${GOODS_TAX_PERCENT}%):`, totals.tax);
  line('Total with tax:', totals.total, true);
  y += 4;
  if (grn.notes) {
    const note = doc.splitTextToSize(`Notes : ${grn.notes}`, W) as string[];
    note.forEach((l, i) => text(l, M, y + i * 4.2, { size: 9 }));
    y += note.length * 4.2 + 6;
  }
  y = Math.max(y + 14, 250);
  doc.setDrawColor(40, 40, 40);
  doc.line(M, y, M + 60, y);
  doc.line(M + W - 60, y, M + W, y);
  text('RECEIVED BY (STORE)', M, y + 5, { size: 9 });
  text('CHECKED BY', M + W - 60, y + 5, { size: 9 });
  return { doc, fileName: `${grn.grnNo}.pdf` };
}
