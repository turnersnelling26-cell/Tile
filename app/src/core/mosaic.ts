// Mosaic: a drawing filled with small square chips, laid in rows that follow its lines, each nipped to fit beside those already there.
//
// A chip is always a convex shape made by straight cuts, as with nippers. Two chips are kept apart by a straight line, so the joint
// between them is never narrower than asked, wherever the rows meet.
import { area, bounds, intersect, offset, rect, ringArea, simplify, subtract, type Box, type Point, type Poly, type Ring } from './geometry.ts';
import { designSize, type InlayDesign } from './inlayDesign.ts';
import { drawnAreas, textOf } from './inlay.ts';
import type { MosaicLayer } from './job.ts';
import { MM_PER_IN } from './units.ts';

export type Chip = { code: string; /** Finished outline, anticlockwise. */ ring: Ring; /** The square it is nipped from. */ whole: Ring; /** It has to be nipped. */ nipped: boolean; /** The part of the drawing it is in, see `partsLaid`. */ part: number };
type Line = { /** Points with n · p <= d are kept. */ n: Point; d: number };

/** The most chips the app can draw. */
export const MAX_CHIPS = 60000;
/** Parts of the drawing are made at least this share of a chip wide, so a row of nipped chips can fill them. Our own choice. */
export const LEAST_PART = 0.6;
/** A chip that has lost more than this share is left out, and its place filled better or left to the grout. */
const LEAST_SHARE = 0.3;
/** How much of a chip may stand over a line that curves, before it is nipped along it (share of the chip). */
const OVER = 0.04;

/** The engine rounds to 1/1000 in, so a row can be this much (mm) shorter than its whole chips. */
const HAIR = 0.1;
/** Distances from the side at which a row down the middle is tried, widest first (share of a chip). */
const MIDDLE = [0.74, 0.68, 0.62, 0.56, 0.495, 0.42, 0.34, 0.27];

const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1];
/** The part of a convex ring on the kept side of a line. */
function clip(r: Ring, { n, d }: Line): Ring {
  const out: Ring = [];
  for (let i = 0; i < r.length; i++) {
    const p = r[i], q = r[(i + 1) % r.length], a = dot(n, p) - d, b = dot(n, q) - d;
    if (a <= 0) out.push(p);
    if (a < 0 && b > 0 || a > 0 && b < 0) out.push([p[0] + (q[0] - p[0]) * a / (a - b), p[1] + (q[1] - p[1]) * a / (a - b)]);
  }
  return out;
}
const size = (r: Ring) => r.length < 3 ? 0 : ringArea(r);
/** The line along each side of an anticlockwise convex ring; its outside is where n · p > d. */
const sidesOf = (r: Ring): Line[] => r.flatMap((p, i) => {
  const q = r[(i + 1) % r.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
  if (len < 0.02) return []; // a point that rounding has split in two
  const n: Point = [(q[1] - p[1]) / len, (p[0] - q[0]) / len];
  return [{ n, d: dot(n, p) }];
});
/** The least width of a convex ring, measured square to one of its sides. */
export const narrowest = (r: Ring): number => Math.min(...sidesOf(r).map(({ n, d }) => d - Math.min(...r.map(p => dot(n, p)))));
const boxOf = (r: Ring): Box => bounds([r]);

/** What lies of any outline inside a convex ring (mm²). */
function within(shape: Poly, lines: Line[]): number {
  const one = (r: Ring) => { let c = r; for (const l of lines) { c = clip(c, l); if (c.length < 3) return 0; } return ringArea(c); };
  return one(shape.outer) - shape.holes.reduce((s, h) => s + one(h), 0);
}

/** The chips laid so far, found by where they are. */
class Laid {
  chips: Chip[] = [];
  /** The sides of each. */ lines: Line[][] = [];
  private cells = new Map<number, number[]>();
  private cell: number; private joint: number;
  constructor(cell: number, joint: number) { this.cell = cell; this.joint = joint; }
  private keys(b: Box, grow: number): number[] {
    const at = (v: number) => Math.floor(v / this.cell), out: number[] = [];
    for (let x = at(b.x0 - grow); x <= at(b.x1 + grow); x++) for (let y = at(b.y0 - grow); y <= at(b.y1 + grow); y++) out.push(x * 100003 + y);
    return out;
  }
  near(b: Box, grow = this.joint): Set<number> {
    const found = new Set<number>();
    for (const k of this.keys(b, grow)) for (const i of this.cells.get(k) ?? []) found.add(i);
    return found;
  }
  /** Set to the part being filled. */ part = 0;
  add(chip: Omit<Chip, 'part'>) {
    for (const k of this.keys(boxOf(chip.ring), 0)) { const c = this.cells.get(k); if (c) c.push(this.chips.length); else this.cells.set(k, [this.chips.length]); }
    this.chips.push({ ...chip, part: this.part }); this.lines.push(sidesOf(chip.ring));
    if (this.chips.length > MAX_CHIPS) throw new Error(tooMany(this.chips.length));
  }
  /** Nips a chip clear of its neighbors: for each, along the side of it that costs the least. */
  trim(ring: Ring, least: number): Ring | null {
    let r = ring;
    for (const i of this.near(boxOf(ring))) {
      const lines = this.lines[i];
      // Clear already: some line has one chip on each side, a joint apart.
      const apart = (of: Line[], other: Ring) => of.some(({ n, d }) => other.every(p => dot(n, p) >= d + this.joint - 1e-6));
      if (apart(lines, r) || apart(sidesOf(r), this.chips[i].ring)) continue;
      let best: Ring = [], most = 0;
      for (const { n, d } of lines) { const c = clip(r, { n: [-n[0], -n[1]], d: -d - this.joint }), a = size(c); if (a > most) { most = a; best = c; } }
      if (most < least) return null;
      r = best;
    }
    return r;
  }
}
const tooMany = (n: number) => `This mosaic needs about ${Math.round(n)} chips, more than the ${MAX_CHIPS} the app can draw. Use larger chips, make it smaller, or split it into panels.`;

/** Points along a closed line or a part of it, by their distance from its start. */
class Track {
  private at: number[] = [0]; private points: Ring; readonly length: number;
  constructor(points: Ring) {
    this.points = points;
    for (let i = 1; i < points.length; i++) this.at.push(this.at[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    this.length = this.at.at(-1)!;
  }
  /** Past either end it runs on straight. */
  point(s: number): Point {
    let low = 0, high = this.at.length - 1;
    while (high - low > 1) { const m = (low + high) >> 1; if (this.at[m] <= s) low = m; else high = m; }
    const [p, q] = [this.points[low], this.points[high]], len = this.at[high] - this.at[low] || 1, t = (s - this.at[low]) / len;
    return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  }
  slice(from: number, to: number): Ring { return [this.point(from), ...this.points.filter((_, i) => this.at[i] > from + 1e-6 && this.at[i] < to - 1e-6), this.point(to)]; }
}

/** Fills one part of the drawing. `rows` is how many rows follow its outline before straight ones begin; null is all of them. */
function fill(laid: Laid, code: string, shape: Poly, { chip, joint, minChip }: Sizes, rows: number | null) {
  const pitch = chip + joint, simple: Poly = { outer: simplify(shape.outer, chip * 0.06), holes: shape.holes.map(h => simplify(h, chip * 0.06)) };
  const rings = [simple.outer, ...simple.holes], edges = rings.flatMap(r => r.map((p, i): [Point, Point] => [p, r[(i + 1) % r.length]]));
  const full = chip * chip;
  const square = ([x, y]: Point, [c, s]: Point, w = chip): Ring => rect(-w / 2, -chip / 2, w, chip).map(([a, b]) => [x + a * c - b * s, y + a * s + b * c]);

  /** Nips a chip along the outline of the part. Null when it lies outside. */
  const fit = (ring: Ring): Ring | null => {
    const b = boxOf(ring), sides = edges.filter(([p, q]) => Math.max(p[0], q[0]) >= b.x0 && Math.min(p[0], q[0]) <= b.x1 && Math.max(p[1], q[1]) >= b.y0 && Math.min(p[1], q[1]) <= b.y1);
    let r = ring;
    for (let k = 0; k < 4; k++) {
      const all = size(r), inside = within(simple, sidesOf(r));
      if (inside < LEAST_SHARE * full) return null;
      if (all - inside <= OVER * full || !sides.length) return r;
      let best: Ring | null = null, score = inside - 3 * (all - inside);
      for (const [p, q] of sides) {
        const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (len < 1e-6) continue;
        for (const way of [1, -1]) {
          const n: Point = [way * (q[1] - p[1]) / len, way * (p[0] - q[0]) / len], c = clip(r, { n, d: dot(n, p) });
          if (c.length < 3) continue;
          const kept = within(simple, sidesOf(c)), s = kept - 3 * (size(c) - kept);
          if (s > score + 1e-6) { score = s; best = c; }
        }
      }
      if (!best) return r;
      r = best;
    }
    return r;
  };
  const lay = (whole: Ring, ring: Ring, share = LEAST_SHARE): boolean => {
    if (size(ring) < share * full) return false;
    const cut = laid.trim(ring, share * full), inside = cut && fit(cut);
    if (!inside || size(inside) < share * full || narrowest(inside) < minChip - 1e-6) return false;
    laid.add({ code, ring: inside, whole, nipped: full - size(inside) > 0.02 * full });
    return true;
  };

  /** A row of chips along a line. It is closed, or runs from one corner to the next and a little past both. */
  const row = (track: Track, closed: boolean) => {
    const past = closed ? 0 : chip / 2, length = track.length + 2 * past + (closed ? 0 : joint);
    if (closed && length < 2 * pitch) { // too short to go round: one chip in the middle
      const pts = track.slice(0, track.length), m: Point = [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
      const far = pts.reduce((a, p) => Math.hypot(p[0] - m[0], p[1] - m[1]) > Math.hypot(a[0], a[1]) + 0.01 ? [p[0] - m[0], p[1] - m[1]] : a, [0, 0]), len = Math.hypot(far[0], far[1]);
      const w = square(m, len > 0.1 * chip ? [far[0] / len, far[1] / len] : [1, 0]); lay(w, w); return;
    }
    // Whole chips with slightly wider joints where that will do, otherwise one more and all a little narrower.
    const few = Math.floor((length + HAIR) / pitch), n = few && length / few - chip <= Math.max(1.75 * joint, joint + 0.08 * chip) ? few : Math.ceil(length / pitch - 1e-6);
    const step = length / n, w = Math.min(chip, step - joint);
    if (w < minChip) return;
    const middles = Array.from({ length: n }, (_, i) => (i + 0.5) * step - past - (closed ? 0 : joint / 2));
    const reach = Math.min(chip / 2, track.length / 3), wrap = (s: number) => closed ? (s % track.length + track.length) % track.length : s;
    const way = (s: number): Point => { const a = track.point(wrap(s - reach)), b = track.point(wrap(s + reach)), len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / len, (b[1] - a[1]) / len]; };
    const ways = middles.map(way);
    middles.forEach((s, i) => {
      const at = track.point(wrap(s)); let ring = square(at, ways[i], w);
      // Two neighbors on a curve share the cut between them, like the stones of an arch.
      for (const [j, sign] of [[i - 1, -1], [i + 1, 1]]) {
        if (!closed && (j < 0 || j >= n)) continue;
        const t = ways[(j + n) % n], u: Point = [ways[i][0] + t[0], ways[i][1] + t[1]], len = Math.hypot(...u);
        if (len < 0.5) continue;
        const nrm: Point = [sign * u[0] / len, sign * u[1] / len], mid = track.point(wrap(s + sign * step / 2));
        ring = clip(ring, { n: nrm, d: dot(nrm, mid) - joint / 2 + 1e-9 });
      }
      lay(square(at, ways[i]), ring);
    });
  };
  /** Rows along an outline, starting afresh at each of its corners. */
  const follow = (r: Ring) => {
    const loop = new Track([...r, r[0]]), L = loop.length, back = Math.min(chip / 2, L / 6), on = (s: number) => loop.point((s % L + L) % L);
    const turns: { s: number; by: number }[] = [];
    let s = 0;
    r.forEach((p, i) => {
      const a = on(s - back), b = on(s + back), u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]];
      const by = Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]));
      if (by > 0.9) turns.push({ s, by });
      const q = r[(i + 1) % r.length]; s += Math.hypot(q[0] - p[0], q[1] - p[1]);
    });
    const sharp = turns.filter(t => !turns.some(o => o !== t && Math.min(Math.abs(o.s - t.s), L - Math.abs(o.s - t.s)) < back && (o.by > t.by || (o.by === t.by && o.s < t.s))));
    if (!sharp.length || L < 2 * pitch) return row(loop, true);
    const twice = new Track([...r, ...r, r[0]]);
    sharp.forEach((c, i) => row(new Track(twice.slice(c.s, i + 1 < sharp.length ? sharp[i + 1].s : sharp[0].s + L)), false));
  };
  const along = (of: Poly[], inset: number) => { for (const p of offset(of, -inset)) for (const r of [p.outer, ...p.holes]) if (r.length > 2) follow(simplify(r, chip * 0.02)); };

  const box = bounds([simple.outer]);
  /** The stretches of a level line that lie inside. */
  const across = (edges: [Point, Point][], y: number): number[] => edges.flatMap(([p, q]) => (p[1] > y) !== (q[1] > y) ? [p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1])] : []).sort((a, b) => a - b);

  for (let k = 0; rows === null || k < rows; k++) { // from the outline inwards
    const left = offset([simple], -k * pitch);
    if (!left.length) break;
    // Where there is no room for two more rows, one goes down the middle and not along one side, narrower if it has to be.
    const slim = subtract(left, offset(offset(left, -0.75 * chip), 0.8 * chip)).filter(p => area([p]) > LEAST_SHARE * full);
    if (slim.length) for (const share of MIDDLE) along(slim, share * chip);
    along(left, chip / 2);
  }
  if (rows !== null) {
    // Between the rows along the rim, whole chips with the joints a hair wider, unless there are too few to hide it. Then the rows
    // are centered, and the outer ones nipped.
    const grid = (low: number, high: number) => {
      const inside = high - low + joint - 2 * rows * pitch, n = Math.floor((inside + HAIR) / pitch), step = inside / n;
      return n > 0 && step - pitch <= 0.08 * chip ? { step, first: low + rows * pitch + chip / 2 } : { step: pitch, first: (low + high) / 2 - Math.ceil((high - low) / 2 / pitch) * pitch };
    };
    const gx = grid(box.x0, box.x1), gy = grid(box.y0, box.y1), from = gy.first - Math.ceil((gy.first - box.y0) / gy.step) * gy.step;
    for (let y = from; y <= box.y1 + pitch; y += gy.step) {
      // Every chip that could have some of the part under it: level lines through its lower, middle and upper part.
      const xs = new Set<number>();
      for (const h of [-0.45, 0, 0.45]) { const cuts = across(edges, y + h * chip); for (let i = 0; i + 1 < cuts.length; i += 2) for (let c = Math.ceil((cuts[i] - chip / 2 - gx.first) / gx.step); gx.first + c * gx.step <= cuts[i + 1] + chip / 2; c++) xs.add(c); }
      for (const c of [...xs].sort((a, b) => a - b)) { const w = square([gx.first + c * gx.step, y], [1, 0]); lay(w, w); }
    }
  }
  // What the rows left open, where a chip of some size still fits: turned like the chip beside it.
  const deep = offset([simple], -minChip / 2).flatMap(p => [p.outer, ...p.holes]).flatMap(r => r.map((p, i): [Point, Point] => [p, r[(i + 1) % r.length]])), step = chip / 3;
  for (const share of [0.6, LEAST_SHARE]) for (let y = box.y0 + step / 2; y < box.y1; y += step) {
    const cuts = across(deep, y);
    for (let i = 0; i + 1 < cuts.length; i += 2) for (let x = cuts[i] + 0.01; x <= cuts[i + 1]; x += step) {
      let gap = Infinity, way: Point = [1, 0];
      for (const j of laid.near({ x0: x, y0: y, x1: x, y1: y }, chip * 0.75)) {
        const { n, d } = furthest(laid.lines[j], [x, y]);
        if (d < gap) { gap = d; way = [-n[1], n[0]]; }
      }
      if (gap < joint + minChip * 0.45) continue;
      const w = square([x, y], way); lay(w, w, share);
    }
  }
}
/** The side of a convex shape that a point is furthest out from, with that distance: 0 or less when the point is inside. */
const furthest = (lines: Line[], p: Point): Line => lines.map(({ n, d }) => ({ n, d: dot(n, p) - d })).reduce((a, b) => b.d > a.d ? b : a);

const leastPart = (l: MosaicLayer) => Math.max(1, l.chip * LEAST_PART);
type Sizes = Pick<MosaicLayer, 'chip' | 'joint' | 'minChip'>;
// A big mosaic takes a second or more, and the app asks for the same one many times. It is kept by what is drawn and not by the object, so that a program that runs beside the screen can lay the chips and hand them
// over (`packedChips`, `keepChips`).
const done = new Map<string, Chip[]>();
const KEEP = 12;
const keep = (key: string, chips: Chip[], parts: Poly[]) => { if (done.size >= KEEP) done.delete(done.keys().next().value!); done.set(key, chips); partsLaid.set(chips, parts); };
const marks = new WeakMap<InlayDesign, string>();
/** What is drawn as a short mark, two sums over its text, since a key for every step of a drag would otherwise hold the whole drawing. */
function markOf(d: InlayDesign): string {
  let m = marks.get(d); if (m !== undefined) return m;
  const t = textOf(d); let a = 0x811c9dc5, b = 5381; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b, 33) + c | 0; }
  marks.set(d, m = `${t.length}.${a >>> 0}.${b >>> 0}`); return m;
}
/** Names a mosaic by all that decides its chips. */
export const chipKey = (l: MosaicLayer, room: Poly[] | null): string => JSON.stringify([l.scale, l.chip, l.joint, l.minChip, l.rows, room?.map(p => [p.outer, ...p.holes].map(r => r.map(q => q.map(v => Math.round(v * 100)))))]) + markOf(l.design);
/** Whether the chips are laid already, so that asking for them takes no time. */
export const areLaid = (key: string): boolean => done.has(key);
/** The outlines of the parts that chips were laid in, by the list `layMosaic` gave. */
export const partsLaid = new WeakMap<Chip[], Poly[]>();

/** What the inlay engine is asked for a mosaic: the areas its chips are laid in, and those for `lostStones`. */
export const mosaicShop = (l: MosaicLayer) => ({ joint: l.joint, minWidth: leastPart(l), maxPiece: 1e6 });
/** Lays a mosaic in the drawing's own position: its middle at 0, 0, not turned. `room` is what is left for it there; null is all of it. */
export function layMosaic(l: MosaicLayer, room: Poly[] | null): Chip[] {
  const key = chipKey(l, room), before = done.get(key);
  if (before) { done.delete(key); done.set(key, before); return before; } // the one used last is dropped last
  const [w, h] = designSize(l.design).map(n => n * l.scale * MM_PER_IN), about = (room ? area(room) : w * h * ('circle' in l.design.canvas ? Math.PI / 4 : 1)) / (l.chip + l.joint) ** 2;
  if (about > MAX_CHIPS) throw new Error(tooMany(about));
  const parts = drawnAreas(l.design, l.scale, l.joint, leastPart(l)).flatMap(({ code, shape }) => (room ? intersect([shape], room) : [shape]).map(s => ({ code, shape: s, size: area([s]) })));
  const laid = new Laid(l.chip + l.joint, l.joint), ground = l.design.ground;
  // Small parts first, so the details get the whole chips and the background is nipped around them.
  parts.sort((a, b) => Number(a.code === ground) - Number(b.code === ground) || a.size - b.size);
  for (const [i, { code, shape }] of parts.entries()) { laid.part = i; fill(laid, code, shape, l, code === ground ? l.rows : null); }
  keep(key, laid.chips, parts.map(p => p.shape));
  return laid.chips;
}
/** The chips of a mosaic as a few long lists of numbers, which go from one program to another in no time. Ten thousand and more small objects would hold up the screen as they arrive. */
export type PackedChips = { key: string; codes: string[]; /** For each chip: its code, corners of its outline and of its square, whether it is nipped, and its part. */ of: Uint32Array; at: Float64Array; parts: Poly[] };
export function packedChips(key: string): PackedChips | null {
  const chips = done.get(key); if (!chips) return null;
  const codes = [...new Set(chips.map(c => c.code))], number = new Map(codes.map((c, i) => [c, i])), of = new Uint32Array(5 * chips.length), at = new Float64Array(2 * chips.reduce((n, c) => n + c.ring.length + c.whole.length, 0)); let k = 0;
  chips.forEach((c, i) => { of.set([number.get(c.code)!, c.ring.length, c.whole.length, Number(c.nipped), c.part], 5 * i); for (const ring of [c.ring, c.whole]) for (const p of ring) { at[k++] = p[0]; at[k++] = p[1]; } });
  return { key, codes, of, at, parts: partsLaid.get(chips) ?? [] };
}
export function keepChips({ key, codes, of, at, parts }: PackedChips): void {
  if (done.has(key)) return;
  const chips: Chip[] = []; let k = 0; const ring = (n: number): Ring => Array.from({ length: n }, (): Point => [at[k++], at[k++]]);
  for (let i = 0; i < of.length; i += 5) chips.push({ code: codes[of[i]], ring: ring(of[i + 1]), whole: ring(of[i + 2]), nipped: of[i + 3] === 1, part: of[i + 4] });
  keep(key, chips, parts);
}

const sums = (parts: { code: string; shape: Poly }[]): Map<string, number> => parts.reduce((m, p) => m.set(p.code, (m.get(p.code) ?? 0) + area([p.shape])), new Map<string, number>());
const drawn = new WeakMap<InlayDesign, Map<string, number>>();
/** A stone of which less than this share is left is reported. Our own choice. */
const LEAST_LEFT = 0.75;
/** The stones that are drawn so thin that chips of this size lose much of them. */
export function lostStones(l: MosaicLayer): string[] {
  // What the drawing has of each, at the size it was drawn and with next to nothing too thin.
  const all = drawn.get(l.design) ?? sums(drawnAreas(l.design, 1, 0.5, 1)), left = sums(drawnAreas(l.design, l.scale, l.joint, leastPart(l)));
  drawn.set(l.design, all);
  return [...all].filter(([code, a]) => code !== l.design.ground && (left.get(code) ?? 0) < LEAST_LEFT * a * l.scale ** 2).map(([code]) => code);
}
