// What to buy, counted from the real pieces.
import type { Job, Layer } from './job.ts';
import { area } from './geometry.ts';
import { layoutSurface } from './layout.ts';

export type LayerTakeoff = {
  layer: Layer;
  /** Tiles used, counting a whole tile for every cut one: offcuts are not reused. */ tiles: number;
  /** With the job's waste allowance, rounded up. */ order: number;
  /** Area of tile laid (mm²). */ tileArea: number;
  /** Joints filled with grout (mm²). The edge gap is left out: it takes sealant or trim. */ jointArea: number;
  /** Grout for joints filled to the full tile thickness, before waste (cm³). */ groutCm3: number;
};

export function takeoff(job: Job, surfaceId: string): LayerTakeoff[] {
  const { layers } = layoutSurface(job, surfaceId);
  return layers.map(({ layer, material, pieces, grouted }) => {
    const tiles = new Set(pieces.map(p => p.tile)).size, tileArea = pieces.reduce((s, p) => s + p.area, 0);
    const jointArea = Math.max(0, area(grouted) - tileArea);
    return {
      // Rounded first, so 70 tiles plus 10% is 77 and not 78 from a stray 0.0000001.
      layer, tiles, order: Math.ceil(+(tiles * (1 + job.rules.wastePercent / 100)).toFixed(6)),
      tileArea, jointArea, groutCm3: jointArea * material.thickness / 1000,
    };
  });
}
