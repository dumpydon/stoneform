export type Layout = 'rect' | 'l' | 'l-right' | 'u';
export type FixtureKind = 'sink' | 'cooktop';
export type KitchenPlacement = 'back-wall' | 'left-corner' | 'right-corner' | 'island';
export type EdgeKind = 'box' | 'bow' | 'chamfer' | 'notch' | 'inset-bow';
export interface CornerDetail { kind: 'round' | 'clip'; size: number }
export interface EdgeDetail { kind: EdgeKind; width: number; depth: number; position: number }
export interface PlacedCut { id: string; slab: number; x: number; y: number; rotation: number }
export interface SlabSettings {
  width: number; height: number; kerf: number; trim: number;
  mode: 'runs' | 'whole'; photo?: string | null; placements: PlacedCut[];
}
export interface SlabPiece { id: string; name: string; outline: Point[]; cutouts: Point[][] }
export const defaultSlab: SlabSettings = { width: 124, height: 74, kerf: .1875, trim: .5, mode: 'runs', placements: [] };

export interface Point { x: number; y: number }
export interface Run extends Point { width: number; depth: number }
export interface Cutout extends Run { id: string; kind: FixtureKind }

export interface Design {
  shape: Layout;
  width: number;
  depth: number;
  leftRun: number;
  rightRun: number;
  material: string;
  edges: Record<string, string>;
  corners: number[];
  cutouts: Cutout[];
  placement: KitchenPlacement;
  cornerDetails: Record<number, CornerDetail>;
  edgeDetails: Record<string, EdgeDetail>;
  slab: SlabSettings;
}

export interface Rate {
  id: string;
  name: string;
  group: 'material' | 'edge' | 'corner' | 'detail' | 'cutout';
  unit: string;
  rate: number;
  family: string | null;
}

export interface Edge {
  id: string;
  name: string;
  from: number;
  to: number;
  inches: number;
  profile: string;
  path: Point[];
  wall: boolean;
}

export interface QuoteLine {
  code: string;
  label: string;
  quantity: number;
  unit: string;
  rate: number;
  amount: number;
}

export interface Preview {
  outline: Point[];
  runs: Run[];
  edges: Edge[];
  corners: { index: number; name: string; selected: boolean; position: Point; inside: boolean; kind: "square" | "round" | "clip"; size: number }[];
  findings: { cutoutId: string | null; message: string }[];
  area: number;
  exposedLength: number;
  lines: QuoteLine[];
  total: number | null;
  pieces: SlabPiece[];
}

export const layouts = [
  { id: 'rect', name: 'Straight', description: 'One uninterrupted run' },
  { id: 'l', name: 'Left L', description: 'Return on the left' },
  { id: 'l-right', name: 'Right L', description: 'Return on the right' },
  { id: 'u', name: 'U-shape', description: 'Counter space on three sides' },
] as const;

export const fixtureSizes: Record<FixtureKind, { name: string; width: number; depth: number }> = {
  sink: { name: 'Undermount sink', width: 28, depth: 16 },
  cooktop: { name: 'Gas cooktop', width: 28, depth: 19 },
};

export const surfaces: Record<string, { image: string; color: string }> = {
  calacatta: { image: 'calacatta', color: '#e8dfce' },
  ivory: { image: 'ivory', color: '#e9dfcf' },
  fog: { image: 'fog', color: '#a89e98' },
  carrara: { image: 'carrara', color: '#e0e2e2' },
  noir: { image: 'noir', color: '#584b48' },
  granite: { image: 'absolute-black', color: '#333331' },
  salt: { image: 'white-granite', color: '#b7afa4' },
  taj: { image: 'taj-mahal', color: '#dbc9a9' },
  sage: { image: 'soapstone', color: '#525e52' },
  sand: { image: 'sand', color: '#c5a983' },
};

export function newDesign(shape: Layout, material = 'calacatta', sample = false): Design {
  return {
    shape, material, depth: 25.5,
    width: shape === 'u' ? 132 : 108,
    leftRun: 78, rightRun: 84,
    edges: sample ? { front: 'bevel' } : {},
    corners: sample ? [2, 5] : [],
    cutouts: sample ? [
      { id: 'sample-sink', kind: 'sink', x: 49, y: 12.75, width: 28, depth: 16 },
      { id: 'sample-cooktop', kind: 'cooktop', x: 87, y: 12.75, width: 28, depth: 19 },
    ] : [],
    placement: 'back-wall',
    cornerDetails: {}, edgeDetails: {}, slab: defaultSlab,
  };
}

export function normalizeDesign(design: Design): Design {
  return { ...design, placement: design.placement ?? 'back-wall', cornerDetails: design.cornerDetails ?? {},
    edgeDetails: design.edgeDetails ?? {}, slab: design.slab ?? defaultSlab };
}

export function legacyMaterial(material: string) {
  return ({ Granite: 'salt', Quartz: 'calacatta', Marble: 'carrara' })[material] ?? 'calacatta';
}

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const numbers = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
export const money = (value: number) => dollars.format(value);
export const measure = (value: number) => numbers.format(value);
export const surfacePath = (material: string) => '/art/' + (surfaces[material] ?? surfaces.calacatta).image + '.webp';

export function previewKey(design: Design) {
  return ['quote-preview', design] as const;
}
