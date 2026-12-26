// Straight cuts of the whole job, sorted for the saw: the fence is set once for every size, and all pieces of that size are cut in one go.
import { bounds, type Point } from '../core/geometry.ts';
import type { Material } from '../core/job.ts';
import { isPanel } from '../core/panels.ts';
import { cutSides, SAME, type MiterCuts, type SurfaceCuts, type TileCut } from '../make/cutlist.ts';

/** Pieces with one number on a drawing. */
export type SawPiece = { label: string; count: number; /** Is cut the other way too. */ twice: boolean; /** How many of them get a miter afterwards. */ miters: number };
/** length: across the long side of the tile. width: along it. Square tile has no long side, so all its cuts are `length`. */
export type SawCut = { material: Material; way: 'length' | 'width'; /** What is kept (mm). No piece of the group is more than SAME off it. */ size: number; count: number; pieces: SawPiece[] };

/** Large panels are cut one by one on a table, each from its place in a whole panel: they stand on the panel sheet, with numbers of their own, and never in a list for the saw. */
export const onPanelSheet = (c: TileCut): boolean => isPanel(c.material);

/** The straight cuts of rectangular tile, by tile, direction and size, the largest first: what is left of a wrong cut can still become a smaller piece. Notches, holes, angles and shapes are not among them. */
export function sawCuts(all: { cuts: SurfaceCuts; miters: MiterCuts[] }[]): SawCut[] {
  type One = { material: Material; way: SawCut['way']; size: number; piece: SawPiece };
  const ones = all.flatMap(({ cuts: { cuts }, miters }) => cuts.flatMap((c: TileCut): One[] => {
    const { x0, y0, x1, y1 } = bounds([c.tile]), tile = [x1 - x0, y1 - y0], onBox = c.tile.every(p => (near(p[0], x0) || near(p[0], x1)) && (near(p[1], y0) || near(p[1], y1)));
    if (c.kind !== 'straight' || onPanelSheet(c) || c.material.sheet || c.tile.length !== 4 || !onBox) return [];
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

/** How the one slanted cut runs over a tile that lies face up with its long side across, turned so that what is kept is at the left (or at the bottom).
 *  across: from one long side to the other. lengthwise: from end to end. off: a corner is cut away, the upper left or the upper right one: turned half round these are the lower right and the lower left, but one cannot be turned into the other. keep: only that corner is kept. */
export type AngledWay = 'across' | 'lengthwise' | 'off-left' | 'off-right' | 'keep-left' | 'keep-right';
/** `marks` are the two places to mark (mm): across, the length kept along the top and along the bottom; lengthwise, the width kept at the left and at the right; otherwise how far the corner reaches along the long side and along the end.
 *  `angle` in degrees is read from a cut square to the long side, and lengthwise from the long side. */
export type AngledCut = { material: Material; way: AngledWay; angle: number; marks: [number, number]; count: number; pieces: SawPiece[] };

const CORNER: [string, string] = ['along the long side', 'along the end'];
/** What an angled cut is called, and what its two marks are. */
export const ANGLED: Record<AngledCut['way'], [string, string, string]> = { across: ['Across', 'at the top', 'at the bottom'], lengthwise: ['Lengthwise', 'at the left', 'at the right'], 'off-left': ['Upper left corner cut off', ...CORNER], 'off-right': ['Upper right corner cut off', ...CORNER], 'keep-left': ['Only the upper left corner is kept', ...CORNER], 'keep-right': ['Only the upper right corner is kept', ...CORNER] };

function angledOf(c: TileCut): { way: AngledWay; marks: [number, number]; angle: number } | null {
  const { x0, y0, x1, y1 } = bounds([c.tile]), w = x1 - x0, h = y1 - y0, sides = cutSides(c.shape, c.tile);
  if (c.kind !== 'angled' || onPanelSheet(c) || c.material.sheet || c.tile.length !== 4 || sides.length !== 1 || !c.tile.every(p => (near(p[0], x0) || near(p[0], x1)) && (near(p[1], y0) || near(p[1], y1)))) return null;
  const middle: Point = [c.shape.outer.reduce((t, p) => t + p[0], 0) / c.shape.outer.length - x0, c.shape.outer.reduce((t, p) => t + p[1], 0) / c.shape.outer.length - y0], ends = sides[0].map(([x, y]): Point => [x - x0, y - y0]);
  const on = (axis: 0 | 1, at: number) => ends.findIndex(p => Math.abs(p[axis] - at) < 0.1), lean = Math.atan2(Math.abs(ends[0][0] - ends[1][0]), Math.abs(ends[0][1] - ends[1][1])) * 180 / Math.PI, top = on(1, h), low = on(1, 0), left = on(0, 0), right = on(0, w);
  if (top >= 0 && low >= 0 && top !== low) {
    const a = ends[top][0], b = ends[low][0], keepsLeft = middle[0] < (a + b) / 2;
    return { way: 'across', marks: keepsLeft ? [a, b] : [w - b, w - a], angle: lean }; // turned half round, top and bottom change places
  }
  if (left >= 0 && right >= 0 && left !== right) { const a = ends[left][1], b = ends[right][1], keepsLow = middle[1] < (a + b) / 2; return { way: 'lengthwise', marks: keepsLow ? [a, b] : [h - b, h - a], angle: 90 - lean }; }
  const end = left >= 0 ? left : right, side = end < 0 ? -1 : 1 - end; if (side < 0) return null;
  const across = left >= 0 ? ends[side][0] : w - ends[side][0], up = Math.abs(ends[side][1] - h) < 0.1 ? h - ends[end][1] : ends[end][1];
  const kept = c.shape.outer.length === 3, upper = Math.abs(ends[side][1] - h) < 0.1, hand = left >= 0 === upper || kept && Math.abs(across - up) <= SAME /* a square corner is the same either way */ ? 'left' : 'right';
  return { way: `${kept ? 'keep' : 'off'}-${hand}`, marks: [across, up], angle: lean };
}
/** The cuts of rectangular tile with one slanted line, as herringbone and tile on the diagonal have along every wall, by tile, way and the two marks: the guide is set once for all pieces of a line. */
export function angledCuts(all: { cuts: SurfaceCuts; miters: MiterCuts[] }[]): AngledCut[] {
  type One = NonNullable<ReturnType<typeof angledOf>> & { material: Material; piece: SawPiece };
  const ones = all.flatMap(({ cuts: { cuts }, miters }) => cuts.flatMap((c): One[] => { const a = angledOf(c); return a ? [{ ...a, material: c.material, piece: { label: c.label, count: c.pieces.length, twice: false, miters: c.pieces.filter(p => miters.some(m => m.pieces.includes(p))).length } }] : []; }));
  const ways: AngledWay[] = ['across', 'lengthwise', 'off-left', 'off-right', 'keep-left', 'keep-right'];
  return [...Map.groupBy(ones, o => o.material).values()].flatMap(own => ways.flatMap(way => {
    const groups: One[][] = [];
    for (const o of own.filter(x => x.way === way).sort((a, b) => b.marks[0] - a.marks[0] || b.marks[1] - a.marks[1])) { const like = groups.find(g => [0, 1].every(i => Math.abs(g[0].marks[i] - o.marks[i]) <= 2 * SAME)); if (like) like.push(o); else groups.push([o]); }
    return groups.map((g): AngledCut => ({ material: g[0].material, way, angle: g[0].angle, marks: [0, 1].map(i => (Math.min(...g.map(o => o.marks[i])) + Math.max(...g.map(o => o.marks[i]))) / 2) as Point, count: g.reduce((n, o) => n + o.piece.count, 0), pieces: g.map(o => o.piece) }));
  }));
}
const near = (a: number, b: number) => Math.abs(a - b) < 0.05;
