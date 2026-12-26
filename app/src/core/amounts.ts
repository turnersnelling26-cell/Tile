// How much of the work behind the tile a job holds: which surface is a shower floor, a curb or a niche, and how many mm², seams, screws, corners and pipes
// they have. Parts that are counted this way follow the drawing: when a wall grows, so does the number of boards on the buying list.
import { area, bounds, type Point } from './geometry.ts';
import { cutFrom, type Counts, type Group, type Job, type Part, type Surface } from './job.ts';
import { layoutSurface } from './layout.ts';
import { bedVolume } from './floorDrain.ts';
import { layBoards, lengthOf, screwRows } from './boards.ts';
import { pourOf } from './prep.ts';
import { curbJoints, slantedCorners } from './curbs.ts';
import { readyIn } from './niches.ts';
import { insideOf } from './openings.ts';
import { roundOf } from './round.ts';
import { countSpacing } from './spacing.ts';
import { meetings, type Meeting } from './sides.ts';
import { entrances } from './wet.ts';
import { crossed, isCeiling, tileable, toRoom, type Vec3 } from './surface.ts';

export const GROUP_WORDS: Record<Group, string> = { pan: 'Shower floor', 'wet-walls': 'Shower walls', curb: 'Curb', niches: 'Niches', 'ready-niches': 'Ready-made niches', seats: 'Bench and other wet tops', 'ready-seats': 'Ready-made seats', floors: 'Floors', 'dry-walls': 'Dry walls', outdoors: 'Outdoors' };
/** mm: a flat strip (not the triangle of a footrest) no wider than this, and no higher above the floor beside it, is a curb. A niche sill is as narrow, but far higher. */
const CURB = { wide: 230, high: 260 };
/** mm: a hole for a pipe wider than this is taken for the opening of a mixing valve. */
const VALVE = 65;

/** Groups that get wet. */
const WET: Group[] = ['pan', 'curb', 'wet-walls', 'niches', 'seats'];

const flat = (s: Surface) => Math.abs(s.place.tiltDeg) < 45, box = (s: Surface) => { const b = bounds([s.outline]); return [b.x1 - b.x0, b.y1 - b.y0]; };
const low = (s: Surface) => Math.min(...s.outline.map(p => toRoom(s, p)[2]));

export type Work = { job: Job; groups: Map<Group, Surface[]>; all: Meeting[] };
/** Every surface that is tiled or gets wet, by what it is for the work behind the tile. Counters and other dry tops are not in it. */
export function workGroups(job: Job): Work {
  const all = meetings(job), of = new Map<Surface, Group>(), around = (s: Surface, corner: Meeting['corner']) => all.flatMap(m => m.corner !== corner ? [] : m.one.surface === s ? [m.other.surface] : m.other.surface === s ? [m.one.surface] : []);
  const live = job.surfaces.filter(s => !crossed(job, s) && (s.wet || job.layers.some(l => l.surface === s.id)));
  for (const s of live) for (const o of s.openings) if (o.type === 'niche') for (const id of insideOf(s, o, all)) of.set(job.surfaces.find(x => x.id === id)!, o.ready ? 'ready-niches' : 'niches');
  for (const s of live) if (s.ready && s.wet) of.set(s, 'ready-seats');
  const pans = live.filter(s => s.wet && !s.outdoors && flat(s) && (s.type === 'floor' || s.openings.some(o => o.type === 'drain'))), falls = pans.some(s => s.openings.some(o => o.type === 'drain') || Math.abs(s.place.tiltDeg) > 0.3);
  if (falls) for (const s of pans) of.set(s, 'pan');
  const floor = Math.min(...(pans.length ? pans : live).map(low));
  for (const s of live) if (!of.has(s) && s.type === 'other' && s.wet && flat(s) && s.outline.length !== 3 && Math.min(...box(s)) <= CURB.wide && low(s) - floor <= CURB.high) {
    of.set(s, 'curb');
    // Its faces stand under its edges; only a wall is higher.
    for (const x of around(s, 'outside')) if (x.type === 'other' && !flat(x) && !of.has(x)) of.set(x, 'curb');
  }
  for (const s of live) if (!of.has(s)) of.set(s, s.outdoors ? 'outdoors' : isCeiling(s) ? s.wet ? 'wet-walls' : 'dry-walls' : s.wet ? s.type === 'other' || flat(s) && s.type !== 'floor' ? 'seats' : flat(s) ? 'floors' : 'wet-walls' : flat(s) ? s.type === 'floor' ? 'floors' : 'seats' : 'dry-walls');
  const groups = new Map<Group, Surface[]>();
  // The top of a hearth or a ledge that stays dry is set like the dry walls it stands on.
  for (const s of live) { const g = of.get(s) === 'seats' && !s.wet ? 'dry-walls' : of.get(s)!; groups.set(g, [...groups.get(g) ?? [], s]); }
  return { job, groups, all };
}
export const inGroups = (w: Work, on: readonly Group[]): Surface[] => on.flatMap(g => w.groups.get(g) ?? []);

/** Butt joints between boards of this width and length, stood upright side by side from one end of each surface. */
const seamsOf = (s: Surface, [wide, long]: readonly [number, number]) => { const [w, h] = box(s), n = (a: number, b: number) => Math.max(0, Math.ceil(a / b - 0.01) - 1); return n(w, wide) * h + n(h, long) * w; };
/** Rows of screws on studs this far apart, one more at the end of each. */
const screwsIn = (s: Surface, [studs, apart]: readonly [number, number]) => { const [w, h] = box(s); return (Math.ceil(w / studs - 0.01) + 1) * (Math.ceil(h / apart - 0.01) + 1); };

/** A linear drain against a wall touches it too, but the corner there is that of the floor, and counts once. */
export const atDrain = (m: Meeting): boolean => m.one.opening?.type === 'drain' || m.other.opening?.type === 'drain';
export type CornerSpot = { at: Vec3; kind: 'inside' | 'outside'; surfaces: Surface[]; /** Two runs of a curb meet there, but not at a square corner. */ slant: boolean };
/** Places where three wet surfaces meet, which take a ready corner: inside, or outside when one of them turns away there. */
export function cornerSpots(w: Work, on: Surface[]): CornerSpot[] {
  type Spot = { at: Vec3; surfaces: Set<Surface> };
  const curb = new Set(w.groups.get('curb')), spots: Spot[] = [], near = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 3;
  for (const s of on) for (const p of [...s.outline, ...s.openings.filter(o => o.type === 'niche').flatMap(o => o.outline)] as Point[]) { const at = toRoom(s, p), had = spots.find(x => near(x.at, at)); if (had) had.surfaces.add(s); else spots.push({ at, surfaces: new Set([s]) }); }
  return spots.flatMap(({ at, surfaces }): CornerSpot[] => {
    const here = w.all.filter(m => m.corner !== 'flat' && surfaces.has(m.one.surface) && surfaces.has(m.other.surface) && [m.one, m.other].every(x => { const [a, b] = [toRoom(x.surface, x.a), toRoom(x.surface, x.b)], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], t = ((at[0] - a[0]) * d[0] + (at[1] - a[1]) * d[1] + (at[2] - a[2]) * d[2]) / x.length ** 2; return t > -0.01 && t < 1.01 && Math.hypot(a[0] + d[0] * t - at[0], a[1] + d[1] * t - at[1], a[2] + d[2] * t - at[2]) < 3; }));
    const met = [...new Set(here.flatMap(m => [m.one.surface, m.other.surface]))];
    return met.length < 3 ? [] : [{ at, kind: here.every(m => m.corner === 'inside') ? 'inside' : 'outside', surfaces: met, slant: here.some(m => { const [a, b] = [m.one.surface, m.other.surface]; if (flat(a) || flat(b) || !curb.has(a) || !curb.has(b)) return false; const turn = Math.abs(((a.place.turnDeg - b.place.turnDeg) % 180 + 180) % 180 - 90); return turn > 0.6; }) }];
  });
}
const corners = (w: Work, on: Surface[], kind: CornerSpot['kind']) => cornerSpots(w, on).filter(x => x.kind === kind && !x.slant).length;

/** Face of the natural stone on a surface (mm²), field tile, mosaic and inlay alike. What cannot be laid is named by the buying list. */
export function stoneFace(job: Job, s: Surface): number {
  const stone = new Set(job.materials.filter(m => m.type === 'stone').map(m => m.id));
  if (!job.layers.some(l => l.surface === s.id && cutFrom(l).some(id => stone.has(id)))) return 0;
  try { return layoutSurface(job, s.id).layers.reduce((t, l) => t + l.pieces.reduce((n, p) => n + (p.material.type === 'stone' ? p.area : 0), 0), 0); } catch { return 0; }
}
/** What the drawing holds of one thing, in mm², mm, mm³ or pieces, without waste. */
export function measure(w: Work, { by, on, step, board, tile, floor: under, niche }: Pick<Counts, 'by' | 'on' | 'step' | 'board' | 'tile' | 'floor' | 'niche'>): number {
  const here = inGroups(w, on), sum = (f: (s: Surface) => number) => here.reduce((t, s) => t + f(s), 0), insides = () => w.all.filter(m => m.corner === 'inside' && !atDrain(m) && here.includes(m.one.surface) && here.includes(m.other.surface)).reduce((t, m) => t + m.length, 0);
  const pipes = (big: boolean) => here.reduce((n, s) => n + s.openings.filter(o => { const r = roundOf(o); return o.type === 'pipe' && r !== null && r.d > VALVE === big; }).length, 0);
  const laid = () => layBoards(w.job, w, { on, ...board! });
  if (by.startsWith('board') && !board) return 0;
  switch (by) {
    case 'area': return sum(s => area(tileable(s)));
    case 'seams': return sum(s => seamsOf(s, step));
    // Without a curb the joint to the floor of the room is banded too.
    case 'corner-lengths': { const pan = (w.groups.get('pan') ?? []).filter(s => here.includes(s)); return insides() + (pan.length ? entrances(w, { group: 'pan', surfaces: pan }).reduce((t, x) => t + x.length, 0) : 0); }
    case 'joints': return insides() + sum(s => seamsOf(s, step));
    case 'screws': return sum(s => screwsIn(s, step));
    case 'bed': { // each part is flat, so its middle has its mean height
      const floor = Math.min(...here.map(low));
      return sum(s => { const b = bounds([s.outline]), mid = s.outline.length === 3 ? [0, 1].map(k => s.outline.reduce((t, p) => t + p[k], 0) / 3) as Point : [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2] as Point; return area(tileable(s)) * (toRoom(s, mid)[2] - floor + step[0]); });
    }
    case 'inside-corners': return corners(w, here, 'inside');
    case 'outside-corners': return corners(w, here, 'outside');
    case 'slanted-corners': return on.includes('curb') ? slantedCorners(w) : 0;
    case 'pipes': return pipes(false);
    case 'valves': return pipes(true);
    case 'boards': return laid().sheets.length;
    case 'board-screws': return laid().screws;
    case 'board-seams': return laid().seamLength;
    case 'board-joints': return laid().seamLength + insides();
    // Band over the seams and rows of screws of a board that is waterproof itself, and folded over every outside edge between wet surfaces of which one is in these groups; also over the joint of a ready curb that turns a corner.
    case 'band-seams': { const wet = new Set(inGroups(w, WET)), mine = new Set(here); const plan = board && layBoards(w.job, w, { on: on.filter(g => g !== 'pan'), ...board }); return (plan ? plan.seamLength + plan.surfaces.reduce((t, x) => t + lengthOf(screwRows(w, x)), 0) : 0) + w.all.reduce((t, m) => t + (m.corner === 'outside' && wet.has(m.one.surface) && wet.has(m.other.surface) && (mine.has(m.one.surface) || mine.has(m.other.surface)) ? m.length : 0), 0) + (on.includes('pan') ? curbJoints(w).reduce((t, j) => t + Math.hypot(...j.a.map((v, i) => v - j.b[i])), 0) : 0); }
    case 'clips': case 'wedges': case 'spacers': return tile ? countSpacing(w.job, by, tile) : 0;
    case 'leveler': case 'leveler-primer': case 'leveler-lath': { const p = under ? pourOf(w.job, under) : null; return !p ? 0 : by === 'leveler' ? p.volume : p.area; }
    case 'ready-niches': return readyIn(w.job).filter(x => niche && x.ready.product === niche.product && (!niche.item || x.ready.item === niche.item)).length;
    // One for each top: of its faces only that one lies flat and looks up.
    case 'ready-seats': return here.filter(s => s.ready && niche && s.ready.product === niche.product && (!niche.item || s.ready.item === niche.item) && Math.abs(s.place.tiltDeg) < 10).length;
    case 'floor-bed': return bedVolume(w.job);
    case 'stone-face': return sum(s => stoneFace(w.job, s));
    case 'drains': return here.reduce((n, s) => n + s.openings.filter(o => o.type === 'drain').length, 0);
  }
}
/** What is cut to fit needs the job's waste; what is a piece in itself does not, nor do boards, whose cuts are laid out. */
const CUT = new Set<Counts['by']>(['area', 'seams', 'corner-lengths', 'joints', 'screws', 'bed', 'board-screws', 'board-seams', 'board-joints', 'band-seams', 'clips', 'spacers', 'leveler', 'leveler-primer', 'leveler-lath', 'stone-face', 'floor-bed']);
/** Whole packs of it for the drawing as it is now. */
export const packsFor = (job: Job, c: Counts, w = workGroups(job)): number => Math.ceil(+packsUsed(job, c, w).toFixed(6));
/** The same before it is rounded up: 0.35 of a bag. */
export const packsUsed = (job: Job, c: Counts, w = workGroups(job)): number => Math.max(0, measure(w, c) * (CUT.has(c.by) ? 1 + job.rules.wastePercent / 100 : 1) - c.less) / c.per;
/** The parts with the number the drawing asks for now, in place of the one that was right when they were put in. */
export function liveParts(job: Job): Part[] {
  if (!job.parts.some(p => p.counts)) return job.parts;
  const w = workGroups(job);
  return job.parts.map(p => p.counts ? { ...p, count: packsFor(job, p.counts, w) } : p);
}
/** Surfaces that a part keeps dry by itself, such as a ready tray or curb, so that they need no membrane, with that part. */
export function keptDry(job: Job): Map<Surface, Part> {
  if (!job.parts.some(p => p.dry)) return new Map();
  const w = workGroups(job), only = (p: Part) => { const n = p.counts?.niche; return n ? new Set(readyIn(job).filter(x => x.ready.product === n.product && x.ready.item === n.item).flatMap(x => insideOf(x.wall, x.opening, w.all))) : null; };
  return new Map(job.parts.flatMap(p => { if (!p.dry || !((p.counts ? packsFor(job, p.counts, w) : p.count) > 0)) return []; const ids = only(p); return inGroups(w, p.dry).filter(s => p.counts?.by === 'ready-seats' ? s.ready?.product === p.counts.niche?.product && s.ready?.item === p.counts.niche?.item : !ids || ids.has(s.id)).map(s => [s, p] as const); }));
}
