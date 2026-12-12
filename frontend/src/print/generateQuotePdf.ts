import { PDFDocument, StandardFonts, type PDFPage } from 'pdf-lib';
import { layouts, measure, money } from '../editor/types';
import { placements } from '../showroom/placement';
import { drawBlueprint } from './drawBlueprint';
import { quoteCode, type PrintableQuote } from './quotePrint';
import { renderQuoteViews } from './renderViews';
import {
  contentWidth, green, ink, light, lightInk, margin, muted, pageHeight, pageWidth, panel,
  rightText, rule, white, type Fonts,
} from './style';

function pageFrame(page: PDFPage, fonts: Fonts, code: string, number: number) {
  page.drawRectangle({ x: margin, y: 734, width: 24, height: 24, color: green });
  page.drawSvgPath('M 4 9 L 12 5 L 20 9 L 12 13 Z M 4 12 L 12 16 L 20 12 M 4 15 L 12 19 L 20 15', {
    x: margin, y: 758, borderColor: white, borderWidth: .9,
  });
  page.drawText('StoneForm', { x: margin + 32, y: 741, font: fonts.bold, size: 14, color: ink });
  rightText(page, code, pageWidth - margin, 742, fonts.mono, 11, green);
  page.drawLine({ start: { x: margin, y: 725 }, end: { x: pageWidth - margin, y: 725 }, color: rule, thickness: .8 });
  page.drawLine({ start: { x: margin, y: 44 }, end: { x: pageWidth - margin, y: 44 }, color: rule, thickness: .7 });
  page.drawText('StoneForm   /   Countertop estimate', { x: margin, y: 29, font: fonts.regular, size: 8, color: muted });
  rightText(page, number + ' / 2', pageWidth - margin, 29, fonts.mono, 8, muted);
}

async function customerName(pdf: PDFDocument, page: PDFPage, name: string, fonts: Fonts) {
  const text = name.replace(/\s+/gu, ' ').trim();
  const font = fonts.bold;
  const glyphs = new Set(font.getCharacterSet());
  if (Array.from(text).every(character => glyphs.has(character.codePointAt(0)!))) {
    const size = Math.min(17, 17 * contentWidth / font.widthOfTextAtSize(text, 17));
    page.drawText(text, { font, size, x: margin, y: 656, color: ink });
    return;
  }

  // The system font fallback can draw names outside the standard PDF font.
  const canvas = document.createElement('canvas');
  canvas.width = contentWidth * 3;
  canvas.height = 76;
  const context = canvas.getContext('2d')!;
  context.font = '700 51px system-ui, sans-serif';
  context.fillStyle = '#202c25';
  context.textBaseline = 'top';
  context.fillText(text, 0, 0, canvas.width);
  const image = await pdf.embedPng(canvas.toDataURL('image/png'));
  page.drawImage(image, { x: margin, y: 647, width: contentWidth, height: 25.3 });
}

function estimateDetails(page: PDFPage, quote: PrintableQuote, fonts: Fonts, prepared: string) {
  const { design, preview } = quote;
  const material = preview.lines.find(line => line.code === design.material) ?? preview.lines[0];
  const placement = placements.find(item => item.id === design.placement)?.title ?? 'Back wall';
  const layout = layouts.find(item => item.id === design.shape)?.name ?? 'Countertop';
  const dimensions = [
    measure(design.width) + ' in wide',
    measure(design.depth) + ' in deep',
    ...(design.shape === 'l' || design.shape === 'u' ? [measure(design.leftRun) + ' in left'] : []),
    ...(design.shape === 'l-right' || design.shape === 'u' ? [measure(design.rightRun) + ' in right'] : []),
  ];
  const leftWidth = 368, cardY = 569, cardHeight = 62;
  panel(page, margin, cardY, leftWidth, cardHeight);
  const labels = [
    { x: margin + 11, label: 'MATERIAL', value: material.label },
    { x: margin + 152, label: 'LAYOUT', value: layout },
    { x: margin + 232, label: 'ROOM POSITION', value: placement },
  ];
  for (const { x, label, value } of labels) {
    page.drawText(label, { x, y: 615, size: 7.8, font: fonts.mono, color: muted });
    page.drawText(value, { x, y: 600, size: 10, font: fonts.bold, color: ink });
  }
  page.drawText(dimensions.join('   /   '), { x: margin + 11, y: 580, size: 8.2, font: fonts.regular, color: muted });

  const totalLeft = margin + leftWidth + 10, totalWidth = contentWidth - leftWidth - 10;
  page.drawRectangle({ x: totalLeft, y: cardY, width: totalWidth, height: cardHeight, color: green });
  page.drawText('ESTIMATED TOTAL', { x: totalLeft + 11, y: 615, size: 8, font: fonts.mono, color: lightInk });
  page.drawText(money(preview.total!), { x: totalLeft + 11, y: 587, size: 21, font: fonts.bold, color: white });
  page.drawText('USD / before tax', { x: totalLeft + 11, y: 575, size: 7.4, font: fonts.regular, color: lightInk });

  const positions = { code: margin + 7, label: margin + 104, quantity: margin + 357, rate: margin + 443, amount: margin + contentWidth - 7 };
  page.drawRectangle({ x: margin, y: 538, width: contentWidth, height: 18, color: green });
  page.drawText('CODE', { x: positions.code, y: 544, font: fonts.mono, size: 7.8, color: white });
  page.drawText('QUOTE ITEM', { x: positions.label, y: 544, font: fonts.mono, size: 7.8, color: white });
  rightText(page, 'QUANTITY', positions.quantity, 544, fonts.mono, 7.8, white);
  rightText(page, 'UNIT PRICE', positions.rate, 544, fonts.mono, 7.8, white);
  rightText(page, 'AMOUNT', positions.amount, 544, fonts.mono, 7.8, white);

  const rowHeight = Math.min(15, 116 / preview.lines.length);
  const itemSize = Math.min(9, rowHeight - 1.3);
  preview.lines.forEach((line, index) => {
    const y = 525 - index * rowHeight;
    if (index % 2 === 0) page.drawRectangle({ x: margin, y: y - 4, width: contentWidth, height: rowHeight, color: light });
    page.drawText(line.code.toUpperCase(), { x: positions.code, y, font: fonts.mono, size: Math.min(8, itemSize), color: green });
    page.drawText(line.label, { x: positions.label, y, font: fonts.regular, size: itemSize, color: ink });
    rightText(page, measure(line.quantity) + ' ' + line.unit, positions.quantity, y, fonts.regular, itemSize, muted);
    rightText(page, money(line.rate), positions.rate, y, fonts.regular, itemSize, ink);
    rightText(page, money(line.amount), positions.amount, y, fonts.bold, itemSize, ink);
  });
  const noteY = 525 - preview.lines.length * rowHeight;
  page.drawLine({ start: { x: margin, y: noteY + 10 }, end: { x: pageWidth - margin, y: noteY + 10 }, color: rule, thickness: .7 });
  page.drawText('Gross stone area: ' + measure(preview.area) + ' sq ft   /   Exposed edge: ' + measure(preview.exposedLength) + ' lin ft', {
    x: margin, y: noteY - 5, font: fonts.regular, size: 8.4, color: muted,
  });
  rightText(page, 'Rate book as of ' + prepared, pageWidth - margin, noteY - 5, fonts.regular, 8.4, muted);
}

export async function generateQuotePdf(quote: PrintableQuote) {
  if (!quote.preview.lines.length || quote.preview.total == null || !quote.preview.outline.length || quote.preview.findings.length) {
    throw new Error('Resolve the plan issues before printing this estimate.');
  }

  const views = await renderQuoteViews(quote);
  const pdf = await PDFDocument.create();
  const code = quoteCode(quote);
  pdf.setTitle('StoneForm ' + code + ' / ' + quote.name);
  pdf.setAuthor('StoneForm');
  pdf.setSubject('Itemized countertop estimate, showroom images and measured plan');

  const [regular, bold, editorial, mono] = await Promise.all([
    pdf.embedFont(StandardFonts.Helvetica),
    pdf.embedFont(StandardFonts.HelveticaBold),
    pdf.embedFont(StandardFonts.TimesRoman),
    pdf.embedFont(StandardFonts.Courier),
  ]);
  const fonts = { regular, bold, editorial, mono };
  const prepared = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const created = quote.createdDate ? new Date(quote.createdDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
  const summary = pdf.addPage([pageWidth, pageHeight]);
  pageFrame(summary, fonts, code, 1);
  summary.drawText('Countertop estimate', { x: margin, y: 683, font: editorial, size: 33, color: ink });
  await customerName(pdf, summary, quote.name, fonts);
  summary.drawText((quote.id ? 'Saved quote' : 'Draft estimate') + (created ? ' / Created ' + created : '') + ' / Prepared ' + prepared, {
    x: margin, y: 639, font: regular, size: 9, color: muted,
  });
  estimateDetails(summary, quote, fonts, prepared);

  summary.drawText('Kitchen preview', { x: margin, y: 380, font: editorial, size: 18, color: ink });
  const hero = await pdf.embedJpg(views.hero);
  summary.drawImage(hero, { x: margin, y: 77, width: contentWidth, height: 288 });
  summary.drawText('3D showroom preview of the selected countertop and room position', {
    x: margin, y: 61, font: regular, size: 8.7, color: muted,
  });

  const drawings = pdf.addPage([pageWidth, pageHeight]);
  pageFrame(drawings, fonts, code, 2);
  drawings.drawText('Views & blueprint', { x: margin, y: 683, font: editorial, size: 33, color: ink });
  drawings.drawText('Four views of the quoted design', { x: margin, y: 664, font: regular, size: 9.2, color: muted });
  const column = (contentWidth - 14) / 2;
  for (const [index, view] of views.gallery.entries()) {
    const x = margin + index % 2 * (column + 14);
    const y = 535 - Math.floor(index / 2) * 137;
    const frame = await pdf.embedJpg(view.image);
    drawings.drawImage(frame, { x, y, width: column, height: 118.3 });
    drawings.drawText(String(index + 1).padStart(2, '0') + '  ' + view.caption, { x, y: y - 13, font: regular, size: 8.7, color: muted });
  }
  drawBlueprint(drawings, quote, fonts);
  return pdf.save();
}
