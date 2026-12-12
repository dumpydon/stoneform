import type { KitchenPlacement, Run } from '../editor/types';

export const inch = .0254;
export const showroomRightWall = 7.4;

export const placements = [
  { id: 'back-wall', title: 'Back wall', detail: 'Cabinets against the main wall' },
  { id: 'left-corner', title: 'Left corner', detail: 'Kitchen fitted into both walls' },
  { id: 'right-corner', title: 'Right corner', detail: 'Kitchen against the back and right walls' },
  { id: 'island', title: 'Center island', detail: 'Freestanding cabinets with room around them' },
] as const;

export interface KitchenLocation {
  placement: KitchenPlacement;
  x: number;
  z: number;
  width: number;
  depth: number;
  footprints: Run[];
}

export function locateKitchen(runs: Run[], placement: KitchenPlacement): KitchenLocation {
  const width = Math.max(0, ...runs.map(run => run.x + run.width)) * inch;
  const depth = Math.max(0, ...runs.map(run => run.y + run.depth)) * inch;
  const wallClearance = .035;
  const offsets: Record<KitchenPlacement, number> = {
    'back-wall': 0,
    'left-corner': -3.45 + wallClearance,
    'right-corner': showroomRightWall - wallClearance - width,
    island: Math.max(-.38, 2.055 - width / 2),
  };
  const x = offsets[placement];
  const z = placement === 'island' ? 2.15 : 0;
  return {
    placement, x, z, width, depth,
    footprints: runs.map(run => ({ x: x + run.x * inch, y: z + run.y * inch, width: run.width * inch, depth: run.depth * inch })),
  };
}
