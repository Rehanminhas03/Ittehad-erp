import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildCsiFormPdf, type CsiFormData, csiVariant } from './csiFormPdf';

const data: CsiFormData = {
  jobCardNo: 'JET-ITH-JC-2027-0099', customerName: 'A Customer', address: 'House 1, Street 2, Islamabad', phone: '051-1234567', mobile: '0333-1212123', email: 'a@example.com',
  city: 'Islamabad', regNo: 'CCB-37', car: 'Jetour T2 T2 i-DM PHEV', modelYear: '2026', mileage: '5,000 km', sellingDealer: 'Jetour Ittehad', purchaseDate: '2026-11-19',
};
const empty = Object.fromEntries(Object.keys(data).map((k) => [k, ''])) as unknown as CsiFormData;
// The page as drawn in Helvetica (the text of an embedded font is written as glyph numbers).
const drawn = async (d: CsiFormData) => (await buildCsiFormPdf(d)).doc.internal.pages.flat().join('\n');

describe('CSI form', () => {
  beforeEach(() => vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 404 }))));
  afterEach(() => vi.unstubAllGlobals());

  it('is one landscape A4 page with the customer and the car filled in', async () => {
    const { doc, fileName } = await buildCsiFormPdf(data);
    expect(doc.getNumberOfPages()).toBe(1);
    expect(Math.round(doc.internal.pageSize.getWidth())).toBe(842);
    expect(Math.round(doc.internal.pageSize.getHeight())).toBe(595);
    expect(fileName).toBe('CSI form JET-ITH-JC-2027-0099.pdf');
    const page = await drawn(data);
    for (const v of ['A Customer', 'House 1, Street 2, Islamabad', '0333-1212123', 'a@example.com', 'CCB-37', 'JET-ITH-JC-2027-0099', '2026-11-19', '5,000 km']) expect(page).toContain(v);
  });

  it('leaves the lines blank for what is not known', async () => {
    const page = await drawn(empty);
    expect(page).toContain('Customer Name: ___');
    expect(page).not.toMatch(/undefined|null|NaN/);
  });

  it('cuts an address too long for its line', async () => {
    const page = await drawn({ ...data, address: 'House 1234, Street 56, Sector I-9/3, near the very long named market, '.repeat(5) });
    expect(page).not.toContain('market, House 1234, Street 56, Sector I-9/3, near the very long named market, House');
  });

  it('ticks the box of the car, and none for a model the form does not list', () => {
    expect(csiVariant('Jetour Dashing Dashing 1.5 TCI')).toBe('Dashing');
    expect(csiVariant('Jetour X70 Plus')).toBe('X70 Plus');
    expect(csiVariant('Jetour T2 T2 i-DM PHEV')).toBe('T2 i-DM');
    expect(csiVariant('Jetour T2 2.0 TGDI')).toBeNull();
    expect(csiVariant('Jetour T1 i-DM')).toBeNull();
    expect(csiVariant('')).toBeNull();
  });
});
