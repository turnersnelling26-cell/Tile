// Arranges the pieces of every inlay and drawn border on real tiles or slabs of their stone.
import { area, offset, sides, type Point, type Poly, type Ring } from '../core/geometry.ts';
import { hasSpur } from '../core/inlay.ts';
import { hasMap, inlayOf, type Job, type Layer, type Material } from '../core/job.ts';
import { contains, layoutSurface, type Piece } from '../core/layout.ts';
import { crossed } from '../core/surface.ts';

/** A piece with the number that is on its cut file and on the map of its layer. */
export type Numbered = { label: string; piece: Piece; /** The narrowest part its layer allows (mm). */ limit: number };
/** Whether a piece has a part narrower than the shop's limit, such as a spur.
 *  The layout has already looked at every inlay piece. */
export const isWeak = ({ piece, limit }: Numbered): boolean => piece.thin || (piece.weak ?? hasSpur(piece.shape, limit));
/** `shape` is where it lies on the sheet, in mm from the lower left corner. Pieces are turned, never flipped, so all are face up. */
export type Placed = Numbered & { shape: Poly };
export type StonePlan = {
  material: Material;
  /** Width and height of one tile or slab, long side across. */ sheet: [number, number];
  sheets: Placed[][];
  /** Pieces that do not fit on one tile or slab. They are in no cut file. */ tooBig: Numbered[];
  /** The share of the sheets that ends up in pieces. */ yield: number;
};
export type LayerMap = { layer: Layer; surface: string; letter: string; pieces: Numbered[] };
export type CutPlan = { stones: StonePlan[]; maps: LayerMap[]; /** Surfaces that could not be laid out, so are not here. */ failed: string[] };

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

type Shelf = { sheet: number; y: number; height: number; x: number };
/** Rows of pieces, the deepest first, each piece in the first row with room for it. A shop's own software will usually fit more on a sheet. */
export function nest(pieces: Numbered[], [w, h]: [number, number], gap: number, margin: number): { sheets: Placed[][]; tooBig: Numbered[] } {
  const W = w - 2 * margin, H = h - 2 * margin, sheets: Placed[][] = [], used: number[] = [], shelves: Shelf[] = [], tooBig: Numbered[] = [];
  const list = pieces.map(p => ({ p, size: sides(p.piece.whole) })).sort((a, b) => b.size[1] - a.size[1] || b.size[0] - a.size[0]);
  for (const { p, size: [long, short] } of list) {
    if (long > W + 1e-6 || short > H + 1e-6) { tooBig.push(p); continue; }
    const lies = (s: Shelf) => short <= s.height + 1e-6 && s.x + long <= W + 1e-6, stands = (s: Shelf) => long <= s.height + 1e-6 && s.x + short <= W + 1e-6;
    let shelf = shelves.find(s => stands(s) || lies(s));
    if (!shelf) {
      let sheet = used.findIndex(y => y + short <= H + 1e-6);
      if (sheet < 0) { sheet = sheets.length; sheets.push([]); used.push(0); }
      shelf = { sheet, y: used[sheet], height: short, x: 0 };
      used[sheet] += short + gap;
      shelves.push(shelf);
    }
    const up = stands(shelf), [o, a] = p.piece.whole, c = (a[0] - o[0]) / Math.hypot(a[0] - o[0], a[1] - o[1]), s = (a[1] - o[1]) / Math.hypot(a[0] - o[0], a[1] - o[1]), x = margin + shelf.x, y = margin + shelf.y;
    // The rectangle around the piece starts along its long side.
    const put = (r: Ring): Ring => r.map(([px, py]): Point => {
      const u = (px - o[0]) * c + (py - o[1]) * s, v = (py - o[1]) * c - (px - o[0]) * s;
      return up ? [x + short - v, y + u] : [x + u, y + v];
    });
    sheets[shelf.sheet].push({ ...p, shape: { outer: put(p.piece.shape.outer), holes: p.piece.shape.holes.map(put) } });
    shelf.x += (up ? short : long) + gap;
  }
  return { sheets, tooBig };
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
  const stones = job.materials.filter(m => all.has(m)).map((material): StonePlan => {
    const sheet = sides([[0, 0], [material.size[0], 0], material.size]), { sheets, tooBig } = nest(all.get(material)!, sheet, job.rules.cutGap, job.rules.cutMargin);
    const cut = sheets.flat().reduce((s, p) => s + p.piece.area, 0);
    return { material, sheet, sheets, tooBig, yield: sheets.length ? cut / (sheets.length * sheet[0] * sheet[1]) : 0 };
  });
  return { stones, maps, failed };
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
