// Glass made to measure: what a glass shop has to know of every opening of a shower, and of the front rim of a tub between tiled walls, to say a price, and which of it was taped, is only drawn, or is not known.
// Everything is seen from the room, standing outside and looking in, because that is how glass shops draw it. Sizes go to the finished tile. Nothing here is a rule of
// the trade or a maker's value: thickness, gaps, hinges and seals are the shop's to say.
import { workGroups, type Work } from './amounts.ts';
import { GLASS, paneEnds } from './base.ts';
import { cornerGlass, curbRuns, dot, isFlat } from './curbs.ts';
import { FAMILY_COLORS, familyOf, SLOTS, type SlotId } from './fixtures.ts';
import { bounds, type Point } from './geometry.ts';
import { contains } from './layout.ts';
import { newId, type GlassOrder, type Job, type Part, type Surface, type Thing } from './job.ts';
import { sidesOf } from './sides.ts';
import { showerSurfaces } from './steam.ts';
import { isCeiling, toRoom, type Vec3 } from './surface.ts';
import { backOf, faceOf, onSurface, PRESETS } from './things.ts';
import { formatCut, inches, tidy } from './units.ts';
import { entrances, facesOf } from './wet.ts';

/** `taped` was measured on site; `typed` was decided, such as the height; `worked out` follows from something taped and something drawn; `drawn` is only the drawing. */
export type How = 'taped' | 'typed' | 'worked out' | 'drawn' | 'unknown';
export type Size = { mm: number | null; how: How };
export type EndName = 'left' | 'right';
export type End = {
  /** A wall or the side of a bench; another pane that it meets at a corner; or nothing. */ kind: 'wall' | 'corner' | 'open'; /** What stands there, or the opening round the corner. */ name: string; wall: Surface | null; /** Between this glass and the glass it meets, measured inside the shower, in degrees: 90 at a square corner, 135 in most neo-angle showers. */ angle: number | null;
  /** How far out of plumb, above 0 when the top leans over the opening and makes it narrower: `mm` over an upright length of `over`. */ lean: Size & { over: number };
  /** How high the wall goes when the glass goes higher (mm over the bottom of the glass). */ stops: number | null;
  /** Something lower stands in front of the wall, such as a bench: the glass is cut out round it. */ notch: { name: string; wide: number; high: number } | null;
  /** The middle of the wood behind the edge of the glass, from the nearer upright end of the wall, seen from inside the shower (mm); null right at that end, as at a floor without a curb. */ wood: { from: EndName; at: number | null; why: 'hinges' | 'edge' | 'maybe' } | null;
};
export type GlassOpening = {
  id: string; name: string; surface: Surface; side: number; curb: boolean; typed: GlassOrder | null; /** The middle of the glass at the bottom, on the bare curb or floor or on the rim of the tub. */ mid: Vec3;
  /** For glass on the front rim of a tub: how wide that rim is, and at which end the shower head is. */ tub: { rim: Size; head: { at: EndName | 'back' | null; how: How } } | null;
  /** The shop is to make glass for it: it was typed in, a pane is drawn that is no ready one, or the glass turns a corner, which no maker of the catalog sells. */ wanted: boolean;
  use: 'door' | 'slider' | 'fixed' | 'none' | null; /** Whether that was only read off the drawing. */ useDrawn: boolean;
  width: { bottom: Size; middle: Size; top: Size }; /** The width with what a bench or low wall takes of it at the bottom: how far the glass goes above them. */ all: number; height: Size; /** How high it is drawn: the height, or a sketch while that is not decided. */ shown: number; /** From the finished curb or floor to the finished ceiling over it (mm); null when none is drawn. */ ceiling: number | null;
  /** How much higher the right end lies than the left, and the edge towards the room than the edge towards the shower, `deep` mm apart (0: not known). */ slope: { along: number; across: number; deep: number; how: { along: How; across: How } };
  ends: Record<EndName, End>; hinge: EndName | null;
  /** The door, or the one pane where there is no door, and where it starts from the left; what is left on both sides is fixed glass beside a door, and open beside a pane. */ pane: { width: Size; from: number | null; left: number; right: number } | null;
  /** Glass that is a thing of its own there, ready or drawn by hand. */ there: Thing[]; /** Its left end at the finished wall, on the finished curb, floor or rim; to the right and out to the room, seen from outside. */ line: { left: Vec3; r: Vec3; n: Vec3 };
  top: 'open' | 'transom' | 'closed' | null; steam: boolean; around: string; metal: string; /** What has to be settled or measured. */ points: string[];
};

/** Length of a usual level, for how far a wall is out of plumb where nothing else was typed (6 ft). */
export const LEVEL = inches(72);
/** Our own: a wall that starts this near the end of the curb or floor closes the opening (mm), and a bench is no deeper than this. */
const CLOSE = 40, BENCH = 1000;
/** How far inside the edge of a floor without a curb the ends are looked for, so that walls which stop at that edge count (mm). */
const INSIDE = 12;
/** Nothing is drawn of a height that was not decided; this is only how far up the drawing goes then. */
export const PICTURE = inches(76);

export const readyDoor = (job: Job): Part | null => job.parts.find(p => p.fixture?.slot === 'shower-door' && p.count > 0) ?? null;
/** The finish that the fixtures of the job have, in their maker's words. */
export const metalOf = (job: Job): string => [...new Set(job.parts.filter(p => p.fixture && p.count > 0 && p.fixture.slot in SLOTS && !('own' in SLOTS[p.fixture.slot as SlotId]) && familyOf(p.fixture.finish)).map(p => p.fixture!.finish))].join(', ');

const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], go = (p: Vec3, d: Vec3, t: number): Vec3 => [p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t];
const outOf = (s: Surface): Vec3 => minus(toRoom(s, [0, 0], 1), toRoom(s, [0, 0]));
/** Height of a flat surface over a spot of the plan. */
const heightAt = (s: Surface, [x, y]: Vec3): number => { const o = toRoom(s, [0, 0]), n = outOf(s); return o[2] - (n[0] * (x - o[0]) + n[1] * (y - o[1])) / n[2]; };
const over = (s: Surface, p: Vec3): boolean => { const [u, v] = onSurface(s, [p[0], p[1], heightAt(s, p)]); return contains([s.outline], [u, v]); };
/** Out of plumb for each mm of height, as drawn. */
const drawnLean = (s: Surface): number => { const t = Math.tan((s.place.tiltDeg - 90) * Math.PI / 180); return Math.abs(t) < 1e-6 ? 0 : t; };

type Line = { surface: Surface; side: number; curb: boolean; name: string; /** The middle of the glass at the bottom, on the bare curb or floor. */ mid: Vec3; /** To the right, seen from outside, and from the shower to the room. */ r: Vec3; n: Vec3; /** From the middle to its ends (mm). */ ends: Record<EndName, number>; slope: Omit<GlassOpening['slope'], 'how'>; /** On the front rim of a tub. */ tub?: true };
/** Where glass can stand: over the middle of every run of a curb, and along every open side of a floor without one. A string says why the app cannot tell. */
function linesOf(w: Work): Line[] | string {
  const tops = (w.groups.get('curb') ?? []).filter(isFlat), out: Line[] = [];
  const right = (n: Vec3): Vec3 => [-n[1], n[0], 0];
  if (tops.length) {
    const runs = curbRuns(w); if (typeof runs === 'string') return runs;
    for (const c of runs) {
      const r = right(c.n), s = Math.sign(dot(r, c.t)), at = (i: 0 | 1) => (c.ends[i] + c.inner[i]) / 2, m = (at(0) + at(1)) / 2, q = (c.q[0] + c.q[1]) / 2, half = Math.abs(at(1) - at(0)) / 2;
      const spot = (u: number, v: number): Vec3 => { const p: Vec3 = [c.n[0] * v + c.t[0] * u, c.n[1] * v + c.t[1] * u, 0]; return [p[0], p[1], heightAt(c.top, p)]; }, [a, b] = [spot(at(0), q), spot(at(1), q)];
      out.push({ surface: c.top, side: 0, curb: true, name: c.top.name.replace(/, top$/, ''), mid: spot(m, q), r, n: c.n, ends: { left: half, right: half }, slope: { along: tidy(s * (b[2] - a[2])), across: tidy(spot(m, c.q[1])[2] - spot(m, c.q[0])[2]), deep: Math.abs(c.q[1] - c.q[0]) } });
    }
  }
  for (const face of facesOf(w, w.groups.get('pan') ?? [])) for (const e of entrances(w, face)) {
    const [a, b] = [toRoom(e.on, e.a), toRoom(e.on, e.b)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), t: Vec3 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l, 0], mid = go(a, minus(b, a), 0.5), inner = bounds([e.on.outline]);
    const side: Vec3 = [-t[1], t[0], 0], into = minus(toRoom(e.on, [(e.a[0] + e.b[0]) / 2 + e.inward[0], (e.a[1] + e.b[1]) / 2 + e.inward[1]]), mid), n: Vec3 = dot(side, into) < 0 ? side : [t[1], -t[0], 0], r = right(n), s = Math.sign(dot(r, t)), deep = Math.min(304.8, inner.x1 - inner.x0, inner.y1 - inner.y0);
    const near = sidesOf(e.on).filter(x => !x.opening).map(x => ({ x, d: Math.abs((e.a[0] - x.a[0]) * x.inward[0] + (e.a[1] - x.a[1]) * x.inward[1]) + Math.abs((e.b[0] - x.a[0]) * x.inward[0] + (e.b[1] - x.a[1]) * x.inward[1]) })).sort((p, q) => p.d - q.d)[0].x;
    out.push({ surface: e.on, side: near.side + 1, curb: false, name: face.name.replace(/ floor$/, ' entrance'), mid: go(mid, n, -INSIDE), r, n, ends: { left: l / 2, right: l / 2 }, slope: { along: tidy(s * (b[2] - a[2])), across: tidy(mid[2] - heightAt(e.on, go(mid, n, -deep))), deep } });
  }
  return out;
}

/** Said where the walls of a tub are drawn, but not so that its front can be told. */
export const TUB_FIRST = 'The app cannot tell where the front of the tub is, and the glass stands on its rim. Put a bathtub into the drawing.';
/** Our own: how far over the rim of a tub its walls are looked for, because tile may start up to an inch above it; and how high a rim can be over the floor, to tell a tub from other wet walls (mm). */
const OVER_RIM = 30, RIM_HIGH = [250, 800] as const;
type TubBox = { name: string; /** The middle of the wall side of the tub at the height of its rim, and out from there into the room. */ back: Vec3; n: Vec3; wide: number; deep: number };
const rightOf = (n: Vec3): Vec3 => [-n[1], n[0], 0], lifted = (p: Vec3): Vec3 => [p[0], p[1], p[2] + OVER_RIM], freeStanding = (words: string) => /free-?standing|claw-?foot/i.test(words);
/** Tubs that are drawn; without one, the place that the walls of a surround leave for it: their tile starts at its rim, and as far out as it does the tub goes. */
function tubBoxes(job: Job, wet: Surface[]): TubBox[] {
  const tubs = job.things.filter(t => t.kind === 'tub');
  if (tubs.length) return tubs.filter(t => !freeStanding(`${t.name} ${job.parts.find(p => p.id === t.part)?.name ?? ''}`)).map(t => { const b = backOf(t), at = (out: number) => toRoom(b, [t.size[0] / 2, t.size[2]], out), [p, q] = [at(0), at(1)]; return { name: t.name, back: p, n: [q[0] - p[0], q[1] - p[1], 0], wide: t.size[0], deep: t.size[1] }; });
  if (job.parts.some(p => p.fixture?.slot === 'tub' && p.count > 0 && freeStanding(p.name))) return [];
  const flat = job.surfaces.filter(isFlat), found = wet.filter(s => Math.abs(s.place.tiltDeg - 90) < 1).flatMap(s => {
    const b = bounds([s.outline]), back = toRoom(s, [(b.x0 + b.x1) / 2, b.y0]), n = outOf(s), z = back[2]; if (z < RIM_HIGH[0] || z > RIM_HIGH[1] || flat.some(f => over(f, go(back, n, 100)) && Math.abs(heightAt(f, go(back, n, 100)) - z) < 60)) return [];
    const r = rightOf(n), ends = [r, [-r[0], -r[1], 0] as Vec3].flatMap(way => { const e = hit(job, wet, lifted(go(back, n, 100)), way, (b.x1 - b.x0) / 2 + CLOSE); return e && e.square > 0.98 ? [e.s] : []; });
    // The foot of a side wall that lies on the rim, from the back wall to the front of the tub.
    const deep = Math.max(0, ...ends.flatMap(e => e.outline.flatMap((p, i) => { const [u, v] = [toRoom(e, p), toRoom(e, e.outline[(i + 1) % e.outline.length])], [d, f] = [u, v].map(x => dot(minus(x, back), n)); return Math.abs(u[2] - z) < 2 && Math.abs(v[2] - z) < 2 && Math.min(Math.abs(d), Math.abs(f)) < CLOSE ? [Math.max(d, f)] : []; })));
    return deep > RIM_HIGH[0] ? [{ s, ends, box: { name: 'Bathtub', back, n, wide: b.x1 - b.x0, deep } }] : [];
  }).sort((p, q) => q.ends.length - p.ends.length || q.box.wide - p.box.wide);
  const taken = new Set<Surface>(); return found.flatMap(f => { if (taken.has(f.s) || f.ends.some(e => taken.has(e))) return []; for (const x of [f.s, ...f.ends]) taken.add(x); return [f.box]; });
}
/** Along the front rim of every tub that stands between tiled walls. The width of the rim is only known once it was measured; until then the glass is looked for at its front edge. */
function tubLines(job: Job, upright: Surface[]): Line[] {
  const wet = upright.filter(s => s.wet), out: Line[] = [];
  for (const { name, back, n, wide: W, deep: D } of tubBoxes(job, wet)) {
    const r = rightOf(n), spot = (far: number): Vec3 => go(back, n, far), front = lifted(spot(D - INSIDE)), ends = [r, [-r[0], -r[1], 0] as Vec3].map(way => hit(job, wet, front, way, W / 2 + CLOSE));
    const surface = (hit(job, wet, lifted(spot(D / 2)), [-n[0], -n[1], 0], D / 2 + CLOSE) ?? ends.find(e => e))?.s; if (!surface || !ends.some(e => e) || out.some(l => l.surface === surface)) continue;
    const rim = job.glass?.find(g => g.surface === surface.id && g.side === 0)?.rim ?? null;
    out.push({ surface, side: 0, curb: false, name, mid: spot(D - (rim === null ? INSIDE : rim / 2)), r, n, ends: { left: W / 2, right: W / 2 }, slope: { along: 0, across: 0, deep: rim ?? 0 }, tub: true });
  }
  return out;
}

type Hit = { s: Surface; /** To its finished tile (mm). */ far: number; at: Vec3; /** How square the glass meets it. */ square: number };
/** The first upright surface the glass runs into at this height. */
function hit(job: Job, walls: Surface[], from: Vec3, way: Vec3, most: number): Hit | null {
  let best: Hit | null = null;
  for (const s of walls) {
    const n = outOf(s), d = dot(way, n); if (d > -0.5) continue;
    const t = dot(minus(toRoom(s, [0, 0]), from), n) / d; if (!(t > 1) || t > most || best && t >= best.far) continue;
    const at = go(from, way, t), [u, v] = onSurface(s, at); if (![0, -8, 8].some(x => contains([s.outline], [u + x, v]))) continue;
    best = { s, far: t - faceOf(job, s) / -d, at, square: -d };
  }
  return best;
}

export const glassId = (g: Pick<GlassOrder, 'surface' | 'side'>): string => g.side ? `${g.surface}:${g.side}` : g.surface;
/** Every opening of the showers of the job. A string says why there is none the app can work with. */
export function glassOpenings(job: Job, w: Work = workGroups(job)): GlassOpening[] | string {
  const upright = job.surfaces.filter(s => Math.abs(s.place.tiltDeg - 90) < 20 && !(w.groups.get('curb') ?? []).includes(s)), shower = w.groups.has('pan') || w.groups.has('curb'), tubs = tubLines(job, upright), open = shower ? linesOf(w) : [];
  if (typeof open === 'string' && !tubs.length) return open;
  const lines = [...typeof open === 'string' ? [] : open, ...tubs];
  if (!lines.length) return shower ? 'The shower has no open side: no glass is needed.' : w.groups.has('wet-walls') && !job.things.some(t => t.kind === 'tub') ? TUB_FIRST : 'There is no shower in this job, and no tub between tiled walls.';
  const flat = job.surfaces.filter(isFlat), ceilings = job.surfaces.filter(isCeiling), steamed = new Set(job.surfaces.some(s => s.steam) ? showerSurfaces(job).filter(s => s.steam).map(s => s.id) : []);
  const ready = readyDoor(job), turns = cornerGlass(w).length > 0, metal = metalOf(job), len = (n: number) => formatCut(n, job.units);
  return lines.map((l): GlassOpening => {
    const typed = job.glass?.find(g => g.surface === l.surface.id && g.side === l.side) ?? null, z0 = l.mid[2] + (l.tub ? 0 : faceOf(job, l.surface)), foot = l.tub ? OVER_RIM : 3;
    const roofs = ceilings.filter(s => over(s, l.mid)).map(s => heightAt(s, l.mid) - faceOf(job, s) - z0).filter(h => h > 0), ceiling = roofs.length ? tidy(Math.min(...roofs)) : null;
    const height: Size = typed?.height ? { mm: typed.height, how: 'typed' } : { mm: null, how: 'unknown' }, H = height.mm, sides = l.tub ? [l.r, [-l.r[0], -l.r[1], 0] as Vec3].flatMap(way => hit(job, upright, lifted(l.mid), way, l.ends.left + CLOSE)?.s ?? []) : [], shown = H ?? Math.min(ceiling ?? PICTURE, PICTURE, /* tile over a tub often ends below that */ ...sides.map(s => Math.max(...s.outline.map(p => toRoom(s, p)[2])) - l.mid[2] - 100).filter(h => h > 300));
    // ---- The two ends ----
    const probe = (e: EndName, h: number, most = l.ends[e] + BENCH) => hit(job, upright, [l.mid[0], l.mid[1], l.mid[2] + Math.max(h, foot)], e === 'right' ? l.r : [-l.r[0], -l.r[1], 0], most);
    const look = (e: EndName) => {
      const low = probe(e, foot, l.ends[e] + CLOSE), way: Vec3 = e === 'right' ? l.r : [-l.r[0], -l.r[1], 0];
      if (!low) return { low, wall: null as Hit | null, notch: null as End['notch'], stops: null as number | null };
      // What stands there further up: past the top of a bench it is the wall behind it.
      const tops = [...new Set(upright.map(s => Math.max(...s.outline.map(p => toRoom(s, p)[2])) - l.mid[2]))].filter(h => h > 20 && h < shown - 20).sort((a, b) => a - b), up = tops.map(h => ({ h, at: probe(e, h + 10) })), other = up.find(x => x.at?.s !== low.s);
      if (!other) return { low, wall: low, notch: null, stops: null };
      if (!other.at) return { low, wall: low, notch: null, stops: tidy(other.h) };
      const wide = other.at.far - low.far; if (wide < 5) return { low, wall: other.at, notch: null, stops: null };
      const p = go(l.mid, way, (other.at.far + low.far) / 2), seat = flat.filter(s => over(s, p)).map(s => ({ s, z: heightAt(s, p) - l.mid[2] })).filter(x => Math.abs(x.z - other.h) < 60).sort((a, b) => b.z - a.z)[0];
      return { low, wall: other.at, notch: { name: low.s.name.replace(/,? front$/, ''), wide: tidy(wide), high: tidy((seat ? seat.z + faceOf(job, seat.s) : other.h) + l.mid[2] - z0) }, stops: null };
    };
    const found = { left: look('left'), right: look('right') };
    const lean = (e: EndName): End['lean'] => {
      const s = found[e].wall?.s, own = typed?.lean?.[e], level = typed?.level ?? LEVEL; if (!s) return { mm: null, how: 'unknown', over: level };
      if (own !== undefined) return { mm: own, how: 'taped', over: level };
      const read = job.site.level.filter(x => x.type === 'plumb').findLast(x => x.surface === s.id); if (read) return { mm: read.lean, how: 'taped', over: read.length };
      const per = drawnLean(s); return { mm: tidy(per * level), how: 'drawn', over: level };
    };
    const leans = { left: lean('left'), right: lean('right') }, both = ['left', 'right'] as const;
    // ---- Widths: from the drawing, put right by what was found with the level ----
    const reach = (e: EndName, h: number): number | null => {
      const f = found[e]; if (!f.low) return l.ends[e];
      const at = probe(e, h); if (!at) return f.stops === null ? null : f.low.far;
      return at.far - (at.s === f.wall?.s ? (leans[e].mm! / leans[e].over - drawnLean(at.s)) * h / at.square : 0);
    };
    const across = (h: number): number | null => { const [a, b] = both.map(e => reach(e, h)); return a === null || b === null ? null : a + b; }, bare = across(foot)!;
    const checks = !l.tub && found.left.low && found.right.low && !found.left.notch && !found.right.notch ? l.surface.outline.flatMap((p, i) => { const q = l.surface.outline[(i + 1) % l.surface.outline.length], [a, b] = [toRoom(l.surface, p), toRoom(l.surface, q)]; return Math.abs(Math.abs(dot(minus(b, a), l.r)) - l.ends.left - l.ends.right) < 5 ? job.site.sizes.filter(m => m.surface === l.surface.id && m.check === `side ${i + 1}`).map(m => m.measured) : []; }) : [];
    const faces = l.ends.left + l.ends.right - bare, bottom: Size = typed?.widths?.bottom ? { mm: typed.widths.bottom, how: 'taped' } : checks.length ? { mm: tidy(Math.min(...checks) - faces), how: 'worked out' } : { mm: tidy(bare), how: 'drawn' };
    const crooked = both.some(e => found[e].wall && (Math.abs(leans[e].mm!) > 0.05 || drawnLean(found[e].wall!.s) !== 0)), mended = both.some(e => found[e].wall && leans[e].how === 'taped');
    const higher = (own: number | undefined, h: number | null): Size => {
      if (own) return { mm: own, how: 'taped' };
      if (h === null) return crooked || both.some(e => found[e].notch) ? { mm: null, how: 'unknown' } : bottom.how === 'taped' ? { mm: bottom.mm, how: 'worked out' } : bottom;
      const x = across(h); return x === null ? { mm: null, how: 'unknown' } : { mm: tidy(bottom.mm! + x - bare), how: bottom.how === 'drawn' && !mended ? 'drawn' : 'worked out' };
    };
    const width = { bottom, middle: higher(typed?.widths?.middle, H && H / 2), top: higher(typed?.widths?.top, H && H - 3) }, W = bottom.mm!;
    // ---- The glass itself ----
    const u = (p: Point): number => (p[0] - l.mid[0]) * l.r[0] + (p[1] - l.mid[1]) * l.r[1], start = found.left.wall ? -found.left.wall.far : -l.ends.left, all = tidy(W + (found.left.notch?.wide ?? 0) + (found.right.notch?.wide ?? 0));
    const drawn = job.things.filter((t: Thing) => GLASS.has(t.kind)).flatMap(t => { const [a, b] = paneEnds(t), long = Math.hypot(b[0] - a[0], b[1] - a[1]), m: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], off = Math.abs((m[0] - l.mid[0]) * l.n[0] + (m[1] - l.mid[1]) * l.n[1]); return Math.abs(u(b) - u(a)) > 0.98 * long && off < 200 && Math.abs(u(m)) < (l.ends.left + l.ends.right) / 2 ? [{ t, m, from: Math.min(u(a), u(b)) - start, long }] : []; });
    const mine = drawn.filter(d => !job.parts.some(p => p.id === d.t.part)), pane = mine.find(d => d.t.kind !== 'glass') ?? mine[0];
    const use = typed?.use ?? (pane ? pane.t.kind === 'glass' ? 'fixed' : pane.t.kind === 'glass-slider' ? 'slider' : 'door' : null), hinge = use === 'door' ? typed?.hinge ?? null : null;
    const P: Size | null = typed?.pane ? { mm: typed.pane, how: 'typed' } : pane && pane.long < all - 10 ? { mm: tidy(Math.min(pane.long, all - Math.max(0, pane.from))), how: 'drawn' } : use === 'fixed' || use === 'slider' ? { mm: all, how: bottom.how } : null;
    const from = !P ? null : typed?.from ?? (typed?.pane || !pane || pane.long >= all - 10 ? P.mm! > all - 10 ? 0 : hinge ? hinge === 'left' ? 0 : tidy(all - P.mm!) : null : tidy(Math.max(0, pane.from))), rest = from === null ? 0 : tidy(all - from - P!.mm!);
    const steam = [l.surface, ...both.flatMap(e => found[e].wall?.s ?? [])].some(s => steamed.has(s.id)), top = typed?.top ?? null;
    const end = (e: EndName): End => {
      const f = found[e], wall = f.wall?.s ?? null, meets = wall ? null : lines.find(o => o !== l && Math.abs(dot(o.r, l.r)) < 0.99 && both.some(x => { const [a, b] = [go(l.mid, l.r, e === 'right' ? l.ends.right : -l.ends.left), go(o.mid, o.r, x === 'right' ? o.ends.right : -o.ends.left)]; return Math.hypot(a[0] - b[0], a[1] - b[1]) < 60; }));
      let wood: End['wood'] = null;
      if (wall && use !== 'none') {
        const b = bounds([wall.outline]), [x] = onSurface(wall, drawn[0] ? [drawn[0].m[0], drawn[0].m[1], l.mid[2]] : f.wall!.at), near: EndName = x - b.x0 <= b.x1 - x ? 'left' : 'right', touches = from !== null && (e === 'left' ? from : rest) < 10;
        const why = hinge ? touches && hinge === e ? 'hinges' : 'edge' : use === 'fixed' || use === 'slider' ? 'edge' : 'maybe';
        if (use !== 'fixed' || from === null || touches) wood = { from: near, at: (near === 'left' ? x - b.x0 : b.x1 - x) > INSIDE + 1 ? tidy(near === 'left' ? x - b.x0 : b.x1 - x) : null, why };
      }
      return { kind: wall ? 'wall' : meets ? 'corner' : 'open', name: wall?.name ?? meets?.name ?? '', wall, angle: meets ? Math.round(1800 - Math.acos(Math.max(-1, Math.min(1, dot(meets.n, l.n)))) * 1800 / Math.PI) / 10 : null, lean: leans[e], stops: f.stops, notch: f.notch, wood };
    };
    const ends = { left: end('left'), right: end('right') }, points: string[] = [];
    const slope: GlassOpening['slope'] = { along: typed?.rise ?? l.slope.along, across: typed?.fall ?? l.slope.across, deep: l.slope.deep, how: { along: typed?.rise !== undefined ? 'taped' : l.tub ? 'unknown' : 'drawn', across: typed?.fall !== undefined ? 'taped' : l.tub ? 'unknown' : 'drawn' } };
    /** Where the shower head hangs, or else its valve or the spout. */
    const headAt = (): EndName | 'back' | null => { for (const kind of ['shower-head', 'shower-valve', 'tub-spout'] as const) for (const t of job.things) if (t.kind === kind) for (const [at, s] of [['left', ends.left.wall], ['right', ends.right.wall], ['back', l.surface]] as const) if (s) { const [u, v, off] = onSurface(s, [t.at.x, t.at.y, t.at.z]), b = bounds([s.outline]); if (Math.abs(off) < 60 && u > b.x0 && u < b.x1 && v > b.y0 - OVER_RIM && v < b.y1 + 60) return at; } return null; };
    const drawnHead = l.tub ? headAt() : null, tub: GlassOpening['tub'] = l.tub ? { rim: typed?.rim ? { mm: typed.rim, how: 'taped' } : { mm: null, how: 'unknown' }, head: typed?.head ? { at: typed.head, how: 'typed' } : { at: drawnHead, how: drawnHead ? 'drawn' : 'unknown' } } : null;
    const wanted = use !== 'none' && (typed !== null || pane !== undefined || turns && !ready && !l.tub);
    if (use !== 'none') {
      if (!use) points.push('Not decided yet: a door here, or fixed glass.');
      if (H === null) points.push('The height of the glass is not decided.');
      if (use === 'door' && !P) points.push('The width of the door is not decided.');
      if (use === 'door' && !hinge) points.push('The side of the hinges is not decided.');
      if (hinge && ends[hinge].kind !== 'wall') points.push('The hinges are on a side without a wall, so the door would hang on other glass. Ask the glass shop whether that holds.');
      if (hinge && P && from !== null && (hinge === 'left' ? from : rest) > 10) points.push('Between the hinges and the wall there is fixed glass, so the door hangs on that glass. Ask the glass shop whether that holds.');
      if (P && from !== null && rest < -1) points.push('Door or pane and the distance from the left are together wider than the opening.');
      if (P && from === null) points.push('Where the door or pane stands in the opening is not decided.');
      for (const e of both) if (ends[e].kind === 'wall' && ends[e].lean.how === 'drawn') points.push(`${ends[e].name}: ${ends[e].lean.mm ? 'drawn out of plumb' : 'drawn upright'}, and nobody has held a level to it yet.`);
      for (const e of both) if (ends[e].stops !== null) points.push(`${ends[e].name} ends ${len(ends[e].stops!)} above the bottom of the glass. Higher up nothing holds the glass on that side.`);
      if (ceiling !== null && H !== null && H > ceiling + 1) points.push(`The glass is higher than the ceiling: there is ${len(ceiling)} between the ${tub ? 'rim of the tub' : 'finished curb or floor'} and the finished ceiling.`);
      if (tub) {
        if (tub.rim.mm === null) points.push('The width of the front rim of the tub is not measured, so where the glass stands on it is not known.');
        if (slope.how.along === 'unknown' || slope.how.across === 'unknown') points.push('Nobody has held a level to the rim of the tub yet, along it and across it.');
        if (slope.how.across === 'taped' && slope.across < -0.4) points.push('The rim of the tub falls towards the room, so water that lands on it runs out. Ask the glass shop how that is sealed.');
        if (!tub.head.at) points.push('The end with the shower head is not known.');
        if (use === 'fixed' && from !== null && (tub.head.at === 'left' && from > 10 && rest < 10 || tub.head.at === 'right' && rest > 10 && from < 10)) points.push('The fixed glass stands at the end away from the shower head, and the end with the head stays open.');
      }
      if (steam && !top) points.push('This is a steam shower: decide whether the glass closes it up to the ceiling, or a transom opens over the door.');
      if (steam && top === 'open') points.push('This is a steam shower and its top stays open, so the steam goes into the room.');
      if (steam && top && top !== 'open' && ceiling === null) points.push('No ceiling is drawn over the shower, so the height up to it is not known.');
    }
    return { id: glassId({ surface: l.surface.id, side: l.side }), name: l.name, surface: l.surface, side: l.side, curb: l.curb, mid: l.mid, tub, typed, wanted, use, useDrawn: !typed?.use && !!pane, width, all, height, shown, ceiling, slope, ends, hinge,
      pane: P && { width: P, from, left: from ?? 0, right: rest }, there: drawn.map(d => d.t), line: { left: [l.mid[0] + l.r[0] * start, l.mid[1] + l.r[1] * start, z0], r: l.r, n: l.n }, top, steam, around: typed?.around ?? '', metal: typed?.metal ?? metal, points };
  }).map((o, _, all) => { const same = all.filter(x => x.name === o.name); return same.length > 1 ? { ...o, name: `${o.name}, side ${same.indexOf(o) + 1}` } : o; });
}
/** The openings a glass shop has to make glass for. None where a ready door was chosen and nothing else was typed in. */
export const madeGlass = (job: Job): GlassOpening[] => { const all = glassOpenings(job); return typeof all === 'string' ? [] : all.filter(o => o.wanted); };

/** Why the glass of this opening is not drawn in 3D; empty when it is, whichever way. */
export function undrawn(o: GlassOpening): string {
  if (o.use === 'none' || o.there.length) return '';
  const open = [...o.use ? [] : ['what stands there'], ...o.height.mm === null ? ['its height'] : [], ...o.use && !o.pane ? ['its width'] : [], ...o.pane && o.pane.from === null ? ['where it stands'] : [], ...o.use === 'door' && !o.hinge ? ['the side of the hinges'] : []];
  return open.join(', ');
}
/** The glass a shop makes, as things to be seen in 3D and pictures: worked out from what was typed each time, never kept in the job. Nothing where a ready or hand-drawn glass
 *  stands already, or where a size or its place is not decided. How thick it looks is ours; the shop says how thick it is. */
export function madePanes(job: Job): Thing[] {
  if (!job.glass?.length) return [];
  return madeGlass(job).filter(o => o.typed && !o.there.length && !undrawn(o)).flatMap(o => {
    const { left, r, n } = o.line, H = o.height.mm!, { from, width, right } = o.pane!, W = width.mm!, metal = FAMILY_COLORS[familyOf(o.metal) ?? 'chrome'], turnDeg = tidy(Math.atan2(r[1], r[0]) * 180 / Math.PI);
    const one = (part: string, kind: 'glass' | 'glass-door' | 'glass-slider', x: number, wide: number, back = false): Thing[] => {
      const preset = PRESETS[kind], deep = inches(preset.size[1]), at = go(go(left, r, back ? x + wide : x), n, back ? deep / 2 : -deep / 2);
      return wide < 10 ? [] : [{ id: `made-${o.id}-${part}`.replace(/[^\w-]/g, '-'), name: `${o.name}: ${preset.words.toLowerCase()}`, kind, at: { x: tidy(at[0]), y: tidy(at[1]), z: tidy(at[2]) }, size: [tidy(wide), tidy(deep), H], turnDeg: back ? tidy(turnDeg + 180) : turnDeg, color: preset.color, finish: preset.finish, ...kind === 'glass' ? {} : { metal } } as Thing];
    };
    // Beside a door the rest is fixed glass, beside a fixed pane it stays open. A door is drawn with its hinges at the left, so one that hangs at the right is turned round.
    return o.use === 'fixed' ? one('pane', 'glass', from!, W) : [...one('left', 'glass', 0, from!), ...one('door', o.use === 'slider' ? 'glass-slider' : 'glass-door', from!, W, o.hinge === 'right'), ...one('right', 'glass', from! + W, right)];
  });
}
/** The glass a shop makes, for the client: what stands where, and how large. Only where somebody wrote its order: a pane that is merely drawn may still become a ready one. */
export function glassToClient(job: Job): { place: string; what: string }[] {
  const len = (n: number) => formatCut(n, job.units);
  return madeGlass(job).filter(o => o.typed && o.use && o.use !== 'none').map(o => {
    const p = o.pane, W = p?.width.mm ?? null, sizes = [W === null ? 'width still open' : `${len(W)} wide`, o.height.mm === null ? 'height still open' : `${len(o.height.mm)} high`], beside = p && p.from !== null ? [p.left > 10 ? 'left' : '', p.right > 10 ? 'right' : ''].filter(Boolean) : [];
    const stands = o.use !== 'fixed' ? [...o.hinge ? [`hinges at the ${o.hinge}`] : [], ...beside.length ? [`fixed glass beside it at the ${beside.join(' and ')}`] : []] : !p || W! > o.all - 10 ? [] : p.from === null ? ['its place still open'] : beside.length > 1 ? [`${len(p.from)} from the left end, open on both sides`] : [`at the ${beside[0] === 'right' ? 'left' : 'right'} end, open at the ${beside[0]}`];
    return { place: o.name, what: `${{ fixed: 'Fixed glass', door: 'Hinged glass door', slider: 'Sliding glass door' }[o.use as 'fixed']} made to measure, ${sizes.join(', ')}${stands.length ? `, ${stands.join(', ')}` : ''}${stands.length ? ` (seen from outside the ${o.tub ? 'tub' : 'shower'})` : ''}` };
  });
}

/** What somebody types about one opening. Null takes it back, so that it is as drawn or not known again. */
export type GlassPatch = { [K in Exclude<keyof GlassOrder, 'surface' | 'side' | 'widths' | 'lean'>]?: GlassOrder[K] | null } & { widths?: Partial<Record<'bottom' | 'middle' | 'top', number | null>>; lean?: Partial<Record<EndName, number | null>> };
const kept = <T extends object>(x: T): T => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== null && v !== undefined && v !== '')) as T;
/** The job with that written down. What was typed for openings that are gone goes. */
export function withGlass(job: Job, o: Pick<GlassOpening, 'surface' | 'side'>, patch: GlassPatch, all = glassOpenings(job)): Partial<Job> {
  const is = (g: GlassOrder) => g.surface === o.surface.id && g.side === o.side, was = job.glass?.find(is), there = typeof all === 'string' ? [] : all;
  const widths = kept({ ...was?.widths, ...patch.widths }), lean = kept({ ...was?.lean, ...patch.lean }), { widths: _, lean: __, ...plain } = { ...was, ...patch };
  const next = kept({ ...plain, ...Object.keys(widths).length ? { widths } : {}, ...Object.keys(lean).length ? { lean } : {} }) as Omit<GlassOrder, 'surface' | 'side'>, rest = (job.glass ?? []).filter(g => !is(g) && there.some(x => x.surface.id === g.surface && x.side === g.side));
  const list = [...rest, ...Object.keys(next).some(k => k !== 'surface' && k !== 'side') ? [{ ...next, surface: o.surface.id, side: o.side } as GlassOrder] : []];
  return { glass: list.length ? list : undefined };
}

/** What the line for it is called in the estimate. */
export const GLASS_LINE = 'Glass made to measure';
const isGlass = (text: string) => /\bglass\b/i.test(text);
/** What the estimate asks for this glass, fitted: null while no line names it with an amount. */
export const glassPrice = (job: Job): number | null => job.offer.lines.find(l => l.text === GLASS_LINE)?.amount || null;
/** The job with that price in its estimate; null takes the line out. */
export function withGlassPrice(job: Job, amount: number | null): Partial<Job> {
  const had = job.offer.lines.find(l => l.text === GLASS_LINE), lines = amount === null ? job.offer.lines.filter(l => l !== had) : had ? job.offer.lines.map(l => l === had ? { ...l, amount } : l) : [...job.offer.lines, { id: newId('glass', job.offer.lines.map(l => l.id)), text: GLASS_LINE, amount, optional: false }];
  return { offer: { ...job.offer, lines } };
}
/** Glass that was asked for from a shop and is neither in the price, under any name, nor named as left out. */
export const glassUnpriced = (job: Job, lines = job.offer.lines): boolean => !!job.glass?.length && !isGlass(job.offer.excludes) && !lines.some(l => isGlass(l.text) && l.amount > 0) && !job.offer.labor.some(l => isGlass(l.text) && l.rate !== null) && madeGlass(job).length > 0;
