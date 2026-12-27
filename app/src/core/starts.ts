// The best start for tile without straight rows: herringbone, hexagon, chevron, tile laid on the diagonal. Its cuts have many sizes, so no single number says how good a start is, as it does
// for straight rows (largest.ts). Every start in one repeat of the pattern is tried here, by the pieces it leaves along the edges, and the best few are then cut for real and compared.
import { centredStarts, flagCut, leastCut, narrowPieces } from './checks.ts';
import { besides, middle, stepsOf } from './compose.ts';
import { bounds, ringArea, rotate, type Point, type Poly, type Ring } from './geometry.ts';
import type { FieldLayer, Job } from './job.ts';
import { largestCuts } from './largest.ts';
import { cutToArea, layAnew, layerAreas, layoutSurface, type Piece } from './layout.ts';
import { closedUp } from './movement.ts';
import { othersOf } from './mix.ts';
import { patternTiles } from './patterns.ts';
import { edgeCuts, repeatOf, roomBox, startFor } from './place.ts';
import { levelled, repeatsOf, round, span } from './repeats.ts';
import { laidSheets } from './sheets.ts';
import { formatLength, tidy } from './units.ts';

/** Edges that count (mm), as in largest.ts. */
const SHORT = 60, SIDE = 150;
/** All our own choice: a piece at least this large (as below) is good; less than `SMALL` is one a setter would rather not have; below `POOR` the cost climbs steeply, up to `SLIVER` more, so that two fair cuts at both ends win over a good one and a sliver; mm that are too little to cut off cleanly; what such a shaving and a narrow piece cost, where the size of a piece of next to nothing costs 1; and how much better a start has to be before the tile is moved, and before it is taken instead of one from the middle. */
const GOOD = 0.5, SMALL = 0.25, POOR = 0.35, SLIVER = 6, BLADE = 3, SHAVED = 0.15, NARROW = 0.8, WORTH = 0.97, BALANCED = 0.8, FEWER = 0.7;
/** The finest step (mm), about 1/32 in, how many starts are looked at on one surface, how many of them more closely, and how many with whole tile at an edge. */
const FINE = 0.8, FEW = 150, MANY = 900, WORK = 90000, ROUGH = 12, ENDS = 16;

const around = (r: Ring): number => { let t = 0; for (let i = 0, n = r.length; i < n; i++) { const p = r[i], q = r[i + 1 < n ? i + 1 : 0], x = q[0] - p[0], y = q[1] - p[1]; t += Math.hypot(x, y); } return t; };
/** How large a piece is for its use: its area by its outline, which is small for a sliver and for a tip alike, however long they are. As a share of the whole tile. */
const stout = (r: Ring): number => ringArea(r) / around(r);
const costOf = (share: number): number => share >= GOOD ? 0 : ((GOOD - share) / GOOD) ** 2 + (share < POOR ? SLIVER * ((POOR - share) / POOR) ** 2 + (share < SMALL ? 0.1 /* of two that are alike, the one with fewer of them */ : 0) : 0);
/** What is left of an outline inside a straight edge. */
function clip(r: Ring, [ax, ay]: Point, [nx, ny]: Point): Ring {
  const out: Ring = [];
  for (let i = 0; i < r.length; i++) {
    const p = r[i], q = r[i + 1 < r.length ? i + 1 : 0], a = (p[0] - ax) * nx + (p[1] - ay) * ny, b = (q[0] - ax) * nx + (q[1] - ay) * ny;
    if (a >= 0) out.push(p);
    if (a >= 0 !== b >= 0) { const t = a / (a - b); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
  }
  return out;
}

type Bit = { ring: Ring; low: number; high: number; from: number; to: number; whole: number };
type Edge = { a: Point; u: Point; n: Point; long: number; bits: Bit[]; /** The most a tile reaches into the area from its lowest point. */ deep: number; /** The edges before and after, or null where the corner turns into the area and the piece goes round it. */ beside: ({ a: Point; n: Point } | null)[] };
/** The edges of the area with the tile near them, as it lies now, ready to be moved by up to `most`. */
function edgesOf(job: Job, l: FieldLayer, room: Poly[], most: Point): Edge[] {
  const find = (id: string) => job.materials.find(m => m.id === id)!, m = find(l.material), others = othersOf(l.pattern).map(id => find(id).size), b = bounds(room.map(p => p.outer)), main = m.size[0] * m.size[1];
  const wide: Ring = [[b.x0 - most[0], b.y0 - most[1]], [b.x1 + most[0], b.y0 - most[1]], [b.x1 + most[0], b.y1 + most[1]], [b.x0 - most[0], b.y1 + most[1]]], local = bounds([wide.map(p => { const [x, y] = rotate(p, -l.rotationDeg, l.origin); return [x - l.origin[0], y - l.origin[1]] as Point; })]);
  const tiles = patternTiles(l.pattern, m.size, l.joint, local, others, undefined, m.point).tiles.map(t => { const ring = t.ring.map(([x, y]) => rotate([x + l.origin[0], y + l.origin[1]], l.rotationDeg, l.origin)), box = bounds([ring]); return { ring, whole: stout(ring), box, area: ringArea(ring) }; }).filter(t => t.area > main / 10); // dots are cut wherever the wall falls
  return room.flatMap(({ outer, holes }) => [outer, ...holes].flatMap(ring => {
    const lines = ring.map((a, i) => { const q = ring[(i + 1) % ring.length], long = Math.hypot(q[0] - a[0], q[1] - a[1]), u: Point = [(q[0] - a[0]) / long, (q[1] - a[1]) / long]; return { a, u, n: [-u[1], u[0]] as Point, long }; });
    return lines.flatMap((e, i): Edge[] => {
      if (e.long < (ring === outer ? SHORT : SIDE)) return [];
      const before = lines[(i + lines.length - 1) % lines.length], after = lines[(i + 1) % lines.length], convex = (p: typeof e, q: typeof e) => p.u[0] * q.u[1] - p.u[1] * q.u[0] > 0, reach = Math.abs(e.n[0]) * most[0] + Math.abs(e.n[1]) * most[1] + 1, bits: Bit[] = [];
      for (const t of tiles) {
        const mx = (t.box.x0 + t.box.x1) / 2 - e.a[0], my = (t.box.y0 + t.box.y1) / 2 - e.a[1], half = Math.hypot(t.box.x1 - t.box.x0, t.box.y1 - t.box.y0) / 2;
        if (Math.abs(mx * e.n[0] + my * e.n[1]) > reach + half) continue;
        let low = Infinity, high = -Infinity, from = Infinity, to = -Infinity;
        for (const p of t.ring) { const x = p[0] - e.a[0], y = p[1] - e.a[1], d = x * e.n[0] + y * e.n[1], s = x * e.u[0] + y * e.u[1]; low = Math.min(low, d); high = Math.max(high, d); from = Math.min(from, s); to = Math.max(to, s); }
        bits.push({ ring: t.ring, low, high, from, to, whole: t.whole });
      }
      bits.sort((p, q) => p.low - q.low);
      return [{ ...e, bits, deep: Math.max(0, ...bits.map(t => t.high - t.low)), beside: [convex(before, e) ? before : null, convex(e, after) ? after : null] }];
    });
  }));
}
/** What the pieces along the edges cost once the tile is moved by (x, y). `least` is the narrowest cut the job accepts (mm). */
function costAt(edges: Edge[], x: number, y: number, least: number): number {
  let cost = 0;
  for (const e of edges) {
    const up = x * e.n[0] + y * e.n[1], on = x * e.u[0] + y * e.u[1];
    let lo = 0, hi = e.bits.length;
    while (lo < hi) { const mid = lo + hi >> 1; if (e.bits[mid].low < -up - e.deep) lo = mid + 1; else hi = mid; }
    for (let i = lo; i < e.bits.length && e.bits[i].low + up < -0.05; i++) {
      const t = e.bits[i], from = t.from + on, to = t.to + on;
      if (t.high + up <= 0.05 || to <= 1 || from >= e.long - 1) continue;
      if (from < 0 && !e.beside[0] || to > e.long && !e.beside[1]) continue;
      // The edges move the other way instead of the tile.
      let left = clip(t.ring, [e.a[0] - x, e.a[1] - y], e.n);
      if (from < 0) left = clip(left, [e.beside[0]!.a[0] - x, e.beside[0]!.a[1] - y], e.beside[0]!.n);
      if (to > e.long) left = clip(left, [e.beside[1]!.a[0] - x, e.beside[1]!.a[1] - y], e.beside[1]!.n);
      if (left.length < 3 || ringArea(left) < 1) continue;
      const share = stout(left) / t.whole;
      cost += costOf(share) + (-t.low - up < BLADE ? SHAVED : 0) + (t.high + up < least - 0.05 ? NARROW : 0);
    }
  }
  return cost;
}

/** The moves that bring a side or a point of many tiles exactly to an edge, those of the most tiles first. */
function wholeAt(edges: Edge[], axis: 0 | 1, most: number): number[] {
  const met = new Map<number, { by: number; tiles: number }>();
  for (const e of edges) if (Math.abs(e.n[axis]) > 0.98) for (const t of e.bits) for (const d of [t.low, t.high]) {
    const by = -d / e.n[axis], at = Math.round(by * 5), had = met.get(at);
    if (by < 0 || by > most) continue;
    if (had) had.tiles++; else met.set(at, { by, tiles: 1 });
  }
  return [...met.values()].sort((p, q) => q.tiles - p.tiles).slice(0, ENDS).map(x => x.by);
}

/** What a layer leaves when it is really cut. `small` pieces are smaller than a quarter of their tile, or narrower than the job allows. */
type Left = { cost: number; small: number; cuts: number };
function leftBy(job: Job, l: FieldLayer, room: Poly[]): Left {
  const m = job.materials.find(x => x.id === l.material)!, { pieces } = cutToArea(l, m, room, false, job), main = m.size[0] * m.size[1], narrow = new Set<Piece>(narrowPieces(job, { layers: [{ layer: l, pieces, depth: 0, note: null, room, grouted: room }], net: 0, tiled: 0 }, leastCut)), sheets = laidSheets(l, m, pieces)?.length ?? 0;
  let cost = sheets, small = 0, cuts = 0;
  for (const p of pieces) {
    if (!p.cut) continue;
    const share = stout(p.shape.outer) / stout(p.whole); cuts++;
    if (ringArea(p.whole) < main / 10) continue;
    cost += costOf(share) + (narrow.has(p) ? NARROW : 0); if (share < SMALL || narrow.has(p)) small++;
  }
  return { cost, small, cuts };
}

export type Started = { job: Job; /** The layers that moved. */ moved: string[]; /** Pieces smaller than a quarter of a tile or narrower than the job allows, before and after, and all cuts after. */ was: number; now: number; cuts: number };
const roomOf = (job: Job, l: FieldLayer): Poly[] => layerAreas(job, l.surface).get(l)?.room ?? [];
/** What moves along with a layer: nothing, the walls round the corner with the same tile up or down, or those sideways too. */
export type Along = 'alone' | 'level' | 'all';
/** Moves the tile of a layer without straight rows to the start that leaves the fewest small pieces. Null when it lies in straight rows, or never repeats. */
export function patternStart(job: Job, id: string, along: Along = 'level'): Started | null {
  const l = job.layers.find((x): x is FieldLayer => x.id === id && x.type === 'field');
  if (!l || repeatOf(job, l)) return null;
  const repeats = repeatsOf(job, l), all = along === 'all', group = along === 'alone' ? [l] : round(job, l), rooms = group.map(g => roomOf(job, g));
  if (!repeats || !rooms[0].length) return null;
  const size = span(repeats), level = levelled(job, l, group);
  // The starts that a setter would snap from the middle, as moves of this layer, brought back into one repeat.
  const [a, b] = repeats, det = a[0] * b[1] - a[1] * b[0], home = ([x, y]: Point): Point => { const i = Math.round((x * b[1] - y * b[0]) / det), j = Math.round((a[0] * y - a[1] * x) / det); return [x - i * a[0] - j * b[0], y - i * a[1] - j * b[1]]; };
  const middles = group.length > 1 ? [] : centredStarts(job, l).map(s => home([s.origin[0] - l.origin[0], s.origin[1] - l.origin[1]]));
  const margin: Point = [Math.max(size[0], ...middles.map(p => Math.abs(p[0]))) + 1, Math.max(size[1], ...middles.map(p => Math.abs(p[1]))) + 1];
  const edges = level.map((g, i) => rooms[i].length ? edgesOf(job, g, rooms[i], margin) : []);
  const m = job.materials.find(x => x.id === l.material)!, lengths = edges.map(own => own.reduce((t, e) => t + e.long, 0)), least = leastCut(job, m), busy = Math.max(1, ...lengths) / Math.sqrt(m.size[0] * m.size[1]);
  const count = Math.min(MANY, Math.max(FEW, WORK / busy)), step = Math.max(Math.min(...m.size) / 20, Math.sqrt(size[0] * size[1] / count), FINE), [nx, ny] = size.map(s => Math.max(1, Math.ceil(s / step))), dx = size[0] / nx, dy = size[1] / ny;
  type Try = { y: number; xs: number[]; cost: number };
  const total = (t: Omit<Try, 'cost'>): number => edges.reduce((sum, e, i) => sum + costAt(e, t.xs[i], t.y, least), 0), tries: Try[] = [];
  // Whole tile at a wall is a single place between the steps, so those are looked at too.
  const steps = (n: number, d: number) => Array.from({ length: n }, (_, k) => k * d), acrossAt = edges.map(e => [...steps(nx, dx), ...wholeAt(e, 0, size[0])]);
  for (const y of [...steps(ny, dy), ...wholeAt(edges.flat(), 1, size[1])]) {
    const xs: number[] = []; let cost = 0;
    edges.forEach((e, i) => { let best = 0, low = costAt(e, 0, y, least); if (!i || all) for (const x of acrossAt[i]) { const c = costAt(e, x, y, least); if (c < low) { low = c; best = x; } } xs.push(best); cost += low; });
    tries.push({ y, xs, cost });
  }
  // The best of the rough ones, each from another place, as several beside each other lead to the same one.
  const rough: Try[] = [];
  for (const t of tries.sort((p, q) => p.cost - q.cost)) { if (rough.length === ROUGH) break; if (!rough.some(r => Math.abs(r.y - t.y) < 2.5 * dy && Math.abs(r.xs[0] - t.xs[0]) < 2.5 * dx)) rough.push(t); }
  const best = rough.map(t => {
    let now = t;
    for (let by = Math.max(dx, dy) / 2; by >= FINE / 2; by /= 2) for (let again = 0; again < 3; again++) {
      const was = now;
      for (const s of [by, -by]) {
        const up = { y: now.y + s, xs: now.xs }, c = total(up); if (c < now.cost - 1e-9) now = { ...up, cost: c };
        for (let i = 0; i < now.xs.length; i++) if (!i || all) { const over = { y: now.y, xs: now.xs.map((x, k) => k === i ? x + s : x) }, d = total(over); if (d < now.cost - 1e-9) now = { ...over, cost: d }; }
      }
      if (now === was) break;
    }
    return now;
  }).sort((p, q) => p.cost - q.cost).slice(0, 8);
  const measure = (list: FieldLayer[]): Left => list.map((g, i) => leftBy(job, g, rooms[i])).reduce((s, x) => ({ cost: s.cost + x.cost, small: s.small + x.small, cuts: s.cuts + x.cuts }));
  const placed = (y: number, xs: number[]) => level.map((g, i): FieldLayer => ({ ...g, origin: [tidy(g.origin[0] + xs[i]), tidy(g.origin[1] + y)] }));
  // Walls that did not meet are brought to one height first, whatever that does to the cuts.
  const was = measure(group), base = level.every((g, i) => Math.abs(g.origin[1] - group[i].origin[1]) < 0.02) ? was : measure(level);
  const lead = (lists: FieldLayer[][]) => lists.map(list => ({ list, left: measure(list) })).filter(x => x.left.small <= base.small).sort((p, q) => p.left.cost - q.left.cost)[0];
  // From the middle first, which looks balanced: another start has to be clearly better than that, or leave far fewer small pieces.
  const middle = lead(middles.map(([x, y]) => placed(y, [x]))), free = lead(best.map(t => placed(t.y, t.xs))), worth = middle && middle.left.cost < base.cost * WORTH - 1e-9 ? middle : { list: base === was ? group : level, left: base };
  const { list: chosen, left: now } = free && (free.left.cost < worth.left.cost * (middle ? BALANCED : WORTH) - 1e-9 || free.left.cost < worth.left.cost && free.left.small < worth.left.small * FEWER) ? free : worth;
  const by = new Map(chosen.map((g, i) => [group[i].id, g])), layers = job.layers.map(x => { const g = by.get(x.id); return g && x.type === 'field' && (g.origin[0] !== x.origin[0] || g.origin[1] !== x.origin[1]) ? { ...x, origin: g.origin } : x; }), moved = layers.filter((x, i) => x !== job.layers[i]).map(x => x.id);
  return { job: moved.length ? { ...job, layers } : job, moved, was: was.small, now: now.small, cuts: now.cuts };
}

export type Best = { job: Job; moved: string[]; /** Tile in straight rows: its smallest cut at an edge (mm). */ rows: { was: number; now: number } | null; /** The rest: how many small pieces, of how many cuts. */ rest: { was: number; now: number; cuts: number } | null };
/** The best start for these layers, whatever their pattern: the largest cuts for straight rows, the fewest small pieces for the rest. Null when none of them has one. */
export function bestStarts(start: Job, ids: string[], all = ids.length > 1): Best | null {
  const straight = largestCuts(start, ids), done = new Set<string>();
  let job = straight?.job ?? start, rest = null as Best['rest'];
  for (const id of ids) {
    if (done.has(id)) continue;
    const l = job.layers.find((x): x is FieldLayer => x.id === id && x.type === 'field'), next = l && patternStart(job, id, all ? 'all' : 'level');
    if (!next) continue;
    for (const g of all ? round(job, l) : [l]) done.add(g.id);
    job = next.job; rest = { was: (rest?.was ?? 0) + next.was, now: (rest?.now ?? 0) + next.now, cuts: (rest?.cuts ?? 0) + next.cuts };
  }
  if (!straight && !rest) return null;
  return { job, moved: job.layers.filter((l, i) => JSON.stringify(l) !== JSON.stringify(start.layers[i])).map(l => l.id), rows: straight && { was: straight.was, now: straight.now }, rest };
}
/** What came of it, in words. */
export function bestWords({ moved, rows, rest }: Best, units: Job['units']): string {
  const len = (n: number) => n < 1 ? 'next to nothing' : formatLength(Math.round(n / 1.5875) * 1.5875, units), few = (n: number) => `${n || 'no'} small ${n === 1 ? 'piece' : 'pieces'}`, up = (s: string) => s[0].toUpperCase() + s.slice(1);
  const said = [...rows ? [moved.length && rows.now - rows.was > 0.8 ? `The smallest cut at an edge was ${len(rows.was)} and is now ${len(rows.now)}.` : `Smallest cut at an edge: ${len(rows.now)}.`] : [],
    ...rest ? [`${rows ? `Where the tile has no straight rows: ${few(rest.now)}` : up(few(rest.now))} among ${rest.cuts} cuts${rest.was !== rest.now ? `, before it was ${rest.was}` : moved.length && !rows ? ', and the smallest are a little larger or more even than before' : ''}. Small is under a quarter of a tile, or narrower than your limit.`] : []];
  return [moved.length ? '' : 'It lies in the best place already.', ...said].filter(Boolean).join(' ');
}

/** Heights in one row that are tried. */
const HEIGHTS = 8;
export type Middle = { origin: Point; /** What lies on the middle, side to side and up and down. */ across: 'tile' | 'joint'; /** `free`: neither, where no straight row says what alike would be. `kept`: where it was. */ up: 'tile' | 'joint' | 'free' | 'kept'; /** Narrow pieces, the same with a sliver counting three times, and the smallest cut at an edge (mm), Infinity without any. */ narrow: number; bad: number; least: number };
/** The starts that keep a wall alike on both sides, a tile or a joint in the middle each way, the one with the fewest narrow pieces and then the largest cuts first. */
export function middleStarts(job: Job, l: FieldLayer, /** Up and down it stays, as at the back of a niche whose rows go on at its sides. */ level = false): Middle[] {
  const own = layoutSurface(job, l.surface).layers.find(x => x.layer.id === l.id)!, all = roomBox(own.room); if (!all || !own.pieces.length) return [];
  const r = repeatOf(job, l), b = closedUp(job, l, all), mid: Point = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], m = job.materials.find(x => x.id === l.material)!, steps = stepsOf(job, l), ways = ['tile', 'joint'] as const;
  const mine = own.pieces.filter(p => p.material.id === l.material), near = (mine.length ? mine : own.pieces).map(p => middle(p.whole)).sort((p, q) => Math.hypot(p[0] - mid[0], p[1] - mid[1]) - Math.hypot(q[0] - mid[0], q[1] - mid[1]))[0];
  // Half a column and half a row on. The legs of an upright herringbone are columns of their own.
  const legs = steps && /herringbone/.test(l.pattern.type) && Math.abs(steps.col[1]) < 1 ? 4 : 2, far = (axis: 0 | 1) => { const s = steps && [steps.col, steps.row].map(v => Math.abs(v[axis])).sort((p, q) => q - p)[0]; return (s || Math.max(0, ...besides(l, m).map(n => Math.abs(n.by[axis])))) / (axis ? 2 : legs); };
  const at = (axis: 0 | 1, how: 'tile' | 'joint'): number => r?.even[axis] ? startFor(l, r, b, axis, how)[axis] : tidy(l.origin[axis] + mid[axis] - near[axis] + (how === 'joint' ? far(axis) : 0));
  const look = (across: 'tile' | 'joint', up: Middle['up'], y: number): Middle => {
    const origin: Point = [at(0, across), y], next = { ...l, origin }, now = { ...job, layers: job.layers.map(x => x === l ? next : x) }, all = layAnew(now, l.surface), laid = all.layers.find(x => x.layer.id === l.id)!, own = { ...all, layers: [laid] }; // counted as the checks count
    const narrow = narrowPieces(now, own).length, slivers = narrow ? narrowPieces(now, own, (j, m, x) => Math.min(flagCut(j, m, x), Math.min(...m.size) / 5)).length : 0;
    return { origin, across, up, narrow, bad: narrow + 2 * slivers, least: Math.min(Infinity, ...edgeCuts(now, next, laid.room, laid.pieces).filter(c => !c.opening && !c.full).flatMap(c => c.sizes)) };
  }, first = (p: Middle, q: Middle) => p.bad - q.bad || q.least - p.least; if (level) return ways.map(across => look(across, 'kept', l.origin[1])).sort(first);
  const all4 = ways.flatMap(across => ways.map(up => look(across, up, at(1, up)))).sort(first);
  // Herringbone, scales and the like look no more even with a tile in the middle of their height than without, so other heights are tried where narrow pieces are left.
  if (r || !all4[0].narrow) return all4;
  return [...all4, ...ways.flatMap(across => Array.from({ length: HEIGHTS - 1 }, (_, k) => look(across, 'free', tidy(at(1, 'tile') + 2 * far(1) * (k + 1) / HEIGHTS))))].sort(first);
}
/** Which of them was taken, in words. */
export function middleSaid([best, ...rest]: Middle[], units: Job['units']): string {
  const cut = (m: Middle) => `${m.least === Infinity ? 'no cut at an edge' : `smallest cut at an edge ${formatLength(Math.round(m.least / 1.5875) * 1.5875, units)}`}${m.narrow ? `, ${m.narrow} narrow ${m.narrow === 1 ? 'piece' : 'pieces'}` : ', nothing narrow'}`, way = (m: Middle) => `${m.across} side to side, ${m.up === 'free' ? 'and the height with the best cuts' : m.up === 'kept' ? 'its height as it was, so that its rows still meet those at the sides' : `${m.up} up and down`}`, next = rest.find(m => m.across !== best.across);
  return `On the middle: ${way(best)}; ${cut(best)}.${next ? ` The best with a ${next.across} there side to side: ${cut(next)}.` : ''} Of the starts that keep both sides alike this leaves the best cuts.`;
}
