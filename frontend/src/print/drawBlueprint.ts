import type { PDFPage } from 'pdf-lib';
import { outlineBounds, svgOutline } from '../editor/geometry';
import { fixtureSizes, measure, type Point } from '../editor/types';
import { centerText, contentWidth, copper, green, ink, light, margin, muted, panel, type Fonts, rule, white } from './style';
import type { PrintableQuote } from './quotePrint';

export function drawBlueprint(page: PDFPage, quote: PrintableQuote, fonts: Fonts) {
  const { preview, design } = quote;
  const fieldY = 94, fieldHeight = 232, centerX = margin + contentWidth / 2;
  const fieldTop = fieldY + fieldHeight;
  const bounds = outlineBounds(preview.outline);
  const width = design.width;
  const height = Math.max(...preview.runs.map(run => run.y + run.depth));
  const scale = Math.min((contentWidth - 132) / bounds.width, (fieldHeight - 64) / bounds.depth);
  const originX = centerX - (bounds.x + bounds.width / 2) * scale;
  const originY = fieldY + (fieldHeight + bounds.depth * scale) / 2 + bounds.y * scale - 2;
  const x = (value: number) => originX + value * scale;
  const y = (value: number) => originY - value * scale;
  const point = (value: Point) => ({ x: x(value.x), y: y(value.y) });
  const dimensionStroke = { color: muted, thickness: .55 };
  const span = (ax: number, ay: number, bx: number, by: number) =>
    page.drawLine({ start: { x: ax, y: ay }, end: { x: bx, y: by }, ...dimensionStroke });

  page.drawText('Dimensioned blueprint', { x: margin, y: 354, font: fonts.editorial, size: 19, color: ink });
  page.drawRectangle({ x: margin + 370, y: 348, width: 170, height: 16, color: light });
  centerText(page, 'INCHES  /  PLAN VIEW', margin + 455, 353.2, fonts.mono, 8, green);
  panel(page, margin, fieldY, contentWidth, fieldHeight, light);
  for (let gridX = margin + 18; gridX < margin + contentWidth - 10; gridX += 12) {
    page.drawLine({ start: { x: gridX, y: fieldY + 8 }, end: { x: gridX, y: fieldTop - 8 }, color: rule, thickness: .3 });
  }
  for (let gridY = fieldY + 12; gridY < fieldTop - 8; gridY += 12) {
    page.drawLine({ start: { x: margin + 9, y: gridY }, end: { x: margin + contentWidth - 9, y: gridY }, color: rule, thickness: .3 });
  }

  page.drawSvgPath(svgOutline(preview.outline), {
    x: originX, y: originY, scale, color: white, borderColor: rule, borderWidth: .24 / scale,
  });
  for (const edge of preview.edges) {
    const wall = edge.profile === 'wall';
    const upgrade = !wall && (edge.profile !== 'eased' || Boolean(design.edgeDetails[edge.id]));
    edge.path.slice(1).forEach((next, index) => page.drawLine({
      start: point(edge.path[index]), end: point(next), color: upgrade ? copper : wall ? muted : green,
      thickness: upgrade ? 1.6 : 1.1, dashArray: wall ? [3, 2] : undefined,
    }));
    const detail = design.edgeDetails[edge.id];
    const at = edge.path[Math.floor(edge.path.length / 2)];
    if (detail) centerText(page, measure(detail.width) + ' x ' + measure(detail.depth), x(at.x), y(at.y) - 8, fonts.bold, 6.7, copper);
  }
  for (const corner of preview.corners.filter(item => item.selected)) {
    const at = point(corner.position);
    const label = (corner.kind === 'round' ? 'R' : 'C') + measure(corner.size);
    page.drawCircle({ ...at, size: 1.8, color: copper });
    page.drawText(label, { x: at.x + 3, y: at.y + 4, font: fonts.bold, size: 6.8, color: copper });
  }

  function horizontal(from: number, to: number, baseline: number, markerY: number, value: number, tag = '') {
    const a = x(from), b = x(to);
    span(a, markerY, a, baseline + 4);
    span(b, markerY, b, baseline + 4);
    span(a, baseline, b, baseline);
    for (const anchor of [a, b]) span(anchor - 2, baseline - 2, anchor + 2, baseline + 2);
    const text = tag + measure(value) + ' in';
    const tw = fonts.bold.widthOfTextAtSize(text, 8);
    page.drawRectangle({ x: (a + b - tw) / 2 - 3, y: baseline - 5, width: tw + 6, height: 11, color: light });
    centerText(page, text, (a + b) / 2, baseline - 2.6, fonts.bold, 8, ink);
  }

  function vertical(from: number, to: number, baseline: number, markerX: number, value: number, onLeft = false) {
    const a = y(from), b = y(to);
    const extension = onLeft ? -4 : 4;
    span(markerX, a, baseline + extension, a);
    span(markerX, b, baseline + extension, b);
    span(baseline, a, baseline, b);
    for (const anchor of [a, b]) span(baseline - 2, anchor - 2, baseline + 2, anchor + 2);
    const tx = baseline + (onLeft ? -21 : 22);
    const valueText = measure(value) + ' in';
    const tw = fonts.bold.widthOfTextAtSize(valueText, 7.8);
    page.drawRectangle({ x: tx - (tw + 5) / 2, y: (a + b) / 2 - 5, width: tw + 5, height: 11, color: light });
    centerText(page, valueText, tx, (a + b) / 2 - 2.5, fonts.bold, 7.8, ink);
  }

  horizontal(0, width, y(bounds.y) + 19, y(0) + 2, width);
  const left = x(bounds.x) - 14, right = x(bounds.x + bounds.width) + 14;
  if (design.shape === 'l' || design.shape === 'u') vertical(0, design.leftRun, left, x(0) - 2, design.leftRun, true);
  if (design.shape === 'l-right' || design.shape === 'u') vertical(0, design.rightRun, right, x(width) + 2, design.rightRun);
  if (design.shape === 'u') {
    horizontal(design.depth, width - design.depth, y(bounds.y + bounds.depth) - 12, y(height) - 2, width - 2 * design.depth, 'Opening ');
    vertical(0, design.depth, x(width - design.depth) - 13, x(width - design.depth), design.depth, true);
  } else if (design.shape === 'l-right') {
    vertical(0, design.depth, left, x(0) - 2, design.depth, true);
  } else {
    vertical(0, design.depth, right, x(width) + 2, design.depth);
  }

  design.cutouts.forEach((cutout, index) => {
    const fx = x(cutout.x), fy = y(cutout.y);
    page.drawRectangle({
      x: fx - cutout.width * scale / 2, y: fy - cutout.depth * scale / 2,
      width: cutout.width * scale, height: cutout.depth * scale,
      color: light, borderColor: green, borderWidth: .65, borderDashArray: [2, 1],
    });
    page.drawCircle({ x: fx, y: fy, size: 5.3, color: green });
    centerText(page, String(index + 1), fx, fy - 2, fonts.bold, 6.1, white);
  });

  const base = design.cutouts.length ? 82 : 79;
  let legendX = margin + 1;
  for (const key of [
    { label: 'Finished edge', color: green, dash: [] },
    { label: 'Wall edge', color: muted, dash: [3, 2] },
    { label: 'Upgraded edge', color: copper, dash: [] },
  ]) {
    page.drawLine({ start: { x: legendX, y: base + 2 }, end: { x: legendX + 12, y: base + 2 }, color: key.color, thickness: 1.3, dashArray: key.dash });
    page.drawText(key.label, { x: legendX + 16, y: base, font: fonts.regular, size: 7.6, color: muted });
    legendX += fonts.regular.widthOfTextAtSize(key.label, 7.6) + 30;
  }
  if (preview.corners.some(corner => corner.selected)) {
    page.drawText('R = radius  /  C = clip', { x: legendX, y: base, font: fonts.regular, size: 7.6, color: muted });
  }

  design.cutouts.forEach((cutout, index) => {
    const left = margin + (index % 2) * (contentWidth / 2);
    const lineY = 69 - Math.floor(index / 2) * 11;
    const size = measure(cutout.width) + ' x ' + measure(cutout.depth) + ' in';
    const location = measure(cutout.x) + ' left / ' + measure(cutout.y) + ' back';
    const text = (index + 1) + '  ' + fixtureSizes[cutout.kind].name + '  ' + size + '   |   ' + location;
    page.drawText(text, { x: left, y: lineY, font: fonts.regular, size: 7.6, color: muted });
  });
}
