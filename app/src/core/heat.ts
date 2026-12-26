// Floor warming: where the cable may lie on a floor, one run of it from the thermostat's wall that never crosses itself, which real cable fits, and what it
// draws. A cable cannot be cut, so it is chosen to fit the runs and never the other way round. The numbers of the maker are in HEAT_RULES with their source.
import { area, bounds, halo, offset, poly, rect, ringArea, subtract, union, type Poly, type Point, type Ring } from './geometry.ts';
import { cutFrom, isTile, newId, type Job, type Part, type Surface, type Thing } from './job.ts';
import { contains } from './layout.ts';
import type { Item, Product } from './catalog.ts';
import { asMaterial, asPart, listPartPrice, type Catalog } from './products.ts';
import { edgeAt, meetings, metBy, sidesOf, type Side } from './sides.ts';
import { tileable, toRoom } from './surface.ts';
import { backOf, onSurface, PIPES } from './things.ts';
import { formatArea, formatLength, formatRun, inches, SQFT_MM2 } from './units.ts';

export type Heat = NonNullable<Job['heat']>[number];
export type Keep = Heat['keep'][number];
export type Cable = Heat['cables'][number];
export type KeepKind = Keep['kind'];

type Rules = {
  maker: string; /** What holds the cable, and what is counted between its runs. */ mat: string; knobs: string;
  /** From run to run (mm): three knobs of the mat. */ pitch: number;
  /** How far the cable stays from each thing (mm). */ clear: Record<KeepKind | 'wall', number>;
  /** The part of the cable that does not get warm, from the floor to the thermostat (mm). */ lead: number;
  /** What one thermostat or one power module may carry (A). */ amps: number;
  /** How deep in the layout the tip of the sensor lies (mm). */ sensor: number; /** The least tile over the mat (mm). */ tile: number;
  /** Products of the catalog, the first being what the app takes. */ mats: readonly string[]; cables: Record<Heat['volts'], string>; thermostats: readonly string[]; thermostat: string; /** Null when the catalog has none. */ module: (thermostat: string) => string | null;
  source: string; /** What the maker does not say, and is taken from elsewhere. */ open: string;
};
export const HEAT_RULES: Record<Heat['system'], Rules> = {
  schluter: {
    maker: 'Schluter', mat: 'DITRA-HEAT', knobs: 'studs', /** The printed area of every cable divided by its length; the handbook rounds it to 3.6 in. */ pitch: 92.2,
    clear: { wall: 50, cabinet: 50, drain: 100, toilet: 180, heat: 200 }, lead: 7 * 304.8, amps: 15, sensor: 12 * 25.4, tile: inches(2),
    mats: ['schluter-ditra-heat', 'schluter-ditra-heat-duo', 'schluter-ditra-heat-ps', 'schluter-ditra-heat-duo-ps'], cables: { 120: 'schluter-ditra-heat-cable-120v', 240: 'schluter-ditra-heat-cable-240v' },
    // The smart thermostat needs a power module of its own.
    thermostats: ['schluter-ditra-heat-thermostats', 'schluter-ditra-heat-rs1'], thermostat: 'DHE RT 104/BW', module: x => x === 'DHE RT 105/BW' ? 'schluter-ditra-heat-rrs' : 'schluter-ditra-heat-rr',
    source: 'Schluter Illustrated Price List USA, April 2023, pages 117 to 119, and DITRA-HEAT Installation Handbook, April 2023, pages 20 to 28 and 38', open: '',
  },
  laticrete: {
    maker: 'LATICRETE', mat: 'STRATA_HEAT Mat', knobs: 'pegs', pitch: 3.625 * 25.4,
    // Two pegs from the edge in the mat; vents and other heat sources 8 in.
    clear: { wall: 2.375 * 25.4, cabinet: 2.375 * 25.4, drain: 8 * 25.4, toilet: 180, heat: 8 * 25.4 }, lead: 10 * 304.8, amps: 15, sensor: 12 * 25.4, tile: 3.5 * 25.4,
    mats: ['laticrete-strata-heat-mat'], cables: { 120: 'laticrete-strata-heat-wire-120v', 240: 'laticrete-strata-heat-wire-240v' }, thermostats: ['laticrete-strata-heat-thermostats'], thermostat: '0804-0404-TW', module: () => null,
    source: 'LATICRETE STRATA_HEAT Wire Installation Manual, DS-044.6-0422, pages 4 to 35, wire data sheet DS-26.2-0822 and mat data sheet DS-26.1-0119', open: 'Its manual names no distance from a toilet or a floor drain: 7 in from the middle of a toilet drain is taken from Schluter, 8 in from a floor drain from its own rule for vents.',
  },
};
export const HEAT_SYSTEMS = Object.keys(HEAT_RULES) as Heat['system'][];
const ALL_MATS = HEAT_SYSTEMS.flatMap(s => HEAT_RULES[s].mats);
/** How high the thermostat hangs over the floor (mm): a starting value of our own, only used to tell whether the cold lead reaches it. */
export const BOX_UP = inches(48);
export const KEEP_WORDS: Record<KeepKind, string> = { cabinet: 'Cabinet, tub or island', toilet: 'Toilet (the drain in the middle of it)', drain: 'Floor drain or air duct', heat: 'Fireplace or heater' };
/** A cable of the catalog with what its list says of it; null when the name does not say it all. */
export function cableOf(i: Item): Cable | null {
  const m = /^([\d.]+) sq ft at 3-(?:stud|peg) spacing, ([\d.]+) ft, (\d+) W, ([\d.]+) A(?:, ([\d.]+) to ([\d.]+) ohms)?$/.exec(i.name);
  return m && i.sku ? { sku: i.sku, area: Math.round(+m[1] * SQFT_MM2), length: Math.round(+m[2] * 304.8), watts: +m[3], amps: +m[4], ...m[5] ? { ohms: [+m[5], +m[6]] as [number, number] } : {} } : null;
}
export const cablesFor = (c: Catalog, system: Heat['system'], volts: Heat['volts']): Cable[] => (c.products.find(p => p.id === HEAT_RULES[system].cables[volts])?.items ?? []).flatMap(i => cableOf(i) ?? []).sort((a, b) => a.length - b.length);

/** Floors that can be warmed: level, dry and indoors. A shower floor slopes to a drain and has a waterproofing of its own. */
export const warmable = (job: Job): Surface[] => job.surfaces.filter(s => s.type === 'floor' && !s.wet && !s.outdoors && Math.abs(s.place.tiltDeg) < 45);
export const heatsOf = (job: Job): { heat: Heat; surface: Surface }[] => (job.heat ?? []).flatMap(heat => { const surface = warmable(job).find(s => s.id === heat.surface); return surface ? [{ heat, surface }] : []; });
export const isHeatMat = (product: string | undefined): boolean => ALL_MATS.includes(product ?? '');

export type Zone = { name: string; kind: KeepKind; /** What it covers itself. */ shape: Ring; /** That and the space the cable keeps from it. */ clear: Ring; /** The entry it was typed as. */ keep?: string };
const FLOOR_THINGS: Partial<Record<Thing['kind'], KeepKind>> = { 'base-cabinets': 'cabinet', tub: 'cabinet', box: 'cabinet', range: 'cabinet', vanity: 'cabinet', washer: 'cabinet', dryer: 'cabinet', 'mud-bench': 'cabinet', toilet: 'toilet' };
const disc = ([x, y]: Point, r: number): Ring => Array.from({ length: 24 }, (_, i): Point => [x + r * Math.cos(i * Math.PI / 12), y + r * Math.sin(i * Math.PI / 12)]);
const middle = (r: Ring): Point => { const b = bounds([r]); return [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]; };

/** A toilet keeps the cable from its drain, and like every fixture from under itself. */
const toiletClear = (foot: Ring, drain: Point, r: number): Ring => union([poly(foot), poly(disc(drain, r))]).map(p => p.outer).reduce((a, b) => ringArea(b) > ringArea(a) ? b : a);

/** What the cable goes round on a floor: openings in it, what is drawn standing on it, and what was typed. */
export function zonesOf(job: Job, s: Surface, keep: Keep[], { clear }: Rules): Zone[] {
  const out: Zone[] = [], add = (name: string, kind: KeepKind, shape: Ring, id?: string) => out.push({ name, kind, shape, clear: kind === 'toilet' ? toiletClear(shape, middle(shape), clear.toilet) : halo(shape, clear[kind]), ...id ? { keep: id } : {} });
  const toilets = new Set<string>();
  for (const t of job.things) {
    const kind = FLOOR_THINGS[t.kind]; if (!kind || /baseboard|countertop/i.test(t.name)) continue;
    const back = backOf(t), [w, d] = t.size, spot = (x: number, out: number): Point => { const [u, v] = onSurface(s, toRoom(back, [x, 0], out)); return [u, v]; };
    const off = onSurface(s, [t.at.x, t.at.y, t.at.z])[2]; if (off < -30 || off > 150) continue;
    const foot = [spot(0, 0), spot(w, 0), spot(w, d), spot(0, d)], at = kind === 'toilet' ? spot(w / 2, d * (PIPES.toilet!.out ?? 0.43)) : middle(foot);
    if (!foot.some(p => contains([s.outline], p)) && !contains([s.outline], middle(foot))) continue;
    if (kind === 'toilet') { toilets.add(`for-${t.id}`.slice(0, 64)); out.push({ name: t.name, kind, shape: foot, clear: toiletClear(foot, at, clear.toilet) }); } else add(t.name, kind, foot);
  }
  for (const o of s.openings) if (!toilets.has(o.id)) add(o.name, /toilet|closet flange/i.test(o.name) ? 'toilet' : /fire|heater|stove/i.test(o.name) ? 'heat' : o.type === 'drain' || o.type === 'pipe' || o.type === 'fixture' || /duct|register|vent/i.test(o.name) ? 'drain' : 'cabinet', o.outline);
  for (const k of keep) add(k.name, k.kind, rect(k.at[0], k.at[1], k.size[0], k.size[1]), k.id);
  return out;
}

export type Run = { cable: Cable | null; /** From where it leaves the wall to its end (mm). */ line: Point[] };
export type HeatPlan = {
  heat: Heat; surface: Surface; rules: Rules; zones: Zone[]; /** Where the cable may lie. */ free: Poly[]; /** All the runs that fit, as one line back to its start. */ loop: Point[]; /** Its length. */ room: number; way: 'across' | 'up';
  runs: Run[]; /** Under the thermostat, on the wall. */ box: Point; /** Between two runs, for the sensor; null when there is none. */ sensor: Point | null;
  floor: number; /** Inside the margins, where cable may lie (mm²). */ open: number; /** Warmed by the cables. */ warm: number; watts: number; amps: number; /** Power modules besides the thermostat. */ modules: number; /** From the thermostat down the wall and along the floor to the first bend. */ reach: number;
};

type Grid = { points: Point[]; turns: number };
/** One closed line through as much of the area as it can reach, its lanes `p` apart. Blocks of two by two lanes are joined to a tree with long branches, and the
 *  line goes once round that tree: so it never crosses itself, and can begin anywhere. Then it reaches out into what is left at the edges. */
function trace(free: (i: number, j: number) => boolean, cols: number, rows: number, [ox, oy]: [number, number], up: boolean, far: boolean): Grid | null {
  // Lattice of studs: 3 to a lane. Lane point (a, b) is stud (ox + 3a, oy + 3b).
  const na = Math.floor((cols - 1 - ox) / 3) + 1, nb = Math.floor((rows - 1 - oy) / 3) + 1; if (na < 2 || nb < 2) return null;
  const key = (a: number, b: number) => b * na + a, ok = new Uint8Array(na * nb), right = new Uint8Array(na * nb), over = new Uint8Array(na * nb);
  for (let b = 0; b < nb; b++) for (let a = 0; a < na; a++) ok[key(a, b)] = +free(ox + 3 * a, oy + 3 * b);
  for (let b = 0; b < nb; b++) for (let a = 0; a < na; a++) if (ok[key(a, b)]) {
    const [i, j] = [ox + 3 * a, oy + 3 * b];
    right[key(a, b)] = +(a + 1 < na && !!ok[key(a + 1, b)] && free(i + 1, j) && free(i + 2, j)); over[key(a, b)] = +(b + 1 < nb && !!ok[key(a, b + 1)] && free(i, j + 1) && free(i, j + 2));
  }
  const ma = na >> 1, mb = nb >> 1, block = (x: number, y: number) => y * ma + x, whole = new Uint8Array(ma * mb);
  for (let y = 0; y < mb; y++) for (let x = 0; x < ma; x++) { const k = key(2 * x, 2 * y); whole[block(x, y)] = +(!!right[k] && !!over[k] && !!over[k + 1] && !!right[k + na]); }
  // Joints between blocks: along the runs first, then across them near one end.
  const joints: { one: number; two: number; flat: boolean; cost: number }[] = [];
  for (let y = 0; y < mb; y++) for (let x = 0; x < ma; x++) if (whole[block(x, y)]) {
    const k = key(2 * x, 2 * y), across = up ? y : x, wide = up ? mb : ma, end = far ? wide - 1 - across : across;
    if (x + 1 < ma && whole[block(x + 1, y)] && right[k + 1] && right[k + na + 1]) joints.push({ one: block(x, y), two: block(x + 1, y), flat: true, cost: up ? 1 + end : 0 });
    if (y + 1 < mb && whole[block(x, y + 1)] && over[k + na] && over[k + na + 1]) joints.push({ one: block(x, y), two: block(x, y + 1), flat: false, cost: up ? 0 : 1 + end });
  }
  joints.sort((p, q) => p.cost - q.cost);
  const root = Int32Array.from({ length: ma * mb }, (_, i) => i), find = (i: number): number => { while (root[i] !== i) { root[i] = root[root[i]]; i = root[i]; } return i; };
  const links = new Map<number, Set<number>>(), join = (p: number, q: number) => { for (const [x, y] of [[p, q], [q, p]]) { const s = links.get(x) ?? new Set(); s.add(y); links.set(x, s); } }, cut = (p: number, q: number) => { links.get(p)!.delete(q); links.get(q)!.delete(p); };
  for (let y = 0; y < mb; y++) for (let x = 0; x < ma; x++) if (whole[block(x, y)]) { const k = key(2 * x, 2 * y); join(k, k + 1); join(k + 1, k + na + 1); join(k + na + 1, k + na); join(k + na, k); }
  for (const { one, two, flat } of joints) {
    const [p, q] = [find(one), find(two)]; if (p === q) continue; root[p] = q;
    const k = key(2 * (one % ma), 2 * Math.floor(one / ma));
    if (flat) { cut(k + 1, k + na + 1); cut(k + 2, k + na + 2); join(k + 1, k + 2); join(k + na + 1, k + na + 2); } else { cut(k + na, k + na + 1); cut(k + 2 * na, k + 2 * na + 1); join(k + na, k + 2 * na); join(k + na + 1, k + 2 * na + 1); }
  }
  const sizes = new Map<number, number>(); for (let i = 0; i < whole.length; i++) if (whole[i]) sizes.set(find(i), (sizes.get(find(i)) ?? 0) + 1);
  if (!sizes.size) return null;
  const best = [...sizes].reduce((a, b) => b[1] > a[1] ? b : a)[0], first = whole.findIndex((w, i) => !!w && find(i) === best), start = key(2 * (first % ma), 2 * Math.floor(first / ma));
  let loop = [start], prev = -1, at = start;
  for (;;) { const next = [...links.get(at)!].find(x => x !== prev && !(loop.length > 1 && x === start && loop.length < 3))!; if (next === start) break; loop.push(next); prev = at; at = next; }
  // Out into single lanes that no block took: a step p-q becomes p-p'-q'-q. A lane that touches two or more runs is taken from the longest.
  const next = new Map(loop.map((k, i) => [k, loop[(i + 1) % loop.length]])), linked = (p: number, q: number) => { const [a, b] = p < q ? [p, q] : [q, p]; return b - a === 1 ? !!right[a] && Math.floor(a / na) === Math.floor(b / na) : !!over[a]; };
  for (let grew = true; grew;) {
    grew = false;
    for (const p of [...next.keys()]) for (const d of Math.abs(next.get(p)! - p) === 1 ? [na, -na] : [1, -1]) {
      const q = next.get(p)!, [p2, q2] = [p + d, q + d]; if (Math.abs(d) === 1 !== (Math.abs(q - p) !== 1) || p2 < 0 || q2 < 0 || p2 >= ok.length || q2 >= ok.length || !ok[p2] || !ok[q2] || next.has(p2) || next.has(q2) || !linked(p, p2) || !linked(q, q2) || !linked(p2, q2)) continue;
      next.set(p, p2); next.set(p2, q2); next.set(q2, q); grew = true;
    }
  }
  loop = [start]; for (let k = next.get(start)!; k !== start; k = next.get(k)!) loop.push(k);
  const turns = loop.reduce((n, k, i) => n + Number(loop[(i + 1) % loop.length] - k !== k - loop.at(i - 1)!), 0);
  return { points: loop.map((k): Point => [ox + 3 * (k % na), oy + 3 * Math.floor(k / na)]), turns };
}

const traced = new Map<string, { loop: Point[]; free: Poly[]; way: 'across' | 'up' }>();
/** The runs that fit on a floor, as one closed line. */
export function routes(s: Surface, zones: Zone[], way: Heat['way'] | undefined, { clear, pitch }: Rules): { loop: Point[]; free: Poly[]; way: 'across' | 'up' } {
  const id = JSON.stringify([s.outline, zones.map(z => z.clear), way, clear.wall, pitch]), had = traced.get(id); if (had) return had;
  const free = subtract(offset([poly(s.outline)], -clear.wall), zones.map(z => poly(z.clear))), rings = free.flatMap(p => [p.outer, ...p.holes]), stud = pitch / 3;
  let best: { loop: Point[]; score: number; way: 'across' | 'up' } | null = null;
  if (rings.length) {
    const b = bounds(rings), cols = Math.floor((b.x1 - b.x0) / stud) + 1, rows = Math.floor((b.y1 - b.y0) / stud) + 1, is = new Uint8Array(cols * rows), wide = [0.5, 0.5].map((_, i) => ((i ? b.y1 - b.y0 : b.x1 - b.x0) - ((i ? rows : cols) - 1) * stud) / 2);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) is[j * cols + i] = +contains(rings, [b.x0 + wide[0] + i * stud, b.y0 + wide[1] + j * stud]);
    const lie = (i: number, j: number) => i < cols && j < rows && !!is[j * cols + i];
    for (const w of way ? [way] : b.x1 - b.x0 >= b.y1 - b.y0 ? ['across', 'up'] as const : ['up', 'across'] as const) for (let ox = 0; ox < 6; ox++) for (let oy = 0; oy < 6; oy++) for (const far of [false, true]) {
      const g = trace(lie, cols, rows, [ox, oy], w === 'up', far); if (!g) continue;
      const score = g.points.length - 0.12 * g.turns; if (best && score <= best.score + 1e-9) continue;
      best = { score, way: w, loop: g.points.map(([i, j]): Point => [b.x0 + wide[0] + i * stud, b.y0 + wide[1] + j * stud]) };
    }
  }
  const made = { loop: best?.loop ?? [], free, way: best?.way ?? 'across' }; if (traced.size > 40) traced.clear(); traced.set(id, made); return made;
}

const apart = (p: Point, q: Point) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const wallOf = (s: Surface, side: number): Side => { const all = sidesOf(s).filter(x => !x.opening); return all.find(x => x.side === side) ?? all[0]; };
/** A point on the outline of a floor, by its side and how far along it. */
export const onWall = (s: Surface, { side, along }: Heat['wall']): Point => { const w = wallOf(s, side), t = Math.min(1, Math.max(0, along / w.length)); return [w.a[0] + (w.b[0] - w.a[0]) * t, w.a[1] + (w.b[1] - w.a[1]) * t]; };
/** The spot on the outline nearest to a point. */
export function wallAt(s: Surface, p: Point): Heat['wall'] {
  return sidesOf(s).filter(x => !x.opening).map(w => { const [dx, dy] = [w.b[0] - w.a[0], w.b[1] - w.a[1]], t = Math.min(1, Math.max(0, ((p[0] - w.a[0]) * dx + (p[1] - w.a[1]) * dy) / (w.length ** 2))), at: Point = [w.a[0] + dx * t, w.a[1] + dy * t]; return { side: w.side, along: Math.round(w.length * t), far: apart(at, p) }; }).reduce((a, b) => b.far < a.far - 1e-6 ? b : a, { side: 0, along: 0, far: Infinity });
}
/** What stands lower than this along a floor is a curb or the front of a platform, and no wall a box can be set in (mm). */
const CURB = 700;
/** Where the thermostat starts out: beside a door that is drawn, otherwise at the middle of the longest side that nothing stands against. Never where the floor meets a shower. */
export function startWall(job: Job, s: Surface, zones: Zone[]): Heat['wall'] {
  const near = (p: Point) => Math.min(...zones.map(z => apart(middle(z.shape), p)), 1e9), door = job.things.filter(t => t.kind === 'door').map(t => { const [x, y] = onSurface(s, [t.at.x, t.at.y, t.at.z]); return [x, y] as Point; }).filter(p => { const b = bounds([s.outline]); return p[0] > b.x0 - 300 && p[0] < b.x1 + 300 && p[1] > b.y0 - 300 && p[1] < b.y1 + 300; })[0];
  if (door) { const { side, along } = wallAt(s, door), long = wallOf(s, side).length; return { side, along: Math.round(along > 250 ? along - 150 : Math.min(long, along + 150)) }; }
  const met = meetings(job), high = (o: Surface) => Math.max(...o.outline.map(p => toRoom(o, p)[2])) - s.place.z, clear = (w: Side) => !metBy(w, met).some(m => m.length > w.length / 2 && (m.other.surface.wet || Math.abs(m.other.surface.place.tiltDeg) > 45 && high(m.other.surface) < CURB)), all = sidesOf(s).filter(x => !x.opening), walls = all.filter(clear);
  // At the middle of the wall, or beside a doorway that is there.
  const beside = (w: Side) => { let at = w.length / 2; for (const d of edgeAt(w).doors ?? []) if (at > d.from - 150 && at < d.from + d.width + 150) at = d.from > w.length - d.from - d.width ? Math.max(0, d.from - 150) : Math.min(w.length, d.from + d.width + 150); return at; };
  const best = (walls.length ? walls : all).map(w => ({ w, room: Math.min(near([(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2]), 1500) + w.length / 4 })).reduce((a, b) => b.room > a.room ? b : a).w;
  return { side: best.side, along: Math.round(beside(best)) };
}

/** How far a point is from the nearest line of these outlines. */
const toEdge = (rings: Ring[], [x, y]: Point): number => { let least = Infinity; for (const r of rings) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); least = Math.min(least, Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t)); } return least; };
/** Takes turns back where runs end beside a wall or a cabinet until the line is not much longer than the cable. So what stays cold is a margin at the edges, and not a strip where people stand. */
function drawnIn(loop: Point[], long: number, free: Poly[], p: number): Point[] {
  const rings = free.flatMap(x => [x.outer, ...x.holes]), depth = new Map(loop.map(q => [q, toEdge(rings, q)])), line = [...loop], near = (a: Point, b: Point) => Math.abs(apart(a, b) - p) < 1;
  while (line.length > 8 && (line.length - 2) * p > long) {
    const n = line.length; let best = -1, cost = Infinity;
    for (let i = 0; i < n; i++) {
      const [a, b, c, d] = [0, 1, 2, 3].map(k => line[(i + k) % n]); if (!near(a, d)) continue;
      const now = Math.max(depth.get(b)!, depth.get(c)!); if (now < cost - 1e-6 && [1, 2].every(k => contains(rings, [a[0] + (d[0] - a[0]) * k / 3, a[1] + (d[1] - a[1]) * k / 3]))) { best = i; cost = now; }
    }
    if (best < 0) break;
    const [x, y] = [(best + 1) % n, (best + 2) % n]; for (const i of [Math.max(x, y), Math.min(x, y)]) line.splice(i, 1);
  }
  return line;
}

/** Everything about one warmed floor, worked out from the job. */
export function heatPlan(job: Job, heat: Heat, surface: Surface): HeatPlan {
  const rules = HEAT_RULES[heat.system], zones = zonesOf(job, surface, heat.keep, rules), { loop: all, free, way } = routes(surface, zones, heat.way, rules), p = rules.pitch, long = heat.cables.reduce((t, c) => t + c.length, 0), loop = long ? drawnIn(all, long + (heat.cables.length > 1 ? 3 : 1) * p, free, p) : all, n = loop.length, box = onWall(surface, heat.wall), floor = area(tileable(surface)), runs: Run[] = [];
  let sensor: Point | null = null, reach = 0;
  if (n) {
    const first = loop.reduce((a, q, i) => apart(q, box) < apart(loop[a], box) ? i : a, 0), at = (i: number) => loop[((i % n) + n) % n];
    reach = apart(loop[first], box) + BOX_UP;
    /** Along the loop from its start, one way or the other, for so long. */
    const along = (from: number, dir: 1 | -1, long: number): Point[] => { const steps = Math.min(long / p, n - 1), whole = Math.floor(steps), out = Array.from({ length: whole + 1 }, (_, i) => at(from + dir * i)), a = at(from + dir * whole), b = at(from + dir * (whole + 1)), t = steps - whole; return t > 0.01 && whole < n - 1 ? [...out, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]] : out; };
    const [one, two] = heat.cables;
    if (two) runs.push({ cable: one, line: along(first, 1, one.length) }, { cable: two, line: along(first - 1, -1, Math.min(two.length, (n - 2) * p - one.length)) });
    else {
      // What stays cold at the end is better near a wall than in the middle of the floor.
      const b = bounds([surface.outline]), long = one?.length ?? n * p, cold = (dir: 1 | -1) => { const from = Math.ceil(long / p) + 1; let sum = 0, k = 0; for (let i = from; i < n; i++, k++) { const [x, y] = at(first + dir * i); sum += Math.min(x - b.x0, b.x1 - x, y - b.y0, b.y1 - y); } return k ? sum / k : 0; };
      runs.push({ cable: one ?? null, line: along(first, cold(-1) < cold(1) ? -1 : 1, long) });
    }
    // Two lanes of the same cable side by side, a little way in, with nothing between them.
    const rings = free.flatMap(x => [x.outer, ...x.holes]), line = runs[0].line, place = new Map(line.map((q, i) => [`${Math.round(q[0])},${Math.round(q[1])}`, i]));
    let best = -Infinity;
    for (let i = 1; i < line.length - 1; i++) for (const [dx, dy] of [[p, 0], [-p, 0], [0, p], [0, -p]]) {
      const j = place.get(`${Math.round(line[i][0] + dx)},${Math.round(line[i][1] + dy)}`); if (j === undefined || Math.abs(j - i) <= 6) continue;
      // As deep in as the maker wants, or as deep as a narrow floor goes, and there the nearest to the thermostat.
      const q: Point = [line[i][0] + dx / 2, line[i][1] + dy / 2], worth = Math.min(toEdge(rings, q), rules.sensor) * 1000 - apart(q, box); if (worth > best) { best = worth; sensor = q; }
    }
  }
  const sum = (k: 'area' | 'watts' | 'amps') => heat.cables.reduce((t, c) => t + c[k], 0), amps = +sum('amps').toFixed(1);
  return { heat, surface, rules, zones, free, loop, room: all.length * p, way, runs, box, sensor, floor, open: area(free), warm: sum('area'), watts: sum('watts'), amps, modules: amps >= rules.amps ? Math.max(1, heat.cables.length - 1) : 0, reach };
}
const planned = new WeakMap<Job, HeatPlan[]>();
export function heatPlans(job: Job): HeatPlan[] { const had = planned.get(job); if (had) return had; const made = heatsOf(job).map(({ heat, surface }) => heatPlan(job, heat, surface)); planned.set(job, made); return made; }

/** The longest cable, or two side by side, that lies in runs of this length and, as the maker sizes it, warms no more than the area inside the margins (mm²): that leaves the
 *  setter some to spare. One is better than two unless two warm clearly more. */
export function fitCables(all: Cable[], room: number, open: number, pitch: number): Cable[] {
  const fits = all.filter(c => c.length <= room - pitch && c.area <= open), one = fits.at(-1); if (!one) return [];
  let best = [one], long = one.length * 1.1;
  if (one === all.at(-1)) for (const a of fits) for (const b of fits) if (a.length >= b.length && a.length + b.length <= room - 3 * pitch && a.area + b.area <= open && a.length + b.length > long) { best = [a, b]; long = a.length + b.length; }
  return best;
}

/** What does not go together, in words. */
export function heatProblems(job: Job, plan: HeatPlan): string[] {
  const { heat, surface: s, zones, room, reach, rules } = plan, out: string[] = [], long = heat.cables.reduce((t, c) => t + c.length, 0), u = job.units, mat = job.materials.find(m => m.id === s.waterproofing);
  if (!room) return [`No cable fits on ${s.name}: nowhere is there room for two runs beside each other, clear of walls and everything that stands there.`];
  if (!heat.cables.length) out.push(`No ${heat.volts} V cable of the catalog is short enough for the ${formatRun(room, u)} of runs that fit on ${s.name}.`);
  if (long > room) out.push(`The cable is ${formatRun(long, u)} long, and only ${formatRun(room, u)} of runs fit on ${s.name} now. A cable is never cut: choose a shorter one before it is ordered.`);
  else if (long && plan.warm > plan.open * 1.001) out.push(`The cable fits only just: by its list it warms ${formatArea(plan.warm, u)}, and ${formatArea(plan.open, u)} are free inside the margins of ${s.name}. The next shorter one leaves some to spare.`);
  if (!mat || !rules.mats.includes(mat.product ?? '')) out.push(`The cable needs ${rules.mat} under the tile of ${s.name}, and ${mat ? `${mat.name} is there` : 'no mat is chosen'}.`);
  const small = [...new Set(job.layers.filter(l => l.surface === s.id).flatMap(cutFrom))].map(id => job.materials.find(m => m.id === id)!).filter(m => m && isTile(m) && Math.min(...m.size) < rules.tile - 3);
  if (small.length) out.push(`${rules.maker} asks for tile of at least ${formatLength(rules.tile, u)} over ${rules.mat}, and ${small.map(m => m.name).join(', ')} is smaller.${heat.system === 'laticrete' ? ' Under smaller tile its manual wants a leveling compound over the mat first.' : ''}`);
  const over = [...new Set(job.layers.filter(l => l.surface === s.id).map(l => l.mortar))].flatMap(id => job.materials.find(m => m.id === id) ?? []).filter(m => m.product && !/^schluter-/.test(m.product));
  if (over.length && heat.system === 'schluter') out.push(`Over DITRA-HEAT Schluter wants its own SET, ALL-SET or FAST-SET, or an unmodified thin-set. ${over.map(m => m.name).join(', ')} is under the tile of ${s.name}: check that it is unmodified.`);
  if (heat.cables.length && reach > rules.lead) out.push(`From the thermostat to the first run is about ${formatLength(Math.round(reach / 25.4) * 25.4, u)}, with the thermostat ${formatLength(BOX_UP, u)} up, and the cold lead is ${formatRun(rules.lead, u)} long. Move the thermostat nearer to where the cable starts, or ask the electrician.`);
  if (plan.modules && !rules.module(heat.thermostat)) out.push(`The cables draw ${plan.amps} A, and one thermostat carries ${rules.amps} A. ${rules.maker} wants a contactor or relay for more, which is not in the catalog: settle it with the electrician.`);
  // A joint that the drawn runs go over. The cable is not led round it: that takes a cable for each side.
  const joints = s.movementJoints.filter(j => plan.runs.some(r => r.line.some((q, i) => { const k = j.runs === 'across' ? 1 : 0, a = r.line[i - 1]; return !!a && Math.min(a[k], q[k]) < j.at && Math.max(a[k], q[k]) > j.at; })));
  if (joints.length) out.push(`The cable crosses ${joints.length === 1 ? 'a movement joint' : `${joints.length} movement joints`} of ${s.name}. ${heat.system === 'laticrete' ? 'LATICRETE forbids laying the wire across expansion joints in the floor: each side needs a wire of its own.' : 'If the joint goes on through the floor below, ask Schluter first: no rule for it was read.'}`);
  if (!zones.length) out.push(`Nothing stands on ${s.name} in the drawing. Mark the toilet, cabinets, tub and floor registers, because the cable may not lie under or against them.`);
  if (heat.cables.length > 2) out.push(`Only two cables are drawn on one floor.`);
  return out;
}

// ---- Putting it into the job ----

export type HeatWish = Partial<Pick<Heat, 'system' | 'volts' | 'wall' | 'keep' | 'thermostat'>> & { way?: 'across' | 'up' | 'best'; /** Item numbers of cables that are there already; empty to let the app choose. */ cables?: string[] };
const find = (c: Catalog, ids: readonly string[], fits: (i: Item) => boolean): { p: Product; i: Item } | null => { for (const id of ids) { const p = c.products.find(x => x.id === id), i = p?.items.find(fits); if (p && i) return { p, i }; } return null; };
export const thermostatsOf = (c: Catalog, system: Heat['system']): { p: Product; i: Item }[] => HEAT_RULES[system].thermostats.flatMap(id => { const p = c.products.find(x => x.id === id); return p ? p.items.map(i => ({ p, i })) : []; });

/** Warms a floor, or changes how: finds the runs, the cable that fits them, thermostat and power modules, and puts them and the mat into the job. */
export function warmFloor(job: Job, c: Catalog, surface: string, wish: HeatWish = {}): Job {
  const s = warmable(job).find(x => x.id === surface); if (!s) throw new Error('Only a dry floor indoors can be warmed here.');
  const old = job.heat?.find(h => h.surface === surface), keep = wish.keep ?? old?.keep ?? [], tight = (x: string) => x.toUpperCase().replace(/[^A-Z0-9]/g, '');
  // Whose: as asked, or whose cable is asked for, or as before, or that of the build-up where its maker has one.
  const named = wish.cables?.[0] && HEAT_SYSTEMS.find(y => ([120, 240] as const).some(v => cablesFor(c, y, v).some(x => tight(x.sku) === tight(wish.cables![0])))), system: Heat['system'] = wish.system ?? (named || undefined) ?? old?.system ?? (job.build?.system === 'laticrete' ? 'laticrete' : 'schluter'), rules = HEAT_RULES[system], stays = old?.system === system;
  const zones = zonesOf(job, s, keep, rules), way = wish.way === undefined ? old?.way : wish.way === 'best' ? undefined : wish.way;
  const own = wish.cables?.map(sku => { const hit = ([120, 240] as const).flatMap(v => cablesFor(c, system, v).filter(x => tight(x.sku) === tight(sku)).map(x => ({ x, v })))[0]; if (!hit) throw new Error(`There is no heating cable “${sku}” of ${rules.maker} in the catalog.`); return hit; });
  if (own && own.length > 2) throw new Error('At most two cables can be laid on one floor here. Divide a larger floor.');
  if (own && new Set(own.map(o => o.v)).size > 1) throw new Error('Two cables on one floor need the same voltage.');
  const route = routes(s, zones, way, rules), room = route.loop.length * rules.pitch, open = area(route.free), at120 = fitCables(cablesFor(c, system, 120), room, open, rules.pitch);
  // 120 V as long as one thermostat carries it.
  const volts = own?.[0]?.v ?? wish.volts ?? old?.volts ?? (at120.reduce((t, x) => t + x.amps, 0) < rules.amps ? 120 : 240), cables = own?.length ? own.map(o => o.x) : volts === 120 ? at120 : fitCables(cablesFor(c, system, 240), room, open, rules.pitch);
  const heat: Heat = { surface, system, volts, ...way ? { way } : {}, wall: wish.wall ?? old?.wall ?? startWall(job, s, zones), cables, thermostat: wish.thermostat ?? (stays ? old!.thermostat : rules.thermostat), keep };
  return withMat({ ...job, heat: [...(job.heat ?? []).filter(h => h.surface !== surface && job.surfaces.some(x => x.id === h.surface)), heat], parts: partsWith(job, c, heat, s) }, c, s, system);
}
function partsWith(job: Job, c: Catalog, heat: Heat, s: Surface): Part[] {
  const rules = HEAT_RULES[heat.system];
  const had = job.parts.filter(p => p.heat === s.id), rest = job.parts.filter(p => p.heat !== s.id), out: Part[] = [], put = (hit: { p: Product; i: Item } | null, count: number, note: string) => {
    if (!hit || !count) return; const was = had.find(p => p.sku === (hit.i.sku ?? '')) ?? job.parts.find(p => p.sku === (hit.i.sku ?? '') && p.product === hit.p.id);
    out.push({ ...asPart(c, hit.p, hit.i, newId(`heat ${hit.i.sku ?? hit.p.name}`, [...rest, ...out].map(x => x.id)), count, note), price: was?.price ?? listPartPrice(c, hit.p, hit.i), verified: was?.verified ?? false, heat: s.id });
  };
  const amps = heat.cables.reduce((t, x) => t + x.amps, 0);
  for (const [sku, all] of Map.groupBy(heat.cables, x => x.sku)) put(find(c, [rules.cables[heat.volts]], i => i.sku === sku), all.length, `Under the tile of ${s.name}. ${heat.system === 'schluter' ? 'Two floor sensors come with each cable' : 'It cannot be cut'}`);
  if (heat.cables.length) { put(find(c, rules.thermostats, i => i.sku === heat.thermostat), 1, `Warm floor of ${s.name}${heat.system === 'laticrete' ? '. One floor sensor comes with it: ask for a spare' : ''}`); const module = rules.module(heat.thermostat); if (amps >= rules.amps && module) put(find(c, [module], () => true), Math.max(1, heat.cables.length - 1), `Together the cables of ${s.name} draw more than one thermostat carries`); }
  return [...rest, ...out];
}
/** The mat that holds the cable, in the place of whatever is under the tile of that floor. One that holds it already stays. */
export function withMat(job: Job, c: Catalog, s: Surface, system: Heat['system']): Job {
  const { mats } = HEAT_RULES[system];
  const now = job.materials.find(m => m.id === s.waterproofing); if (now && mats.includes(now.product ?? '')) return job;
  const p = c.products.find(x => x.id === mats[0]), need = area(tileable(s)); if (!p) return job;
  const i = p.items.find(x => x.pack.kind === (need > 40 * SQFT_MM2 ? 'roll' : 'sheet')) ?? p.items[0], same = job.materials.find(m => m.product === p.id && m.sku === i.sku), m = same ?? asMaterial(c, p, i, newId(`schluter ${i.sku ?? p.name}`, job.materials.map(x => x.id)));
  return { ...job, materials: same ? job.materials : [...job.materials, m], surfaces: job.surfaces.map(x => x.id === s.id ? { ...x, waterproofing: m.id } : x) };
}
/** Takes the warming off a floor with all it brought, but for the mat, which does no harm: the build-up chooses it again. */
export function coldFloor(job: Job, surface: string): Job {
  const { heat = [], ...rest } = job, left = heat.filter(h => h.surface !== surface);
  return { ...rest, parts: job.parts.filter(p => p.heat !== surface), ...left.length ? { heat: left } : {} };
}
