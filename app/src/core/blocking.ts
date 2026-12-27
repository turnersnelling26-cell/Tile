// Grab bars: where they hang, and the solid wood that has to stand behind their ends before the board goes on. A person holds on to them, so it is asked for
// until somebody has written down that it is in. Where the screws go is on the sheet that comes with the bar; how large the wood is drawn is our own choice.
import { bounds, type Point } from './geometry.ts';
import { newId, type Job, type Opening, type Part, type Surface, type Thing } from './job.ts';
import { contains } from './layout.ts';
import { toRoom } from './surface.ts';
import { seatTops } from './seatReach.ts';
import { backOf, newThing, onSurface } from './things.ts';
import { formatLength, inches, tidy } from './units.ts';

/** How high the wood is drawn, and how far it runs past each end of the bar: a 2 x 6 on the flat. Our own starting values. */
export const BAR_WOOD = { high: inches(5.5), past: inches(3) };
/** What is written down once the wood is in: in the notes of the job, or as work done under Site. */
export const BLOCKING_NOTE = 'Blocking behind the grab bar', IN_SPANISH = 'Refuerzo detrás de la barra de apoyo';
export type Bar = { thing: Thing; part: Part; surface: Surface; /** Its middle, in the directions of the wall. */ at: Point; /** Its ends along the wall. */ ends: [number, number]; /** Its middle over the floor line. */ up: number };

const out = (s: Surface) => { const a = toRoom(s, [0, 0]), b = toRoom(s, [0, 0], 1); return b.map((v, i) => v - a[i]); };
/** Every grab bar of the buying list that is drawn at a wall. */
export function grabBars(job: Job): Bar[] {
  return job.things.flatMap((thing): Bar[] => {
    const part = job.parts.find(p => p.id === thing.part && p.count > 0 && p.fixture?.slot === 'grab-bar'); if (!part) return [];
    const back = backOf(thing), [w, , h] = thing.size, mid = toRoom(back, [w / 2, h / 2]), front = out(back);
    const near = job.surfaces.flatMap(surface => { const [x, y, off] = onSurface(surface, mid); return surface.type !== 'other' && out(surface).reduce((n, v, i) => n + v * front[i], 0) > 0.99 && off > -10 && off < 80 && contains([surface.outline], [x, y]) ? [{ surface, at: [x, y] as Point, off: Math.abs(off) }] : []; }).sort((a, b) => a.off - b.off)[0];
    if (!near) return [];
    const [a, b] = [0, w].map(x => onSurface(near.surface, toRoom(back, [x, h / 2]))[0]);
    return [{ thing, part, surface: near.surface, at: near.at, ends: [Math.min(a, b), Math.max(a, b)], up: mid[2] }];
  });
}
/** What a bar may not hang over, and how far its ends keep off it (mm): the flange behind the plate, and the solid wood, need wall there. Our own choice. */
const IN_WAY = new Set<Opening['type']>(['niche', 'window', 'door', 'outlet', 'pipe', 'fixture', 'obstacle']), CLEAR = inches(3);
const crossedBy = (surface: Surface, thing: Thing, x: number, y: number, keep: number): Opening | undefined => { const w = thing.size[0] / 2, h = thing.size[2] / 2; return surface.openings.find(o => { if (!IN_WAY.has(o.type)) return false; const b = bounds([o.outline]); return b.x0 < x + w + keep && b.x1 > x - w - keep && b.y0 < y + h && b.y1 > y - h; }); };
/** The opening a bar hangs over: nothing holds it there. */
export const barOver = (b: Bar): Opening | undefined => crossedBy(b.surface, b.thing, b.at[0], b.at[1], 0);
/** The nearest place beside it at the same height, along the wall (its middle, in the directions of the wall); null when the wall has none. */
export function barBeside(b: Bar): number | null {
  const wall = bounds([b.surface.outline]), w = b.thing.size[0] / 2, to = b.surface.openings.flatMap(o => { const q = bounds([o.outline]); return [q.x0 - CLEAR - w, q.x1 + CLEAR + w]; });
  return to.filter(x => x - w >= wall.x0 + CLEAR - 0.05 && x + w <= wall.x1 - CLEAR + 0.05 && !crossedBy(b.surface, b.thing, x, b.at[1], CLEAR - 0.1)).sort((p, q) => Math.abs(p - b.at[0]) - Math.abs(q - b.at[0]))[0] ?? null;
}
/** Bars that hang over a niche, window or the like moved beside it, with the reason in words. Without room for one it stays, and `barProblems` asks for another place. */
export function clearBars(job: Job): { job: Job; said: string[]; moved: string[] } {
  let next = job; const said: string[] = [], moved: string[] = [], len = (n: number) => formatLength(n, job.units);
  for (const b of grabBars(job)) {
    const o = barOver(b), x = o && barBeside(b); if (!o || x === null || x === undefined) continue;
    const a = toRoom(b.surface, [b.at[0], 0]), c = toRoom(b.surface, [x, 0]), at = { ...b.thing.at, x: tidy(b.thing.at.x + c[0] - a[0]), y: tidy(b.thing.at.y + c[1] - a[1]) };
    next = { ...next, things: next.things.map(t => t.id === b.thing.id ? { ...t, at } : t) }; moved.push(b.part.id);
    said.push(`${b.thing.name} moved beside ${o.name}, ${len(Math.abs(x - b.at[0]))} to the ${x > b.at[0] ? 'right' : 'left'}: over an opening nothing holds it. Its middle is now ${len(x - bounds([b.surface.outline]).x0)} from the left. Ask the user whether they want to hold on there.`);
  }
  return { job: next, said, moved };
}
/** A bar that was just drawn, taken to the place on the wet walls that is nearest to a seat and not behind it: whoever sits there pulls up on it. Null without a seat, or without room beside it. */
export function barAtSeat(job: Job, id: string, walls: Surface[]): { job: Job; seat: Surface; wall: Surface; aside: number } | null {
  const seats = seatTops(job), bar = job.things.find(t => t.id === id); if (!seats.length || !bar) return null;
  const [w, , h] = bar.size, z = bar.at.z + h / 2, flat = (s: Surface) => bounds([s.outline.map((p): Point => { const [x, y] = toRoom(s, p); return [x, y]; })]), away = (b: ReturnType<typeof flat>, [x, y]: readonly number[]) => Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.y0 - y, 0, y - b.y1));
  let best: { t: Thing; seat: Surface; wall: Surface; aside: number } | null = null;
  for (const wall of walls) {
    if (wall.type !== 'wall' || Math.abs(wall.place.tiltDeg - 90) > 10) continue;
    const b = bounds([wall.outline]), t0 = { ...bar, ...newThing({ ...job, things: job.things.filter(x => x !== bar) }, 'towel-bar', wall), id: bar.id, name: bar.name, part: bar.part, size: bar.size, color: bar.color, finish: bar.finish }, mid0 = toRoom(backOf({ ...t0, at: { ...t0.at, z: bar.at.z } }), [w / 2, h / 2]), [x0, y] = onSurface(wall, mid0);
    const others = job.things.filter(x => x !== bar && (x.kind === 'shower-valve' || x.kind === 'hand-shower' || x.kind === 'shower-head')).map(x => { const [a, c, off] = onSurface(wall, toRoom(backOf(x), [x.size[0] / 2, x.size[2] / 2])); return { a, c, off, w: x.size[0] / 2, h: x.size[2] / 2 }; }).filter(o => Math.abs(o.off) < 200);
    for (let x = b.x0 + CLEAR + w / 2; x <= b.x1 - CLEAR - w / 2 + 0.05; x += inches(1)) {
      const ends = [x - w / 2, x, x + w / 2]; if (!ends.every(e => contains([wall.outline], [e, y])) || crossedBy(wall, bar, x, y, CLEAR - 0.1) || others.some(o => Math.abs(o.a - x) < o.w + w / 2 + CLEAR && Math.abs(o.c - y) < o.h + h / 2 + CLEAR)) continue;
      const at = ends.map(e => toRoom(wall, [e, y])), near = seats.map(seat => ({ seat, aside: Math.min(...at.map(p => away(flat(seat), p))) })).sort((p, q) => p.aside - q.aside)[0]; if (near.aside < CLEAR / 2 || best && near.aside >= best.aside - 0.5) continue;
      const a = toRoom(wall, [x0, 0]), c = toRoom(wall, [x, 0]); best = { t: { ...t0, at: { x: tidy(t0.at.x + c[0] - a[0]), y: tidy(t0.at.y + c[1] - a[1]), z: tidy(z - h / 2) } }, seat: near.seat, wall, aside: near.aside };
    }
  }
  return best ? { job: { ...job, things: job.things.map(t => t === bar ? best!.t : t) }, seat: best.seat, wall: best.wall, aside: best.aside } : null;
}
/** Whether somebody wrote down that the wood is in this wall. */
export function blockingIn(job: Job, wall: Surface): boolean {
  const says = (t: string) => [BLOCKING_NOTE, IN_SPANISH].some(b => t.trim().toLowerCase().startsWith(b.toLowerCase()));
  return job.site.work.some(w => (w.surface === null || w.surface === wall.id) && says(w.what)) || job.notes.split('\n').some(l => says(l) && l.includes(':') && /\S/.test(l.slice(l.indexOf(':') + 1)));
}
/** Writes down, as work done, that the wood is in every wall with a grab bar. Null when no bar hangs on a wall. */
export function noteBlocking(job: Job, on: string): Job | null {
  const walls = [...new Set(grabBars(job).map(b => b.surface))]; if (!walls.length) return null;
  const work = walls.filter(s => !blockingIn(job, s)).reduce((all, s) => [...all, { id: newId(BLOCKING_NOTE, all.map(w => w.id)), surface: s.id, on, what: BLOCKING_NOTE, by: '', note: '' }], job.site.work);
  return { ...job, site: { ...job.site, work } };
}
/** "Shower back wall, middle 18 in from the left and 34 in above the floor line". */
export const barPlace = (job: Job, b: Bar): string => `${b.surface.name}, middle ${formatLength(b.at[0] - bounds([b.surface.outline]).x0, job.units)} from the left and ${formatLength(b.up, job.units)} above the floor line`;
/** For the crew: what has to be in the wall, and where. */
export const barWood = (job: Job, b: Bar): string => { const x0 = bounds([b.surface.outline]).x0; return `Before the board goes on: solid wood (blocking) in the wall behind both ends, ${formatLength(b.ends[0] - x0, job.units)} and ${formatLength(b.ends[1] - x0, job.units)} from the left, ${formatLength(b.up, job.units)} above the floor line`; };
/** What is open about the grab bars of a job. */
export function barProblems(job: Job): { text: string; surface: string | null }[] {
  const bars = grabBars(job);
  return [...job.parts.filter(p => p.fixture?.slot === 'grab-bar' && p.count > 0 && !bars.some(b => b.part === p)).map(p => ({ text: `${p.name} is on the list and hangs on no wall, so nobody can tell where its solid wood has to go. Draw it at its place.`, surface: null })),
    ...bars.flatMap(b => { const o = barOver(b), x = o && barBeside(b), x0 = bounds([b.surface.outline]).x0; return o ? [{ text: `${b.thing.name} hangs over ${o.name} on ${b.surface.name}, where nothing can hold it. ${x === null || x === undefined ? 'At this height the wall has no free place long enough: choose another height, a shorter bar or another wall.' : `Move it: the nearest free place at this height is with its middle ${formatLength(x - x0, job.units)} from the left.`}`, surface: b.surface.id }] : []; }),
    ...[...new Set(bars.map(b => b.surface))].filter(s => !blockingIn(job, s)).map(s => ({ text: `Grab bar on ${s.name}: nobody has written down yet that solid wood (blocking) is in the wall behind both ends. It has to be in before the board goes on. Once it is, note “${BLOCKING_NOTE}” under Site, as work done.`, surface: s.id }))];
}
