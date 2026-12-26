// Arranges the pieces of every inlay and drawn border on real tiles or slabs of their stone.
import { area, bounds, offset, sides, type Point, type Poly, type Ring } from '../core/geometry.ts';
import { hasSpur } from '../core/inlay.ts';
import { hasMap, inlayOf, type Job, type Layer, type Material, type Stock } from '../core/job.ts';
import { contains, layoutSurface, type Piece } from '../core/layout.ts';
import { crossed } from '../core/surface.ts';
import { alongRun, veinRun } from '../core/veins.ts';
import { pack, type Loose, type Packed, type Size } from './pack.ts';

/** A piece with the number that is on its cut file and on the map of its layer. */
export type Numbered = { label: string; piece: Piece; /** The narrowest part its layer allows (mm). */ limit: number };
/** Whether a piece has a part narrower than the shop's limit, such as a spur.
 *  The layout has already looked at every inlay piece. */
export const isWeak = ({ piece, limit }: Numbered): boolean => piece.thin || (piece.weak ?? hasSpur(piece.shape, limit));
/** `shape` is where it lies on the sheet, in mm from the lower left corner. Pieces are turned, never flipped, so all are face up. */
export type Placed = Numbered & { shape: Poly };
/** One tile or slab, long side across. `stock` is null for one that has to be bought. */
export type Sheet = { size: Size; stock: Stock | null; placed: Placed[] };
export type StonePlan = {
  material: Material;
  /** Width and height of a new tile or slab, long side across. */ sheet: Size;
  /** Stone on hand first, then new. */ sheets: Sheet[];
  /** Pieces that do not fit on one tile or slab. They are in no cut file. */ tooBig: Numbered[];
  /** The share of the sheets that ends up in pieces. */ yield: number;
};
/** Every piece that is on a tile or slab. */
export const placedOf = (plan: StonePlan): Placed[] => plan.sheets.flatMap(s => s.placed);
export type LayerMap = { layer: Layer; surface: string; letter: string; pieces: Numbered[] };
/** Pieces the user forms from wet clay: see clay.ts. */
export type ClayPieces = { material: Material; pieces: Numbered[] };
export type CutPlan = { stones: StonePlan[]; clays: ClayPieces[]; maps: LayerMap[]; /** Surfaces that could not be laid out, so are not here. */ failed: string[] };

/** A to Z, then AA. */
const letters = (n: number): string => n < 26 ? String.fromCharCode(65 + n) : letters(Math.floor(n / 26) - 1) + letters(n % 26);

/** The letter of an inlay, mosaic or drawn border, by its place in the job, so one failing surface does not rename the others. */
export const letterOf = (job: Job, layer: Layer): string => letters(job.layers.filter(hasMap).indexOf(layer));

/** Short numbers for a layer's pieces: A-12 in an inlay; A-2.3.12 is side 2, repeat 3 of a border; A-C1.12 is its first corner. */
function number(letter: string, pieces: Piece[], limit: number): Numbered[] {
  const seen = new Map<string, number>(), often = new Map<string, number>();
  for (const p of pieces) often.set(p.tile, (often.get(p.tile) ?? 0) + 1);
  return pieces.map(piece => {
    const [, place, n] = /^(.*?)\s*P0*(\d+)$/.exec(piece.tile)!, at = place.replace(/^side (\d+) repeat (\d+)$/, '$1.$2.').replace(/^corner (\d+)$/, 'C$1.');
    // An opening can split a piece in two.
    const k = seen.get(piece.tile) ?? 0;
    seen.set(piece.tile, k + 1);
    return { piece, limit, label: `${letter}-${at}${n}${often.get(piece.tile)! > 1 ? letters(k).toLowerCase() : ''}` };
  });
}

/** What is there already, the smallest first, so that offcuts are used up before whole slabs are cut. */
const onHand = (stock: Stock[]) => stock.flatMap((s, n) => Array.from({ length: s.count }, (): { stock: Stock; size: Size; n: number } => ({ stock: s, n, size: s.size[0] < s.size[1] ? [s.size[1], s.size[0]] : s.size })))
  .sort((a, b) => a.size[0] * a.size[1] - b.size[0] * b.size[1] || a.n - b.n);

// The buying list, the screen and the files all ask for the same plan, and an edit elsewhere in the job does not change it.
const done = new Map<string, Packed>(), KEEP = 120; // several designs of a dozen stones
/** Arrangements that were worked out, to be handed from one program to another: a program beside the screen can do it (`recordPacks`) and the screen then finds them (`keepPacks`). */
export type Packs = [key: string, plan: Packed][];
let recorded: Packs | null = null;
export function recordPacks(run: () => void): Packs { const mine: Packs = recorded = []; try { run(); } finally { recorded = null; } return mine; }
const remember = (key: string, plan: Packed) => { done.delete(key); done.set(key, plan); if (done.size > KEEP) done.delete(done.keys().next().value!); }; // the one used last goes to the end
export const keepPacks = (packs: Packs): void => { for (const [key, plan] of packs) remember(key, plan); };
function remembered(shapes: Loose[], have: Size[], fresh: Size, gap: number): Packed {
  const key = JSON.stringify([have, fresh, gap, shapes]), plan = done.get(key) ?? pack(shapes, have, fresh, gap);
  remember(key, plan); recorded?.push([key, plan]);
  return plan;
}

/** Fits pieces together by their outlines (`pack.ts`): on the stone on hand first, then on new tiles or slabs of one size.
 *  Stone whose veins have to run one way on the wall is laid with that way along the sheet. */
export function nest(pieces: Numbered[], [w, h]: Size, gap: number, margin: number, stock: Stock[] = [], grain: Material['grain'] = 'any'): { sheets: Sheet[]; tooBig: Numbered[] } {
  const have = onHand(stock), inside = ([a, b]: Size): Size => [a - 2 * margin, b - 2 * margin];
  const shapes = pieces.map(({ piece: { tile, whole, shape } }): Loose => { const run = veinRun({ grain }, { tile, whole }), [o, a] = whole; if (run !== null) return { ring: shape.outer, along: grain === 'level' ? [1, 0] : grain === 'upright' ? [0, 1] : alongRun(run), half: true }; const long = Math.hypot(a[0] - o[0], a[1] - o[1]); return { ring: shape.outer, along: [(a[0] - o[0]) / long, (a[1] - o[1]) / long] as Point }; });
  const { sheets, spots } = remembered(shapes, have.map(s => inside(s.size)), inside([w, h]), gap), tooBig: Numbered[] = [];
  const out = sheets.map((s): Sheet => s.have === null ? { size: [w, h], stock: null, placed: [] } : { size: have[s.have].size, stock: have[s.have].stock, placed: [] });
  pieces.forEach((p, i) => {
    const at = spots[i];
    if (!at) { tooBig.push(p); return; }
    const put = (r: Ring): Ring => r.map(([x, y]): Point => [margin + at.dx + x * at.cos - y * at.sin, margin + at.dy + x * at.sin + y * at.cos]);
    out[at.sheet].placed.push({ ...p, shape: { outer: put(p.piece.shape.outer), holes: p.piece.shape.holes.map(put) } });
  });
  return { sheets: out, tooBig };
}

/** New tiles or slabs to buy. The waste allowance is added to what is used of them, the last one counted only as far up as its pieces reach. */
export function toBuy({ sheets }: StonePlan, waste: number): number {
  const fresh = sheets.filter(s => !s.stock), last = fresh[fresh.length - 1];
  return last ? Math.ceil(+((fresh.length - 1 + bounds(last.placed.map(p => p.shape.outer)).y1 / last.size[1]) * waste).toFixed(6)) : 0;
}

/** Numbers every piece of inlay in the job, and arranges it on its stone. */
export function cutPlan(job: Job): CutPlan {
  const maps: LayerMap[] = [], failed: string[] = [], art = job.layers.filter(l => inlayOf(l));
  for (const s of job.surfaces) {
    const own = art.filter(l => l.surface === s.id);
    if (!own.length) continue;
    try {
      if (crossed(job, s)) throw new Error('crossed');
      for (const { layer, pieces } of layoutSurface(job, s.id).layers) if (own.includes(layer)) {
        const letter = letterOf(job, layer);
        maps.push({ layer, surface: s.name, letter, pieces: number(letter, pieces, inlayOf(layer)!.minWidth) });
      }
    } catch { failed.push(s.name); }
  }
  const all = Map.groupBy(maps.flatMap(m => m.pieces), n => n.piece.material);
  const used = job.materials.filter(m => all.has(m)), clays = used.filter(m => m.clay).map(material => ({ material, pieces: all.get(material)! }));
  const stones = used.filter(m => !m.clay).map((material): StonePlan => {
    const sheet = sides([[0, 0], [material.size[0], 0], material.size]), { sheets, tooBig } = nest(all.get(material)!, sheet, job.rules.cutGap, job.rules.cutMargin, job.stock.filter(s => s.material === material.id), material.grain);
    const cut = sheets.reduce((t, s) => t + s.placed.reduce((a, p) => a + p.piece.area, 0), 0), stone = sheets.reduce((t, s) => t + s.size[0] * s.size[1], 0);
    return { material, sheet, sheets, tooBig, yield: stone ? cut / stone : 0 };
  });
  return { stones, clays, maps, failed };
}

/** The middle of the widest part of a shape, where a number fits best, and how far that is from the edge. */
export function labelPoint(shape: Poly): { at: Point; room: number } {
  let low = 0, high = Math.sqrt(area([{ outer: shape.outer, holes: [] }])) / 2 * 1.2, best: Poly = shape;
  for (let i = 0; i < 6; i++) {
    const mid = (low + high) / 2, left = offset([shape], -mid);
    if (left.length) { low = mid; best = left.reduce((a, b) => area([b]) > area([a]) ? b : a); } else high = mid;
  }
  const n = best.outer.length, middle: Point = [best.outer.reduce((s, p) => s + p[0], 0) / n, best.outer.reduce((s, p) => s + p[1], 0) / n];
  // What is left of a curved strip is a thin curve, and its middle can lie beside the piece. Every point of it has the same room.
  const far = (p: Point) => Math.hypot(p[0] - middle[0], p[1] - middle[1]);
  return { at: contains([best.outer, ...best.holes], middle) ? middle : best.outer.reduce((a, b) => far(b) < far(a) ? b : a), room: low };
}
