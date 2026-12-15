import type { OrderIntake } from '../../salesApi';

/**
 * The order intake sheet, laid out like the dealership's own Excel: the dealership name and the report title on top, then
 * Sr#, Vehicle (the brand, one merged cell), Variants and, under each date, two columns: ORDER INTAKE (cars booked that day)
 * and BALANCE PAYMENT (orders whose balance payment came in that day). Over several days a TOTAL pair closes the row, and a
 * TOTAL row closes the sheet. Drawn on screen, as an Excel file and as a PDF.
 */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** 2026-12-15 → 15-Dec-26 */
export const dayLabel = (d: string) => `${d.slice(8, 10)}-${MONTHS[Number(d.slice(5, 7)) - 1]}-${d.slice(2, 4)}`;

/** "T2 i-DM PHEV" → T2 IDM, "T2 Petrol 2.0 TGDI AWD" → T2 PETROL, "X70 Plus 1.5 TCI" → X-70 PLUS, "Dashing 1.5 TCI" → DASHING. */
export function shortVariant(variant: string | null, model: string) {
  const s = (variant || model)
    .toUpperCase()
    .replace(/\bI-DM\b/g, 'IDM')
    .split(/\s+/)
    .filter((t) => t && !/^\d+(\.\d+)?$|^(TCI|TGDI|AWD|PHEV)$/.test(t))
    .join(' ')
    .replace(/^X(\d)/, 'X-$1');
  return s || model.toUpperCase();
}

const sum = (a: number[]) => a.reduce((s, n) => s + n, 0);

interface Line {
  intakeDay: number[];
  balanceDay: number[];
  intake: number;
  balance: number;
}
export interface Sheet {
  heading: string;
  title: string;
  brand: string;
  days: string[];
  /** A TOTAL pair after the days (more than one day). */
  totals: boolean;
  rows: (Line & { sr: number; variant: string })[];
  total: Line;
}

export function buildSheet(data: OrderIntake, kind: 'daily' | 'monthly' | 'custom'): Sheet {
  const single = data.days.length === 1;
  const when = single
    ? dayLabel(data.from)
    : kind === 'monthly'
      ? `${MONTHS[Number(data.from.slice(5, 7)) - 1]}-${data.from.slice(2, 4)}`
      : `${dayLabel(data.from)} TO ${dayLabel(data.to)}`;
  // Sundays are left out (the showroom is closed), unless something was booked or paid that day.
  const keep = data.days
    .map((d, i) => ({ d, i }))
    .filter(({ d, i }) => single || new Date(`${d}T00:00:00Z`).getUTCDay() !== 0 || data.rows.some((r) => (r.intake[i] ?? 0) + (r.balance[i] ?? 0) > 0));
  const pick = (a: number[]) => keep.map(({ i }) => a[i] ?? 0);
  const days = keep.map(({ d }) => d);
  const rows = data.rows.map((r, i) => ({ sr: i + 1, variant: shortVariant(r.variant, r.model), intakeDay: pick(r.intake), balanceDay: pick(r.balance), intake: sum(r.intake), balance: sum(r.balance) }));
  return {
    heading: (data.dealershipName ?? '').toUpperCase(),
    title: `${single ? 'DAILY' : kind === 'monthly' ? 'MONTHLY' : ''} INTAKE ORDER / BALANCE PAYMENT REPORT ${when}`.trim().toUpperCase(),
    brand: (data.brand ?? '').toUpperCase(),
    days,
    totals: !single,
    rows,
    total: {
      intakeDay: days.map((_, i) => sum(rows.map((r) => r.intakeDay[i] ?? 0))),
      balanceDay: days.map((_, i) => sum(rows.map((r) => r.balanceDay[i] ?? 0))),
      intake: sum(rows.map((r) => r.intake)),
      balance: sum(rows.map((r) => r.balance)),
    },
  };
}

/** The number columns after Variants: for each date its two columns, then (several days) the TOTAL pair. */
export interface NumCol {
  group: string;
  kind: 'intake' | 'balance';
  value: (l: Line) => number;
}
export function numCols(s: Sheet): NumCol[] {
  const cols: NumCol[] = s.days.flatMap((d, i): NumCol[] => [
    { group: dayLabel(d), kind: 'intake', value: (l) => l.intakeDay[i] ?? 0 },
    { group: dayLabel(d), kind: 'balance', value: (l) => l.balanceDay[i] ?? 0 },
  ]);
  if (s.totals) cols.push({ group: 'TOTAL', kind: 'intake', value: (l) => l.intake }, { group: 'TOTAL', kind: 'balance', value: (l) => l.balance });
  return cols;
}
/** The top header: each date (and TOTAL) once, over its two columns. */
export const groups = (s: Sheet) => [...s.days.map(dayLabel), ...(s.totals ? ['TOTAL'] : [])];
export const SUB = { intake: 'ORDER INTAKE', balance: 'BALANCE PAYMENT' } as const;
/** Zero shows as "-" in the variant rows (as on the dealership's sheet); the TOTAL row shows 0. */
export const dash = (n: number) => (n ? String(n) : '-');

// ---- Excel (.xlsx) ----
const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const colName = (i: number): string => (i < 26 ? String.fromCharCode(65 + i) : colName(Math.floor(i / 26) - 1) + String.fromCharCode(65 + (i % 26)));

export async function sheetXlsx(s: Sheet) {
  const { default: JSZip } = await import('jszip');
  const nc = numCols(s);
  const count = 3 + nc.length;
  const L = colName(count - 1);
  const str = (ref: string, st: number, v: string) => `<c r="${ref}" s="${st}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
  const num = (ref: string, st: number, v: number) => `<c r="${ref}" s="${st}"><v>${v}</v></c>`;
  const blank = (ref: string, st: number) => `<c r="${ref}" s="${st}"/>`;
  // Styles: 1 heading, 2 title, 3 column header, 4 centred, 5 left, 6 number (blue), 7 total, 8 sub-header (smaller).
  const band = (r: number, text: string, st: number, ht: number) =>
    `<row r="${r}" ht="${ht}" customHeight="1">${str(`A${r}`, st, text)}${Array.from({ length: count - 1 }, (_, i) => blank(`${colName(i + 1)}${r}`, st)).join('')}</row>`;
  const top =
    `<row r="3" ht="22" customHeight="1">${str('A3', 3, 'Sr#')}${str('B3', 3, 'Vehicle')}${str('C3', 3, 'Variants')}` +
    nc.map((c, i) => (c.kind === 'intake' ? str(`${colName(3 + i)}3`, 3, c.group) : blank(`${colName(3 + i)}3`, 3))).join('') +
    '</row>';
  const sub = `<row r="4" ht="32" customHeight="1">${blank('A4', 3)}${blank('B4', 3)}${blank('C4', 3)}${nc.map((c, i) => str(`${colName(3 + i)}4`, 8, SUB[c.kind])).join('')}</row>`;
  const body = s.rows
    .map((row, k) => {
      const r = k + 5;
      const cells = [num(`A${r}`, 4, row.sr), k === 0 ? str(`B${r}`, 4, s.brand) : blank(`B${r}`, 4), str(`C${r}`, 5, row.variant)];
      nc.forEach((c, i) => {
        const v = c.value(row);
        const ref = `${colName(3 + i)}${r}`;
        cells.push(v ? num(ref, c.group === 'TOTAL' ? 4 : 6, v) : str(ref, 4, '-'));
      });
      return `<row r="${r}" ht="22" customHeight="1">${cells.join('')}</row>`;
    })
    .join('');
  const tr = s.rows.length + 5;
  const total = `<row r="${tr}" ht="22" customHeight="1">${blank(`A${tr}`, 7)}${blank(`B${tr}`, 7)}${str(`C${tr}`, 7, 'TOTAL')}${nc.map((c, i) => num(`${colName(3 + i)}${tr}`, 7, c.value(s.total))).join('')}</row>`;
  const merges = [
    `A1:${L}1`,
    `A2:${L}2`,
    'A3:A4',
    'B3:B4',
    'C3:C4',
    ...nc.flatMap((c, i) => (c.kind === 'intake' ? [`${colName(3 + i)}3:${colName(4 + i)}3`] : [])),
    ...(s.rows.length > 1 ? [`B5:B${s.rows.length + 4}`] : []),
  ];
  const widths = [6, 12, 16, ...nc.map(() => (s.days.length > 1 ? 10 : 18))];
  const sheet =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane xSplit="3" ySplit="4" topLeftCell="D5" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/>' +
    `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` +
    `<sheetData>${band(1, s.heading, 1, 34)}${band(2, s.title, 2, 30)}${top}${sub}${body}${total}</sheetData>` +
    `<mergeCells count="${merges.length}">${merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` +
    '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="8" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>';
  const al = (h: string) => `<alignment horizontal="${h}" vertical="center" wrapText="1"/>`;
  const styles =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<fonts count="7"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="20"/><name val="Calibri"/></font><font><b/><sz val="16"/><name val="Calibri"/></font>' +
    '<font><b/><sz val="12"/><name val="Courier New"/></font><font><sz val="12"/><name val="Courier New"/></font><font><sz val="12"/><color rgb="FF2F6EBA"/><name val="Courier New"/></font>' +
    '<font><b/><sz val="9"/><name val="Courier New"/></font></fonts>' +
    '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFB8CCE4"/><bgColor indexed="64"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FF4A90D9"/><bgColor indexed="64"/></patternFill></fill></fills>' +
    '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FF000000"/></left><right style="thin"><color rgb="FF000000"/></right><top style="thin"><color rgb="FF000000"/></top><bottom style="thin"><color rgb="FF000000"/></bottom><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="9">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    `<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${al('center')}</xf>` +
    `<xf numFmtId="0" fontId="2" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${al('center')}</xf>` +
    `<xf numFmtId="0" fontId="3" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${al('center')}</xf>` +
    `<xf numFmtId="0" fontId="4" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">${al('center')}</xf>` +
    `<xf numFmtId="0" fontId="4" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">${al('left')}</xf>` +
    `<xf numFmtId="0" fontId="5" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">${al('center')}</xf>` +
    `<xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${al('center')}</xf>` +
    `<xf numFmtId="0" fontId="6" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${al('center')}</xf></cellXfs></styleSheet>`;
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
  );
  zip.file(
    '_rels/.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
  );
  zip.file(
    'xl/workbook.xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Order intake" sheetId="1" r:id="rId1"/></sheets></workbook>',
  );
  zip.file(
    'xl/_rels/workbook.xml.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
  );
  zip.file('xl/styles.xml', styles);
  zip.file('xl/worksheets/sheet1.xml', sheet);
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

// ---- PDF (landscape; A3 when many days need the width) ----
export async function sheetPdf(s: Sheet) {
  const { jsPDF } = await import('jspdf');
  const wide = s.days.length > 6;
  const doc = new jsPDF({ unit: 'mm', format: wide ? 'a3' : 'a4', orientation: 'landscape', compress: true });
  const W = wide ? 420 : 297;
  const H = wide ? 297 : 210;
  const M = 8;
  const CW = W - 2 * M;
  const nc = numCols(s);
  const weights = [6, 12, 16, ...nc.map(() => (s.days.length > 1 ? 6 : 14))];
  const totalW = weights.reduce((a, b) => a + b, 0);
  const ws = weights.map((w) => (CW * w) / totalW);
  const xs = ws.map((_, i) => M + ws.slice(0, i).reduce((a, b) => a + b, 0));
  const RH = 7;
  const many = nc.length > 30;
  const fs = many ? 5.5 : nc.length > 14 ? 7 : 10;
  let y = M;
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.2);
  const band = (text: string, h: number, size: number) => {
    doc.setFillColor(184, 204, 228);
    doc.rect(M, y, CW, h, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(size);
    doc.setTextColor(0, 0, 0);
    doc.text(text, M + CW / 2, y + h / 2 + size * 0.13, { align: 'center' });
    y += h;
  };
  band(s.heading, 13, 18);
  band(s.title, 11, 14);
  const centred = (text: string | string[], i: number, top: number, h: number, span = 1) => {
    const w = ws.slice(i, i + span).reduce((a, b) => a + b, 0);
    const lines = Array.isArray(text) ? text : [text];
    const lh = fs * 0.4;
    lines.forEach((l, k) => doc.text(l, xs[i]! + w / 2, top + h / 2 - ((lines.length - 1) * lh) / 2 + k * lh + fs * 0.13, { align: 'center' }));
  };
  const header = () => {
    const h1 = RH;
    const h2 = RH + 2;
    doc.setFillColor(74, 144, 217);
    doc.rect(M, y, CW, h1 + h2, 'FD');
    doc.setFont('courier', 'bold');
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(fs);
    ['Sr#', 'Vehicle', 'Variants'].forEach((h, i) => {
      if (i) doc.line(xs[i]!, y, xs[i]!, y + h1 + h2);
      centred(h, i, y, h1 + h2);
    });
    doc.line(xs[3]!, y + h1, M + CW, y + h1);
    nc.forEach((c, i) => {
      const x = xs[3 + i]!;
      doc.line(x, c.kind === 'intake' ? y : y + h1, x, y + h1 + h2);
      if (c.kind === 'intake') centred(c.group, 3 + i, y, h1, 2);
    });
    doc.setFontSize(Math.max(fs - 2.5, 4));
    nc.forEach((c, i) => centred(c.kind === 'intake' ? ['ORDER', 'INTAKE'] : ['BALANCE', 'PAYMENT'], 3 + i, y + h1, h2));
    doc.setFontSize(fs);
    y += h1 + h2;
  };
  header();
  const cell = (i: number, v: string, opts: { left?: boolean; blue?: boolean } = {}) => {
    doc.setTextColor(...((opts.blue ? [47, 110, 186] : [0, 0, 0]) as [number, number, number]));
    if (opts.left) doc.text(v, xs[i]! + 1.2, y + RH / 2 + fs * 0.13);
    else centred(v, i, y, RH);
  };
  const startY = y;
  doc.setFont('courier', 'normal');
  s.rows.forEach((r) => {
    if (y + RH > H - M) {
      doc.addPage();
      y = M;
      header();
      doc.setFont('courier', 'normal');
    }
    // Row lines, except across the Vehicle column (one merged cell for the brand).
    doc.line(M, y + RH, xs[1]!, y + RH);
    doc.line(xs[2]!, y + RH, M + CW, y + RH);
    [M, ...xs.slice(1), M + CW].forEach((x) => doc.line(x, y, x, y + RH));
    cell(0, String(r.sr));
    cell(2, r.variant, { left: true });
    nc.forEach((c, i) => cell(3 + i, dash(c.value(r)), { blue: c.group !== 'TOTAL' && !!c.value(r) }));
    y += RH;
  });
  doc.setTextColor(0, 0, 0);
  doc.setFont('courier', 'bold');
  if (y > startY) centred(s.brand, 1, startY, y - startY);
  doc.setFillColor(184, 204, 228);
  doc.rect(M, y, CW, RH, 'FD');
  [...xs.slice(1)].forEach((x) => doc.line(x, y, x, y + RH));
  cell(2, 'TOTAL');
  nc.forEach((c, i) => cell(3 + i, String(c.value(s.total))));
  return doc;
}
