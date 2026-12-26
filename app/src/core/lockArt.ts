// Stone sheets that repeat and lock together: each about 15 x 15 in, with an outline that follows the drawing, so that a wall of them shows no straight joint.
// A shop makes them all alike, and only those at the edges of the wall are cut. Each next column lies half a sheet lower, so that flowers never stand in rows. The sheets were drawn by lockDraw.ts and are kept in lockSheets.ts.
// Inches, y down, 0, 0 in the middle, as in any inlay design.
import type { P, Piece } from './geoArt.ts';
import { bounds, area, intersect, offset, poly, rect, ringArea, union, type Poly } from './geometry.ts';
import { ENGINE_SLACK, narrowParts } from './inlay.ts';
import { art, type PictureArt } from './pictureArt.ts';
import type { InlayDesign } from './inlayDesign.ts';
import { LOCK_SHEETS } from './lockSheets.ts';

export type LockSheet = { side: number; /** How much lower the next column to the right lies, as a part of the side. */ drop: number; pieces: Piece[] };
const SHEETS = new Map(Object.entries(LOCK_SHEETS).map(([id, s]): [string, LockSheet] => [id, { side: s.side, drop: s.drop, pieces: s.pieces.map(([stone, xy]) => ({ s: stone, p: Array.from({ length: xy.length / 2 }, (_, i): P => [xy[2 * i], xy[2 * i + 1]]) })) }]));
export const lockSheet = (id: string): LockSheet | null => SHEETS.get(id) ?? null;

/** A piece cut by the edge of the wall that is less deep than this (in), or smaller than this (sq in), cannot be held: it is cut in one with its neighbor. */
const DEEP = 0.55, SMALL = 0.6, /** What lies alone in the ground at the edge has to be larger than this (sq in). */ SPOT = 3.2, /** No piece of ground is made larger than this. */ WIDE = 40;
/** How much of a piece lies on one side of a line. */
function beyond(p: P[], axis: 0 | 1, line: number, keep: 1 | -1): number { let sum = 0; p.forEach((a, i) => { const b = p[(i + 1) % p.length]; let [u, s, v, t] = [(a[axis] - line) * keep, a[1 - axis], (b[axis] - line) * keep, b[1 - axis]]; if (u <= 0 && v <= 0) return; if (u < 0) { s += (t - s) * u / (u - v); u = 0; } else if (v < 0) { t = s + (t - s) * u / (u - v); v = 0; } sum += (u + v) * (t - s) / 2; }); return Math.abs(sum); }
/** How many crumbs an edge leaves when it runs through the sheet at this place. `keep` is the side of it that is on the wall. */
function crumbsAt(sheet: LockSheet, axis: 0 | 1, at: number, keep: 1 | -1): number {
  let n = 0;
  for (const { p } of sheet.pieces) for (const k of [-1, 0, 1]) {
    const line = at + k * sheet.side, v = p.map(q => (q[axis] - line) * keep), deep = Math.max(...v); if (deep <= 0 || Math.min(...v) >= 0) continue;
    if (deep < DEEP || beyond(p, axis, line, keep) < SMALL) n += 1;
  }
  return n;
}
/** How well a piece can be cut as it is drawn, once its corners are blunted and the joint is off (core/tight.ts): 0 well, 1 with a small point, 2 not, because a part would snap or the blunting takes away more than a corner. */
function flaw(o: Poly): 0 | 1 | 2 {
  // The same cut comes back with every sheet along an edge, so what was found is kept by its shape.
  const [x0, y0] = o.outer[0], key = o.outer.map(([x, y]) => `${Math.round((x - x0) * 1e3)},${Math.round((y - y0) * 1e3)}`).join(' '), known = flaws.get(key); if (known !== undefined) return known;
  const JOINT = 25.4 * 3 / 32, LEAST = 6.35, r = (LEAST + JOINT) / 2 * 0.92, mm = [poly(o.outer.map(([x, y]): P => [x * 25.4, y * 25.4]))], core = offset(mm, -r);
  const judge = () => { if (core.length !== 1 || narrowParts(mm, 2 * r).some(p => area([p]) > 18)) return 2; let most = 0; for (const p of offset(core, r - JOINT / 2)) { if (!offset([p], -LEAST * ENGINE_SLACK / 2).length) return 2; for (const q of narrowParts([p], LEAST * ENGINE_SLACK)) most = Math.max(most, area([q])); } return most > 16 ? 2 : most > 6.5 ? 1 : 0; };
  const made = judge(); if (flaws.size > 4000) flaws.clear(); flaws.set(key, made); return made;
}
const flaws = new Map<string, 0 | 1 | 2>();
const snaps = (o: Poly): boolean => flaw(o) === 2;
const starts = new Map<string, number[]>();
/** Where the first sheet may stand so that the edges of the wall leave few crumbs, the best place first: how far its middle is from the middle of the wall. */
function start(id: string, sheet: LockSheet, axis: 0 | 1, long: number): number[] {
  const STEPS = 60, step = sheet.side / STEPS, key = `${id} ${axis}`;
  let [low, high] = [starts.get(key + '+'), starts.get(key + '-')];
  if (!low || !high) { const all = (keep: 1 | -1) => { const one = Array.from({ length: STEPS }, (_, i) => crumbsAt(sheet, axis, i * step, keep)); return axis ? one.map((n, i) => (n + one[(i + Math.round(sheet.drop * STEPS)) % STEPS]) / 2) : one; }; low = all(1); high = all(-1); starts.set(key + '+', low); starts.set(key + '-', high); }
  const v = sheet.pieces.flatMap(q => q.p.map(p => p[axis])), lo = Math.min(...v), hi = Math.max(...v);
  /** How many sheets it takes from edge to edge: each one less is as good as two crumbs. */
  const rows = (m: number) => Math.floor((long / 2 - DEEP - m - lo) / sheet.side) - Math.ceil((-long / 2 + DEEP - m - hi) / sheet.side);
  const all: { m: number; n: number }[] = [];
  // The edges stand at -long/2 and long/2, so in a sheet that is moved by `m` they run through it at -long/2 - m and long/2 - m.
  for (let i = 0; i < STEPS; i++) { const m = (i - STEPS / 2) * step, a = ((-long / 2 - m) / step % STEPS + STEPS) % STEPS, b = ((long / 2 - m) / step % STEPS + STEPS) % STEPS, f = (v: number[], x: number) => Math.max(v[Math.floor(x)], v[Math.ceil(x) % STEPS]); const n = f(low, a) + f(high, b) + 2 * rows(m) + Math.abs(m) * 0.001; all.push({ m, n }); }
  // Places close together leave the same crumbs, so those that are tried stand apart.
  const apart: number[] = []; for (const { m } of all.sort((a, b) => a.n - b.n)) if (apart.length < 6 && apart.every(o => Math.abs(o - m) > 0.7)) apart.push(m); return apart;
}

/** One sheet on the wall. Column and row count from the lower left, as they are laid. */
export type Hung = { col: number; row: number; x: number; y: number; /** None of it is cut. */ whole: boolean };
export type LockWall = { sheet: LockSheet; hung: Hung[]; pieces: Piece[]; /** Pieces at the edges that are cut in one with a crumb beside them. */ joined: number; /** How many sheets hold every piece of the wall, when what is cut off at one edge is used at another. */ fewest: number };
/** What a part that snaps counts for, beside a small point (1) and a bit of ground that has to be cut from the stone of the vine beside it (3). */
const FLAW = 30;
const walls = new Map<string, LockWall>();
/** A wall of sheets, w x h in: the pieces as they lie, and the sheets they come from. Another start is tried when a cut piece would have a part that snaps. */
export function lockWall(id: string, w: number, h: number): LockWall {
  const key = `${id} ${w} ${h}`, kept = walls.get(key); if (kept) return kept;
  const sheet = lockSheet(id); if (!sheet) throw new Error(`There is no sheet “${id}”.`);
  const X = start(id, sheet, 0, w), Y = start(id, sheet, 1, h); let best: ReturnType<typeof hang> | null = null;
  for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1], [2, 0], [0, 2], [2, 1], [1, 2], [2, 2], [3, 0], [0, 3], [3, 3], [4, 4], [5, 5]]) { const one = hang(sheet, w, h, X[i], Y[j]); if (!best || one.weak < best.weak) best = one; if (best.weak < FLAW) break; }
  walls.set(key, best!.made); if (walls.size > 12) walls.delete(walls.keys().next().value!);
  return best!.made;
}
function hang(sheet: LockSheet, w: number, h: number, x0: number, y0: number): { made: LockWall; weak: number } {
  const { side, drop } = sheet, wall = [poly(rect(-w / 2, -h / 2, w, h))], boxes = sheet.pieces.map(q => bounds([q.p])), box = bounds(sheet.pieces.map(q => q.p));
  const r3 = (n: number) => Math.round(n * 1e3) / 1e3, name = ([x, y]: P) => `${r3(x)},${r3(y)}`;
  // Only what the edge cuts is looked at closely, and each piece once.
  type Lying = { s: string; o: Poly; b: ReturnType<typeof bounds>; /** Cut by the edge, and not yet left as it is. */ cut: boolean; rim: boolean; lost?: boolean; ends?: Set<string>; bad?: boolean };
  const used = sheet.pieces.map(() => 0), pieces: Lying[] = [], hung: Omit<Hung, 'col' | 'row'>[] = [], at: [number, number][] = [];
  const lying = (s: string, o: Poly, cut: boolean): Lying => { const b = bounds([o.outer]); return { s, o, b, cut, rim: b.x0 < -w / 2 + 1e-3 || b.x1 > w / 2 - 1e-3 || b.y0 < -h / 2 + 1e-3 || b.y1 > h / 2 - 1e-3 }; };
  for (let i = Math.floor((-w / 2 - x0 - box.x1) / side); i <= Math.ceil((w / 2 - x0 - box.x0) / side); i++) { const down = y0 + i * side * drop; for (let j = Math.floor((-h / 2 - down - box.y1) / side); j <= Math.ceil((h / 2 - down - box.y0) / side); j++) {
    const x = r3(x0 + i * side), y = r3(down + j * side); let some = false, whole = true;
    for (const [kind, { s, p }] of sheet.pieces.entries()) {
      const b = boxes[kind], [l, r, t, u] = [b.x0 + x, b.x1 + x, b.y0 + y, b.y1 + y]; if (r <= -w / 2 || l >= w / 2 || u <= -h / 2 || t >= h / 2) { whole = false; continue; }
      const q = p.map(([a, b]): P => [r3(a + x), r3(b + y)]), cut = l < -w / 2 || r > w / 2 || t < -h / 2 || u > h / 2; if (!cut) { pieces.push(lying(s, poly(q), false)); some = true; used[kind]++; continue; }
      whole = false; const seen = intersect([poly(q)], wall).map(o => lying(s, o, true)); pieces.push(...seen); if (seen.some(o => !crumb(o))) { some = true; used[kind]++; }
    }
    if (some) { hung.push({ x, y, whole }); at.push([i, j]); }
  } }
  /** Too small or too shallow to be held, where the edge cuts it. */
  function crumb(q: Lying): boolean { return q.bad ??= smallAt(q) || ringArea(q.o.outer) < 9 && snaps(q.o); }
  function smallAt({ o, b }: Lying): boolean { return ringArea(o.outer) < SMALL || (b.x0 <= -w / 2 + 1e-3 || b.x1 >= w / 2 - 1e-3) && b.x1 - b.x0 < DEEP || (b.y0 <= -h / 2 + 1e-3 || b.y1 >= h / 2 - 1e-3) && b.y1 - b.y0 < DEEP; }
  const ends = (q: Lying) => q.ends ??= new Set(q.o.outer.map(name)), touching = (q: Lying) => pieces.flatMap(o => { const a = o.b, b = q.b; if (o === q || a.x0 > b.x1 + 0.01 || a.x1 < b.x0 - 0.01 || a.y0 > b.y1 + 0.01 || a.y1 < b.y0 - 0.01) return []; let shared = 0; for (const e of ends(o)) if (ends(q).has(e)) shared++; return shared > 1 ? [{ o, shared }] : []; });
  // A bit of vine or petal that the edge leaves by itself is only a spot: the ground takes its place.
  const sums = new Map<string, number>(); for (const q of sheet.pieces) sums.set(q.s, (sums.get(q.s) ?? 0) + ringArea(q.p)); const ground = [...sums].sort((a, b) => b[1] - a[1])[0][0], known = new Set<Lying>();
  for (const q of pieces) if (q.cut && q.s !== ground && !known.has(q)) { const group = [q]; let area = 0; known.add(q); for (const g of group) { area += ringArea(g.o.outer); if (area > SPOT) break; for (const { o } of touching(g)) if (o.s !== ground && !group.includes(o)) { group.push(o); known.add(o); } } if (area <= SPOT) for (const g of group) if (g.cut) g.lost = g.bad = true; else known.add(g); }
  // What the edge leaves of the pieces. A crumb goes to the neighbor it shares most of its outline with, the same stone first.
  let joined = 0, blots = 0;
  next: for (let k = 0; k < 1500; k++) {
    let i = pieces.findIndex(q => q.lost); if (i < 0) i = pieces.findIndex(q => q.cut && crumb(q)); if (i < 0) break;
    const [c] = pieces.splice(i, 1), near = touching(c).map(({ o, shared }) => ({ o, of: shared + (o.s === (c.lost ? ground : c.s) ? 40 : 0) })).sort((a, b) => b.of - a.of);
    for (const { o: to } of near) {
      // The larger of the two gives its stone, and two large ones of different stone are never made one: that would show as a wrong piece.
      const [A, B] = [ringArea(to.o.outer), ringArea(c.o.outer)], lost = c.lost && to.s === ground; if (!lost && to.s !== c.s && Math.min(A, B) > 0.9) continue;
      const one = union([to.o, c.o]); if (one.length !== 1 || one[0].holes.length || lost && A > 4 && A + B > WIDE) continue;
      let made = one[0]; pieces.splice(pieces.indexOf(to), 1); joined++; if (c.s === ground && to.s !== ground && B > 0.25) blots++;
      // Where a bit of vine was taken out, the ground on its two sides is one again.
      if (lost) for (const { o } of near) if (o.s === ground && o !== to && ringArea(o.o.outer) + ringArea(made.outer) < WIDE) { const more = union([made, o.o]); if (more.length === 1 && !more[0].holes.length) { made = more[0]; pieces.splice(pieces.indexOf(o), 1); } }
      pieces.push({ ...lying(lost || A > B ? to.s : c.s, made, to.cut), lost: to.lost && c.lost }); continue next; }
    pieces.push({ ...c, cut: false, lost: false }); // nobody can take it
  }
  // Columns count from the left, and the sheets of each from below.
  const i0 = Math.min(...at.map(o => o[0])), last = new Map<number, number>(); for (const [i, j] of at) last.set(i, Math.max(last.get(i) ?? -Infinity, j));
  const made: LockWall = { sheet, hung: hung.map((o, n) => ({ ...o, col: at[n][0] - i0 + 1, row: last.get(at[n][0])! - at[n][1] + 1 })).sort((a, b) => a.row - b.row || a.col - b.col), pieces: pieces.map(({ s, o }) => ({ s, p: o.outer as P[] })), joined, fewest: Math.max(...used) };
  return { made, weak: pieces.reduce((n, q) => n + (q.rim ? [0, 1, FLAW][flaw(q.o)] : 0), 0) + 3 * blots };
}

/** The outline of a sheet: the lines that belong to one of its pieces only. */
export const lockOutline = (sheet: LockSheet): Poly[] => {
  // Joined few at a time: Clipper hangs on many shapes with common edges.
  let all = sheet.pieces.map(q => [poly(q.p)]);
  while (all.length > 1) all = Array.from({ length: Math.ceil(all.length / 2) }, (_, i) => union([...all[2 * i], ...all[2 * i + 1] ?? []]));
  return all[0];
};

/** What a layer needs in sheets, when its design is one of these: how many, how many of them cut, and what a shop has to know. Null for any other design. */
export function sheetsOf(design: InlayDesign): (LockWall & { whole: number; cut: number; /** Of one sheet, sq in. */ area: number; stones: { stone: string; area: number }[] }) | null {
  const sheet = lockSheet(design.id); if (!sheet || !('rect' in design.canvas)) return null;
  const wall = lockWall(design.id, ...design.canvas.rect); if (design.parts.length !== wall.pieces.length) return null; // drawn over by hand: no longer sheets that are all alike
  const sizes = new Map<string, number>(); for (const { s, p } of sheet.pieces) sizes.set(s, (sizes.get(s) ?? 0) + ringArea(p));
  const whole = wall.hung.filter(o => o.whole).length;
  return { ...wall, whole, cut: wall.hung.length - whole, area: [...sizes.values()].reduce((a, b) => a + b, 0), stones: [...sizes].map(([stone, area]) => ({ stone, area })).sort((a, b) => b.area - a.area) };
}

const lock = (id: string, name: string, words: string): PictureArt => art(id, name, 'flowers', ['wall', 'floor'], [24, 24], words, (w, h) => lockWall(id, w, h).pieces, { line: 'pale' });
export const LOCK_ART: PictureArt[] = [
  lock('lock-blue-court', 'Blue court sheets', 'White pinwheel flowers and a tan vine on blue-gray marble, made as sheets of 15 x 15 in that lock together without a straight joint, for a whole shower or a long wall.'),
  lock('lock-rose-mist', 'Rose and mist sheets', 'Blush flowers of five round petals and a rose vine on gray-green marble, in locking sheets of 15 x 15 in, for a bath wall or a floor.'),
  lock('lock-night', 'Night sheets', 'Slender pearl flowers and long tan curls on dark gray marble, in locking sheets of 15 x 15 in, for a bar front, an entry or a feature wall.'),
  lock('lock-ivory', 'Ivory sheets', 'Rose flowers and a soft taupe vine on cream marble, in locking sheets of 15 x 15 in, calm enough for every wall of a bathroom.'),
];
