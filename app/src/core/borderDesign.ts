// A border drawn as inlay: one repeat, and optionally what fills a corner. Each is a drawing in the part format, with the
// border running left to right and the edge of the room below it (y runs down in a drawing).
import { designSize, inlayDesign, readDesigns, stoneCodes, type InlayDesign } from './inlayDesign.ts';
import { FormatError, nullable, obj, str, type Infer } from './schema.ts';

const shape = obj({
  id: str(),
  repeat: inlayDesign,
  /** A square as high as the repeat. The border comes in at its left side and leaves at its top, turning with the room's corner.
   *  Null leaves the block plain. */
  corner: nullable(inlayDesign),
  /** The same for a corner that points into the room: in at the left, out at the bottom. */
  turn: nullable(inlayDesign),
}, { request: str() });
export type BorderDesign = Infer<typeof shape>;

const parts = (d: BorderDesign) => [d.repeat, d.corner, d.turn].filter(x => x !== null);
/** The stone name behind every letter used, the ground first. */
export function borderStones(d: BorderDesign): Map<string, string> {
  const found = new Map<string, string>();
  for (const p of parts(d)) for (const c of stoneCodes(p)) if (!found.has(c)) found.set(c, p.stones[c]);
  return found;
}

export const borderDesign = (v: unknown, path: string): BorderDesign => {
  const d = shape(v, path), stones = borderStones(d), [, h] = designSize(d.repeat);
  for (const p of parts(d)) {
    if ('circle' in p.canvas) throw new FormatError(`${path}: a border is made of rectangles, and "${p.id}" is round`);
    if (p !== d.repeat && p.canvas.rect.some(n => Math.abs(n - h) > 1e-6)) throw new FormatError(`${path}: the corner "${p.id}" must be a square ${h} in wide, as high as the repeat`);
    for (const c of stoneCodes(p)) if (p.stones[c] !== stones.get(c)) throw new FormatError(`${path}: the letter "${c}" stands for two different stones`);
  }
  return d;
};

/** Reads a file of borders. An ordinary rectangular inlay design is taken as the repeat, with plain corners. */
export function readBorders(text: string): BorderDesign[] {
  let data: any;
  try { data = JSON.parse(text); } catch { throw new FormatError('This file holds no borders: it is not valid JSON.'); }
  const found = Array.isArray(data) ? data : [data];
  if (found.length && found.every(d => d && typeof d === 'object' && 'repeat' in d)) return found.map((d, i) => borderDesign(d, d.id ?? `border ${i + 1}`));
  const flat = readDesigns(text).filter(d => 'rect' in d.canvas);
  if (!flat.length) throw new FormatError('A border needs a rectangular design, and these are round.');
  return flat.map(repeat => ({ id: repeat.id, repeat, corner: null, turn: null }));
}

const blocks = new WeakMap<InlayDesign, InlayDesign>();
/** A plain square of the ground stone. The same object every time, so its pieces are worked out once. */
export function plainBlock(repeat: InlayDesign): InlayDesign {
  let d = blocks.get(repeat);
  if (!d) { const h = designSize(repeat)[1]; blocks.set(repeat, d = { id: 'plain', canvas: { rect: [h, h] }, ground: repeat.ground, stones: repeat.stones, parts: [] }); }
  return d;
}
