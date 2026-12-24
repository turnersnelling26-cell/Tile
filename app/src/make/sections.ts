// The working pattern of a mosaic: the drawing at full size, divided into numbered sections that are made on a bench and set one by one.
import { bounds, rotate, type Point, type Poly, type Ring } from '../core/geometry.ts';
import { designSize } from '../core/inlayDesign.ts';
import type { Job, Material, MosaicLayer } from '../core/job.ts';
import { layoutSurface, type Piece } from '../core/layout.ts';
import { crossed } from '../core/surface.ts';
import { inches } from '../core/units.ts';
import type { Line, Text } from './cutfile.ts';
import { letterOf } from './nest.ts';

export type Section = { /** Its number, from the upper left, row by row; and with the mosaic's letter in front. */ number: number; label: string; pieces: Piece[]; /** Chips of each material. */ counts: Map<Material, number> };
export type Pattern = {
  layer: MosaicLayer; surface: string; letter: string; sections: Section[];
  /** The small letter written in the chips of each material. */ keys: Map<Material, string>;
  /** The straight lines between sections, in the drawing's own position. */ grid: Ring[];
};

/** A place on the surface as it lies in the drawing: not turned, its middle at 0, 0. */
const home = (l: MosaicLayer) => ([x, y]: Point): Point => rotate([x - l.center[0], y - l.center[1]], -l.rotationDeg);
const middle = (r: Ring): Point => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length];

function pattern(job: Job, layer: MosaicLayer, surface: string, pieces: Piece[]): Pattern {
  const [w, h] = designSize(layer.design).map(n => inches(n) * layer.scale), columns = Math.max(1, Math.round(w / layer.section)), rows = Math.max(1, Math.round(h / layer.section));
  const letter = letterOf(job, layer), at = home(layer), cells = new Map<number, Piece[]>(), within = (v: number, n: number) => Math.max(0, Math.min(n - 1, Math.floor(v)));
  for (const p of pieces) { // a chip belongs to the section its middle is in
    const [x, y] = at(middle(p.shape.outer)), cell = within((h / 2 - y) / h * rows, rows) * columns + within((x + w / 2) / w * columns, columns);
    const own = cells.get(cell); if (own) own.push(p); else cells.set(cell, [p]);
  }
  const used = job.materials.filter(m => pieces.some(p => p.material === m)), sections = [...cells].sort((a, b) => a[0] - b[0]).map(([, own], i): Section =>
    ({ number: i + 1, label: `${letter}-${i + 1}`, pieces: own, counts: new Map(used.flatMap(m => { const n = own.filter(p => p.material === m).length; return n ? [[m, n]] : []; })) }));
  const line = (n: number, make: (t: number) => Ring) => Array.from({ length: n - 1 }, (_, i) => make((i + 1) / n));
  return { layer, surface, letter, sections, keys: new Map(used.map((m, i) => [m, String.fromCharCode(97 + i % 26) + (i > 25 ? Math.floor(i / 26) : '')])),
    grid: [...line(columns, t => [[t * w - w / 2, -h / 2], [t * w - w / 2, h / 2]]), ...line(rows, t => [[-w / 2, h / 2 - t * h], [w / 2, h / 2 - t * h]])] };
}
/** The pattern of every mosaic in the job, or on one surface. */
export function patterns(job: Job, only?: string): { patterns: Pattern[]; failed: string[] } {
  const found: Pattern[] = [], failed: string[] = [];
  for (const s of job.surfaces) {
    if ((only && s.id !== only) || !job.layers.some(l => l.surface === s.id && l.type === 'mosaic')) continue;
    try {
      if (crossed(job, s)) throw new Error('crossed');
      for (const { layer, pieces } of layoutSurface(job, s.id).layers) if (layer.type === 'mosaic' && pieces.length) found.push(pattern(job, layer, s.name, pieces));
    } catch { failed.push(s.name); }
  }
  return { patterns: found, failed };
}

/** What is drawn, at full size, with the drawing upright. `mirrored` is for laying the chips face down on paper. */
export function patternDrawing({ layer, sections, keys, grid }: Pattern, mirrored: boolean): { chips: { shape: Poly; material: Material }[]; lines: Line[]; texts: Text[] } {
  const at = home(layer), flip = ([x, y]: Point): Point => mirrored ? [-x, y] : [x, y], put = (r: Ring): Ring => r.map(p => flip(at(p)));
  const chips = sections.flatMap(s => s.pieces.map(p => ({ material: p.material, shape: { outer: put(p.shape.outer), holes: p.shape.holes.map(put) } })));
  return {
    chips, lines: grid.map((g): Line => ({ layer: 'NOTE', closed: false, ring: g.map(flip) })),
    texts: [...chips.map(({ shape, material }): Text => ({ layer: 'LABEL', at: middle(shape.outer), height: Math.max(1, Math.min(3, layer.chip * 0.25)), text: keys.get(material)!, middle: true })),
      ...sections.map(s => { const b = bounds(s.pieces.map(p => put(p.shape.outer))); return { layer: 'NOTE' as const, at: [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2] as Point, height: Math.min(18, (b.x1 - b.x0) / 5, (b.y1 - b.y0) / 3), text: String(s.number), middle: true }; })],
  };
}
export const keyWords = ({ keys }: Pattern): string[] => [...keys].map(([m, k]) => `${k}: ${m.name}`);
export const FACES = { front: 'Seen from the front, for setting chips straight onto the wall or onto mesh.', back: 'MIRRORED, as seen from the back: for gluing chips face down on this paper. Turned over, the mosaic is the right way round.' };
