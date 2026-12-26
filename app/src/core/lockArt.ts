// Stone sheets that repeat and lock together: each about 15 x 15 in, with an outline that follows the drawing, so that a wall of them shows no straight joint.
// A shop makes them all alike, and only those at the edges of the wall are cut. The sheets were drawn by lockDraw.ts and are kept in lockSheets.ts.
// Inches, y down, 0, 0 in the middle, as in any inlay design.
import type { P, Piece } from './geoArt.ts';
import { bounds, area, intersect, offset, poly, rect, ringArea, union, type Poly } from './geometry.ts';
import { hasSpur } from './inlay.ts';
import { art, type PictureArt } from './pictureArt.ts';
import type { InlayDesign } from './inlayDesign.ts';
import { LOCK_SHEETS } from './lockSheets.ts';

export type LockSheet = { side: number; pieces: Piece[] };
const SHEETS = new Map(Object.entries(LOCK_SHEETS).map(([id, s]): [string, LockSheet] => [id, { side: s.side, pieces: s.pieces.map(([stone, xy]) => ({ s: stone, p: Array.from({ length: xy.length / 2 }, (_, i): P => [xy[2 * i], xy[2 * i + 1]]) })) }]));
export const lockSheet = (id: string): LockSheet | null => SHEETS.get(id) ?? null;

/** A piece cut by the edge of the wall that is less deep than this (in), or smaller than this (sq in), cannot be held: it is cut in one with its neighbor. */
const DEEP = 0.55, SMALL = 0.6;
/** How many crumbs an edge leaves when it runs through the sheet at this place. `keep` is the side of it that is on the wall. */
function crumbsAt(sheet: LockSheet, axis: 0 | 1, at: number, keep: 1 | -1): number {
  let n = 0;
  for (const { p } of sheet.pieces) for (const k of [-1, 0, 1]) {
    const line = at + k * sheet.side, v = p.map(q => (q[axis] - line) * keep), deep = Math.max(...v); if (deep <= 0 || Math.min(...v) >= 0) continue;
    if (deep < DEEP) n += 1; else { const far = 99, a = area(intersect([poly(p)], [poly(axis ? keep > 0 ? rect(-far, line, 2 * far, far) : rect(-far, line - far, 2 * far, far) : keep > 0 ? rect(line, -far, far, 2 * far) : rect(line - far, -far, far, 2 * far))])); if (a < SMALL) n += 1; }
  }
  return n;
}
const starts = new Map<string, number[]>();
/** Where the first sheet may stand so that the edges of the wall leave few crumbs, the best place first: how far its middle is from the middle of the wall. */
function start(id: string, sheet: LockSheet, axis: 0 | 1, long: number): number[] {
  const STEPS = 60, step = sheet.side / STEPS, key = `${id} ${axis}`;
  let [low, high] = [starts.get(key + '+'), starts.get(key + '-')];
  if (!low || !high) { low = Array.from({ length: STEPS }, (_, i) => crumbsAt(sheet, axis, i * step, 1)); high = Array.from({ length: STEPS }, (_, i) => crumbsAt(sheet, axis, i * step, -1)); starts.set(key + '+', low); starts.set(key + '-', high); }
  const v = sheet.pieces.flatMap(q => q.p.map(p => p[axis])), lo = Math.min(...v), hi = Math.max(...v);
  /** How many sheets it takes from edge to edge: each one less is as good as two crumbs. */
  const rows = (m: number) => Math.floor((long / 2 - DEEP - m - lo) / sheet.side) - Math.ceil((-long / 2 + DEEP - m - hi) / sheet.side);
  const all: { m: number; n: number }[] = [];
  // The edges stand at -long/2 and long/2, so in a sheet that is moved by `m` they run through it at -long/2 - m and long/2 - m.
  for (let i = 0; i < STEPS; i++) { const m = (i - STEPS / 2) * step, a = ((-long / 2 - m) / step % STEPS + STEPS) % STEPS, b = ((long / 2 - m) / step % STEPS + STEPS) % STEPS, f = (v: number[], x: number) => Math.max(v[Math.floor(x)], v[Math.ceil(x) % STEPS]); const n = f(low, a) + f(high, b) + 2 * rows(m) + Math.abs(m) * 0.001; all.push({ m, n }); }
  return all.sort((a, b) => a.n - b.n).slice(0, 4).map(o => o.m);
}

/** One sheet on the wall. Column and row count from the lower left, as they are laid. */
export type Hung = { col: number; row: number; x: number; y: number; /** None of it is cut. */ whole: boolean };
export type LockWall = { sheet: LockSheet; hung: Hung[]; pieces: Piece[]; /** Pieces at the edges that are cut in one with a crumb beside them. */ joined: number; /** How many sheets hold every piece of the wall, when what is cut off at one edge is used at another. */ fewest: number };
const walls = new Map<string, LockWall>();
/** A wall of sheets, w x h in: the pieces as they lie, and the sheets they come from. Another start is tried when a cut piece would have a part that snaps. */
export function lockWall(id: string, w: number, h: number): LockWall {
  const key = `${id} ${w} ${h}`, kept = walls.get(key); if (kept) return kept;
  const sheet = lockSheet(id); if (!sheet) throw new Error(`There is no sheet “${id}”.`);
  const X = start(id, sheet, 0, w), Y = start(id, sheet, 1, h); let best: ReturnType<typeof hang> | null = null;
  for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1], [2, 0], [0, 2], [2, 2], [3, 3]]) { const one = hang(sheet, w, h, X[i], Y[j]); if (!best || one.weak < best.weak) best = one; if (!best.weak) break; }
  walls.set(key, best!.made); if (walls.size > 12) walls.delete(walls.keys().next().value!);
  return best!.made;
}
function hang(sheet: LockSheet, w: number, h: number, x0: number, y0: number): { made: LockWall; weak: number } {
  const { side } = sheet, wall = [poly(rect(-w / 2, -h / 2, w, h))], box = bounds(sheet.pieces.map(q => q.p));
  const r3 = (n: number) => Math.round(n * 1e3) / 1e3, name = ([x, y]: P) => `${r3(x)},${r3(y)}`;
  type Lying = { s: string; p: P[]; cut: boolean; seen: Poly[]; hung: number };
  const used = sheet.pieces.map(() => 0), all: Lying[] = [], hung: Omit<Hung, 'col' | 'row'>[] = [], at: [number, number][] = [];
  for (let j = Math.floor((-h / 2 - y0 - box.y1) / side); j <= Math.ceil((h / 2 - y0 - box.y0) / side); j++) for (let i = Math.floor((-w / 2 - x0 - box.x1) / side); i <= Math.ceil((w / 2 - x0 - box.x0) / side); i++) {
    const x = r3(x0 + i * side), y = r3(y0 + j * side), n = hung.length; let some = false, whole = true;
    for (const [kind, { s, p }] of sheet.pieces.entries()) {
      const q = p.map(([a, b]): P => [r3(a + x), r3(b + y)]), b = bounds([q]);
      if (b.x1 <= -w / 2 || b.x0 >= w / 2 || b.y1 <= -h / 2 || b.y0 >= h / 2) { whole = false; continue; }
      const cut = b.x0 < -w / 2 || b.x1 > w / 2 || b.y0 < -h / 2 || b.y1 > h / 2, seen = cut ? intersect([poly(q)], wall) : [poly(q)]; if (!seen.length) { whole = false; continue; }
      if (cut) whole = false; else some = true; all.push({ s, p: q, cut, seen, hung: n });
      if (cut && seen.some(o => !crumb(o))) some = true; if (!cut || seen.some(o => !crumb(o))) used[kind]++;
    }
    hung.push({ x, y, whole: some && whole }); at.push([i, j]); if (!some) at[n] = [NaN, NaN];
  }
  /** Too small or too shallow to be held, where the edge cuts it. */
  function crumb(o: Poly): boolean { const b = bounds([o.outer]); return ringArea(o.outer) < SMALL || (b.x0 <= -w / 2 + 1e-3 || b.x1 >= w / 2 - 1e-3) && b.x1 - b.x0 < DEEP || (b.y0 <= -h / 2 + 1e-3 || b.y1 >= h / 2 - 1e-3) && b.y1 - b.y0 < DEEP || ringArea(o.outer) < 9 && spur(o); }
  /** With a part that snaps once the joint is taken off it. */
  function spur(o: Poly): boolean { const mm = offset([poly(o.outer.map(([x, y]): P => [x * 25.4, y * 25.4]))], -25.4 * 3 / 64); return mm.length !== 1 || hasSpur(mm[0], 6.35); }
  // What the edge leaves of the pieces. A crumb goes to the neighbor it shares most of its outline with, the same stone first.
  const pieces: { s: string; o: Poly; cut: boolean }[] = all.flatMap(q => q.seen.map(o => ({ s: q.s, o, cut: q.cut }))), ends = (o: Poly) => new Set(o.outer.map(name));
  let joined = 0;
  next: for (let k = 0; k < 1500; k++) {
    const i = pieces.findIndex(q => q.cut && crumb(q.o)); if (i < 0) break;
    const [c] = pieces.splice(i, 1), mine = ends(c.o), b = bounds([c.o.outer]);
    const near = pieces.map((q, n) => { const o = bounds([q.o.outer]); if (o.x0 > b.x1 + 0.01 || o.x1 < b.x0 - 0.01 || o.y0 > b.y1 + 0.01 || o.y1 < b.y0 - 0.01) return null; let shared = 0; for (const e of ends(q.o)) if (mine.has(e)) shared++; return shared > 1 ? { n, of: shared + (q.s === c.s ? 40 : 0) } : null; }).filter(x => x !== null).sort((a, b) => b.of - a.of);
    for (const { n } of near) {
      // The larger of the two gives its stone, and two large ones of different stone are never made one: that would show as a wrong piece.
      const to = pieces[n], [A, B] = [ringArea(to.o.outer), ringArea(c.o.outer)]; if (to.s !== c.s && Math.min(A, B) > 0.9) continue;
      const one = union([to.o, c.o]); if (one.length === 1 && !one[0].holes.length) { pieces[n] = { s: A > B ? to.s : c.s, cut: to.cut, o: one[0] }; joined++; continue next; } }
    pieces.push({ ...c, cut: false }); // nobody can take it
  }
  const lying = hung.map((o, n) => ({ ...o, i: at[n][0], j: at[n][1] })).filter(o => !Number.isNaN(o.i)), i0 = Math.min(...lying.map(o => o.i)), j1 = Math.max(...lying.map(o => o.j));
  const made: LockWall = { sheet, hung: lying.map(({ i, j, ...o }) => ({ ...o, col: i - i0 + 1, row: j1 - j + 1 })).sort((a, b) => a.row - b.row || a.col - b.col), pieces: pieces.map(({ s, o }) => ({ s, p: o.outer as P[] })), joined, fewest: Math.max(...used) };
  const rim = (o: Poly) => o.outer.some(([x, y]) => Math.abs(Math.abs(x) - w / 2) < 1e-3 || Math.abs(Math.abs(y) - h / 2) < 1e-3);
  return { made, weak: pieces.filter(q => rim(q.o) && spur(q.o)).length };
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
  lock('lock-ivory', 'Ivory sheets', 'Blush flowers and a warm tan vine on cream marble, in locking sheets of 15 x 15 in, calm enough for every wall of a bathroom.'),
];
