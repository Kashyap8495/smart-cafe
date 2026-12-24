import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';

/** The standard PDF fonts cannot draw every character (including ₹), so text is made safe first. */
export const pdfSafe = (s: string) =>
  s.replace(/₹/g, 'Rs.').replace(/×/g, 'x').replace(/★/g, '*').normalize('NFKD').replace(/[^\x20-\x7E -ÿ]/g, '');

export interface PdfTable {
  columns: { label: string; width: number; align?: 'right' }[];
  rows: string[][];
}

export interface PdfDoc {
  title: string;
  subtitle?: string;
  headerLines?: string[];
  table: PdfTable;
  totals?: [label: string, value: string, strong?: boolean][];
  footer?: string[];
  landscape?: boolean;
}

/** Shared renderer for invoices and report exports. */
export async function renderPdf(doc: PdfDoc): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(pdfSafe(doc.title));
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const size: [number, number] = doc.landscape ? [842, 595] : [595, 842];
  const margin = 40;
  const ink = rgb(0.14, 0.14, 0.14);
  const accent = rgb(0.15, 0.23, 0.16);
  const muted = rgb(0.45, 0.45, 0.45);
  let page: PDFPage = pdf.addPage(size);
  let y = size[1] - margin;
  const width = size[0] - margin * 2;

  const fit = (text: string, f: PDFFont, s: number, max: number) => {
    let t = pdfSafe(text);
    if (f.widthOfTextAtSize(t, s) <= max) return t;
    while (t.length > 1 && f.widthOfTextAtSize(`${t}...`, s) > max) t = t.slice(0, -1);
    return `${t}...`;
  };
  const draw = (text: string, x: number, s = 9, f = font, color = ink, max = width) => page.drawText(fit(text, f, s, max), { x, y, size: s, font: f, color });
  const rule = () => page.drawLine({ start: { x: margin, y }, end: { x: size[0] - margin, y }, thickness: 0.6, color: rgb(0.82, 0.8, 0.76) });

  draw(doc.title, margin, 18, bold, accent);
  y -= 16;
  if (doc.subtitle) {
    draw(doc.subtitle, margin, 9, font, muted);
    y -= 14;
  }
  for (const line of doc.headerLines ?? []) {
    draw(line, margin);
    y -= 13;
  }
  y -= 8;

  const scale = width / doc.table.columns.reduce((n, c) => n + c.width, 0);
  const row = (cells: string[], f: PDFFont) => {
    let x = margin;
    doc.table.columns.forEach((c, i) => {
      const w = c.width * scale;
      const text = fit(cells[i] ?? '', f, 8.5, w - 6);
      const offset = c.align === 'right' ? w - f.widthOfTextAtSize(text, 8.5) - 3 : 3;
      page.drawText(text, { x: x + offset, y, size: 8.5, font: f, color: ink });
      x += w;
    });
  };
  const header = () => {
    row(doc.table.columns.map((c) => c.label), bold);
    y -= 6;
    rule();
    y -= 13;
  };
  const ensure = (needed: number) => {
    if (y > margin + needed) return false;
    page = pdf.addPage(size);
    y = size[1] - margin;
    return true;
  };
  header();
  for (const r of doc.table.rows) {
    if (ensure(20)) header();
    row(r, font);
    y -= 14;
  }
  rule();
  y -= 16;
  for (const [label, value, strong] of doc.totals ?? []) {
    ensure(20);
    const f = strong ? bold : font;
    const s = strong ? 11 : 9;
    page.drawText(pdfSafe(label), { x: size[0] - margin - 220, y, size: s, font: f, color: ink });
    const v = pdfSafe(value);
    page.drawText(v, { x: size[0] - margin - f.widthOfTextAtSize(v, s), y, size: s, font: f, color: ink });
    y -= strong ? 18 : 14;
  }
  y -= 10;
  for (const line of doc.footer ?? []) {
    ensure(20);
    draw(line, margin, 8.5, font, muted);
    y -= 12;
  }
  return pdf.save();
}
