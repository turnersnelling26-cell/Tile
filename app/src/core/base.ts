// The base of a shower as it is built: how the ready tray is cut to the floor, or how thick the mortar bed gets, where the hole for the drain goes, how high
// everything stands over the subfloor, and how the curb that is bought differs from the one that is drawn. Worked out from the drawing each time.
// How it is put together are the maker's own steps, each with its page; for a maker whose handbook was not read the sheet says so.
import { workGroups, type Work } from './amounts.ts';
import { lengthMm } from './catalog.ts';
import { cornerGlass, curbPlan, curbSize, type CurbPlan } from './curbs.ts';
import { bounds, offset, poly, type Box, type Point, type Ring } from './geometry.ts';
import { curblessOf, heightPoints, type Curbless } from './curbless.ts';
import { cutFrom, type Job, type Opening, type Part, type Surface, type Thing } from './job.ts';
import { toRoom } from './surface.ts';
import { backOf } from './things.ts';
import { inches } from './units.ts';
import { facesOf } from './wet.ts';

/** Height of the ready trays of the catalog (mm) by item number: at the high end of those with one slope, all round of those with the drain in the middle. */
export const TRAY_HIGH: Record<string, number> = {
  'KSLT 1000 S': 42, 'KSLT 1220 S': 46, 'KSLT 1395 S': 50, 'KSLT 915/1395 S': 50, 'KSLT 915/1830 S': 58, 'KSLT 965/1930 S': 60, 'KSLT 1930/965 S': 41,
  'KST 965/1525': 29, 'KST 965/1525 S': 29, 'KST 1220/1525': 28, 'KST 1220/1830': 32, 'KST 1525': 30, 'KST 965/810 BF': 23, 'KST 915 BF': 22, 'KST 965 BF': 23, 'KST 915/1220 BF': 25,
};
/** mm from one short end of a tray to its drain, midway between the long sides, by item number: the maker's list. The drain of every other point-drain tray here is in the middle. */
const DRAIN_FROM_END: Record<string, number> = { 'KST 965/1525 S': inches(10) };
/** mm: a tray that ends this little short of a wall is a matter of where exactly the drain is drawn. */
export const SHORT = inches(1);
/** How a tray with a point drain lies when its drain is under the one that is drawn: turned and swapped whichever way leaves least to fill up. `cuts` is what comes off on the left, on the right,
 *  at the entrance and at the back, less than 0 where it has to be filled up; `short` is all of that filling together. */
export function trayWay(bought: Point, sku: string | undefined, floor: Point, at: Point): { size: Point; cuts: [number, number, number, number]; short: number } {
  const end = DRAIN_FROM_END[sku ?? ''], long = bought[0] >= bought[1] ? 0 : 1, mid: Point = [bought[0] / 2, bought[1] / 2], places: Point[] = end === undefined ? [mid] : [end, bought[long] - end].map((d): Point => long ? [mid[0], d] : [d, mid[1]]);
  const ways = [false, true].flatMap(turned => places.map(p => { const [t, d]: Point[] = turned ? [[bought[1], bought[0]], [p[1], p[0]]] : [bought, p], cuts: [number, number, number, number] = [d[0] - at[0], t[0] - d[0] - (floor[0] - at[0]), d[1] - at[1], t[1] - d[1] - (floor[1] - at[1])]; return { size: t, cuts, short: cuts.reduce((sum, x) => sum + Math.max(0, -x), 0) }; }));
  return ways.reduce((best, x) => x.short < best.short - 1 ? x : best);
}
/** Fall of the trays with one slope: their heights in the list rise by 2% of their length (41 mm at 38 in, 60 mm at 76 in). */
export const TRAY_FALL = 0.02;
/** Middle of the outlet from the wall for a KERDI-LINE that stands at it (mm), and the largest hole for it: Schluter's handbook, page 31. */
const AT_WALL = 54, HOLE = inches(5);
/** mm at the drain: our own starting value, the same as the build-up counts. */
export const BED_MM = inches(1.25);
/** What comes in the box of a drain, so that it is not on the buying list a second time. */
export const IN_BOX: Record<string, string> = {
  'schluter-kerdi-line-center': 'channel support, coupling, 4 inside and 2 outside corners, 1 pipe seal, 1 valve seal',
  'schluter-kerdi-drain-flange-kit': '4 inside and 2 outside corners, 1 pipe seal, 1 valve seal', 'schluter-kerdi-drain-complete': '4 inside and 2 outside corners, 1 pipe seal, 1 valve seal',
};

export type BaseSide = { a: Point; b: Point; /** What stands there; empty at an open side. */ name: string; kind: 'wall' | 'curb' | 'open' };
export type Base = {
  id: string; name: string;
  /** All in plan, seen from above with the entrance at the bottom, from the left and lower corner of the box round the floor (mm). */
  outline: Ring; size: Point; sides: BaseSide[];
  drain: { name: string; outline: Ring; at: Point; /** Long and narrow. */ slot: boolean; /** The side it stands at. */ side: BaseSide | null;
    /** Middle of the hole through the subfloor; null where the maker's place for it was not read. */ hole: Point | null } | null;
  parts: { tray?: Part; bed?: Part; drain?: Part; grate?: Part; curb?: Part };
  /** A tray as it is bought, and what comes off (more than 0) or has to be filled up beside it (less than 0). */
  tray: { size: Point; high: number | null; cuts: { where: string; by: number }[] } | null;
  /** Height of the floor over the subfloor, without tile (mm): at the drain and at the entrance or highest edge. Null when it is not known. */
  low: number | null; high: number | null; /** How much the drawn floor falls to the drain (mm). */ fall: number;
  curb: { /** Its top. */ id: string; outline: Ring; /** Drawn: across, and the top over the floor of the shower at the entrance and over the floor outside. */ wide: number; inside: number; outside: number | null; /** What the floor outside has on the subfloor, under its tile; null when none is drawn. */ floor: number | null; /** Of the one that is bought. */ bought: { wide: number; high: number } | null;
    /** When it turns a corner: every run, the longest first, with its top in plan and how long finished glass on it is, and how they are cut when a ready curb is bought. */ corner: { runs: { id: string; label: string; outline: Ring; glass: number }[]; plan: CurbPlan | null } | null } | null;
  /** What an entrance without a curb asks for. Null when there is a curb, or no open side. */ curbless: Curbless | null;
  glass: { name: string; a: Point; b: Point; /** From its middle to the edge of the curb on the shower's side; null without a curb. */ fromCurb: number | null }[];
  /** Thickness of the board on the studs, for whoever sets the pipe before the boards are up. */ board: number;
};

const mm = (words: string | undefined): number | null => { try { return words ? lengthMm(words) : null; } catch { return null; } };
/** Two sizes at the end of a name: “KERDI-SHOWER-LTS, 76 x 38 in”. */
const twoSizes = (name: string): Point | null => { const m = /(\d+(?:\.\d+)?) x (\d+(?:\.\d+)?) in/.exec(name); return m && [inches(+m[1]), inches(+m[2])]; };
/** Thickness of a board, from its name: “KERDI-BOARD, 1/2 in thick”, “USG Durock, 1/2 in, 3 x 5 ft”. */
export const boardThick = (job: Job): number => { const p = job.parts.find(p => p.role === 'wall-board'); return p ? mm(/(\d+\/\d+ in)\b/.exec(p.name)?.[1]) ?? 0 : 0; };
export const GLASS = new Set<Thing['kind']>(['glass', 'glass-door', 'glass-slider']);
/** The two lower ends of a pane or door in plan, along the middle of its thickness. */
export function paneEnds(t: Thing): [Point, Point] {
  const back = backOf(t), end = (x: number): Point => { const [p, q] = toRoom(back, [x, 0], t.size[1] / 2); return [p, q]; };
  return [end(0), end(t.size[0])];
}

/** mm: what lies on the subfloor of the room beside a curb, under the tile: mat and board, without their thin-set, as the heights of the base are without it. Null when no such floor is drawn. */
export function floorBuild(w: Work): number | null {
  const curb = new Set(w.groups.get('curb')), pan = new Set(w.groups.get('pan')), floor = w.all.flatMap(m => curb.has(m.one.surface) ? [m.other.surface] : curb.has(m.other.surface) ? [m.one.surface] : []).find(s => s.type === 'floor' && !pan.has(s));
  if (!floor) return null;
  const board = w.job.parts.find(p => p.role === 'floor-board' && p.count > 0);
  return (w.job.materials.find(m => m.id === floor.waterproofing)?.thickness ?? 0) + (board ? mm(/(\d+\/\d+ in)\b/.exec(board.name)?.[1]) ?? 0 : 0);
}

/** Every shower floor with a drain in it. */
export function bases(job: Job, w: Work = workGroups(job)): Base[] {
  const pan = w.groups.get('pan') ?? [], tops = (w.groups.get('curb') ?? []).filter(s => Math.abs(s.place.tiltDeg) < 45), fronts = (w.groups.get('curb') ?? []).filter(s => Math.abs(s.place.tiltDeg) >= 45), curbs = new Set(w.groups.get('curb') ?? []), groups = facesOf(w, pan);
  return groups.flatMap((face): Base[] => {
    const all = face.surfaces, found = all.flatMap(s => s.openings.filter(o => o.type === 'drain').map((o): { s: Surface; o: Opening } => ({ s, o })))[0];
    if (!found) return [];
    const flat = (s: Surface, p: Point): Point => { const [x, y] = toRoom(s, p); return [x, y]; }, z = (s: Surface, p: Point) => toRoom(s, p)[2];
    const rings = all.map(s => poly(s.outline.map(p => flat(s, p)))), [ring] = all.length > 1 ? offset(offset(rings, 1), -1).map(p => p.outer) : [rings[0].outer], mine = new Set(all);
    // What stands along each side: the line two surfaces share, in plan.
    const lines = w.all.flatMap(m => { const [here, there] = mine.has(m.one.surface) ? [m.one, m.other.surface] : [null, m.other.surface]; if (!here || mine.has(there) || here.opening) return []; const at = (d: number): Point => flat(here.surface, [here.a[0] + (here.b[0] - here.a[0]) * d / here.length, here.a[1] + (here.b[1] - here.a[1]) * d / here.length]); return [{ there, mid: at(m.from + m.length / 2), long: m.length }]; });
    const sides = ring.map((a, i): BaseSide & { long: number } => {
      const b = ring[(i + 1) % ring.length], long = Math.hypot(b[0] - a[0], b[1] - a[1]), off = (p: Point) => { const t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (long * long || 1); return t < 0 || t > 1 ? Infinity : Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / (long || 1); };
      const on = lines.filter(l => off(l.mid) < 6).sort((p, q) => q.long - p.long)[0];
      return { a, b, long, name: on?.there.name ?? '', kind: !on || on.there.type === 'floor' ? 'open' : curbs.has(on.there) ? 'curb' : 'wall' };
    }).filter(x => x.long > 1);
    // Turned so that the entrance is at the bottom; without a curb the open side that lies level, before one that falls to the drain.
    const high3 = all.flatMap(s => s.outline.map(p => ({ at: flat(s, p), z: z(s, p) }))), zAt = (p: Point) => high3.reduce((n, x) => Math.hypot(x.at[0] - p[0], x.at[1] - p[1]) < Math.hypot(n.at[0] - p[0], n.at[1] - p[1]) ? x : n).z, slopes = (x: BaseSide) => Number(Math.abs(zAt(x.a) - zAt(x.b)) > 2);
    // A neo-angle shower is drawn square to its walls, with one of its straight runs at the bottom.
    const toWall = (x: BaseSide) => sides.some(y => y.kind === 'wall' && Math.abs((x.b[0] - x.a[0]) * (y.b[1] - y.a[1]) - (x.b[1] - x.a[1]) * (y.b[0] - y.a[0])) < 0.02 * Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]) * Math.hypot(y.b[0] - y.a[0], y.b[1] - y.a[1])), curbed = sides.filter(x => x.kind === 'curb'), square = curbed.filter(toWall);
    const door = (square.length ? square : curbed).sort((p, q) => q.long - p.long)[0] ?? sides.filter(x => x.kind === 'open').sort((p, q) => slopes(p) - slopes(q) || q.long - p.long)[0] ?? null, ccw = ring.reduce((t, [x, y], i) => { const [p, q] = ring[(i + 1) % ring.length]; return t + x * q - p * y; }, 0) > 0;
    const turn = door ? -Math.atan2((door.b[1] - door.a[1]) * (ccw ? 1 : -1), (door.b[0] - door.a[0]) * (ccw ? 1 : -1)) : 0, [c, n] = [Math.cos(turn), Math.sin(turn)], spin = ([x, y]: Point): Point => [x * c - y * n, x * n + y * c], zero = bounds([ring.map(spin)]), put = (p: Point): Point => { const [x, y] = spin(p); return [x - zero.x0, y - zero.y0]; };
    const size: Point = [zero.x1 - zero.x0, zero.y1 - zero.y0], turned = sides.map((x): BaseSide => ({ a: put(x.a), b: put(x.b), name: x.name, kind: x.kind }));
    const part = (role: string) => job.parts.find(p => p.role === role && p.count > 0), one = groups.length === 1, parts = one ? { tray: part('tray'), bed: part('bed'), drain: part('drain'), grate: part('grate'), curb: part('curb') } : {};

    const outline = found.o.outline.map(p => put(flat(found.s, p))), box = bounds([outline]), [dw, dh] = [box.x1 - box.x0, box.y1 - box.y0], at: Point = [(box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2], slot = Math.max(dw, dh) > 2.5 * Math.min(dw, dh), level = dw >= dh;
    // The walls a long drain can stand at run the way it does; within 1 in of one it stands at it.
    const gap = (x: BaseSide) => { const flatSide = Math.abs(x.a[1] - x.b[1]) < 5; if (!slot || flatSide !== level) return Infinity; return level ? Math.min(Math.abs(x.a[1] - box.y0), Math.abs(x.a[1] - box.y1)) : Math.min(Math.abs(x.a[0] - box.x0), Math.abs(x.a[0] - box.x1)); };
    const side = turned.filter(x => gap(x) < inches(1)).sort((p, q) => gap(p) - gap(q))[0] ?? null, S = parts.drain?.product?.startsWith('schluter') ?? false;
    const into = (x: BaseSide): Point => level ? [at[0], x.a[1] + (x.a[1] > size[1] / 2 ? -AT_WALL : AT_WALL)] : [x.a[0] + (x.a[0] > size[0] / 2 ? -AT_WALL : AT_WALL), at[1]];
    const hole = !slot ? at : S ? side?.kind === 'wall' ? into(side) : at : null;

    const heights = all.flatMap(s => s.outline.map(p => ({ z: z(s, p), at: put(flat(s, p)) }))), lowest = Math.min(...heights.map(h => h.z)), fall = Math.max(...heights.map(h => h.z)) - lowest;
    let tray: Base['tray'] = null, low: number | null = null, high: number | null = null;
    const bought = parts.tray && twoSizes(parts.tray.name);
    if (parts.tray && bought) {
      const top = TRAY_HIGH[parts.tray.sku ?? ''] ?? null, names = (x: BaseSide | undefined, words: string) => x?.name || words;
      if (slot) {
        const [across, run] = level ? size : [size[1], size[0]], off = bought[1] - run;
        tray = { size: bought, high: top, cuts: [{ where: 'ends', by: bought[0] - across }, { where: 'high', by: off }] };
        if (top !== null) { low = top - bought[1] * TRAY_FALL; high = top - Math.max(0, off) * TRAY_FALL; }
      } else {
        // The drain of the tray comes under the drain of the drawing. Either way round, whichever leaves least to fill up.
        const way = trayWay(bought, parts.tray.sku, size, at), by = way.cuts;
        const near = (test: (p: Point) => number) => turned.find(x => Math.abs(test(x.a)) < 5 && Math.abs(test(x.b)) < 5);
        tray = { size: way.size, high: top, cuts: [{ where: names(near(p => p[0]), 'left'), by: by[0] }, { where: names(near(p => p[0] - size[0]), 'right'), by: by[1] }, { where: names(near(p => p[1]), 'entrance'), by: by[2] }, { where: names(near(p => p[1] - size[1]), 'back'), by: by[3] }] };
        if (top !== null) high = top;
      }
    } else if (parts.bed) { low = BED_MM; high = BED_MM + fall; }

    const near = (s: Surface) => { const b = bounds([s.outline.map(p => put(flat(s, p)))]); return b.x0 < size[0] + inches(12) && b.x1 > -inches(12) && b.y0 < size[1] + inches(12) && b.y1 > -inches(12); }, mineTops = tops.filter(near), front = (s: Surface) => bounds([s.outline.map(p => put(flat(s, p)))]).y1, top = mineTops.sort((p, q) => Math.abs(front(p) - front(q)) < 1 ? 0 : front(p) - front(q))[0] ?? null, round = one ? cornerGlass(w) : [];
    let curb: Base['curb'] = null;
    if (top) {
      const o = top.outline.map(p => put(flat(top, p))), b = bounds([o]), foot = Math.max(...heights.filter(h => h.at[1] < inches(1)).map(h => h.z), lowest), out = fronts.find(s => { const q = bounds([s.outline.map(p => put(flat(s, p)))]); return Math.abs(q.y0 - b.y0) < 12 && Math.abs(q.y1 - b.y0) < 12; });
      curb = { id: top.id, outline: o, wide: Math.min(b.x1 - b.x0, b.y1 - b.y0), inside: Math.min(...top.outline.map(p => z(top, p))) - foot, outside: out ? bounds([out.outline]).y1 - bounds([out.outline]).y0 : null, floor: floorBuild(w), bought: parts.curb ? curbSize(parts.curb) : null, corner: round.length ? { runs: round.map(({ run, length }, i) => ({ id: run.top.id, label: 'ABCDEFGH'[i], outline: run.top.outline.map(p => put(flat(run.top, p))), glass: length })), plan: curbPlan(w) } : null };
    }
    const range: Box = { x0: -inches(12), x1: size[0] + inches(12), y0: -inches(12), y1: size[1] + inches(12) };
    const glass = job.things.filter(t => GLASS.has(t.kind)).flatMap((t): Base['glass'] => { const [a, b] = paneEnds(t).map(put) as [Point, Point], m: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (m[0] < range.x0 || m[0] > range.x1 || m[1] < range.y0 || m[1] > range.y1) return []; const inner = curb && bounds([curb.outline]); return [{ name: t.name, a, b, fromCurb: inner && Math.abs(a[1] - b[1]) < 5 && m[1] < inner.y1 && m[1] > inner.y0 ? inner.y1 - m[1] : null }]; });
    return [{ id: face.id, name: face.name, outline: ring.map(put), size, sides: turned, drain: { name: found.o.name, outline, at, slot, side, hole }, parts, tray, low, high, fall, curb, curbless: curb ? null : curblessOf(w, face, { low, high, fall, parts, tray, drain: null }, side?.kind === 'open'), glass, board: job.build?.walls === 'studs' ? boardThick(job) : 0 }];
  });
}
export const HOLE_MOST = HOLE;

/** How the boards of a wall reach past the drawn wall, which ends at the base and at the boards of its neighbors. In the coordinates of the wall (mm). */
export type Reach = { /** What its boards cover. */ outline: Ring; /** Between the bare studs, from the subfloor up. */ frame: Box; /** Its boards run into the corner behind those of its neighbor, on the left and on the right. */ behind: [boolean, boolean] };
const reaches = new WeakMap<Work, Map<string, Reach>>();
/** Schluter puts the walls up before the base (handbook, page 22), measures the drain from their face (page 31) and beds the curb against them (page 34). So the boards go down to
 *  the subfloor, and the curb stands between them. Which wall goes first is not said: the one between two others is our choice. Empty where that order was not read, or the heights are not known. */
export function boardsFirst(w: Work): Map<string, Reach> {
  const had = reaches.get(w); if (had) return had;
  const out = new Map<string, Reach>(); reaches.set(w, out);
  const { job } = w, thick = boardThick(job), walls = (w.groups.get('wet-walls') ?? []).filter(s => s.type === 'wall' && Math.abs(s.place.tiltDeg - 90) < 1);
  if (job.build?.walls !== 'studs' || !thick || !walls.length) return out;
  const all = bases(job, w), [b] = all; if (all.length !== 1 || !baseSteps(b) || (b.low ?? b.high) === null) return out;
  const pan = w.groups.get('pan') ?? [], under = new Set([...pan, ...w.groups.get('curb') ?? []]), levels = pan.flatMap(s => s.outline.map(p => toRoom(s, p)[2])), /* of a tray that falls to its middle only the height of the edge is known */ subfloor = b.low !== null ? Math.min(...levels) - b.low : Math.max(...levels) - b.high!;
  const met = walls.map(s => {
    const x = bounds([s.outline]), here = w.all.flatMap(m => m.corner !== 'inside' ? [] : m.one.surface === s ? [[m.one, m.other.surface] as const] : m.other.surface === s ? [[m.other, m.one.surface] as const] : []).filter(([one]) => !one.opening);
    const end = (at: number) => here.find(([one, other]) => walls.includes(other) && Math.abs(one.a[0] - at) < 2 && Math.abs(one.b[0] - at) < 2)?.[1] ?? null;
    return { s, x, next: [end(x.x0), end(x.x1)] as const, low: new Set(here.filter(([one, other]) => under.has(other) && Math.abs(one.a[0] - one.b[0]) > 1).map(([one]) => one.side)) };
  });
  const first = new Set<Surface>(); for (const m of met.toSorted((p, q) => q.next.filter(Boolean).length - p.next.filter(Boolean).length || (q.x.x1 - q.x.x0) - (p.x.x1 - p.x.x0))) if (m.next.some(Boolean) && !m.next.some(n => n && first.has(n))) first.add(m.s);
  for (const { s, x, next, low } of met) {
    if (!low.size) continue;
    const foot = subfloor - s.place.z, n = s.outline.length, ring: Point[] = [];
    // Every run of sides that stand on the base or the curb goes straight down to the subfloor, with the short upright ones between them.
    const down = s.outline.map((a, i) => low.has(i) || Math.abs(a[0] - s.outline[(i + 1) % n][0]) < 1 && low.has((i + 1) % n) && low.has((i + n - 1) % n)), start = down.findIndex((d, i) => d && !down[(i + n - 1) % n]); if (start < 0) continue;
    for (let k = 0; k < n; k++) { const i = (start + k) % n, was = down[(i + n - 1) % n], p = s.outline[i]; if (!was || !down[i]) ring.push(was !== down[i] ? [p[0], foot] : p); }
    // An end of the run that is a corner of the wall went down whole; where the wall steps up beside it, such as at a bench, the step stays.
    const inner = s.outline.flatMap((p, i): [Point, number][] => { const was = down[(i + n - 1) % n]; return was !== down[i] && p[0] > x.x0 + 1 && p[0] < x.x1 - 1 ? [[p, i]] : []; });
    for (const [p, i] of inner) { const at = ring.findIndex(q => q[0] === p[0] && q[1] === foot); ring.splice(down[i] ? at : at + 1, 0, p); }
    const behind = next.map(o => !!o && first.has(s)) as [boolean, boolean];
    out.set(s.id, { outline: ring.map(([u, v]): Point => [behind[0] && u < x.x0 + 1 ? u - thick : behind[1] && u > x.x1 - 1 ? u + thick : u, v]), behind, frame: { x0: x.x0 - (next[0] ? thick : 0), x1: x.x1 + (next[1] ? thick : 0), y0: foot, y1: x.y1 } });
  }
  return out;
}
/** The floor from stud to stud: the board on each wall stands on it. */
export const betweenStuds = (b: Base): Point => { const walls = (i: 0 | 1) => b.sides.filter(s => s.kind === 'wall' && Math.abs(s.a[i] - s.b[i]) < 5).length; return [b.size[0] + b.board * walls(0), b.size[1] + b.board * walls(1)]; };

/** Whether the curb is drawn otherwise than the ready one stands: `wide` across, `inside` over the shower floor, `outside` over the floor of the room. The last two only for Schluter's, which
 *  stands on the subfloor beside the tray (page 34). Where others stand was not read. */
export function curbOff(b: Base): { wide: boolean; inside: boolean; outside: boolean } {
  const { curb, high: base } = b, S = b.parts.curb?.product?.startsWith('schluter') ?? false; if (!curb?.bought) return { wide: false, inside: false, outside: false };
  const { wide, high } = curb.bought;
  return { wide: Math.abs(wide - curb.wide) > 3, inside: S && base !== null && Math.abs(high - base - curb.inside) > 6, outside: S && curb.outside !== null && Math.abs(high - (curb.floor ?? 0) - curb.outside) > 6 };
}

/** mm: how high one steps over the curb with all tile on, from the tile of the floor outside. Null when no floor or no tile is drawn there, or the curb has none. The thin-set under both is taken as equal. */
export function stepOver(job: Job, b: Base): number | null {
  const { curb } = b; if (!curb || curb.floor === null) return null;
  const top = curb.bought && b.parts.curb?.product?.startsWith('schluter') ? curb.bought.high - curb.floor : curb.outside, w = workGroups(job), pan = new Set(w.groups.get('pan')), curbs = new Set(w.groups.get('curb'));
  const floor = w.all.flatMap(m => curbs.has(m.one.surface) ? [m.other.surface] : curbs.has(m.other.surface) ? [m.one.surface] : []).find(s => s.type === 'floor' && !pan.has(s));
  const thick = (id: string | undefined): number | null => { const l = job.layers.find(l => l.surface === id && l.type === 'field'); return l ? Math.max(...cutFrom(l).map(m => job.materials.find(x => x.id === m)!.thickness)) : null; }, over = thick(curb.id), under = thick(floor?.id);
  return top === null || over === null || under === null ? null : top + over - under;
}
/** What a slanted entrance cuts off the corner of the floor, along the front and along the side (mm). Null when the floor has none. */
export function slantOf(b: Base): Point | null { const x = b.sides.find(s => s.kind !== 'wall' && Math.abs(s.a[0] - s.b[0]) > 20 && Math.abs(s.a[1] - s.b[1]) > 20); return x ? [Math.abs(x.a[0] - x.b[0]), Math.abs(x.a[1] - x.b[1])] : null; }
/** What differs between the base as it is bought and as it is drawn, or is still open. `len` writes a length. */
export function basePoints(b: Base, len: (mm: number) => string): string[] {
  const out: string[] = b.curbless ? heightPoints(b.curbless, len) : [], { curb } = b;
  if (!b.parts.tray && !b.parts.bed) out.push('Neither a tray nor a mortar bed is chosen.');
  const gaps = b.tray && b.drain && !b.drain.slot ? b.tray.cuts.filter(c => c.by < -SHORT) : [];
  if (gaps.length) out.push(`With its drain under the one that is drawn, the tray ends short of the floor: ${gaps.map(g => `${len(-g.by)} at “${g.where}”`).join(', ')}. Fill that up in the slope of the tray, or choose a tray with its drain in another place, or a mortar bed.`);
  const slant = slantOf(b); if (slant && b.parts.tray) out.push(`The entrance is slanted: cut the corner off the tray from a point ${len(slant[0])} from it along the front to one ${len(slant[1])} from it along the side. A tray that falls to its middle is lower halfway along that cut than at its ends, so level its edge under the curb with mortar, and ask the maker whether this tray may be cut that way.`);
  if (!b.parts.drain) out.push('No drain is chosen. Its hole and flange decide the rest.');
  if (b.drain && !b.drain.hole) out.push('Where the outlet of this drain sits was not read. Take it from the drain itself before the hole is cut.');
  const first = b.board > 0 && (b.low ?? b.high) !== null && !!baseSteps(b);
  if (b.board && b.low !== null && b.high !== null && !first) { const open = betweenStuds(b); out.push(`The board list ends at the top of the base, ${len(b.low)} to ${len(b.high)} over the subfloor. Settle this before cutting: let the boards run down to the subfloor, or let the base run under them, ${len(open[0])} × ${len(open[1])}.`); }
  if (b.drain?.hole && b.drain.side?.kind === 'wall' && b.drain.slot) {
    const { hole, at, side } = b.drain, level = Math.abs(side!.a[1] - side!.b[1]) < 5 ? 1 : 0, [out1, mid] = [Math.abs(hole![level] - side!.a[level]), Math.abs(at[level] - side!.a[level])];
    if (Math.abs(out1 - mid) > 3) out.push(`The middle of the grate is drawn ${len(mid)} from the board, and the handbook puts the outlet ${len(out1)} from it. Cut the hole by the handbook. Then lay the grate in the channel and measure from the board to its edges before any tile beside it is cut.`);
  }
  if (first && b.drain?.hole && b.drain.side?.kind === 'wall') { const level = Math.abs(b.drain.side.a[1] - b.drain.side.b[1]) < 5 ? 1 : 0, under = HOLE / 2 - Math.abs(b.drain.hole[level] - b.drain.side.a[level]); if (under > 1) out.push(`A hole of the full ${len(HOLE)} would reach ${len(under)} under the board that is up already. Keep it smaller on that side.`); }
  if (b.drain?.hole && b.parts.drain?.product?.startsWith('schluter')) out.push('The size of the waste pipe and the way the joists run are not in this job. Find both before the hole is cut: the coupling has to fit the pipe, and a joist under the hole is for a carpenter to move or frame round.');
  if (curb?.bought) {
    // Schluter's curb stands on the subfloor beside the tray (page 34). Where others stand was not read.
    const S = b.parts.curb?.product?.startsWith('schluter');
    const { wide, high } = curb.bought, off = curbOff(b);
    if (off.wide) out.push(`The curb that is bought is ${len(wide)} wide, and the drawing has ${len(curb.wide)}. Cut the tile on it to the real one.`);
    if (b.board && S && !first) out.push(`The board list cuts the side boards round the curb as it is drawn. Cut them to the real one, ${len(wide)} wide and ${len(high)} over the subfloor, or leave them whole and set the curb between them.`);
    if (off.inside) out.push(`On the shower’s side the curb stands about ${len(high - b.high!)} over the base, and the drawing has ${len(curb.inside)}. Cut that tile, and the tile of the walls beside and over the curb, when the curb stands.`);
    if (off.outside) out.push(`On the outside the curb stands ${len(high)} over the bare subfloor, less what lies on the floor there, and the drawing has ${len(curb.outside!)}. Cut that tile when the curb stands.`);
    if (S && b.high !== null && !off.wide && !off.inside && !off.outside) { out.push('The curb is drawn as it is bought. The thin-set under curb, base and mats is not counted, so measure the curb when it is set, before you cut the tile that meets it.'); if (curb.floor === null) out.push('No floor is drawn outside the curb. That side goes down to the bare subfloor here, so take off what will lie on it before you cut its tile.'); }
  } else if (curb && !b.parts.curb) out.push(`No ready curb is chosen. It is drawn ${len(curb.wide)} wide, with its top ${len(curb.inside)} over the shower floor, both without tile.`);
  if (curb?.corner) out.push(`The glass turns a corner here, and no ready one is in the catalog: a glass shop makes it to measure. Along the middle of the curb, from the finished wall to the corner of the glass, it is about ${curb.corner.runs.map(r => `${len(r.glass)} on curb ${r.label}`).join(' and ')} in the drawing. The shop measures again when the tile is on.`);
  return out;
}

const HANDBOOK = 'Schluter Shower System Installation Handbook, 04/2026';
/** The order of work and its source. Sizes come from the plan. Null when the maker's instructions were not read. */
export function baseSteps(b: Base): { steps: string[]; source: string } | null {
  const { parts, drain } = b;
  if (!drain || !parts.drain?.product?.startsWith('schluter') || !(parts.tray?.product?.startsWith('schluter') || parts.bed)) return null;
  const mortar = 'Schluter thin-set (SET, ALL-SET or FAST-SET) or an unmodified one', trowel = 'a 1/4 x 3/8 in or 3/8 x 3/8 in square- or U-notched trowel', out: string[] = [];
  if (b.board && (b.low ?? b.high) !== null) out.push('Framing, pipes and solid wood first, then the boards of the walls, down to the subfloor: the walls may be finished before the base is built (page 22), and the hole for the drain is measured from the face of the board (page 31). The board sheet says which wall goes first.');
  out.push('Check that the subfloor is clean, even and firm. Level it now: not after the tray is down (pages 7 and 33).');
  out.push('Cut the hole for the drain with the template that comes with it: at most 5 in across, so that the tile stays supported (pages 24 and 31). Fill a box-out in a slab with dry-pack or concrete round the pipe.');
  if (drain.slot) {
    out.push('Dry-fit channel support, channel, pipe and tray before any mortar.');
    if (drain.side) out.push('At a wall, cut the marked part off the channel support (page 31).');
    out.push(`Bed the channel support in ${mortar}, comb mortar on top of it and press the channel in, so that its flange is held all along. Check that it is level (page 31).`);
    out.push('With no way to the pipe from below, glue and join the pipe in the same step (page 31). Have the joint tested for leaks before going on, where you can.');
  } else out.push('Dry-fit drain, pipe and base before any mortar.');
  if (parts.tray) {
    if (drain.slot) out.push(`Cut the tray as drawn: at the wall cut its thicker end only, so that it meets the drain flush. Notch its flat end round the channel support (page 33).`, `Comb ${mortar} on the floor with ${trowel}. Slide the tray under the edge of the channel, flush with the support, and bed it (page 33).`);
    else out.push('Cut the tray as drawn. Schluter would have it cut alike on all sides, so that its edge is level all round (page 24).', `Comb ${mortar} on the floor with ${trowel} and bed the tray in it (page 24).`);
    out.push('Lay cardboard over the tray, walk on it, lift an edge to see that its back is covered all over, and bed it again (page 24).');
    if (b.tray?.cuts.some(c => c.by < -1)) out.push('Fill what the tray does not reach with dry-pack mortar, and cover that with KERDI (page 33).');
    if (!drain.slot) out.push('With a way to the pipe from below: fill the step in the tray with thin-set and press the drain in, its flange held all round. Without one: set drain and pipe first, on the middle piece of the tray bedded in thin-set (pages 24 and 29).');
  } else if (drain.slot) out.push('Set a screed opposite the channel, fill up with mortar and draw it off at 1/4 in per foot, by the flange of the channel and the screed (page 33).');
  else out.push('Pack mortar under the drain and press it in level, held all round: at least 1 in thick at the edge of its flange over wood, 3/4 in over concrete (page 26).', 'Set a screed flush with the flange and draw the bed off at 1/4 in per foot (page 26).');
  const turned = b.curb?.corner?.plan;
  if (parts.curb) out.push(`${turned ? 'Cut the runs of the curb to length with a knife, as on the plan.' : 'Cut the curb to length with a knife, to stand between the boards of the walls.'} Comb the same mortar on the floor, the edge of the base and the walls, press the curb in and look under it (page 34). Its top is level: give the tile on it a fall into the shower with the mortar.`);
  const miter = turned?.corners.find(c => c.miter)?.miter; if (parts.curb && miter) out.push(`Where two runs meet at the slanted entrance, cut both ends ${miter}° from square, comb the same mortar on them and press them together. This is our own choice: we have read no maker’s drawing of it. Seal the joint over the top and down the outside with KERDI-BAND, and put the ready corners for a slanted curb on it. The tile on top is mitered there.`);
  else if (parts.curb && turned) out.push(`${turned.corners.map(c => `Where curb ${c.butts.label} butts against curb ${c.past.label}, comb the same mortar on its end too and press the two together.`).join(' ')} Which one goes through is our own choice: we have read no maker’s drawing of a curb that turns a corner. Seal the joint over the top and down the outside with KERDI-BAND, and put a ready outside corner on the corner. The tile on top is mitered there.`);
  if (b.curbless) out.push('At the entrance the floor of the room comes up to the base. Seal the joint between them with KERDI-BAND, before the water test (all seams: handbook of 10/2024, page 15).');
  if (drain.slot) out.push('Pull the film off the channel, block the pipe with tape or a cloth, and bond the KERDI collar of the channel to the base and the walls. At the walls it is cut and folded (page 34). It takes the place of the band along the channel.');
  else out.push('Bond the KERDI collar over the flange and the step with thin-set; on a stainless steel flange with KERDI-FIX, at least 1 in wide (page 30).');
  if (parts.bed) out.push('Cover the bed with KERDI as soon as it can be walked on (page 34).');
  out.push(`${parts.curb ? 'Seal curb, base and walls' : 'Seal base and walls'} to each other with KERDI-BAND and the ready corners, as on the waterproofing sheets (page 34). Then the water test, at least 24 hours later (page 7).`);
  out.push(drain.slot ? 'With the tile, bed the frame of the grate in the channel and set it flush with the tile by its height screws. Take the screws and foam out when the mortar has set, usually within 24 hours (page 35).' : 'With the tile, fill the step of the flange with thin-set, bed the grate in it and press it flush with the tile (page 30).');
  return { steps: out, source: HANDBOOK };
}
