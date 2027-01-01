import { describe, expect, it } from 'vitest';
import { buildSalesInvoicePdf, paymentTerm } from '@/features/accounts/components/InvoicePrint/salesInvoicePdf';
import { buildRepairOrderPdf } from '@/features/service/components/JobCardSummary/jobCardPdf';
import { carName, repairOrderTerms, workshopBrand } from './workshopPdf';

const brand = workshopBrand('JET-ITH')!;

describe('workshop documents', () => {
  it('names the car without repeating the model', () => {
    expect(carName('Jetour Dashing', 'Dashing 1.5 TCI')).toBe('Jetour Dashing 1.5 TCI');
    expect(carName('Jetour X70 Plus', 'Premium')).toBe('Jetour X70 Plus Premium');
    expect(carName('Jetour T2', null)).toBe('Jetour T2');
  });

  it('Jetour Ittehad has the format, others do not yet', () => {
    expect(brand.name).toBe('Jetour Ittehad');
    expect(workshopBrand('CSM-ITH')).toBeNull();
  });

  it('the terms carry the dealership name, not Hyundai', () => {
    const all = repairOrderTerms(brand.name).map((t) => t.text).join(' ');
    expect(all).toContain('Jetour Ittehad');
    expect(all).not.toMatch(/Hyundai/);
  });

  it('draws the repair order on two pages and the invoice on one', async () => {
    const line = (kind: string, description: string, amount: string) => ({ id: 1, kind, description, partNo: null, quantity: '1', unitPrice: amount, amount, billable: true, status: 'done', source: 'manual' });
    const ro = await buildRepairOrderPdf({
      jobCard: { jobCardNo: 'JET-ITH-JC-2026-00002', createdAt: '2026-10-28T07:00:00Z' } as never,
      visit: { odometerKm: 41441, customerName: 'A Customer', visitType: 'periodic_maintenance', complaints: 'Noise' } as never,
      lines: [line('part', 'Oil filter', '2100'), line('lubricant', 'Engine oil 5W-30', '4000'), line('labour', 'Service', '9000')] as never,
      brand,
    });
    expect(ro.doc.getNumberOfPages()).toBe(2);
    const inv = await buildSalesInvoicePdf({
      invoice: { invoiceNo: 'JET-ITH-INV-2026-00003', invoiceDate: '2026-10-28', customerName: 'A Customer', sourceNo: 'JET-ITH-JC-2026-00002', totalAmount: '12000', status: 'issued' } as never,
      lines: [{ ...line('part', 'Oil filter', '2100'), taxAmount: '378' }, { ...line('lubricant', 'Engine oil 5W-30', '4000'), taxAmount: '720' }, { ...line('labour', 'Service', '9000'), taxAmount: '1440' }] as never,
      payments: [],
      dealership: null,
      brand,
    });
    expect(inv.doc.getNumberOfPages()).toBe(1);
  });

  const row = (kind: string, description: string, amount: string) => ({ id: 1, kind, description, partNo: null, quantity: '1', unitPrice: amount, amount, taxAmount: '0' });
  const print = (lines: unknown[], invoice: object = {}, payments: unknown[] = []) =>
    buildSalesInvoicePdf({ invoice: { invoiceNo: 'JET-ITH-INV-2027-0001', invoiceDate: '2027-01-01', customerName: 'A Customer', sourceNo: 'JET-ITH-JC-2027-0004', totalAmount: '1', status: 'issued', onCredit: false, ...invoice } as never, lines: lines as never, payments: payments as never, dealership: null, complaints: 'Noise', brand });

  it('the invoice keeps a long list of lines on one page', async () => {
    for (const n of [5, 15, 25, 35]) {
      const long = [...Array.from({ length: n }, (_, i) => row('part', `Part ${i}`, '100')), row('lubricant', 'Engine oil', '100'), row('labour', '2nd service (5,000 km) (free of charge)', '0'), ...['Engine oil and filter replace', 'Air filter: inspect / clean', 'Electrical checkup', 'General checkup'].map((t) => row('labour', t, '0'))];
      expect((await print(long)).doc.getNumberOfPages()).toBe(1);
    }
  });

  it('the invoice prints the payment term the advisor chose', async () => {
    const paid = (method: string, paymentStatus = 'posted') => ({ method, paymentStatus, paymentNo: 'RC-1', paymentDate: '2027-01-01' }) as never;
    expect(paymentTerm({ status: 'paid', onCredit: false }, [paid('cash')])).toBe('Cash');
    expect(paymentTerm({ status: 'paid', onCredit: true }, [paid('bank_transfer')])).toBe('Bank transfer');
    expect(paymentTerm({ status: 'issued', onCredit: true }, [])).toBe('Credit');
    expect(paymentTerm({ status: 'issued', onCredit: false }, [paid('cash', 'void')])).toBe('—');
    const page = (await print([row('part', 'Oil filter', '100')], { onCredit: true })).doc.internal.pages.flat().join('\n');
    expect(page).toContain('Payment Term:');
    expect(page).toContain('(Credit)');
  });
});
