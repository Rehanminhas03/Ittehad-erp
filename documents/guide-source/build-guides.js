// Builds the short role guides (Word) from guides.js into ../user-guides.  Run: npm run build:guides
const fs = require('fs');
const path = require('path');
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, ShadingType, BorderStyle,
  AlignmentType, HeadingLevel, Footer, PageNumber, LevelFormat, ImageRun,
} = require('docx');
const { common, guides } = require('./guides.js');

const BLUE = '1E3A8A';
const AMBER = 'FEF3C7';
const FONT = 'Calibri';
const outDir = path.join(__dirname, '..', 'user-guides');
const screens = path.join(__dirname, 'shots');
fs.mkdirSync(outDir, { recursive: true });

const run = (text, o = {}) => new TextRun({ text, font: FONT, ...o });
const p = (text, o = {}) => new Paragraph({ spacing: { after: 100 }, ...o, children: [run(text, o.run)] });
const h1 = (text, first) => new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: !first, spacing: { before: 0, after: 140 }, children: [run(text, { bold: true, size: 34, color: BLUE })] });
const h2 = (text) => new Paragraph({ heading: HeadingLevel.HEADING_2, spacing: { before: 260, after: 70 }, keepNext: true, children: [run(text, { bold: true, size: 26, color: BLUE })] });
const bullet = (text) => new Paragraph({ numbering: { reference: 'bul', level: 0 }, spacing: { after: 60 }, children: [run(text)] });
const note = (text) =>
  new Paragraph({
    spacing: { before: 80, after: 120 },
    shading: { type: ShadingType.CLEAR, fill: AMBER },
    border: { left: { style: BorderStyle.SINGLE, size: 18, color: 'F59E0B', space: 6 } },
    indent: { left: 120 },
    children: [run('Note: ', { bold: true }), run(text)],
  });

/** Width and height of a JPEG or PNG, to keep a screenshot's shape. */
function sizeOf(buf) {
  if (buf[0] === 0x89) return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const marker = buf[i + 1];
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    i += 2 + buf.readUInt16BE(i + 2);
  }
  throw new Error('size');
}
const picture = (name) => {
  const data = fs.readFileSync(path.join(screens, name));
  const { w, h } = sizeOf(data);
  const width = 580;
  const height = Math.round((h / w) * width);
  return new Paragraph({
    spacing: { after: 140 },
    indent: { left: 900 },
    keepLines: true,
    children: [new ImageRun({ type: name.endsWith('.png') ? 'png' : 'jpg', data, transformation: { width, height }, altText: { title: name, description: name, name } })],
  });
};

for (const g of guides) {
  const children = [];
  let n = 0;
  const numberings = [];
  const stepsRef = () => {
    const ref = `steps${++n}`;
    numberings.push({ reference: ref, levels: [{ level: 0, format: LevelFormat.DECIMAL, text: 'Step %1:', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 900, hanging: 900 } }, run: { bold: true, color: BLUE, font: FONT } } }] });
    return ref;
  };

  // ---- first page: what this guide is, in one page
  children.push(new Paragraph({ spacing: { before: 600, after: 80 }, children: [run(g.title, { bold: true, size: 60, color: BLUE })] }));
  children.push(new Paragraph({ spacing: { after: 240 }, children: [run(g.subtitle, { bold: true, size: 36 })] }));
  children.push(p(`${common.system} · ${common.dealerships}`, { run: { size: 22, color: '475569' } }));
  children.push(p(`${g.audience} · ${common.version}`, { run: { size: 20, color: '475569' } }));
  children.push(h2('Your role in one line'));
  children.push(p(g.oneLine));
  if (g.menu) children.push(p(g.menu, { run: { size: 20, color: '475569' } }));
  children.push(h2('How the work goes'));
  const flow = stepsRef();
  g.flow.forEach((t) => children.push(new Paragraph({ numbering: { reference: flow, level: 0 }, spacing: { after: 70 }, children: [run(t)] })));
  children.push(h2('What is in this guide'));
  g.tasks.forEach((t, i) => children.push(bullet(`${i + 1}.  ${t.t}`)));
  children.push(note(common.screenNote));

  // ---- the tasks
  g.tasks.forEach((t, i) => {
    children.push(h2(`${i + 1}.  ${t.t}`));
    children.push(p(t.intro));
    const ref = stepsRef();
    t.steps.forEach((s) => {
      const step = typeof s === 'string' ? { t: s } : s;
      children.push(new Paragraph({ numbering: { reference: ref, level: 0 }, spacing: { after: 70 }, keepNext: !!step.img, children: [run(step.t)] }));
      if (step.img) children.push(picture(step.img));
    });
    if (t.note) children.push(note(t.note));
  });

  // ---- help
  children.push(h2('Getting help'));
  g.help.forEach((t) => children.push(bullet(t)));
  children.push(bullet('Something looks wrong: note the page, the time and what you clicked, and tell your Manager.'));

  const doc = new Document({
    creator: 'Ittehad DMS',
    title: `${g.title} ${g.subtitle}`,
    styles: { default: { document: { run: { font: FONT, size: 22 } } } },
    numbering: { config: [{ reference: 'bul', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 270 } } } }] }, ...numberings] },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1273, right: 1273 } } },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [run(`${g.title} ${g.subtitle} · page `, { size: 16, color: '64748B' }), new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 16, color: '64748B' })] })] }) },
      children,
    }],
  });
  Packer.toBuffer(doc).then((buf) => {
    const file = path.join(outDir, g.file);
    fs.writeFileSync(file, buf);
    console.log('written', g.file, Math.round(buf.length / 1024), 'KB');
  });
}
