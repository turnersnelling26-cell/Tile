// Glass made to measure: what a glass shop has to know of every opening of a shower to say a price, and which of it was taped, is only drawn, or is not known.
// Everything is seen from the room, standing outside and looking in, because that is how glass shops draw it. Sizes go to the finished tile. Nothing here is a rule of
// the trade or a maker's value: thickness, gaps, hinges and seals are the shop's to say.
import { workGroups, type Work } from './amounts.ts';
import { GLASS, paneEnds } from './base.ts';
import { cornerGlass, curbRuns, dot, isFlat } from './curbs.ts';
import { familyOf, SLOTS, type SlotId } from './fixtures.ts';
import { bounds, type Point } from './geometry.ts';
import { contains } from './layout.ts';
import type { GlassOrder, Job, Part, Surface, Thing } from './job.ts';
import { sidesOf } from './sides.ts';
import { showerSurfaces } from './steam.ts';
import { isCeiling, toRoom, type Vec3 } from './surface.ts';
import { faceOf, onSurface } from './things.ts';
import { formatCut, inches, tidy } from './units.ts';
import { entrances, facesOf } from './wet.ts';

/** `taped` was measured on site; `typed` was decided, such as the height; `worked out` follows from something taped and something drawn; `drawn` is only the drawing. */
export type How = 'taped' | 'typed' | 'worked out' | 'drawn' | 'unknown';
export type Size = { mm: number | null; how: How };
export type EndName = 'left' | 'right';
export type End = {
  /** A wall or the side of a bench; another pane that it meets at a corner; or nothing. */ kind: 'wall' | 'corner' | 'open'; /** What stands there, or the opening round the corner. */ name: string; wall: Surface | null;
  /** How far out of plumb, above 0 when the top leans over the opening and makes it narrower: `mm` over an upright length of `over`. */ lean: Size & { over: number };
  /** How high the wall goes when the glass goes higher (mm over the bottom of the glass). */ stops: number | null;
  /** Something lower stands in front of the wall, such as a bench: the glass is cut out round it. */ notch: { name: string; wide: number; high: number } | null;
  /** The middle of the wood behind the edge of the glass, from the nearer upright end of the wall, seen from inside the shower (mm); null right at that end, as at a floor without a curb. */ wood: { from: EndName; at: number | null; why: 'hinges' | 'edge' | 'maybe' } | null;
};
export type GlassOpening = {
  id: string; name: string; surface: Surface; side: number; curb: boolean; typed: GlassOrder | null;
  /** The shop is to make glass for it: it was typed in, a pane is drawn that is no ready one, or the glass turns a corner, which no maker of the catalog sells. */ wanted: boolean;
  use: 'door' | 'slider' | 'fixed' | 'none' | null; /** Whether that was only read off the drawing. */ useDrawn: boolean;
  width: { bottom: Size; middle: Size; top: Size }; /** The width with what a bench or low wall takes of it at the bottom: how far the glass goes above them. */ all: number; height: Size; /** From the finished curb or floor to the finished ceiling over it (mm); null when none is drawn. */ ceiling: number | null;
  /** How much higher the right end lies than the left, and the edge towards the room than the edge towards the shower, `deep` mm apart. As drawn. */ slope: { along: number; across: number; deep: number };
  ends: Record<EndName, End>; hinge: EndName | null;
  /** The door, or the one pane where there is no door, and where it starts from the left; what is left on both sides is fixed glass beside a door, and open beside a pane. */ pane: { width: Size; from: number | null; left: number; right: number } | null;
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

type Line = { surface: Surface; side: number; curb: boolean; name: string; /** The middle of the glass at the bottom, on the bare curb or floor. */ mid: Vec3; /** To the right, seen from outside, and from the shower to the room. */ r: Vec3; n: Vec3; /** From the middle to its ends (mm). */ ends: Record<EndName, number>; slope: GlassOpening['slope'] };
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
  if (!w.groups.has('pan') && !w.groups.has('curb')) return 'There is no shower in this job.';
  const lines = linesOf(w); if (typeof lines === 'string') return lines;
  if (!lines.length) return 'The shower has no open side: no glass is needed.';
  const upright = job.surfaces.filter(s => Math.abs(s.place.tiltDeg - 90) < 20 && !(w.groups.get('curb') ?? []).includes(s)), flat = job.surfaces.filter(isFlat), ceilings = job.surfaces.filter(isCeiling), steamed = new Set(job.surfaces.some(s => s.steam) ? showerSurfaces(job).filter(s => s.steam).map(s => s.id) : []);
  const ready = readyDoor(job), turns = cornerGlass(w).length > 0, metal = metalOf(job), len = (n: number) => formatCut(n, job.units);
  return lines.map((l): GlassOpening => {
    const typed = job.glass?.find(g => g.surface === l.surface.id && g.side === l.side) ?? null, z0 = l.mid[2] + faceOf(job, l.surface);
    const roofs = ceilings.filter(s => over(s, l.mid)).map(s => heightAt(s, l.mid) - faceOf(job, s) - z0).filter(h => h > 0), ceiling = roofs.length ? tidy(Math.min(...roofs)) : null;
    const height: Size = typed?.height ? { mm: typed.height, how: 'typed' } : { mm: null, how: 'unknown' }, H = height.mm, shown = H ?? Math.min(ceiling ?? PICTURE, PICTURE);
    // ---- The two ends ----
    const probe = (e: EndName, h: number, most = l.ends[e] + BENCH) => hit(job, upright, [l.mid[0], l.mid[1], l.mid[2] + Math.max(h, 3)], e === 'right' ? l.r : [-l.r[0], -l.r[1], 0], most);
    const look = (e: EndName) => {
      const low = probe(e, 3, l.ends[e] + CLOSE), way: Vec3 = e === 'right' ? l.r : [-l.r[0], -l.r[1], 0];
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
    const across = (h: number): number | null => { const [a, b] = both.map(e => reach(e, h)); return a === null || b === null ? null : a + b; }, bare = across(3)!;
    const checks = found.left.low && found.right.low && !found.left.notch && !found.right.notch ? l.surface.outline.flatMap((p, i) => { const q = l.surface.outline[(i + 1) % l.surface.outline.length], [a, b] = [toRoom(l.surface, p), toRoom(l.surface, q)]; return Math.abs(Math.abs(dot(minus(b, a), l.r)) - l.ends.left - l.ends.right) < 5 ? job.site.sizes.filter(m => m.surface === l.surface.id && m.check === `side ${i + 1}`).map(m => m.measured) : []; }) : [];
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
      const f = found[e], wall = f.wall?.s ?? null, meets = wall ? null : lines.find(o => o !== l && Math.abs(dot(o.r, l.r)) < 0.5 && both.some(x => { const [a, b] = [go(l.mid, l.r, e === 'right' ? l.ends.right : -l.ends.left), go(o.mid, o.r, x === 'right' ? o.ends.right : -o.ends.left)]; return Math.hypot(a[0] - b[0], a[1] - b[1]) < 60; }));
      let wood: End['wood'] = null;
      if (wall && use !== 'none') {
        const b = bounds([wall.outline]), [x] = onSurface(wall, drawn[0] ? [drawn[0].m[0], drawn[0].m[1], l.mid[2]] : f.wall!.at), near: EndName = x - b.x0 <= b.x1 - x ? 'left' : 'right', touches = from !== null && (e === 'left' ? from : rest) < 10;
        const why = hinge ? touches && hinge === e ? 'hinges' : 'edge' : use === 'fixed' || use === 'slider' ? 'edge' : 'maybe';
        if (use !== 'fixed' || from === null || touches) wood = { from: near, at: (near === 'left' ? x - b.x0 : b.x1 - x) > INSIDE + 1 ? tidy(near === 'left' ? x - b.x0 : b.x1 - x) : null, why };
      }
      return { kind: wall ? 'wall' : meets ? 'corner' : 'open', name: wall?.name ?? meets?.name ?? '', wall, lean: leans[e], stops: f.stops, notch: f.notch, wood };
    };
    const ends = { left: end('left'), right: end('right') }, points: string[] = [];
    const wanted = use !== 'none' && (typed !== null || pane !== undefined || turns && !ready);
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
      if (ceiling !== null && H !== null && H > ceiling + 1) points.push(`The glass is higher than the ceiling: there is ${len(ceiling)} between the finished curb or floor and the finished ceiling.`);
      if (steam && !top) points.push('This is a steam shower: decide whether the glass closes it up to the ceiling, or a transom opens over the door.');
      if (steam && top === 'open') points.push('This is a steam shower and its top stays open, so the steam goes into the room.');
      if (steam && top && top !== 'open' && ceiling === null) points.push('No ceiling is drawn over the shower, so the height up to it is not known.');
    }
    return { id: glassId({ surface: l.surface.id, side: l.side }), name: l.name, surface: l.surface, side: l.side, curb: l.curb, typed, wanted, use, useDrawn: !typed?.use && !!pane, width, all, height, ceiling, slope: l.slope, ends, hinge,
      pane: P && { width: P, from, left: from ?? 0, right: rest }, top, steam, around: typed?.around ?? '', metal: typed?.metal ?? metal, points };
  }).map((o, _, all) => { const same = all.filter(x => x.name === o.name); return same.length > 1 ? { ...o, name: `${o.name}, side ${same.indexOf(o) + 1}` } : o; });
}
/** The openings a glass shop has to make glass for. None where a ready door was chosen and nothing else was typed in. */
export const madeGlass = (job: Job): GlassOpening[] => { const all = glassOpenings(job); return typeof all === 'string' ? [] : all.filter(o => o.wanted); };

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
