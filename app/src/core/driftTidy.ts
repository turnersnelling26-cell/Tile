// Finds a line near the one asked for along which the tile behind a figure (drift.ts) is cut without narrow pieces. The whole line moves by a little, on all its walls alike, and for each place the tile behind gets its
// own best start. Many places are judged at a glance, the best of them exactly, by what `check_job` reports. Nothing depends on chance or the clock, so the same question has the same answer.
import { narrowPieces } from './checks.ts';
import { ComposeError, middle, smoothLine, type Shape } from './compose.ts';
import { drift, glanceAt, sayAt, startsNear, type Drift, type Drifted, type Kit } from './drift.ts';
import { bounds, intersect, offset, type Box, type Point, type Ring } from './geometry.ts';
import type { Job } from './job.ts';
import { layoutSurface, type Piece } from './layout.ts';
import { toRoom } from './surface.ts';
import { backOf, onSurface } from './things.ts';
import { formatLength, type Units } from './units.ts';

/** A piece that is narrow, or ends in a sharp tip, and where: from the lower left as in the formulas, mm. */
export type Left = { surface: string; at: Point; tip: boolean; /** Cut round the figure, or only by a wall or an opening; or a piece of the figure itself. */ by: 'seam' | 'end' | 'figure' };
export type Tidied = Drifted & {
  /** What `drift` was asked in the end. */ asked: Drift; /** How far the line went, mm. */ shift: Point; /** How far it could go. */ within: number;
  /** Lines tried. */ tried: number; before: { narrow: number; tips: number }; left: Left[]; tips: number;
  /** Why the line did not go that way. */ held: { across: string | null; up: string | null };
};

/** Corners sharper than this (degrees) are counted as tips that break. Hexagons, cubes and level or upright rows meet at 30, 60, 90 and more; a miter of 45 is cut every day. Our own choice. */
const SHARP = 44;
/** Places tried from the middle to the end of the reach each way; of the best at a glance so many are gone into with single tiles moved, at so many starts of the tile behind; of those so many are laid and judged exactly, and so many get closer starts for the tile behind. */
const PLACES = 5, DEEPER = 14, STARTS = 2, EXACT = 4, CLOSER = 2;
/** Curved tile, such as fans, has more points than this and takes several times as long to cut round: then fewer places are gone into. */
const ROUND = 12, LESS = { deeper: 6, starts: 1, exact: 2, closer: 1 };

const pointed = (p: Piece): boolean => p.cut && p.shape.outer.filter((b, i, r) => Math.hypot(b[0] - r.at(i - 1)![0], b[1] - r.at(i - 1)![1]) > 1).some((b, i, r) => {
  const a = r.at(i - 1)!, c = r[(i + 1) % r.length], u = [a[0] - b[0], a[1] - b[1]], v = [c[0] - b[0], c[1] - b[1]], long = Math.hypot(...u) * Math.hypot(...v); return long > 0 && (u[0] * v[0] + u[1] * v[1]) / long > Math.cos(SHARP * Math.PI / 180);
});
/** All that `check_job` finds narrow on the walls of the line, and the sharp tips round the figure beside them. */
function faults(made: Drifted): { narrow: Left[]; tips: Left[] } {
  const narrow: Left[] = [], tips: Left[] = [];
  for (const { surface, id, behind } of made.layers) {
    const layout = layoutSurface(made.job, surface), figure = layout.layers.find(l => l.layer.id === id), second = layout.layers.find(l => l.layer.id === behind), bad = new Set(narrowPieces(made.job, layout)), o = bounds([made.job.surfaces.find(s => s.id === surface)!.outline]);
    const boxes = (figure?.pieces ?? []).map(p => ({ p, box: bounds([p.shape.outer]) })), joint = second && 'joint' in second.layer ? second.layer.joint : 0;
    const beside = (p: Piece) => { const b = bounds([p.shape.outer]), far = joint + 1, grown = offset([p.shape], far); return boxes.some(({ p: q, box }) => box.x0 < b.x1 + far && box.x1 > b.x0 - far && box.y0 < b.y1 + far && box.y1 > b.y0 - far && intersect(grown, [q.shape]).length > 0); };
    const at = (p: Piece): Point => { const m = middle(p.shape.outer); return [m[0] - o.x0, m[1] - o.y0]; };
    for (const p of bad) { const own = second?.pieces.includes(p), by = own ? beside(p) ? 'seam' : 'end' : 'figure'; narrow.push({ surface, at: at(p), tip: by === 'seam' && pointed(p), by }); }
    for (const p of second?.pieces ?? []) if (!bad.has(p) && pointed(p) && beside(p)) tips.push({ surface, at: at(p), tip: true, by: 'seam' });
  }
  return { narrow, tips };
}

/** 1.25 instead of 1.2500000001. */
const neat = (n: number) => Math.round(n * 1e4) / 1e4, plus = (n: number) => n < 0 ? ` - ${neat(-n)}` : ` + ${neat(n)}`;
/** The same formula with all of it moved by [dx, dy]. Shapes are moved by themselves. */
export function movedFormula(text: string, [dx, dy]: Point): string {
  // In dist(across, up) the place stands for itself, so what is moved there is the middle it counts from.
  const parts = text.match(/\d+\.?\d*(?:e-?\d+)?|\.\d+|[A-Za-z_]\w*|\s+|[^\s\w]/g) as string[] | null ?? [], end = (i: number, stops: string) => { let deep = 0; for (; i < parts.length; i++) { if (!deep && stops.includes(parts[i])) return i; if (parts[i] === '(') deep++; else if (parts[i] === ')') deep--; } return i; };
  const go = (from: number, to: number): string => { let out = ''; for (let i = from; i < to; i++) { const p = parts[i];
    if (p === 'x' && dx) out += `(x${plus(-dx)})`; else if (p === 'y' && dy) out += `(y${plus(-dy)})`;
    else if (/^(above|to|along|inside)$/.test(p)) { const e = end(i, ')'), close = parts.indexOf(')', i); out += parts.slice(i, Math.min(e, close) + 1).join(''); i = Math.min(e, close); }
    else if (p === 'dist') { const open = parts.indexOf('(', i), comma = end(open + 1, ','), close = end(comma + 1, ')'), one = (a: number, b: number, d: number) => { const t = go(a, b).trim(); return !d ? t : /^-?[\d.]+$/.test(t) ? `${neat(Number(t) + d)}` : `${t}${plus(d)}`; }; out += `dist(${one(open + 1, comma, dx)}, ${one(comma + 1, close, dy)})`; i = close; }
    else out += p; } return out; };
  return go(0, parts.length);
}
export function movedDrift(d: Drift, shift: Point): Drift {
  if (!shift[0] && !shift[1]) return d;
  const by = [shift[0] / d.unit, shift[1] / d.unit], move = (p: Point[]) => p.map(([x, y]): Point => [neat(x + by[0]), neat(y + by[1])]);
  return { ...d, where: movedFormula(d.where, by as Point), ...d.shapes ? { shapes: Object.fromEntries(Object.entries(d.shapes).map(([k, s]): [string, Shape] => [k, 'area' in s ? { area: move(s.area) } : { line: move(s.line) }])) } : {} };
}

/** Whether what stays is alike on both sides of a place, as something made to stand round a middle, a niche or a hood is. Then the line is not moved that way, or it would stand beside it. */
function heldBy(job: Job, d: Drift): Tidied['held'] {
  if (/\b(col|row)\b/.test(d.where)) { const why = 'the formula counts tiles by “col” and “row”'; return { across: why, up: why }; }
  const held: Tidied['held'] = { across: null, up: null }, abs = [...d.where.matchAll(/\babs\(([^()]*)\)/g)].map(m => m[1]);
  if (abs.some(t => /\bx\b/.test(t))) held.across = 'the formula is alike on both sides of a place, by abs()'; if (abs.some(t => /\by\b/.test(t))) held.up = 'the formula is alike above and below a place, by abs()';
  if (/\bdist\(/.test(d.where)) held.across ??= 'the formula stands round a place, by dist()';
  const walls = d.surfaces.map(id => job.surfaces.find(s => s.id === id)!), boxes = walls.map(s => bounds([s.outline]));
  const says = sayAt(job, d); for (const [i, s] of walls.entries()) {
    const b = boxes[i], start = boxes.slice(0, i).reduce((n, b) => n + b.x1 - b.x0, 0);
    const places: { name: string; box: Ring }[] = [{ name: `the middle of ${s.name}`, box: s.outline }, ...s.openings.map(o => ({ name: o.name, box: o.outline })), ...job.things.flatMap(t => { const back = backOf(t), [p, q] = [[0, 0], [t.size[0], t.size[2]]].map(c => onSurface(s, toRoom(back, c as Point))); return Math.abs(p[2]) < 300 && Math.abs(q[2]) < 300 && q[0] > b.x0 && p[0] < b.x1 ? [{ name: t.name, box: [[p[0], p[1]], [q[0], q[1]]] as Ring }] : []; }),
      ...Object.entries(d.shapes ?? {}).map(([k, sh]) => ({ name: `the shape “${k}”`, box: smoothLine('area' in sh ? sh.area : sh.line, 'area' in sh).map(([x, y]): Point => [x * d.unit - start + b.x0, y * d.unit + b.y0]) }))];
    for (const { name, box } of places) for (const axis of [0, 1] as const) { const way = axis ? 'up' as const : 'across' as const; if (!held[way] && box.length && alike(p => says(i, p), b, middle(box)[axis], axis)) held[way] = `what stays is alike on both sides of ${name}`; }
  }
  return held;
}
/** So many points are compared each way; so many may differ, because a middle is seldom named to the last hair; and so much of the wall must have a counterpart. */
const POINTS = 48, DIFFER = 0.015, SHARE = 0.4;
function alike(says: (p: Point) => number, b: Box, c: number, axis: 0 | 1): boolean {
  const size = [b.x1 - b.x0, b.y1 - b.y0], lo = [b.x0, b.y0], half = Math.min(c - lo[axis], lo[axis] + size[axis] - c); if (2 * half < SHARE * size[axis]) return false;
  let differ = 0, changes = 0; const at = (a: number, o: number) => Math.min(1, Math.max(0, says(axis ? [o, a] : [a, o])));
  for (let k = 0; k < POINTS; k++) { const o = lo[1 - axis] + size[1 - axis] * (k + 0.5) / POINTS; let least = 1, most = 0; for (let n = 0; n < POINTS; n++) { const off = half * (n + 0.5) / POINTS, u = at(c + off, o), v = at(c - off, o); if (Math.abs(u - v) > 0.1) differ++; least = Math.min(least, u); most = Math.max(most, u); } if (most - least > 0.5) changes++; }
  return changes > 1 && differ < DIFFER * POINTS ** 2;
}

/** The side of one tile of the figure, or of one whole cube: the line goes no further when nothing else is said (mm). */
export const usualReach = (kit: Kit): number => { const all = [...kit.values()].flatMap(k => k.front.all.map(g => bounds(g.pieces.flatMap(p => [p.whole]))).map(b => Math.min(b.x1 - b.x0, b.y1 - b.y0))).sort((a, b) => a - b); return Math.max(20, all[Math.floor(all.length / 2)] ?? 0); };

/** As `drift`, with the line moved by at most `within` mm when that leaves fewer narrow pieces, then fewer sharp tips, and then as little as can be. */
export function tidied(job: Job, d: Drift, within?: number): Tidied {
  const kit: Kit = new Map(), plain = drift(job, d), first = drift(job, d, kit), reach = within ?? usualReach(kit), grid = d.unit === 1 ? 1 : d.unit / 8, was = faults(plain), zero: Point = [0, 0];
  type Try = { made: Drifted; asked: Drift; shift: Point; narrow: Left[]; tips: Left[] }; const far = (s: Point) => Math.hypot(...s), sharp = (t: Try) => t.tips.length + t.narrow.filter(l => l.tip).length;
  const better = (a: Try, b: Try) => a.narrow.length - b.narrow.length || sharp(a) - sharp(b) || far(a.shift) - far(b.shift);
  const exactly = (shift: Point): Try | null => { const asked = movedDrift(d, shift); try { const made = drift(job, asked, kit); if (made.layers.some(l => !l.left) !== first.layers.some(l => !l.left)) return null; const f = faults(made); return { made, asked, shift, ...f }; } catch (e) { if (e instanceof ComposeError) return null; throw e; } };
  let best: Try = { made: plain, asked: d, shift: zero, ...was }, tried = 1; const seconds = first.layers.some(l => l.behind), held = seconds ? heldBy(job, d) : { across: null, up: null };
  const clean = () => !best.narrow.length && !best.tips.length, take = (t: Try | null) => { if (t && better(t, best) < 0) best = t; };
  if (seconds && !clean()) {
    // Another start of the tile behind alone comes first: then the line stays where it was asked for.
    take(exactly(zero));
    const seeds = new Map(first.layers.flatMap(l => { const kept = first.job.layers.find(x => x.id === l.id); return kept?.type === 'field' && kept.kept ? [[l.surface, kept.kept.seed] as [string, number]] : []; }));
    const steps = Array.from({ length: 2 * PLACES + 1 }, (_, i) => Math.round(reach * (i - PLACES) / PLACES / grid) * grid), places = new Map<string, Point>();
    for (const x of held.across ? [0] : steps) for (const y of held.up ? [0] : steps) if (Math.hypot(x, y) <= reach + 1e-6 && (x || y)) places.set(`${x},${y}`, [x, y]);
    const how = [...kit.values()].some(k => k.front.all.some(g => g.pieces.some(p => p.whole.length > ROUND))) ? LESS : { deeper: DEEPER, starts: STARTS, exact: EXACT, closer: CLOSER };
    // Places where the same tiles stay are one and the same: the nearest speaks for them.
    const seen = new Set([glanceAt(job, d, kit, seeds)?.stays]), looked: { shift: Point; bad: number }[] = [];
    for (const shift of [...places.values()].sort((a, b) => far(a) - far(b) || a[1] - b[1] || a[0] - b[0])) { tried++; const g = glanceAt(job, movedDrift(d, shift), kit, seeds); if (!g || seen.has(g.stays)) continue; seen.add(g.stays); looked.push({ shift, bad: g.bad }); }
    looked.sort((a, b) => a.bad - b.bad || far(a.shift) - far(b.shift)); const gone: Try[] = [{ ...best }];
    const deeper = looked.slice(0, how.deeper).map(l => ({ ...l, bad: glanceAt(job, movedDrift(d, l.shift), kit, seeds, how.starts)?.bad ?? Infinity })).sort((a, b) => a.bad - b.bad || far(a.shift) - far(b.shift));
    for (const { shift } of deeper.slice(0, how.exact)) { const t = exactly(shift); if (t) { gone.push(t); take(t); } }
    if (!clean()) for (const t of gone.sort(better).slice(0, how.closer)) { startsNear(kit, t.made); take(exactly(t.shift)); if (clean()) break; }
  }
  return { ...best.made, asked: best.asked, shift: best.shift, within: reach, tried, before: { narrow: was.narrow.length, tips: was.tips.length }, left: [...best.narrow, ...best.tips], tips: best.tips.length, held };
}
/** What `check_job` will find on these walls after a plain `drift`, in one line; nothing when it finds nothing. */
export function narrowLine(made: Drifted): string[] {
  if (!made.layers.some(l => l.behind)) return [];
  const n = faults(made).narrow.filter(l => l.by !== 'figure').length; return n ? [`${n === 1 ? '1 piece of the second tile is' : `${n} pieces of the second tile are`} too narrow to cut well. Call drift_tile once more with "again": true, "tidy": true: it looks for the place of the line and the start of the second tile that leave the fewest.`] : [];
}
/** What was done, and what was not, in the order a designer asks. */
export function tidyWords(t: Tidied, units: Units): string[] {
  const len = (n: number) => formatLength(Math.abs(n), units), grid = units === 'in' ? 12.7 : 10, about = (n: number) => formatLength(Math.max(0, Math.round(n / grid) * grid), units), many = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`, count = (narrow: number, tips: number) => `${many(narrow, 'narrow piece')}${tips ? ` and ${many(tips, 'more sharp tip')}` : ''}`;
  if (!t.layers.some(l => l.behind)) return ['Tidy: no second tile is cut along this line, so there was nothing to look for.'];
  const [x, y] = t.shift, moved = [Math.abs(x) > 0.01 && `${len(x)} to the ${x > 0 ? 'right' : 'left'}`, Math.abs(y) > 0.01 && `${len(y)} ${y > 0 ? 'up' : 'down'}`].filter(Boolean).join(' and '), narrow = t.left.length - t.tips, was = t.before, all = was.narrow + was.tips;
  const out: string[] = [], better = narrow !== was.narrow || t.tips !== was.tips, places = t.tried > 1 ? `the best of ${t.tried} places within ${len(t.within)}` : 'without moving the line';
  if (!all) return ['Tidy: no piece is narrow and none ends in a sharp tip where the line was asked for, so nothing was moved.'];
  out.push(`Tidy: ${count(was.narrow, was.tips)} where the line was asked for, ${count(narrow, t.tips)} now. ${moved ? `The line went ${moved} (${places})${t.layers.length > 1 ? ', on all its walls alike' : ''}, and the second tile starts where it then fits best.` : better ? `The line stays where it was asked for; only the start of the second tile and single tiles at the seam changed (${places}).` : `Nothing was moved: no other place is better (${places}).`}`);
  if (moved) { const { where, shapes } = t.asked; out.push(`The line is now “where”: ${JSON.stringify(where)}${shapes && Object.keys(shapes).length ? `, “shapes”: ${JSON.stringify(shapes)}` : ''}. Where colors were composed along the same line, send compose the same shapes if the difference shows.`); }
  const why = [...new Set([t.held.across && `side to side: ${t.held.across}`, t.held.up && `up or down: ${t.held.up}`].filter(x => x))]; if (why.length) out.push(`So that the figure keeps its place, the line was not tried ${why.join('; nor ')}.`);
  if (t.left.length) {
    const say = (l: Left) => `${t.layers.length > 1 ? `${l.surface} ` : ''}${about(l.at[0])} across, ${about(l.at[1])} up`, list = (l: Left[]) => `${l.slice(0, SAID).map(say).join('; ')}${l.length > SAID ? `; and ${l.length - SAID} more` : ''}`, of = (f: (l: Left) => boolean) => t.left.filter(f);
    const tips = of(l => l.tip), seam = of(l => !l.tip && l.by === 'seam'), end = of(l => l.by === 'end'), figure = of(l => l.by === 'figure');
    out.push(`None of the places tried is clean. Left:${tips.length ? ` ${many(tips.length, 'sharp tip')}, where a slope of the figure meets a joint of the second tile at a narrow angle (${list(tips)}).` : ''}${seam.length ? ` ${many(seam.length, 'narrow piece')} between the figure and a joint of the second tile (${list(seam)}).` : ''}${end.length ? ` ${many(end.length, 'narrow piece')} of the second tile at the end of the wall or at an opening (${list(end)}).` : ''}${figure.length ? ` ${many(figure.length, 'narrow piece')} of the figure itself or other tile there, which this line does not change: move_tile with “fewest” may (${list(figure)}).` : ''}`);
    if (tips.length || seam.length) out.push('What else helps: a larger “tidy_within”, the second tile upright ("turned": 90 in “into”) beside slopes, hexagons with a flat side up beside level rows, or a smaller second tile.');
  }
  return out;
}
/** Places named one by one. */
const SAID = 5;
