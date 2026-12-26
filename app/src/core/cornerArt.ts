// A stone floor for a shower in a corner: long fronds that spring from where the two walls meet and open toward the glass. The middle one lies along the valley and
// ends at the drain, the next two bend round the drain like hands, and behind them all lies still water in rings. Made by rule from the pan, as in centerArt.ts.
// Every slope is still cut by itself: the drawing is divided at the valleys, and what would be left as a splinter there or between two fronds goes to a piece beside it.
import { area, bounds, intersect, offset, poly, rect, sealed, subtract, tidy, union, type Point, type Poly, type Ring } from './geometry.ts';
import { random } from './floorArt.ts';

/** Inches in plan from the corner of the walls, `x` along one wall and `y` along the other. `drain` is its near and far corner. */
export type Corner = { size: Point; drain: [Point, Point] };
/** One slope in that plan: drain edge first, then a valley, the outside and the other valley. */
export type Slope = [Point, Point, Point, Point];
export type Cell = { stone: string; ring: Ring };
type Piece = { stone: string; shape: Poly; group: number; /** The piece it was a spur of. */ off?: Poly };
/** A frond: its middle line, how wide each half is along it (0 to 1), and its stones, one leaflet after the other. */
export type Frond = { line: Point[]; half: number; wide: (s: number) => number; stones: string[] };

const U = 25.4; // the polygon work is done in mm
const mix = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const long = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);
export const bezier = ([a, b, c, d]: Point[]): Point[] => Array.from({ length: 81 }, (_, i) => { const t = i / 80, u = 1 - t; return [0, 1].map(k => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]) as Point; });
/** Narrow at the foot, widest past the middle, and a round tip. */
export const blade = (s: number) => (0.34 + 0.66 * Math.sin(Math.PI / 2 * Math.min(1, s / 0.6)) ** 1.3) * Math.sqrt(Math.max(0, 1 - Math.max(0, (s - 0.6) / 0.4) ** 2.4));

/** The leaflets of a frond, slanted toward its tip, and its outline, made of the same points. */
export function leaflets(f: Frond, step: number): { cells: { stone: string; ring: Ring }[]; outline: Ring } {
  const at = [0]; for (let i = 1; i < f.line.length; i++) at.push(at[i - 1] + long(f.line[i - 1], f.line[i]));
  const L = at.at(-1)!, spot = (s: number): { p: Point; n: Point } => {
    const d = Math.min(1, Math.max(0, s)) * L; let i = at.findIndex(x => x >= d); if (i < 1) i = 1;
    const a = f.line[i - 1], b = f.line[i], l = long(a, b) || 1, p = mix(a, b, (d - at[i - 1]) / (at[i] - at[i - 1] || 1)), before = f.line[Math.max(0, i - 3)], after = f.line[Math.min(f.line.length - 1, i + 2)], k = long(before, after) || l;
    return { p, n: [-(after[1] - before[1]) / k, (after[0] - before[0]) / k] };
  };
  const half = (s: number) => f.half * f.wide(Math.min(1, Math.max(0, s))), side = (s: number, part: number, hand: number): Point => { const { p, n } = spot(s), h = half(s) * part * hand; return [p[0] + n[0] * h, p[1] + n[1] * h]; };
  // Where the joints leave the middle line: closer where the frond is narrow.
  const joints = [0]; while (joints.at(-1)! < 1) joints.push(joints.at(-1)! + Math.max(0.62 * step, step * Math.min(1.1, 0.45 + 0.6 * f.wide(joints.at(-1)!))) / L); joints.pop();
  const stop = joints.filter(s => s * L < L - 1.15 * step || !s); stop.push(1);
  const bands = Math.max(1, Math.ceil(f.half / 2.9)), lean = 0.85, cells: { stone: string; ring: Ring }[] = [], edges: [Ring, Ring] = [[], []];
  const along = (from: number, to: number, part: number, hand: number): Ring => { const n = Math.max(2, Math.ceil((to - from) * L / 0.4)); return Array.from({ length: n + 1 }, (_, i) => side(from + (to - from) * i / n, part, hand)); };
  ([1, -1] as const).forEach((hand, h) => {
    const slip = (s: number, part: number) => s <= 0 ? 0 : s >= 1 ? 1 : Math.min(1 - 0.35 * step / L * (1 - s) , s + lean * part * half(s) / L);
    for (let i = 0; i + 1 < stop.length; i++) for (let b = 0; b < bands; b++) {
      const inner = b / bands, outer = (b + 1) / bands, a = along(slip(stop[i], inner), slip(stop[i + 1], inner), inner, hand), z = along(slip(stop[i], outer), slip(stop[i + 1], outer), outer, hand);
      cells.push({ stone: f.stones[(i + h) % f.stones.length], ring: [...a, ...z.slice().reverse()] });
      if (b === bands - 1) edges[h].push(...z);
    }
  });
  return { cells, outline: [...edges[0], ...edges[1].reverse()] };
}

const inside = (p: Point, [a, b]: [Point, Point]) => Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / long(a, b) < 0.02;
const boxOf = (p: Poly) => bounds([p.outer]);
const near = (a: Poly, b: Poly, d: number) => { const x = boxOf(a), y = boxOf(b); return x.x0 < y.x1 + d && y.x0 < x.x1 + d && x.y0 < y.y1 + d && y.y0 < x.y1 + d; };
/** How long the joint between two pieces is (mm), about. */
const touch = (a: Poly, b: Poly): number => near(a, b, 1) ? area(intersect(kept(grown, a, p => offset([p], 0.5)), [b])) / 0.5 : 0;
const grown = new WeakMap<Poly, Poly[]>(), faults = new WeakMap<Poly, number>();
const kept = <T>(of: WeakMap<Poly, T>, p: Poly, make: (p: Poly) => T): T => { let x = of.get(p); if (x === undefined) of.set(p, x = make(p)); return x; };
const LEAST = 1.7 * U * U, NARROW = 0.42 * U; // our own: smaller or narrower than this is no piece for a floor
/** 0 for a sound piece, more for a worse one. */
function fault(p: Poly): number {
  const a = area([p]), core = offset([p], -NARROW / 2), back = core.length === 1 ? area(offset(core, NARROW / 2)) : 0;
  if (a < LEAST) return 2 - a / LEAST;
  if (core.length !== 1) return 1;
  return p.holes.length || a - back > 0.34 * U * U ? 0.5 : 0;
}
const joined = (a: Poly, b: Poly): Poly | null => { const u = union([a, b]).filter(p => area([p]) > 1), one = u.length === 1 ? u[0] : offset(offset([a, b], 0.03), -0.03); const p = Array.isArray(one) ? one.length === 1 ? one[0] : null : one; if (!p) return null; const s = sealed(p, 0.2); return { outer: s.outer, holes: s.holes.filter(h => area([poly(h)]) > 1) }; };

/** A piece without its spurs and necks, and those as pieces of their own, to be given to what lies beside them. */
function parted(p: Piece): Piece[] {
  const a = area([p.shape]); if (a < LEAST || kept(faults, p.shape, fault) === 0) return [p];
  const cores = offset(offset([p.shape], -NARROW / 2), NARROW / 2 + 0.01).flatMap(c => intersect([c], [p.shape])).filter(c => area([c]) > LEAST / 2); if (!cores.length) return [p];
  return [...cores.map(shape => ({ ...p, shape })), ...subtract([p.shape], cores).filter(c => area([c]) > 1).map(shape => ({ ...p, shape, off: cores.reduce((x, y) => touch(shape, y) > touch(shape, x) ? y : x) }))];
}
const across = (...p: Poly[]) => { const b = bounds(p.map(x => x.outer)); return Math.max(b.x1 - b.x0, b.y1 - b.y0) / U; };
const MOST = 4.95, CRUMB = 0.9 * U * U;
/** Every slope's pieces: whole, sound, and matched where two slopes meet. */
function mend(slopes: Piece[][], valleys: [Point, Point][][]): void {
  // On a valley a joint of one slope goes on in the next, so what is joined on one side is joined on the other.
  const onValley = (p: Poly, v: [Point, Point]) => { const all = p.outer.map((q): Point => [q[0] / U, q[1] / U]).filter(q => inside(q, v)).map(q => long(v[0], q)); return all.length > 1 ? [Math.min(...all), Math.max(...all)] as const : null; };
  const join = (f: number, i: number, k: number): boolean => { const one = joined(slopes[f][i].shape, slopes[f][k].shape); if (!one || one.holes.length) return false; const big = area([slopes[f][i].shape]) > area([slopes[f][k].shape]) ? slopes[f][i] : slopes[f][k]; slopes[f] = slopes[f].filter((_, n) => n !== i && n !== k); slopes[f].push({ ...big, shape: one }); return true; };
  slopes.forEach((all, f) => { slopes[f] = all.flatMap(parted); });
  const given = new Set<Poly>();
  for (let turn = 0; turn < 1500; turn++) {
    let worst: { f: number; i: number; bad: number } | null = null;
    slopes.forEach((all, f) => all.forEach((p, i) => { if (given.has(p.shape)) return; const bad = kept(faults, p.shape, fault); if (bad > (worst?.bad ?? 0)) worst = { f, i, bad }; }));
    if (!worst) return;
    const { f, i } = worst as { f: number; i: number }, me = slopes[f][i], size = area([me.shape]);
    // A frond keeps its edge: only a bit that is no piece by itself goes over to the water, or from the water to a frond.
    const lost = size < 0.75 * U * U || !offset([me.shape], -NARROW / 2).length;
    const tries = slopes[f].map((p, k) => { if (k === i || p.group !== me.group && !lost) return null; const t = touch(me.shape, p.shape); if (t < 0.1 * U) return null; const most = across(me.shape, p.shape); if (most > 6 && area([me.shape]) > CRUMB && most > across(p.shape) + 0.2) return null; const both = valleys[f].some(v => onValley(me.shape, v) && onValley(p.shape, v)); return { k, p, both, score: t / U + (p.group === me.group ? p.stone === me.stone ? 4 : 3 : p.group < 0 || me.group < 0 ? -30 : -10) - Math.max(0, most - MOST) * 4 - (both ? 1 : 0) - (p.shape === me.off ? 6 : 0) }; }).filter(x => x !== null).sort((a, b) => b.score - a.score);
    let done = false;
    for (const { p, both } of tries) {
      const one = joined(me.shape, p.shape); if (!one || one.holes.length || kept(faults, one, fault) > Math.max(size < LEAST ? 0.5 : 0, kept(faults, me.shape, fault), kept(faults, p.shape, fault))) continue;
      // The same joint on the far side of the valley.
      const cross = both ? valleys[f].flatMap(v => { const a = onValley(me.shape, v), b = onValley(p.shape, v); return a && b ? [{ v, at: a[1] < b[1] ? a[1] : b[1] }] : []; }) : [], far: [number, Poly, Poly][] = [];
      for (const { v, at } of cross) valleys.forEach((list, g) => { if (g === f || !list.some(w => long(w[0], v[0]) < 0.01 && long(w[1], v[1]) < 0.01)) return; const ends = slopes[g].map(q => ({ q, r: onValley(q.shape, v) })), low = ends.find(e => e.r && Math.abs(e.r[1] - at) < 0.03), high = ends.find(e => e.r && Math.abs(e.r[0] - at) < 0.03); if (low && high && low !== high) far.push([g, low.q.shape, high.q.shape]); });
      if (far.some(([, a, b]) => { const j = joined(a, b); return !j || j.holes.length || across(j) > 6 && Math.min(area([a]), area([b])) > CRUMB; })) continue;
      join(f, slopes[f].indexOf(me), slopes[f].indexOf(p));
      for (const [g, a, b] of far) join(g, slopes[g].findIndex(q => q.shape === a), slopes[g].findIndex(q => q.shape === b));
      done = true; break;
    }
    if (!done) given.add(me.shape);
  }
}

/** What rounding took off a valley goes back onto it, and joints that come from both sides to nearly one place meet there. */
function settle(slopes: Piece[][], valleys: [Point, Point][][]): void {
  const done: [Point, Point][] = [];
  for (const v of valleys.flat()) {
    if (done.some(w => long(v[0], w[0]) < 0.01 && long(v[1], w[1]) < 0.01)) continue; done.push(v);
    const L = long(v[0], v[1]), e: Point = [(v[1][0] - v[0][0]) / L, (v[1][1] - v[0][1]) / L], at = (q: Point) => { const x = q[0] / U - v[0][0], y = q[1] / U - v[0][1], t = x * e[0] + y * e[1]; return Math.abs(x * e[1] - y * e[0]) < 0.06 && t > -0.05 && t < L + 0.05 ? t : null; };
    const all = [0, L, ...slopes.flat().flatMap(p => p.shape.outer.flatMap(q => at(q) ?? []))].sort((a, b) => a - b), places: number[][] = []; for (const t of all) { const last = places.at(-1); if (last && t - last[0] < 0.12) last.push(t); else places.push([t]); }
    const home = (t: number) => { const c = places.find(c => t >= c[0] && t <= c.at(-1)!)!; return c.includes(0) ? 0 : c.includes(L) ? L : (c[0] + c.at(-1)!) / 2; };
    slopes.forEach((pieces, f) => { slopes[f] = pieces.map(p => { let moved = false; const outer = p.shape.outer.map((q): Point => { const t = at(q); if (t === null) return q; const h = home(t); moved = true; return [(v[0][0] + e[0] * h) * U, (v[0][1] + e[1] * h) * U]; }); return moved ? { ...p, shape: { outer: outer.filter((q, i) => long(q, outer.at(i - 1)!) > 1e-6), holes: [] } } : p; }); });
  }
}
/** A joint that ends at a valley goes on in the next slope. Where it does not, the two pieces that meet there become one, or the piece across from it is divided at that place. */
function carryOn(slopes: Piece[][], valleys: [Point, Point][][]): void {
  const ends = (all: Piece[], v: [Point, Point]) => all.flatMap((p, k) => { const on = p.shape.outer.map((q): Point => [q[0] / U, q[1] / U]).filter(q => inside(q, v)).map(q => long(v[0], q)); return on.length > 1 ? [{ k, from: Math.min(...on), to: Math.max(...on) }] : []; });
  const same = (a: [Point, Point], b: [Point, Point]) => long(a[0], b[0]) < 0.01 && long(a[1], b[1]) < 0.01;
  // What is changed at one valley can end at the next, so they are gone through again.
  for (let again = 0; again < 4; again++) for (let f = 0; f < slopes.length; f++) for (const v of valleys[f]) {
    const g = valleys.findIndex((list, i) => i !== f && list.some(w => same(v, w))); if (g < 0) continue;
    const L = long(v[0], v[1]);
    for (let turn = 0; turn < 12; turn++) {
      const mine = ends(slopes[f], v), theirs = ends(slopes[g], v), at = mine.map(e => e.to).find(t => t < L - 0.05 && !theirs.some(e => Math.abs(e.to - t) < 0.02 || Math.abs(e.from - t) < 0.02)); if (at === undefined) break;
      const low = mine.find(e => Math.abs(e.to - at) < 0.02), high = mine.find(e => Math.abs(e.from - at) < 0.02), over = theirs.find(e => e.from < at && e.to > at);
      const one = low && high && low.k !== high.k ? joined(slopes[f][low.k].shape, slopes[f][high.k].shape) : null, alike = low && high && (slopes[f][low.k].group < 0) === (slopes[f][high.k].group < 0);
      if (!again && one && alike && !one.holes.length && !fault(one) && across(one) < MOST) { const big = area([slopes[f][low!.k].shape]) > area([slopes[f][high!.k].shape]) ? low!.k : high!.k, kept = { ...slopes[f][big], shape: one }; slopes[f] = [...slopes[f].filter((_, k) => k !== low!.k && k !== high!.k), kept]; continue; }
      const p = mix(v[0], v[1], at / L), c: Point = [p[0] * U, p[1] * U], F = 20 * U; let best: { parts: Poly[]; bad: number } | null = null;
      if (over) for (let deg = 0; deg < 180; deg += 7.5) { const a = deg * Math.PI / 180, d: Point = [Math.cos(a) * F, Math.sin(a) * F], n: Point = [-d[1], d[0]], half = [poly([[c[0] - d[0], c[1] - d[1]], [c[0] + d[0], c[1] + d[1]], [c[0] + d[0] + n[0], c[1] + d[1] + n[1]], [c[0] - d[0] + n[0], c[1] - d[1] + n[1]]])], q = slopes[g][over.k].shape, parts = [...intersect([q], half), ...subtract([q], half)]; if (parts.length !== 2) continue; const bad = fault(parts[0]) + fault(parts[1]) + parts.filter(x => { const core = offset([x], -0.17 * U); return core.length !== 1 || area([x]) - area(offset(core, 0.17 * U)) > 0.12 * U * U; }).length * 9; if (bad < (best?.bad ?? 9)) best = { parts, bad }; }
      if (over && best && (best.bad < (again ? 2 : 1.45) || !one || one.holes.length)) { const old = slopes[g][over.k]; slopes[g] = [...slopes[g].filter((_, k) => k !== over.k), ...best.parts.map(shape => ({ ...old, shape }))]; continue; }
      if (one && !one.holes.length && low && high) { const big = area([slopes[f][low.k].shape]) > area([slopes[f][high.k].shape]) ? low.k : high.k, kept = { ...slopes[f][big], shape: one }; slopes[f] = [...slopes[f].filter((_, k) => k !== low.k && k !== high.k), kept]; continue; }
      break;
    }
  }
}
/** Where the points of several pieces meet, blunting them all leaves a hole that could only be filled with a crumb: the piece that can best take it gets it. */
function shareTips(pieces: Piece[], slope: Poly): void {
  const R = 0.156 * U, done = new WeakMap<Poly, Poly[]>(), open = (p: Poly) => kept(done, p, q => { const all = offset(offset([q], -R), R), most = Math.max(...all.map(x => area([x]))); return all.filter(x => area([x]) === most || area([x]) > U * U); }); // a bit behind a neck is a crumb too
  for (let turn = 0, changed = true; turn < 4 && changed; turn++) {
    changed = false; const all = boxOf(slope), T = 8 * U;
    // Looked at a part at a time: taken from the whole slope, each piece costs as much as all of them.
    for (let x = all.x0; x < all.x1; x += T) for (let y = all.y0; y < all.y1; y += T) {
    const part = poly(rect(x - U, y - U, T + 2 * U, T + 2 * U)); let bare = intersect([part], [slope]); for (const p of pieces) if (bare.length && near(p.shape, part, 0)) bare = subtract(bare, open(p.shape));
    const holes = bare.flatMap(b => offset(offset([b], -0.07 * U), 0.07 * U)).filter(b => area([b]) > 0.05 * U * U); 
    for (const hole of holes) {
      const wide = offset([hole], 0.02 * U), offers = pieces.map((p, k) => { if (!near(p.shape, hole, 1) || !area(intersect(wide, [p.shape]))) return null; const one = joined(p.shape, hole); return one && !one.holes.length ? { k, one, lost: area(subtract([hole], open(one))) + area(subtract([p.shape], open(one))) * 0.5 } : null; }).filter(x => x !== null).sort((a, b) => a.lost - b.lost);
      for (const best of offers.slice(0, 5)) {
        // The very end of a point beyond the hole goes with it.
        const cut = pieces.map((p, k) => k === best.k || !near(p.shape, hole, 1) ? null : subtract([p.shape], [best.one]).filter(x => area([x]) > 1).sort((a, b) => area([b]) - area([a]))), ends = cut.flatMap(c => c?.slice(1) ?? []);
        if (cut.some(c => c && !c.length) || area(ends) > 0.4 * U * U) continue;
        let one: Poly | null = best.one; for (const e of ends) one = one && joined(one, e); if (!one || one.holes.length) continue;
        cut.forEach((c, k) => { if (c && area([pieces[k].shape]) - area([c[0]]) > 1) pieces[k] = { ...pieces[k], shape: c[0] }; }); pieces[best.k] = { ...pieces[best.k], shape: one }; changed = true; break;
      }
    }
    }
  }
}

export const FROND_STONES = { S: 'snow', I: 'ivory', A: 'arabesco', T: 'taupe', U: 'umber', G: 'greige', B: 'bluestone', M: 'mist', D: 'slate' } as const;
/** The drawing for a pan: for every slope its pieces, in the plan of the corner (inches). */
export function corner({ size: [W, D], drain }: Corner, slopes: Slope[]): Cell[][] {
  const S = Math.sqrt(W * D), mid = mix(drain[0], drain[1], 0.5), bend = (n: number, all: number) => 4 * Math.max(-0.2, Math.min(0.2, n / all - 0.5)), kx = bend(mid[0], W), ky = bend(mid[1], D);
  // Drawn on a square whose middle is the drain, for the half below the valley; the other half is its reflection.
  const place = (a: number, b: number): Point => [W * (a + kx * a * (1 - a)), D * (b + ky * b * (1 - b))], hand = (flip: boolean, pts: [number, number][]) => bezier(pts.map(([a, b]) => flip ? place(b, a) : place(a, b)));
  const step = Math.min(2.5, Math.max(1.9, S / 19)), pale = ['S', 'I', 'A'], warm = ['T', 'G'];
  // One leaflet reaches from the middle to the edge; in a large pan it is two, so that none is longer than about 5 in.
  const wide = (k: number) => S * k > 2.75 && S * k < 3.3 ? 2.75 : S * k;
  const lead: Frond = { line: Array.from({ length: 41 }, (_, i) => mix([0, 0], mix(drain[0], drain[1], 0.35), i / 40)), half: wide(0.066), wide: s => blade(s * 0.93), stones: pale };
  const pair = (pts: [number, number][], half: number, stones: string[]): Frond[] => [false, true].map(flip => ({ line: hand(flip, pts), half: wide(half), wide: blade, stones }));
  const fronds: Frond[] = [lead,
    ...pair([[0, 0], [0.36, 0.16], [0.86, 0.3], [0.8, 0.72]], 0.068, pale),
    // Along the walls, far enough from them that the water between can be cut too.
    ...[false, true].map((flip): Frond => { const half = wide(0.064), g = ((half + 1.2) / (flip ? W : D) - 0.035) / 0.56; return { line: hand(flip, [[0, 0.6 * g], [0.4, g], [0.86, 0.02], [0.945, 0.46]]), half, wide: blade, stones: warm }; }),
  ];
  const chance = random(8), objects: { cells: { stone: string; ring: Ring }[]; outline: Ring }[] = [];
  // The foot: a quarter round of one dark stone, divided at the valley.
  const r = Math.min(4.7, Math.max(4.2, 0.11 * S)), foot: Ring = [[-1, -1], [r, -1], ...Array.from({ length: 25 }, (_, i): Point => [r * Math.cos(i / 24 * Math.PI / 2), r * Math.sin(i / 24 * Math.PI / 2)]), [-1, r]];
  objects.push({ cells: [{ stone: 'U', ring: foot }], outline: foot }, ...fronds.map(f => leaflets(f, step)));
  const mm = (ring: Ring): Poly => poly(ring.map(([x, y]) => [x * U, y * U])), clean = (p: Poly[]) => p.filter(x => area([x]) > 0.5);
  const out: Piece[][] = slopes.map((slope, face) => {
    // Each takes what is still free, front ones first, so that nothing is left bare and no stone lies on another.
    let free = [mm(slope)]; const pieces: Piece[] = [], all = bounds([slope.map(([x, y]): Point => [x * U, y * U])]);
    const take = (ring: Ring, stone: string, group: number) => { const c = mm(ring), b = boxOf(c); if (b.x0 > all.x1 || b.x1 < all.x0 || b.y0 > all.y1 || b.y1 < all.y0) return; for (const shape of clean(intersect([c], free))) pieces.push({ stone, shape, group }); free = subtract(free, [c]); };
    objects.forEach((o, group) => { for (const c of o.cells) take(c.ring, c.stone, group); take(o.outline, o.cells[0].stone, group); });
    // Water in rings round the drain, deeper toward it.
    const [d0, d1, w1, w0] = slope, deepth = (long(d0, w0) + long(d1, w1)) / 2, rows = Math.max(5, Math.round(deepth / 2.7)), at = (u: number, t: number) => mix(mix(d0, d1, u), mix(w0, w1, u), t);
    for (let k = 0; k < rows; k++) {
      const wave = (n: number, u: number) => n <= 0 ? 0 : n >= rows ? 1 : n / rows + 0.22 / rows * Math.sin(Math.PI * u) * Math.sin(u * 8 + face * 2 + n), wide = long(at(0, (k + 0.5) / rows), at(1, (k + 0.5) / rows)), n = Math.max(1, Math.round(wide / 4)), cuts = [0, ...Array.from({ length: k % 2 ? n : n - 1 }, (_, i) => (i + (k % 2 ? 0.5 : 1)) / n + (chance() - 0.5) * 0.2 / n), 1];
      for (let i = 0; i + 1 < cuts.length; i++) { const us = Array.from({ length: 9 }, (_, j) => cuts[i] + (cuts[i + 1] - cuts[i]) * j / 8), ring = [...us.map(u => at(u, wave(k, u))), ...us.reverse().map(u => at(u, wave(k + 1, u)))], tone = (k + 0.5) / rows;
        take(ring, tone < 0.35 ? 'D' : tone < 0.75 ? 'B' : 'M', -1); }
    }
    for (const shape of clean(free)) pieces.push({ stone: 'M', shape, group: -1 });
    return pieces;
  });
  const sides = slopes.map((s): [Point, Point][] => [[s[1], s[2]], [s[0], s[3]]]);
  mend(out, sides);
  out.forEach((pieces, i) => shareTips(pieces, mm(slopes[i])));
  settle(out, sides); carryOn(out, sides); settle(out, sides);
  // Pieces of one stone that touch have letters of their own, or they would be cut as one.
  // A point left over in the middle of a side along a valley, from pieces that were joined, is no corner.
  const straight = (ring: Ring, vs: [Point, Point][]): Ring => ring.filter((q, i) => !vs.some(v => [ring.at(i - 1)!, q, ring[(i + 1) % ring.length]].every(z => inside(z, v))));
  // Steps of a few hundredths of a millimetre, from the polygon work, would grow into spikes when the joint is opened.
  const smooth = (p: Poly): Ring => { const [t] = tidy([p], 0.03); return Math.abs(area([t]) - area([p])) < 0.005 * U * U ? t.outer : p.outer; };
  return out.map((pieces, f) => { const codes: string[] = []; return pieces.map((p, i) => { const taken = new Set(pieces.slice(0, i).flatMap((q, k) => q.stone === p.stone && touch(p.shape, q.shape) > 0.1 ? [codes[k]] : [])); let n = 1; while (taken.has(p.stone + n)) n++; codes.push(p.stone + n); return { stone: p.stone + n, ring: straight(smooth(p.shape).map(([x, y]): Point => [x / U, y / U]), sides[f]) }; }); });
}
