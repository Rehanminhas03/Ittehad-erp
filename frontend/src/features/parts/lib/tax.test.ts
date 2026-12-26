import { describe, expect, it } from 'vitest';
import { buildGoodsReceiptPdf } from '../components/GoodsReceiptPrint/goodsReceiptPdf';
import { poRows, poTotals } from '../components/PurchaseOrderPrint/jetourPurchaseOrderPdf';
import { buildPurchaseOrderPdf } from '../components/PurchaseOrderPrint/purchaseOrderPdf';
import type { GoodsReceipt, GoodsReceiptLine, PurchaseOrder, PurchaseOrderLine } from '../partsApi';
import { linesTax } from './tax';

const amounts = ['9797.46', '3972.03', '1342.38'];
const base = (amount: string, i: number) => ({ id: i + 1, partNo: `F16-550012${i}CA`, description: 'TRIM PANEL ASSY-FRT WHEEL GUARD RH', quantity: '1', amount });
const poLines = amounts.map((a, i) => ({ ...base(a, i), itemType: 'part', unitPrice: a })) as unknown as PurchaseOrderLine[];
const grnLines = amounts.map((a, i) => ({ ...base(a, i), unitCost: a })) as unknown as GoodsReceiptLine[];
const po = { poNo: 'PO-1', orderDate: '2026-12-26', totalAmount: '15111.87' } as unknown as PurchaseOrder;
const grn = { grnNo: 'GR-1', receivedDate: '2026-12-26', createdAt: '2026-12-26T10:00:00Z', totalCost: '15111.87' } as unknown as GoodsReceipt;
const pages = (d: { doc: import('jspdf').jsPDF }) => d.doc.internal.pages.flat().join('\n');

describe('18% sales tax on a purchase order and its goods receipt', () => {
  it('is the same on the screen and on the Jetour purchase order', () => {
    const t = poTotals(poRows({ po, lines: poLines, dealershipName: 'Jetour', brand: null }));
    expect(linesTax(grnLines)).toEqual({ net: t.base, tax: t.tax, total: t.net });
    expect(linesTax(grnLines)).toEqual({ net: 15111.87, tax: 2720.14, total: 17832.01 });
    expect(linesTax([])).toEqual({ net: 0, tax: 0, total: 0 });
  });
  it('is printed on both', async () => {
    for (const d of [await buildPurchaseOrderPdf({ po, lines: poLines, dealershipName: 'Hyundai', brand: null }), await buildGoodsReceiptPdf({ grn, lines: grnLines, dealershipName: 'Hyundai', brand: null })]) {
      const out = pages(d);
      for (const s of ['Sales tax \\(18%\\):', '2,720', '17,832', '1,763.54']) expect(out).toContain(s);
    }
  });
});
