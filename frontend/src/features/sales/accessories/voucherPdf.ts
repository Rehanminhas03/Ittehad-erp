import { jsPDF } from 'jspdf';
import { type BuiltPdf, loadImage } from '../documents/pdf';
import type { Accessory, AccessoryVoucher } from '../salesApi';

const JETOUR = '/logo/jetour-ittehad-logo.png';
const GROUP = '/logo/Ittehad-logo.png';
const ADDRESS = ['Plot # 415, off 9th Avenue, Sector I-9/3, Islamabad', 'Tel: +92 (51) 111 500 100', 'E-mail: info@ittehadmotors.com'];

const num = (n: number) => Math.round(n).toLocaleString('en-US');
const dmy = (iso: string) => iso.split('-').reverse().join('/');
const formatCnic = (v: string | null) => (v ? v.replace(/\D/g, '').replace(/^(\d{5})(\d{7})(\d)$/, '$1-$2-$3') : '');

/** The Accessories Voucher as Jetour Ittehad prints it: letterhead, customer, items, totals and the three signatures. */
export async function buildAccessoryVoucherPdf(v: AccessoryVoucher): Promise<BuiltPdf> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const W = 210;
  const L = 18;
  const R = W - 18;
  const [jetour, group] = await Promise.all([loadImage(JETOUR), loadImage(GROUP)]);
  if (jetour) {
    const s = Math.min(50 / jetour.w, 16 / jetour.h);
    doc.addImage(jetour.data, 'JPEG', L, 12, jetour.w * s, jetour.h * s);
  }
  if (group) {
    const s = Math.min(26 / group.w, 12 / group.h);
    doc.addImage(group.data, 'JPEG', R - group.w * s, 10, group.w * s, group.h * s);
  }
  doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(40);
  ADDRESS.forEach((line, i) => doc.text(line, R, 26 + i * 3.6, { align: 'right' }));

  doc.setFont('helvetica', 'bold').setFontSize(18).setTextColor(0);
  const estimate = v.kind === 'estimate';
  doc.text(estimate ? 'Accessories Estimate' : 'Accessories Voucher', W / 2, 46, { align: 'center' });
  doc.setFont('helvetica', 'normal').setFontSize(8.5).setTextColor(100, 116, 139);
  doc.text(estimate ? `Estimate No: ${v.voucherNo}` : `Voucher No: ${v.voucherNo}${v.estimateNo ? `  (Estimate ${v.estimateNo})` : ''}`, L, 53);
  doc.text(`Date: ${dmy(v.voucherDate)}`, R, 53, { align: 'right' });

  // The details, two to a line.
  let y = 60;
  doc.setDrawColor(150).setLineWidth(0.2).setTextColor(0);
  const details: [string, string][] = [
    ['Customer Name', v.customerName],
    ...(v.customerCnic ? ([['CNIC', formatCnic(v.customerCnic)]] as [string, string][]) : []),
    ...(v.customerNtn ? ([['NTN', v.customerNtn]] as [string, string][]) : []),
    ['Contact No', v.customerMobile],
    ['Email', v.customerEmail ?? ''],
    ['PBO No', v.pboNo ?? ''],
    ['Vehicle', v.vehicle],
    ['Chassis No', v.chassisNo ?? ''],
    ['Engine No', v.engineNo ?? ''],
  ];
  const half = (R - L) / 2;
  for (let i = 0; i < details.length; i += 2) {
    details.slice(i, i + 2).forEach(([label, value], side) => {
      const at = L + side * (half + 2);
      doc.setFont('helvetica', 'bold').setFontSize(9.5).text(label, at, y);
      doc.setFont('helvetica', 'normal');
      // A long name or email is printed smaller rather than cut off.
      const room = half - 32;
      doc.setFontSize(9.5);
      while (doc.getTextWidth(value) > room && doc.getFontSize() > 6.5) doc.setFontSize(doc.getFontSize() - 0.5);
      doc.text(value, at + 29, y);
    });
    doc.line(L, y + 2.6, R, y + 2.6);
    y += 7;
  }
  doc.setFontSize(10);

  // The table: S.NO | Item Names | Prices | Installation Charges
  const x = [L, L + 14, L + 98, L + 134, R];
  const rowH = 6.4;
  y += 3;
  doc.setFillColor(32, 32, 32).rect(L, y, R - L, 10, 'F');
  doc.setTextColor(255).setFont('helvetica', 'bold').setFontSize(9.5);
  doc.text('S.NO', (x[0]! + x[1]!) / 2, y + 4.5, { align: 'center' });
  doc.text('Item Names', (x[1]! + x[2]!) / 2, y + 4.5, { align: 'center' });
  doc.text('Prices (PKR)', (x[2]! + x[3]!) / 2, y + 4.5, { align: 'center' });
  doc.text(['Installation Charges', '(PKR)'], (x[3]! + x[4]!) / 2, y + 4.2, { align: 'center' });
  y += 10;

  doc.setTextColor(0);
  const box = (cols: number[], height = rowH) => cols.slice(0, -1).forEach((left, i) => doc.rect(left, y, cols[i + 1]! - left, height));
  const text = (t: string, col: number, align: 'left' | 'center' | 'right', cols = x) => {
    const left = cols[col]!;
    const right = cols[col + 1]!;
    doc.text(t, align === 'left' ? left + 2 : align === 'right' ? right - 2 : (left + right) / 2, y + rowH / 2 + 1.3, { align });
  };

  doc.setFont('helvetica', 'normal').setFontSize(9.5);
  v.items.forEach((item, i) => {
    // A very long voucher goes on to a second page.
    if (y > 270) {
      doc.addPage();
      y = 15;
    }
    box(x);
    text(String(i + 1), 0, 'center');
    // The part number before the name; an item issued while out of stock says so.
    const name = [item.partNo ? `[${item.partNo}]` : '', item.name, item.discount ? ` (less ${num(item.discount)})` : '', !estimate && item.outOfStock ? ' - OUT OF STOCK' : ''].filter(Boolean).join(' ');
    doc.setFontSize(doc.getTextWidth(name) > x[2]! - x[1]! - 4 ? 8 : 9.5);
    text(name, 1, 'left');
    doc.setFontSize(9.5);
    text(num(item.price), 2, 'right');
    text(item.installation ? num(item.installation) : '', 3, 'right');
    y += rowH;
  });

  const two = [x[0]!, x[2]!, x[3]!, x[4]!];
  const totals = (label: string, price: string, install: string, bold = false, align: 'left' | 'right' = 'right') => {
    box(two);
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    text(label, 0, align, two);
    text(price, 1, 'right', two);
    text(install, 2, 'right', two);
    y += rowH;
  };
  totals('Total', num(v.priceTotal), num(v.installationTotal), true, 'left');
  if (v.itemDiscount) totals('Item discounts', num(v.itemDiscount), '');
  const pct = [v.discountPricePct ? `${v.discountPricePct}% on prices` : '', v.discountInstallPct ? `${v.discountInstallPct}% on installation` : '', v.discountAmount ? `PKR ${num(v.discountAmount)} off` : ''].filter(Boolean).join(' / ');
  totals(pct ? `Discount (${pct})` : 'Discount', num(v.priceDiscount), num(v.installationDiscount));
  totals('After discount', num(v.priceTotal - v.itemDiscount - v.priceDiscount), num(v.installationTotal - v.installationDiscount));
  totals(`Tax (${v.installationTaxPct}% on installation)`, '', num(v.installationTax));

  const one = [x[0]!, x[2]!, x[4]!];
  const single = (label: string, value: string, bold = false, align: 'left' | 'right' = 'right', shade = false) => {
    if (shade) doc.setFillColor(238, 238, 238).rect(L, y, R - L, rowH, 'F');
    box(shade ? [one[0]!, one[1]!, one[2]!] : one);
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    text(label, 0, align, one);
    text(value, 1, 'right', one);
    y += rowH;
  };
  single('Total Amount after discount (Prices + Installation Charges)', num(v.total), true, 'left', true);
  // An estimate is a price only: no advance and no balance.
  if (!estimate) {
    const advancePct = v.total ? Math.round((v.advance / v.total) * 100) : 0;
    single(v.advance && Math.abs(v.advance - Math.round((v.total * advancePct) / 100)) <= 1 ? `Advance (${advancePct}%)` : 'Advance', num(v.advance));
    const later = v.received - v.advance;
    if (later > 0) single('Payments received after the advance', num(later));
    single('Balance', num(v.balance), true, 'left');
  }

  if (v.notes) {
    doc.setFont('helvetica', 'normal').setFontSize(8.5);
    doc.text(doc.splitTextToSize(`Note: ${v.notes}`, R - L), L, y + 5);
  }

  // Signatures, near the foot of the page
  if (y > 258) {
    doc.addPage();
    y = 15;
  }
  const sign = Math.min(280, Math.max(y + 24, 268));
  doc.setDrawColor(0).setFont('helvetica', 'bold').setFontSize(10);
  ['Sales Manager', 'Sales Person', 'Parts Manager'].forEach((who, i) => {
    const centre = L + (R - L) * (0.16 + 0.34 * i);
    doc.line(centre - 24, sign, centre + 24, sign);
    doc.setFont('helvetica', 'bold').text(who, centre, sign + 4.5, { align: 'center' });
    // Whoever issued the voucher, above their signature line.
    if (who === 'Sales Person' && v.ownerName) doc.setFont('helvetica', 'normal').text(v.ownerName, centre, sign - 2, { align: 'center' });
  });

  const safe = v.customerName.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'customer';
  return { doc, fileName: `${safe}_Accessories_${estimate ? 'Estimate' : 'Voucher'}_${v.voucherNo}.pdf` };
}

/** The accessories price list on the same letterhead, to print or send to a customer. */
export async function buildAccessoryPriceListPdf(items: Accessory[]): Promise<BuiltPdf> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const W = 210;
  const L = 18;
  const R = W - 18;
  const [jetour, group] = await Promise.all([loadImage(JETOUR), loadImage(GROUP)]);
  if (jetour) {
    const s = Math.min(50 / jetour.w, 16 / jetour.h);
    doc.addImage(jetour.data, 'JPEG', L, 12, jetour.w * s, jetour.h * s);
  }
  if (group) {
    const s = Math.min(26 / group.w, 12 / group.h);
    doc.addImage(group.data, 'JPEG', R - group.w * s, 10, group.w * s, group.h * s);
  }
  doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(40);
  ADDRESS.forEach((line, i) => doc.text(line, R, 26 + i * 3.6, { align: 'right' }));

  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
  doc.setFont('helvetica', 'bold').setFontSize(18).setTextColor(0);
  doc.text('Accessories Price List', W / 2, 46, { align: 'center' });
  doc.setFont('helvetica', 'normal').setFontSize(8.5).setTextColor(100, 116, 139);
  doc.text('Jetour', L, 53);
  doc.text(`Date: ${dmy(today)}`, R, 53, { align: 'right' });

  const x = [L, L + 14, L + 98, L + 134, R];
  const rowH = 7;
  let y = 58;
  const header = () => {
    doc.setFillColor(32, 32, 32).rect(L, y, R - L, 10, 'F');
    doc.setTextColor(255).setFont('helvetica', 'bold').setFontSize(9.5);
    doc.text('S.NO', (x[0]! + x[1]!) / 2, y + 6, { align: 'center' });
    doc.text('Item Names', (x[1]! + x[2]!) / 2, y + 6, { align: 'center' });
    doc.text('Prices (PKR)', (x[2]! + x[3]!) / 2, y + 6, { align: 'center' });
    doc.text(['Installation', 'Charges (PKR)'], (x[3]! + x[4]!) / 2, y + 4.2, { align: 'center' });
    y += 10;
    doc.setTextColor(0).setFont('helvetica', 'normal').setDrawColor(150).setLineWidth(0.2);
  };
  header();
  items.forEach((item, i) => {
    if (y > 270) {
      doc.addPage();
      y = 15;
      header();
    }
    x.slice(0, -1).forEach((left, c) => doc.rect(left, y, x[c + 1]! - left, rowH));
    const mid = y + rowH / 2 + 1.3;
    doc.setFontSize(9.5).text(String(i + 1), (x[0]! + x[1]!) / 2, mid, { align: 'center' });
    doc.setFontSize(doc.getTextWidth(item.name) > x[2]! - x[1]! - 4 ? 8 : 9.5).text(item.name, x[1]! + 2, mid);
    doc.setFontSize(9.5).text(num(item.price), x[3]! - 2, mid, { align: 'right' });
    if (item.installation) doc.text(num(item.installation), x[4]! - 2, mid, { align: 'right' });
    y += rowH;
  });
  doc.setFontSize(8.5).setTextColor(100, 116, 139);
  doc.text('Installation charges apply separately on each item; 5% tax is added on installation.', L, y + 6);
  return { doc, fileName: `Jetour_Accessories_Price_List_${today}.pdf` };
}
