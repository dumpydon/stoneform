import { rgb, type PDFFont, type PDFPage, type RGB } from 'pdf-lib';

export const pageWidth = 612;
export const pageHeight = 792;
export const margin = 36;
export const contentWidth = pageWidth - margin * 2;
export const ink = rgb(.12, .20, .16);
export const green = rgb(.16, .28, .22);
export const muted = rgb(.34, .40, .35);
export const rule = rgb(.84, .87, .83);
export const light = rgb(.95, .96, .93);
export const lightInk = rgb(.97, .98, .96);
export const copper = rgb(.53, .33, .17);
export const white = rgb(1, 1, 1);

export interface Fonts {
  regular: PDFFont;
  bold: PDFFont;
  editorial: PDFFont;
  mono: PDFFont;
}

export function rightText(page: PDFPage, text: string, x: number, y: number, font: PDFFont, size: number, color: RGB = ink) {
  page.drawText(text, { x: x - font.widthOfTextAtSize(text, size), y, font, size, color });
}

export function centerText(page: PDFPage, text: string, x: number, y: number, font: PDFFont, size: number, color: RGB = ink) {
  page.drawText(text, { x: x - font.widthOfTextAtSize(text, size) / 2, y, font, size, color });
}

export function panel(page: PDFPage, x: number, y: number, width: number, height: number, color: RGB = light) {
  page.drawRectangle({ x, y, width, height, color, borderColor: rule, borderWidth: .7 });
}
