import polygonClipping from 'polygon-clipping';
import { areaOfPolygons, areaOfRing, outlineBounds, pointInOutline, rectangle, ring } from '../editor/geometry';
import type { Design, PlacedCut, Point, Preview, SlabPiece, SlabSettings } from '../editor/types';

export function cutPieces(design: Design, preview: Preview): SlabPiece[] {
  if (design.slab.mode === 'runs' && preview.pieces.length) return preview.pieces;
  return [{
    id: 'P1', name: 'Whole countertop', outline: preview.outline,
    cutouts: design.cutouts.map(cutout => rectangle({
      x: cutout.x - cutout.width / 2, y: cutout.y - cutout.depth / 2, width: cutout.width, depth: cutout.depth,
    })[0].map(([x, y]) => ({ x, y }))),
  }];
}

interface PositionedCut {
  outline: Point[];
  cutouts: Point[][];
  bounds: ReturnType<typeof outlineBounds>;
}

export function slabTransform(piece: SlabPiece, placement: PlacedCut) {
  const angle = placement.rotation * Math.PI / 180;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const spin = (p: Point) => ({ x: p.x * cos - p.y * sin, y: p.x * sin + p.y * cos });
  const bounds = outlineBounds(piece.outline.map(spin));
  return { cos, sin, dx: placement.x - bounds.x, dy: placement.y - bounds.y, bounds };
}

export function positionCut(piece: SlabPiece, placement: PlacedCut): PositionedCut {
  const { cos, sin, dx, dy, bounds } = slabTransform(piece, placement);
  const map = (p: Point) => ({ x: p.x * cos - p.y * sin + dx, y: p.x * sin + p.y * cos + dy });
  return {
    outline: piece.outline.map(map),
    cutouts: piece.cutouts.map(hole => hole.map(map)),
    bounds: { ...bounds, x: placement.x, y: placement.y },
  };
}

export function cutLabel(points: Point[], bounds: PositionedCut['bounds']) {
  const center = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.depth / 2 };
  if (pointInOutline(center.x, center.y, points)) return center;
  const samples = [.25, .5, .75].flatMap(x => [.25, .5, .75].map(y => ({
    x: bounds.x + x * bounds.width, y: bounds.y + y * bounds.depth,
  })));
  return samples.find(p => pointInOutline(p.x, p.y, points)) ?? center;
}

export function validSlab(slab: SlabSettings) {
  return Number.isFinite(slab.width) && Number.isFinite(slab.height) &&
    slab.width >= 24 && slab.width <= 200 && slab.height >= 18 && slab.height <= 140 &&
    slab.trim >= 0 && slab.trim <= 4 && slab.kerf >= 0 && slab.kerf <= 1;
}

function withinTrim(cut: PositionedCut, slab: SlabSettings) {
  const { x, y, width, depth } = cut.bounds;
  const epsilon = 1e-6;
  return x + epsilon >= slab.trim && y + epsilon >= slab.trim &&
    x + width <= slab.width - slab.trim + epsilon && y + depth <= slab.height - slab.trim + epsilon;
}

function pointDistanceSquared(point: Point, a: Point, b: Point) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  const along = lengthSquared ? Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared)) : 0;
  return (point.x - a.x - along * dx) ** 2 + (point.y - a.y - along * dy) ** 2;
}

function lacksClearance(a: PositionedCut, b: PositionedCut, gap: number) {
  const p = a.bounds, q = b.bounds, tol = 1e-6;
  if (p.x + p.width + gap <= q.x + tol || q.x + q.width + gap <= p.x + tol ||
      p.y + p.depth + gap <= q.y + tol || q.y + q.depth + gap <= p.y + tol) return false;
  if (areaOfPolygons(polygonClipping.intersection([ring(a.outline)], [ring(b.outline)])) > tol) return true;
  if (gap <= tol) return false;
  const limit = Math.max(0, gap - tol) ** 2;
  function tooClose(first: Point[], second: Point[]) {
    return first.some(point => second.some((to, index) => pointDistanceSquared(point, second[(index + second.length - 1) % second.length], to) < limit));
  }
  return tooClose(a.outline, b.outline) || tooClose(b.outline, a.outline);
}

export function layoutIssues(pieces: SlabPiece[], placements: PlacedCut[], slab: SlabSettings) {
  const issues = new Map<string, string>();
  const positioned = pieces.flatMap(piece => {
    const placement = placements.find(item => item.id === piece.id);
    return placement ? [{ placement, cut: positionCut(piece, placement) }] : [];
  });
  for (const [index, item] of positioned.entries()) {
    if (!withinTrim(item.cut, slab)) issues.set(item.placement.id, 'Outside the trimmed cutting area');
    for (const other of positioned.slice(index + 1)) {
      if (item.placement.slab !== other.placement.slab || !lacksClearance(item.cut, other.cut, slab.kerf)) continue;
      issues.set(item.placement.id, 'Overlaps or lacks kerf clearance');
      issues.set(other.placement.id, 'Overlaps or lacks kerf clearance');
    }
  }
  return issues;
}

export function packCuts(pieces: SlabPiece[], slab: SlabSettings): PlacedCut[] {
  if (!validSlab(slab)) return [];
  const positions: { placement: PlacedCut; cut: PositionedCut }[] = [];
  const sorted = [...pieces].sort((a, b) => areaOfRing(ring(b.outline)) - areaOfRing(ring(a.outline)));

  for (const piece of sorted) {
    let fit: { placement: PlacedCut; cut: PositionedCut } | undefined;
    const maxSlab = Math.min(7, 1 + Math.max(-1, ...positions.map(item => item.placement.slab)));

    for (let number = 0; number <= maxSlab && !fit; number++) {
      const existing = positions.filter(item => item.placement.slab === number);
      const stepped = (maximum: number) => {
        const values = [slab.trim];
        for (let value = slab.trim + 2; value < maximum; value += 2) values.push(value);
        return values;
      };
      const xs = [...new Set([...stepped(slab.width), ...existing.map(item => item.cut.bounds.x + item.cut.bounds.width + slab.kerf)])].sort((a, b) => a - b);
      const ys = [...new Set([...stepped(slab.height), ...existing.map(item => item.cut.bounds.y + item.cut.bounds.depth + slab.kerf)])].sort((a, b) => a - b);
      const rotations = existing.length ? [0, 90, 180, 270] : [0, 90];

      for (const rotation of rotations) {
        const dimensions = positionCut(piece, { id: piece.id, slab: number, x: 0, y: 0, rotation }).bounds;
        if (dimensions.width > slab.width - 2 * slab.trim + 1e-6 || dimensions.depth > slab.height - 2 * slab.trim + 1e-6) continue;
        const allowedX = xs.filter(x => x + dimensions.width <= slab.width - slab.trim + 1e-6);
        const allowedY = ys.filter(y => y + dimensions.depth <= slab.height - slab.trim + 1e-6);
        for (const y of allowedY) {
          for (const x of allowedX) {
            const placement = { id: piece.id, slab: number, x, y, rotation };
            const cut = positionCut(piece, placement);
            if (existing.some(item => lacksClearance(cut, item.cut, slab.kerf))) continue;
            fit = { placement, cut };
            break;
          }
          if (fit) break;
        }
        if (fit) break;
      }
    }
    if (fit) positions.push(fit);
  }
  return positions.map(item => item.placement);
}

export function positionedPhotoCuts(design: Design, preview: Preview) {
  const slab = design.slab;
  if (!slab.photo || !preview.outline.length || preview.total == null || !validSlab(slab)) return [];
  const pieces = cutPieces(design, preview);
  const placements = slab.placements.length ? slab.placements : packCuts(pieces, slab);
  if (layoutIssues(pieces, placements, slab).size > 0 || pieces.some(piece => !placements.some(location => location.id === piece.id))) return [];
  return pieces.map(piece => ({ piece, transform: slabTransform(piece, placements.find(item => item.id === piece.id)!) }));
}
