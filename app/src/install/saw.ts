// Straight cuts of the whole job, sorted for the saw: the fence is set once for every size, and all pieces of that size are cut in one go.
import { bounds } from '../core/geometry.ts';
import type { Material } from '../core/job.ts';
import { SAME, type MiterCuts, type SurfaceCuts, type TileCut } from '../make/cutlist.ts';

/** Pieces with one number on a drawing. */
export type SawPiece = { label: string; count: number; /** Is cut the other way too. */ twice: boolean; /** How many of them get a miter afterwards. */ miters: number };
/** length: across the long side of the tile. width: along it. Square tile has no long side, so all its cuts are `length`. */
export type SawCut = { material: Material; way: 'length' | 'width'; /** What is kept (mm). No piece of the group is more than SAME off it. */ size: number; count: number; pieces: SawPiece[] };

/** The straight cuts of rectangular tile, by tile, direction and size, the largest first: what is left of a wrong cut can still become a smaller piece. Notches, holes, angles and shapes are not among them. */
export function sawCuts(all: { cuts: SurfaceCuts; miters: MiterCuts[] }[]): SawCut[] {
  type One = { material: Material; way: SawCut['way']; size: number; piece: SawPiece };
  const ones = all.flatMap(({ cuts: { cuts }, miters }) => cuts.flatMap((c: TileCut): One[] => {
    const { x0, y0, x1, y1 } = bounds([c.tile]), tile = [x1 - x0, y1 - y0], onBox = c.tile.every(p => (near(p[0], x0) || near(p[0], x1)) && (near(p[1], y0) || near(p[1], y1)));
    if (c.kind !== 'straight' || c.material.sheet || c.tile.length !== 4 || !onBox) return [];
    const ways = ([0, 1] as const).filter(i => c.size[i] < tile[i] - 0.05), square = near(tile[0], tile[1]);
    const piece = { label: c.label, count: c.pieces.length, twice: ways.length > 1, miters: c.pieces.filter(p => miters.some(m => m.pieces.includes(p))).length };
    return ways.map(i => ({ material: c.material, way: i && !square ? 'width' : 'length', size: c.size[i], piece }));
  }));
  return [...Map.groupBy(ones, o => o.material).values()].flatMap(own => (['length', 'width'] as const).flatMap(way => {
    const groups: One[][] = [];
    for (const o of own.filter(x => x.way === way).sort((a, b) => b.size - a.size)) { const last = groups.at(-1); if (last && last[0].size - o.size <= 2 * SAME) last.push(o); else groups.push([o]); }
    return groups.map((g): SawCut => ({ material: g[0].material, way, size: (g[0].size + g.at(-1)!.size) / 2, count: g.reduce((n, o) => n + o.piece.count, 0), pieces: g.map(o => o.piece) }));
  }));
}
const near = (a: number, b: number) => Math.abs(a - b) < 0.05;
