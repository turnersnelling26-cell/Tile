// Looks for pieces that are too narrow to cut or that would look poor, and for a better place to start the pattern.
import type { Job, Layer } from './job.ts';
import { area, bounds, offset, rotate, subtract, type Point } from './geometry.ts';
import { layoutSurface, type Piece } from './layout.ts';
import { findSurface } from './surface.ts';

/** True when any part of the piece, such as the leg left beside an outlet, is narrower than `width`. */
export function isNarrow(piece: Piece, width: number): boolean {
  if (!piece.cut || width <= 0) return false;
  // Shrink by half the width and grow back: whatever does not return was too narrow.
  const kept = offset(offset([piece.shape], -width / 2), width / 2);
  return area(subtract([piece.shape], kept)) > 1;
}

export type Start = { name: string; origin: Point; narrow: number; cuts: number; /** Area of the smallest piece (mm²). */ smallest: number };

/** Tries the pattern centred on a tile and on a joint, each way, and where it is now.
 *  The one with the fewest narrow pieces comes first, so a good start the user already has is not talked down. */
export function suggestStarts(job: Job, layer: Layer): Start[] {
  const tile = job.materials.find(m => m.id === layer.material)!, half = layer.joint / 2;
  const b = bounds([layer.region ?? findSurface(job, layer.surface).outline]), centre: Point = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
  const hex = layer.pattern.type === 'hexagon'; // a hexagon's starting point is its middle, not its corner
  const ways = (size: number): [string, number][] => hex ? [['tile', 0], ['joint', (size + layer.joint) / 2]] : [['tile', -size / 2], ['joint', half]];
  const centred = ways(tile.size[0]).flatMap(([across, dx]) => (hex ? ways(tile.size[1]).slice(0, 1) : ways(tile.size[1])).map(([up, dy]) => {
    const [x, y] = rotate([dx, dy], layer.rotationDeg);
    return { name: `${across} centred across, ${up} centred up`, origin: [centre[0] + x, centre[1] + y] as Point };
  }));
  return [{ name: 'where it is now', origin: layer.origin }, ...centred].map(({ name, origin }): Start => {
    const tried = { ...job, layers: job.layers.map(l => l === layer ? { ...l, origin } : l) };
    const { pieces } = layoutSurface(tried, layer.surface).layers.find(l => l.layer.id === layer.id)!;
    return {
      name, origin, cuts: pieces.filter(p => p.cut).length,
      narrow: pieces.filter(p => isNarrow(p, job.rules.minPiece)).length,
      smallest: pieces.reduce((least, p) => Math.min(least, p.area), Infinity),
    };
  }).sort((p, q) => p.narrow - q.narrow || q.smallest - p.smallest);
}
