import type { Design, Preview } from '../editor/types';

export interface PrintableQuote {
  name: string;
  id?: number;
  createdDate?: string;
  design: Design;
  preview: Preview;
}

export function quoteCode(quote: PrintableQuote) {
  return quote.id == null ? 'SF-DRAFT' : 'SF-' + String(quote.id).padStart(4, '0');
}
