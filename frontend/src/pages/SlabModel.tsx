import { useId } from 'react';
import { surfacePath, type Layout } from '../editor/types';

// Project a measured footprint into a shallow axonometric view for the layout picker.
const outlines: Record<Layout, [number, number][]> = {
  rect: [[0, 0], [208, 0], [208, 69], [0, 69]],
  l: [[0, 0], [180, 0], [180, 52], [55, 52], [55, 137], [0, 137]],
  'l-right': [[0, 0], [180, 0], [180, 137], [125, 137], [125, 52], [0, 52]],
  u: [[0, 0], [183, 0], [183, 131], [136, 131], [136, 49], [47, 49], [47, 131], [0, 131]],
};

export function SlabModel({ shape, material }: { shape: Layout; material: string }) {
  const uid = useId();
  const points = outlines[shape].map(([x, y]) => ({
    x: x - y * .56,
    y: x * .18 + y * .59,
  }));
  const xs = points.map(point => point.x);
  const ys = points.map(point => point.y);
  const offsetX = 160 - (Math.min(...xs) + Math.max(...xs)) / 2;
  const offsetY = 74 - (Math.min(...ys) + Math.max(...ys)) / 2;
  const perimeter = points.map(p => p.x + ',' + p.y).join(' ');
  const depth = 8;
  return <svg className="slab-model" viewBox="0 0 320 157" aria-hidden="true">
    <defs>
      <pattern id={uid + '-stone'} width="300" height="210" x="-85" y="-38" patternUnits="userSpaceOnUse">
        <image href={surfacePath(material)} x="0" y="0" width="300" height="210" preserveAspectRatio="xMidYMid slice" />
      </pattern>
      <linearGradient id={uid + '-light'} x1="0" y1="0" x2=".8" y2="1">
        <stop stopColor="white" stopOpacity=".28" />
        <stop offset="1" stopColor="white" stopOpacity=".02" />
      </linearGradient>
      <filter id={uid + '-shade'} x="-35%" y="-60%" width="170%" height="240%">
        <feGaussianBlur stdDeviation="5.8" />
      </filter>
    </defs>
    <g transform={'translate(' + offsetX + ' ' + offsetY + ')'}>
      <polygon points={perimeter} fill="#533b26" opacity=".28" transform="translate(-4 13)" filter={'url(#' + uid + '-shade)'} />
      {points.map((p, index) => {
        const next = points[(index + 1) % points.length];
        if (next.x >= p.x) return null;
        const side = [[p.x, p.y], [next.x, next.y], [next.x, next.y + depth], [p.x, p.y + depth]];
        return <g key={index}>
          <polygon points={side.join(' ')} fill={'url(#' + uid + '-stone)'} />
          <polygon points={side.join(' ')} fill="#30251a" opacity={next.y > p.y ? .4 : .27} />
        </g>;
      })}
      <polygon points={perimeter} fill={'url(#' + uid + '-stone)'} stroke="#fff9" strokeWidth=".8" strokeLinejoin="round" />
      <polygon points={perimeter} fill={'url(#' + uid + '-light)'} />
    </g>
  </svg>;
}
