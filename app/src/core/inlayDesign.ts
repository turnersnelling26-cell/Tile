// The tile part format of inlay/docs, as it is kept inside a job: inches, y pointing down, centred on 0, 0. The inlay
// engine reads the same thing, so a design from inlay/designs or the design editor goes in unchanged.
import { bool, FormatError, list, num, obj, oneOf, pair, record, str, variant, type Check, type Infer } from './schema.ts';

const inch = num(-1000, 1000), size = num(0, 1000), point = pair(inch), turn = num(-3600, 3600);
const code = str(/^[A-Za-z0-9]{1,4}$/), count = num(1, 720);
const flag = oneOf(0, 1);
type Curl = { sp: [[number, number], number, number] };
/** A point, or a spiral that ends a ribbon: centre, end radius and degrees. */
const step: Check<[number, number] | Curl> = (v, path) => {
  if (Array.isArray(v)) return point(v, path);
  const { sp } = obj({ sp: list(v => v) })(v, path);
  if (sp.length !== 3) throw new FormatError(`${path}.sp: needs a centre, a radius and degrees`);
  return { sp: [point(sp[0], `${path}.sp[0]`), size(sp[1], `${path}.sp[1]`), num(0, 3600)(sp[2], `${path}.sp[2]`)] };
};
const width: Check<number | [number, number]> = (v, path) => Array.isArray(v) ? pair(size)(v, path) : size(v, path);
const merge: Check<string | number | boolean> = (v, path) => typeof v === 'string' ? str()(v, path) : typeof v === 'number' ? num()(v, path) : bool(v, path);
/** Each part with the fields it must have, and the ones it may have. */
const plain = {
  rib: obj({ t: oneOf('rib'), p: list(step, 2), w: width, s: code }, { bead: size, polar: flag, merge }),
  leaf: obj({ t: oneOf('leaf'), b: point, e: point, w: size, s: code }, { bend: num(-10, 10), lobes: num(0, 100), deep: num(0, 1), s2: code, polar: flag, merge }),
  flower: obj({ t: oneOf('flower'), c: point, n: count, r: size, w: size, s: code }, { rot: turn, s2: code, inner: code, center: code, cr: size, pet: str(), polar: flag, merge }),
  blob: obj({ t: oneOf('blob'), c: point, rx: size, ry: size, s: code }, { rot: turn, wob: num(0, 1), seed: num(), polar: flag, merge }),
  shape: obj({ t: oneOf('shape'), p: list(point, 3), s: code }, { smooth: flag, holes: list(list(point, 3)), polar: flag, merge }),
  disc: obj({ t: oneOf('disc'), c: point, r: size, s: code }, { polar: flag, merge }),
  ring: obj({ t: oneOf('ring'), c: point, r0: size, r1: size, s: code }, { merge }),
};
export type Plain = Infer<typeof plain[keyof typeof plain]>;
export type Part = Plain
  | { t: 'radial'; n: number; items?: Part[]; half?: Part[] }
  | { t: 'mirror'; axis: 'x' | 'y'; items: Part[] }
  | { t: 'group'; items: Part[]; at?: [number, number]; rot?: number; sc?: number };
const parts: Check<Part[]> = (v, path) => list(part)(v, path);
const part = variant({
  ...plain,
  radial: obj({ t: oneOf('radial'), n: count }, { items: parts, half: parts }),
  mirror: obj({ t: oneOf('mirror'), axis: oneOf('x', 'y'), items: parts }),
  group: obj({ t: oneOf('group'), items: parts }, { at: point, rot: turn, sc: num(0.001, 1000) }),
}, 't') as Check<Part>;

const canvas = (v: unknown, path: string): { circle: number } | { rect: [number, number] } =>
  typeof v === 'object' && v !== null && 'circle' in v ? obj({ circle: num(0.5, 1000) })(v, path) : obj({ rect: pair(num(0.5, 1000)) })(v, path);
const shape = obj({
  /** Where it came from, for example "b6-five-sage-corner". */
  id: str(),
  canvas, ground: code,
  /** The engine's name for the stone behind each letter. The layer says which real material that is. */
  stones: record(/^[A-Za-z0-9]{1,4}$/, str()), parts,
}, { request: str(), seams: oneOf('radial', 'bisect', 'clear'),
  /** The engine checks the ground against the pieces, and lays it again where it would cover one. Designs judged without it stay as they were. */
  sure: flag });
export type InlayDesign = Infer<typeof shape>;

export const MAX_PARTS = 20000;
/** How many shapes the engine will build, with every repeat counted. */
const total = (list: Part[]): number => list.reduce((n, p) =>
  n + (p.t === 'radial' ? p.n * (total(p.items ?? []) + 2 * total(p.half ?? [])) : p.t === 'mirror' ? 2 * total(p.items) : p.t === 'group' ? total(p.items) : 1), 0);
function codes(list: Part[], found: Set<string>): Set<string> {
  for (const p of list) {
    if (p.t === 'radial') { codes(p.items ?? [], found); codes(p.half ?? [], found); }
    else if (p.t === 'mirror' || p.t === 'group') codes(p.items, found);
    else {
      found.add(p.s);
      if ('s2' in p && p.s2) found.add(p.s2);
      if (p.t === 'flower') for (const c of [p.inner, p.center]) if (c) found.add(c);
    }
  }
  return found;
}
/** The letters of the stones a design really uses, the ground first. */
export const stoneCodes = (d: InlayDesign): string[] => [...codes(d.parts, new Set([d.ground]))];

export const inlayDesign: Check<InlayDesign> = (v, path) => {
  const d = shape(v, path), n = total(d.parts);
  if (n > MAX_PARTS) throw new FormatError(`${path}.parts: ${n} parts is more than the ${MAX_PARTS} the app can work out`);
  for (const c of stoneCodes(d)) if (!Object.hasOwn(d.stones, c)) throw new FormatError(`${path}.stones: no stone is given for "${c}"`);
  return d;
};

/** Reads a file with one design or a list of them, such as a candidates.json. */
export function readDesigns(text: string): InlayDesign[] {
  let data: any;
  try { data = JSON.parse(text); } catch { throw new FormatError('This file holds no designs: it is not valid JSON.'); }
  const found = Array.isArray(data) ? data : [data];
  if (!found.length || !found.every(d => d && typeof d === 'object' && 'canvas' in d && 'parts' in d)) throw new FormatError('This file holds no inlay designs.');
  // Batch and order only say where a candidate stood in its batch.
  return found.map(({ batch, order, ...d }, i) => inlayDesign({ ...d, id: d.id ?? `design ${i + 1}` }, d.id ?? `design ${i + 1}`));
}

/** Overall width and height in inches. */
export const designSize = (d: InlayDesign): [number, number] => 'circle' in d.canvas ? [2 * d.canvas.circle, 2 * d.canvas.circle] : d.canvas.rect;

/** Multiplies every length, so the shop rules then apply at the size that is really cut. Angles, counts and shares stay. */
export function scaleDesign(d: InlayDesign, k: number): InlayDesign {
  if (k === 1) return d;
  type P = [number, number];
  const at = ([x, y]: P): P => [x * k, y * k], polar = ([r, a]: P): P => [r * k, a];
  const parts = (list: Part[]): Part[] => list.map((p): Part => {
    const to = 'polar' in p && p.polar ? polar : at;
    switch (p.t) {
      case 'radial': return { ...p, ...p.items && { items: parts(p.items) }, ...p.half && { half: parts(p.half) } };
      case 'mirror': return { ...p, items: parts(p.items) };
      case 'group': return { ...p, items: parts(p.items), ...p.at && { at: at(p.at) } };
      case 'rib': return { ...p, w: Array.isArray(p.w) ? [p.w[0] * k, p.w[1] * k] : p.w * k, ...p.bead !== undefined && { bead: p.bead * k },
        p: p.p.map(q => 'sp' in q ? { sp: [to(q.sp[0]), q.sp[1] * k, q.sp[2]] } : to(q)) };
      case 'leaf': return { ...p, b: to(p.b), e: to(p.e), w: p.w * k };
      case 'flower': return { ...p, c: to(p.c), r: p.r * k, w: p.w * k, ...p.cr !== undefined && { cr: p.cr * k } };
      case 'blob': return { ...p, c: to(p.c), rx: p.rx * k, ry: p.ry * k };
      case 'shape': return { ...p, p: p.p.map(to), ...p.holes && { holes: p.holes.map(h => h.map(at)) } }; // the engine never reads holes as polar
      case 'disc': return { ...p, c: to(p.c), r: p.r * k };
      case 'ring': return { ...p, c: at(p.c), r0: p.r0 * k, r1: p.r1 * k };
    }
  });
  return { ...d, canvas: 'circle' in d.canvas ? { circle: d.canvas.circle * k } : { rect: at(d.canvas.rect) }, parts: parts(d.parts) };
}

/** Makes a drawing longer or shorter without squashing what is in it: leaves, dots and flowers keep their shape and move apart,
 *  ribbons keep their width, and outlines are pulled. A turned or enlarged group moves as one. */
export function stretchDesign(d: InlayDesign, k: number): InlayDesign {
  if (k === 1 || 'circle' in d.canvas) return d;
  type P = [number, number];
  const at = ([x, y]: P): P => [x * k, y];
  const parts = (list: Part[]): Part[] => list.map((p): Part => {
    const flat = (q: P): P => 'polar' in p && p.polar ? [q[0] * Math.cos(q[1] * Math.PI / 180), q[0] * Math.sin(q[1] * Math.PI / 180)] : q;
    /** Moves a part by as much as its middle moves. */
    const shift = (c: P) => { const dx = c[0] * (k - 1); return (q: P): P => { const [x, y] = flat(q); return [x + dx, y]; }; };
    switch (p.t) {
      case 'radial': return p; // it turns around the middle of the drawing, which stays
      case 'mirror': return { ...p, items: parts(p.items) };
      case 'group': return p.rot || (p.sc ?? 1) !== 1 || p.at ? { ...p, at: at(p.at ?? [0, 0]) } : { ...p, items: parts(p.items) };
      case 'rib': return { ...p, polar: 0, p: p.p.map(q => 'sp' in q ? { sp: [at(flat(q.sp[0])), q.sp[1], q.sp[2]] } : at(flat(q))) };
      case 'leaf': { const b = flat(p.b), to = shift(b); return { ...p, polar: 0, b: to(p.b), e: to(p.e) }; } // it hangs on its base
      case 'flower': case 'blob': case 'disc': return { ...p, polar: 0, c: at(flat(p.c)) };
      case 'shape': return { ...p, polar: 0, p: p.p.map(q => at(flat(q))), ...p.holes && { holes: p.holes.map(h => h.map(at)) } };
      case 'ring': return { ...p, c: at(p.c) };
    }
  });
  return { ...d, canvas: { rect: at(d.canvas.rect) }, parts: parts(d.parts) };
}

/** An empty drawing to start from. */
export const blankDesign = (w: number, h: number): InlayDesign => ({ id: 'my-drawing', canvas: { rect: [w, h] }, ground: 'W', stones: { W: 'crema', V: 'emperador', L: 'verde', F: 'rosa', C: 'onyx' }, parts: [], seams: 'bisect' });
