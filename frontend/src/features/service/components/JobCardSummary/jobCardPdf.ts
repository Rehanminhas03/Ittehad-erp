import type { Customer, Vehicle } from '@/features/crm/crmApi';
import {
  carName, drawTable, drawVehicleChecklist, drawWorkshopLetterhead, fieldGrid, includedText, isScheduledServiceName, loadSignatureFont, M, mobileNo, money as fmt, PERIODIC_NOTE, regNo, repairOrderTerms, roNumber, rs, shortDate, W, type WorkshopBrand, writer } from '@/features/sales/documents/workshopPdf';
import type { JobCard, JobCardLine, Visit } from '../../serviceApi';
import { jobCardServiceName } from '../../lib/serviceLabels';

const money = (n: number) => `Rs ${n.toLocaleString('en-PK', { maximumFractionDigits: 2 })}`;
const date = (v: string | null | undefined) => (v ? new Date(v).toLocaleString('en-GB', { timeZone: 'Asia/Karachi', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');

/** The printable job card: the customer and the car, the complaints, every line (charged or free) and the totals, with signature lines. */
export async function buildJobCardPdf(
  jc: JobCard,
  visit: Visit,
  lines: JobCardLine[],
  t: { parts: number; labour: number; free: number; payable: number; discount: number },
): Promise<{ doc: import('jspdf').jsPDF; fileName: string }> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const M = 14;
  const W = 210 - 2 * M;
  let y = 16;
  const text = (s: string, x: number, yy: number, o: { bold?: boolean; size?: number; color?: [number, number, number]; align?: 'left' | 'right'; max?: number } = {}) => {
    doc.setFont('helvetica', o.bold ? 'bold' : 'normal');
    doc.setFontSize(o.size ?? 9);
    doc.setTextColor(...(o.color ?? [17, 24, 39]));
    doc.text(s, x, yy, { align: o.align ?? 'left', maxWidth: o.max });
  };

  text('JOB CARD', M, y, { bold: true, size: 18, color: [30, 58, 138] });
  text(jc.jobCardNo, 210 - M, y, { bold: true, size: 14, align: 'right' });
  y += 6;
  text(`Visit ${visit.visitNo} · ${visit.serviceName ? jobCardServiceName(visit.serviceName) : visit.visitType.replace(/_/g, ' ')} · opened ${date(jc.createdAt)}`, M, y, { color: [100, 116, 139] });
  y += 3;
  doc.setDrawColor(203, 213, 225);
  doc.line(M, y, 210 - M, y);
  y += 6;

  const field = (label: string, value: string, x: number, yy: number, w: number) => {
    text(label.toUpperCase(), x, yy, { size: 7, color: [100, 116, 139] });
    text(value || '—', x, yy + 4.5, { size: 10, bold: true, max: w });
  };
  const col = W / 3;
  field('Customer', visit.customerName ?? '', M, y, col - 4);
  field('Car', jc.vehicleLabel ?? visit.vehicleLabel ?? '', M + col, y, col - 4);
  field('Odometer in', `${visit.odometerKm.toLocaleString('en-PK')} km`, M + 2 * col, y, col - 4);
  y += 11;
  field('Advisor', jc.advisorName ?? '', M, y, col - 4);
  field('Technician', jc.technicianName ?? 'Not assigned', M + col, y, col - 4);
  field('Warranty', visit.warrantyValid ? 'Valid' : 'Not covered', M + 2 * col, y, col - 4);
  y += 11;
  text('CUSTOMER COMPLAINTS / REQUESTS', M, y, { size: 7, color: [100, 116, 139] });
  const complaints = doc.splitTextToSize(visit.complaints || '—', W) as string[];
  complaints.forEach((l, i) => text(l, M, y + 4.5 + i * 4.2, { size: 9 }));
  y += 6 + complaints.length * 4.2;
  if (visit.freeService) {
    doc.setFillColor(236, 253, 245);
    doc.rect(M, y, W, 7, 'F');
    text('Free scheduled service: labour and services are free. Parts and oil are charged to the customer.', M + 2, y + 4.6, { size: 8.5, color: [6, 95, 70] });
    y += 10;
  }

  // lines
  const cols = [
    { h: '#', w: 8, a: 'left' as const },
    { h: 'Description', w: 72, a: 'left' as const },
    { h: 'Part no.', w: 28, a: 'left' as const },
    { h: 'Qty', w: 12, a: 'right' as const },
    { h: 'Unit price', w: 22, a: 'right' as const },
    { h: 'Disc.', w: 10, a: 'right' as const },
    { h: 'Amount', w: 22, a: 'right' as const },
    { h: 'Charge', w: 8, a: 'left' as const },
  ];
  const header = () => {
    doc.setFillColor(30, 58, 138);
    doc.rect(M, y, W, 7, 'F');
    let x = M;
    for (const c of cols) {
      text(c.h, c.a === 'right' ? x + c.w - 1.5 : x + 1.5, y + 4.7, { bold: true, size: 8, color: [255, 255, 255], align: c.a });
      x += c.w;
    }
    y += 7;
  };
  header();
  lines.forEach((l, i) => {
    const desc = doc.splitTextToSize(l.description, cols[1]!.w - 3) as string[];
    const h = Math.max(6, desc.length * 4 + 2);
    if (y + h > 262) {
      doc.addPage();
      y = 16;
      header();
    }
    if (i % 2) {
      doc.setFillColor(241, 245, 249);
      doc.rect(M, y, W, h, 'F');
    }
    let x = M;
    const cells = [String(i + 1), '', l.partNo ?? '', String(Number(l.quantity)), money(Number(l.unitPrice)), Number(l.discountPercent) > 0 ? `${Number(l.discountPercent)}%` : '', money(Number(l.amount)), l.billable ? 'Pay' : 'Free'];
    cells.forEach((c, k) => {
      if (k === 1) desc.forEach((d, n) => text(d, x + 1.5, y + 4 + n * 4, { size: 8.5 }));
      else text(c, cols[k]!.a === 'right' ? x + cols[k]!.w - 1.5 : x + 1.5, y + 4, { size: 8.5, align: cols[k]!.a, color: k === 7 && !l.billable ? [6, 95, 70] : [17, 24, 39] });
      x += cols[k]!.w;
    });
    y += h;
  });
  doc.line(M, y, 210 - M, y);
  y += 6;

  // totals
  const total = (label: string, v: number, bold = false, color: [number, number, number] = [17, 24, 39]) => {
    text(label, 210 - M - 40, y, { size: 9, bold, color, align: 'right' });
    text(money(v), 210 - M, y, { size: 9, bold, color, align: 'right' });
    y += 5.5;
  };
  total('Parts and oil (charged)', t.parts);
  total('Labour (charged)', t.labour);
  total('Free of charge', t.free, false, [6, 95, 70]);
  if (t.discount > 0.005) total('Discount given (already deducted)', t.discount, false, [146, 64, 14]);
  total('Customer pays', t.payable, true, [30, 58, 138]);

  // signatures
  y = Math.max(y + 14, 255);
  if (y > 275) {
    doc.addPage();
    y = 40;
  }
  doc.line(M, y, M + 55, y);
  doc.line(210 - M - 55, y, 210 - M, y);
  text('Service advisor', M, y + 4, { size: 8, color: [100, 116, 139] });
  text('Customer signature', 210 - M - 55, y + 4, { size: 8, color: [100, 116, 139] });

  return { doc, fileName: `Job card ${jc.jobCardNo}.pdf` };
}

// ---- The repair order (job card) in the dealership's own layout ---------------------------------------------------

const WORK_TYPE: Record<string, string> = { scheduled: 'PM', ffs: 'FFS', sfs: 'SFS', periodic_maintenance: 'PM', general_repair: 'GR' };

/**
 * "REPAIR ESTIMATE / CONTRACT": the RO number, the customer and the car, the parts and lubricants, the services, the
 * totals, the customer's voice and, on the second page, the terms and the signature lines.
 */
export type RepairOrderVariant = 'order' | 'contract';

export async function buildRepairOrderPdf(d: { jobCard: JobCard; visit: Visit; lines: JobCardLine[]; vehicle?: Vehicle; customer?: Customer; brand: WorkshopBrand; variant?: RepairOrderVariant }): Promise<{ doc: import('jspdf').jsPDF; fileName: string }> {
  const { jobCard: jc, visit, lines, vehicle, customer, brand } = d;
  // The plain "Repair Order" is the workshop copy; the "Repair Estimate / Contract" is what is sent to the customer.
  const contract = d.variant === 'contract';
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const text = writer(doc);
  let y = await drawWorkshopLetterhead(doc, brand, W, { service: true });

  text(contract ? 'REPAIR ESTIMATE / CONTRACT' : 'Repair Order', 105, y + 4, { bold: true, size: 18, align: 'center' });
  text(`RO NO -${roNumber(jc.jobCardNo)}`, 105, y + 12, { bold: true, size: 13, color: [120, 120, 120], align: 'center' });
  y += 20;

  const model = carName(vehicle?.modelName, vehicle?.variant) || (jc.vehicleLabel ?? visit.vehicleLabel ?? '');
  const work = WORK_TYPE[visit.visitType] ?? visitTypeText(visit.visitType);
  y = fieldGrid(doc, y, [
    // Columns: RO Type, Customer Name, Make Model, Color | Mobile, VIN, Engine No, Reg. No | Date, Work Type, ODOM-IN, ODOM-OUT.
    [['RO Type :', 'MECHANICAL'], ['Mobile :', mobileNo(customer?.mobile ?? vehicle?.currentOwner?.mobile)], ['Date :', shortDate(jc.createdAt)]],
    [['Customer Name :', visit.customerName ?? ''], ['VIN :', vehicle?.vin ?? ''], ['Work Type :', work]],
    [['Make Model :', model], ['Engine No :', vehicle?.engineNo ?? ''], ['ODOM-IN :', String(visit.odometerKm)]],
    [['Color :', vehicle?.color ?? ''], ['Reg. No :', regNo(vehicle?.registrationNo)], ['ODOM-OUT :', '—']],
    // The customer's address, under the colour.
    [['Address :', [customer?.address, customer?.city].filter(Boolean).join(', ')], null, null],
  ]);
  y += 5;

  const amountOf = (l: JobCardLine) => (l.billable ? Number(l.amount) : 0);
  // Parts, accessories and lubricants are priced without tax: 18% sales tax is its own column.
  const GOODS_TAX = 18;
  const goodsTax = (l: JobCardLine) => Math.round(amountOf(l) * GOODS_TAX) / 100;
  const goodsCols = [
    { h: 'Description', w: 70, a: 'left' as const },
    { h: 'Qty', w: 12, a: 'center' as const },
    { h: 'Unit Rate', w: 26, a: 'right' as const },
    { h: 'Subtotal', w: 26, a: 'right' as const },
    { h: `Sales Tax ${GOODS_TAX}%`, w: 24, a: 'right' as const },
    { h: 'Total', w: 28, a: 'right' as const },
  ];
  // Descriptions print in capitals on every table.
  const rowOf = (l: JobCardLine) => [l.description.toUpperCase(), String(Number(l.quantity)), fmt(Number(l.unitPrice)), l.billable ? fmt(Number(l.amount)) : 'Free', l.billable ? fmt(goodsTax(l)) : '0', l.billable ? fmt(Number(l.amount) + goodsTax(l)) : 'Free'];
  const goodsGroups = [
    { title: 'Parts', kinds: ['part'], label: 'Sub-total parts:', show: true },
    { title: 'Accessories', kinds: ['accessory'], label: 'Sub-total accessories:', show: lines.some((l) => l.kind === 'accessory') },
    { title: 'Lubricants', kinds: ['lubricant'], label: 'Sub-total lubricants:', show: lines.some((l) => l.kind === 'lubricant') },
  ].filter((g) => g.show);
  const goodsTotal = lines.filter((l) => ['part', 'accessory', 'lubricant'].includes(l.kind)).reduce((n, l) => n + amountOf(l) + goodsTax(l), 0);
  // Services: 5% sales tax on each service row, in its own column, as the invoice charges it. The job card's own
  // "Sales tax" line is not printed as a row. A service from the service schedule without such a line is a free
  // service (the 1st at 1,000 km, the 2nd at 5,000 km): no sales tax on it.
  // The no-charge tasks ticked from a service's checklist (zero price) are the workshop's to-do list, not a charge: they are left off the print.
  const SERVICE_TAX = 5;
  // A no-charge task of the service goes into the included text; the service's own line (its schedule item) is always a row, free or not.
  const isIncludedTask = (l: JobCardLine) => ['labour', 'sublet'].includes(l.kind) && l.source === 'schedule' && !l.billable && Number(l.unitPrice) === 0 && !l.scheduleItemId && !isScheduledServiceName(l.description);
  const serviceRows = lines.filter((l) => ['labour', 'sublet'].includes(l.kind) && !isIncludedTask(l));
  const isTaxLine = (l: JobCardLine) => /^sales tax/i.test(l.description);
  const charged = serviceRows.filter((l) => !isTaxLine(l));
  const hasTaxLine = serviceRows.some(isTaxLine);
  const taxFree = (l: JobCardLine) => !!l.scheduleItemId && !hasTaxLine;
  const taxOf = (l: JobCardLine) => (taxFree(l) ? 0 : Math.round(amountOf(l) * SERVICE_TAX) / 100);
  const base = charged.reduce((n, l) => n + amountOf(l), 0);
  const serviceCols = [
    { h: 'Description', w: 74, a: 'left' as const },
    { h: 'Qty', w: 14, a: 'center' as const },
    { h: 'Unit Rate', w: 24, a: 'right' as const },
    { h: 'Charges', w: 26, a: 'right' as const },
    { h: `Sales Tax ${SERVICE_TAX}%`, w: 24, a: 'right' as const },
    { h: 'Total', w: 24, a: 'right' as const },
  ];
  // The checks and work of the service (no charge) go inside the description cell of the service's own row (the one
  // from the service schedule), under its name in smaller grey text; with no such row, in a row of their own.
  const included = includedText(lines.filter(isIncludedTask).map((l) => l.description));
  const serviceRow = charged.find((l) => l.scheduleItemId) ?? charged.find((l) => l.source === 'schedule') ?? charged[0];
  // A service of the schedule prints as "3rd Service (10,000 KM)", the 1st and 2nd as "FFS (1000 KM)" and
  // "SFS (5000 KM)"; any other job in capitals.
  const serviceTitle = (d: string) => (/^\d+(st|nd|rd|th) service\b/i.test(d) ? jobCardServiceName(d.replace(/ service\b/i, ' Service').replace(/ km\b/gi, ' KM')) : d.toUpperCase());
  const serviceTableRows = charged.map((l) => [
    serviceTitle(l.description),
    String(Number(l.quantity)),
    fmt(Number(l.unitPrice)),
    l.billable ? fmt(Number(l.amount)) : 'Free',
    l.billable ? fmt(taxOf(l)) : '0',
    l.billable ? fmt(Number(l.amount) + taxOf(l)) : 'Free',
  ]);
  const serviceSub: (string | undefined)[] = charged.map((l) => (l === serviceRow && included ? included : undefined));
  if (included && !serviceRow) {
    serviceTableRows.push(['', '', '', '', '', '']);
    serviceSub.push(included);
  }
  const services = base + charged.reduce((n, l) => n + taxOf(l), 0);

  /**
   * Page 1 below the header: the parts, lubricants and services blocks, the totals and the customer's voice. The
   * spacing between the blocks (and, with a lot of lines, the text size) is chosen so that all of it stays on the
   * first page: the roomiest layout that fits is used. Returns the y under it.
   */
  type Layout = { gap: number; size: number; title: number; total: number };
  const PAGE1_BOTTOM = 287;
  const body = (target: import('jspdf').jsPDF, y0: number, k: Layout, bottom: number) => {
    const put = writer(target);
    let yy = y0;
    for (const g of goodsGroups) {
      put(g.title, M, yy, { bold: true, size: k.title });
      const rows = lines.filter((l) => g.kinds.includes(l.kind));
      yy = drawTable(target, yy + 3, goodsCols, rows.map(rowOf), { size: k.size, bottom }) + k.total * 0.6;
      put(g.label, M + 1, yy, { bold: true, size: k.total });
      put(rs(rows.reduce((n, l) => n + amountOf(l) + goodsTax(l), 0)), M + W, yy, { bold: true, size: k.total, align: 'right' });
      yy += k.gap;
    }
    put('Services', M, yy, { bold: true, size: k.title });
    yy = drawTable(target, yy + 3, serviceCols, serviceTableRows, { size: k.size, bottom, sub: serviceSub }) + k.total * 0.6;
    put('Sub-total services:', M + 1, yy, { bold: true, size: k.total });
    put(rs(services), M + W, yy, { bold: true, size: k.total, align: 'right' });
    yy += Math.max(7, k.gap * 0.7);
    put('Grand-Total:', M + 1, yy, { bold: true, size: k.total + 1 });
    put(rs(goodsTotal + services), M + W, yy, { bold: true, size: k.total + 1, align: 'right' });
    yy += 8;
    target.setFont('helvetica', 'bold');
    target.setFontSize(9);
    const voice = target.splitTextToSize(`Voice of Customer : ${visit.complaints ?? ''}`.toUpperCase().replace('VOICE OF CUSTOMER', 'Voice of Customer'), W) as string[];
    voice.forEach((l, i) => put(l, M, yy + i * 4.2, { bold: true, size: 9 }));
    yy += voice.length * 4.2 + 2;
    // What the advisor wrote on the job card (the notes) is printed too.
    if (jc.notes?.trim()) {
      target.setFont('helvetica', 'normal');
      const noteLines = target.splitTextToSize(`Notes : ${jc.notes.trim()}`, W) as string[];
      noteLines.forEach((l, i) => put(l, M, yy + i * 4.2, { size: 9 }));
      yy += noteLines.length * 4.2 + 2;
    }
    yy += 4;
    // The advisor's "Dealership observation" on the job card (blank when none is written), then the standard note, always.
    target.setFont('helvetica', 'normal');
    target.setFontSize(8.5);
    const observation = [`Dealership observation : ${jc.dealershipObservation?.trim() ?? ''}`, `Note : ${PERIODIC_NOTE}`].flatMap((t) => target.splitTextToSize(t, W) as string[]);
    observation.forEach((l, i) => put(l, M, yy + i * 3.9, { size: 8.5 }));
    yy += (observation.length - 1) * 3.9;
    return yy;
  };
  // From the roomiest to the most compact; measured on a scratch document first.
  const layouts: Layout[] = [
    { gap: 18, size: 8.5, title: 13, total: 11 },
    { gap: 15, size: 8.5, title: 13, total: 11 },
    { gap: 12, size: 8.5, title: 13, total: 11 },
    { gap: 10, size: 8, title: 12, total: 10.5 },
    { gap: 9, size: 7.5, title: 11, total: 10 },
    { gap: 8, size: 7, title: 10, total: 9 },
    { gap: 7, size: 6.5, title: 9.5, total: 8.5 },
  ];
  const fits = (k: Layout) => {
    const scratch = new jsPDF({ unit: 'mm', format: 'a4' });
    return body(scratch, y, k, 10_000) <= PAGE1_BOTTOM;
  };
  const chosen = layouts.find(fits);
  // Too many lines even for the most compact layout: the tables run on to another page.
  body(doc, y, chosen ?? layouts[layouts.length - 1]!, chosen ? PAGE1_BOTTOM : 280);

  // Page 2: the terms, the car's check list under them, then the signature lines.
  doc.addPage();
  y = 16;
  text('Remarks / Notes / Terms & Conditions:', M, y, { bold: true, size: 8.5 });
  y += 5;
  for (const t of repairOrderTerms(brand.name)) {
    const wrapped = doc.splitTextToSize(t.text, W - (t.sub ? 8 : 0)) as string[];
    wrapped.forEach((l, i) => text(l, M + (t.sub ? 6 : 0), y + i * 3.9, { size: 8.3 }));
    y += wrapped.length * 3.9 + 1.4;
  }
  y += 5;
  y = drawVehicleChecklist(doc, y);

  // Signatures: the service advisor's name (the account that opened the job card) in a handwritten style, and the
  // jobs: the service chosen for the visit, e.g. "2nd service (5,000 km)".
  const jobs = jobCardServiceName(visit.serviceName ?? lines.find((l) => l.scheduleItemId)?.description ?? '');
  const signatureFont = jc.advisorName ? await loadSignatureFont(doc) : null;
  // 40px (10.6 mm) of space under the check list, then the name and the jobs (about 6.5 mm) above the signature line.
  y += 10.6 + 6.5;
  if (y > 285) {
    doc.addPage();
    y = 30;
  }
  const sign = (label: string, x: number, w: number, above?: { value: string; handwritten?: boolean }) => {
    if (above?.value) {
      if (above.handwritten) {
        // One line in blue ink, set smaller for a long name so it stays on the line.
        doc.setFont(signatureFont ?? 'times', signatureFont ? 'normal' : 'italic');
        let size = signatureFont ? 16 : 12;
        doc.setFontSize(size);
        while (size > 8 && doc.getTextWidth(above.value) > w - 2) doc.setFontSize((size -= 0.5));
        doc.setTextColor(20, 40, 110);
        doc.text(above.value, x + 1, y - 1.8);
      } else {
        // Plain text above the line, wrapped upwards to stay inside the column.
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        const wrapped = doc.splitTextToSize(above.value, w - 1) as string[];
        wrapped.forEach((l, i) => text(l, x + 0.5, y - 2 - (wrapped.length - 1 - i) * 3.6, { bold: true, size: 8 }));
      }
    }
    doc.setDrawColor(40, 40, 40);
    doc.line(x, y, x + w, y);
    text(label, x, y + 4.5, { size: 9 });
  };
  // Five columns of 34 mm (Jobs 40 mm) with 2.5 mm between them: 186 mm.
  sign('Serv. Adv Signature', M, 34, { value: jc.advisorName ?? '', handwritten: true });
  sign('Customer Signature', M + 36.5, 34);
  sign('Mechanic Name', M + 73, 34);
  sign('Jobs', M + 109.5, 40, { value: jobs.toUpperCase() });
  sign('Workshop Controller', M + 152, 34);

  return { doc, fileName: `${contract ? 'Repair estimate' : 'Repair order'} ${jc.jobCardNo}.pdf` };
}

const visitTypeText = (v: string) => v.replace(/_/g, ' ').toUpperCase();
