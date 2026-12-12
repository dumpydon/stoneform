import type { Layout } from './types';

const shapes: Record<Layout, string> = {
  rect: 'M9 17H63V34H9Z',
  l: 'M10 10H62V25H26V45H10Z',
  'l-right': 'M10 10H62V45H46V25H10Z',
  u: 'M8 10H64V45H49V25H23V45H8Z',
};

export function LayoutIcon({ shape }: { shape: Layout }) {
  return <svg viewBox="0 0 72 54" fill="none" aria-hidden="true" className="layout-icon">
    <path d={shapes[shape]} fill="currentColor" fillOpacity=".12" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
  </svg>;
}
