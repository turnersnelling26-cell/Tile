// What someone who sits in the shower can reach: niche, valve, hand shower and grab bar, measured from the seat. The drawing knows both, and a shelf across the shower is no use to the one the seat was made for.
import { bounds, type Point } from './geometry.ts';
import type { Job, Surface } from './job.ts';
import { toRoom, type Vec3 } from './surface.ts';
import { backOf } from './things.ts';
import { formatLength, inches } from './units.ts';

/** How far to the side of the seat, and how high over the floor, somebody who sits still reaches without getting up. Our own starting values, not a rule: for a real person it is tried out. The height is the 48 in that the
 *  2010 ADA Standards name for controls in a shower (access.ts). */
export const SIT_ASIDE = inches(24), SIT_HIGH = inches(48);
export type SeatReach = { name: string; seat: string; /** From the nearest edge of the seat, level, in mm. */ aside: number; /** Over the shower floor: where it begins. */ high: number; ok: boolean };
const LEAST_SEAT = 60000; // mm²: a sill or a shelf is smaller

/** Everything in a shower that one can sit on: bench or corner seat, by its height and size. */
export function seatTops(job: Job): Surface[] {
  const pans = job.surfaces.filter(s => s.wet && s.type === 'floor'); if (!pans.length) return [];
  const floor = Math.min(...pans.map(s => Math.min(...s.outline.map(p => toRoom(s, p)[2])))), near = (s: Surface) => bounds([s.outline.map((q): Point => { const [x, y] = toRoom(s, q); return [x, y]; })]), pan = pans.map(near);
  return job.surfaces.filter(s => { if (s.type === 'floor' || Math.abs(s.place.tiltDeg) > 10) return false; const high = Math.max(...s.outline.map(p => toRoom(s, p)[2])) - floor, b = near(s); return high > inches(14) && high < inches(24) && (b.x1 - b.x0) * (b.y1 - b.y0) > LEAST_SEAT && Math.min(b.x1 - b.x0, b.y1 - b.y0) > inches(9) && pan.some(p => b.x0 < p.x1 + 60 && b.x1 > p.x0 - 60 && b.y0 < p.y1 + 60 && b.y1 > p.y0 - 60); });
}
/** Empty without a seat between the walls of a shower. */
export function seatReach(job: Job): SeatReach[] {
  const pans = job.surfaces.filter(s => s.wet && s.type === 'floor'); if (!pans.length) return [];
  const floor = Math.min(...pans.map(s => Math.min(...s.outline.map(p => toRoom(s, p)[2])))), ringOf = (s: Surface) => s.outline.map(p => toRoom(s, p)), near = (s: Surface) => { const b = bounds([ringOf(s).map(([x, y]): Point => [x, y])]); return b; };
  const pan = pans.map(near), seats = seatTops(job);
  if (!seats.length) return [];
  const boxes = seats.map(s => ({ s, b: near(s) })), of = (name: string, at: Vec3[]): SeatReach => {
    const all = boxes.map(({ s, b }) => ({ seat: s.name, aside: Math.min(...at.map(([x, y]) => Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.y0 - y, 0, y - b.y1)))) })), { seat, aside } = all.reduce((a, x) => x.aside < a.aside ? x : a), high = Math.min(...at.map(p => p[2])) - floor;
    return { name, seat, aside: Math.round(aside), high: Math.round(high), ok: aside <= SIT_ASIDE && high <= SIT_HIGH };
  };
  const close = (p: Vec3) => pan.some(b => p[0] > b.x0 - inches(40) && p[0] < b.x1 + inches(40) && p[1] > b.y0 - inches(40) && p[1] < b.y1 + inches(40));
  return [...job.surfaces.filter(s => s.wet && s.type !== 'floor').flatMap(s => s.openings.filter(o => o.type === 'niche').map(o => of(o.name, o.outline.map(p => toRoom(s, p))))),
    ...job.things.filter(t => t.kind === 'shower-valve' || t.kind === 'hand-shower').flatMap(t => { const back = backOf(t), [w, , h] = t.size, at = toRoom(back, [w / 2, t.kind === 'hand-shower' ? 0 : h / 2]); return close(at) ? [of(t.name, [at])] : []; }),
    ...job.things.filter(t => job.parts.some(p => p.id === t.part && p.fixture?.slot === 'grab-bar')).flatMap(t => { const back = backOf(t), ends = [0, t.size[0]].map(x => toRoom(back, [x, t.size[2] / 2])); return ends.some(close) ? [of(t.name, ends)] : []; })].sort((a, b) => Number(a.ok) - Number(b.ok));
}
/** What the tools say of it. `all`: also what is within reach. */
export function reachWords(job: Job, all = false): string[] {
  const list = seatReach(job), f = (n: number) => formatLength(n, job.units), one = (r: SeatReach) => `${r.name} (${r.aside < 13 ? 'beside the seat' : `${f(r.aside)} from the seat`}, from ${f(r.high)} over the shower floor)`, far = list.filter(r => !r.ok), near = list.filter(r => r.ok); if (!list.length) return [];
  return [...far.length ? [`OUT OF REACH for somebody who sits on ${far[0].seat}: ${far.map(one).join('; ')}. If the seat is for a person who showers sitting down, bring them within ${f(SIT_ASIDE)} of it and under ${f(SIT_HIGH)} (our own starting values; try it with the person). If it is only for shaving or setting things down, leave them.`] : [], ...all && near.length ? [`Within reach from the seat: ${near.map(one).join('; ')}.`] : []];
}
