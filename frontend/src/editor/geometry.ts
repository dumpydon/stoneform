import polygonClipping from 'polygon-clipping';
import type { MultiPolygon, Polygon, Ring } from 'polygon-clipping';
import { fixtureSizes, type Cutout, type FixtureKind, type Point, type Run } from './types';

export function svgOutline(points: Point[], close = true) {
  return points.length ? 'M ' + points.map(p => p.x + ' ' + p.y).join(' L ') + (close ? ' Z' : '') : '';
}

export function ring(points: Point[]): Ring {
  return points.map(p => [p.x, p.y]);
}

export function areaOfRing(points: Ring) {
  return Math.abs(points.reduce((total, [x, y], index) => {
    const [nextX, nextY] = points[(index + 1) % points.length];
    return total + x * nextY - y * nextX;
  }, 0)) / 2;
}

export function areaOfPolygons(polygons: MultiPolygon) {
  return polygons.reduce((sum, [outside, ...holes]) =>
    sum + areaOfRing(outside) - holes.reduce((area, hole) => area + areaOfRing(hole), 0), 0);
}

export function rectangle({ x, y, width, depth }: Run): Polygon {
  return [[[x,y], [x + width,y], [x + width,y + depth], [x,y + depth]]];
}

export function outlineBounds(points: Point[]) {
  const x = Math.min(...points.map(p => p.x)), y = Math.min(...points.map(p => p.y));
  return { x, y, width: Math.max(...points.map(p => p.x)) - x, depth: Math.max(...points.map(p => p.y)) - y };
}

export function pointInOutline(x: number, y: number, points: Point[]) {
  let inside = false;
  for (let index = 0, previous = points.length - 1; index < points.length; previous = index++) {
    const a = points[index], b = points[previous];
    if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x)
      inside = !inside;
  }
  return inside;
}

const overlap = (a: Run, b: Run) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.depth, b.y + b.depth) - Math.max(a.y, b.y));

export function fixtureFits(cutout: Cutout, outline: Point[], existing: Cutout[]) {
  const clearance = {
    x: cutout.x - cutout.width / 2 - 2, y: cutout.y - cutout.depth / 2 - 2,
    width: cutout.width + 4, depth: cutout.depth + 4,
  };
  const covered = areaOfPolygons(polygonClipping.intersection([ring(outline)], rectangle(clearance)));
  return Math.abs(covered - clearance.width * clearance.depth) < 1e-5 &&
    existing.every(other => other.id === cutout.id || overlap(clearance, {
      ...other, x: other.x - other.width / 2, y: other.y - other.depth / 2,
    }) <= 1e-5);
}

export function suggestFixture(kind: FixtureKind, runs: Run[], outline: Point[], existing: Cutout[]) {
  const size = fixtureSizes[kind];
  const rotations = [[size.width, size.depth], [size.depth, size.width]];
  const id = crypto.randomUUID();
  for (const [width, depth] of rotations) {
    for (const run of runs) {
      const yValues = [run.y + run.depth / 2];
      for (let y = run.y + depth / 2 + 2; y <= run.y + run.depth - depth / 2 - 2; y += 2)
        yValues.push(y);
      for (const y of yValues) {
        const xValues = [run.x + run.width / 2];
        for (let x = run.x + width / 2 + 2; x <= run.x + run.width - width / 2 - 2; x += 2)
          xValues.push(x);
        for (const x of xValues) {
          const fixture = { id, kind, x, y, width, depth };
          if (fixtureFits(fixture, outline, existing)) return fixture;
        }
      }
    }
  }
}
