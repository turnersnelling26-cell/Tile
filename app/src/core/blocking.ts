// Grab bars: where they hang, and the solid wood that has to stand behind their ends before the board goes on. A person holds on to them, so it is asked for
// until somebody has written down that it is in. Where the screws go is on the sheet that comes with the bar; how large the wood is drawn is our own choice.
import { bounds, type Point } from './geometry.ts';
import { newId, type Job, type Part, type Surface, type Thing } from './job.ts';
import { contains } from './layout.ts';
import { toRoom } from './surface.ts';
import { backOf, onSurface } from './things.ts';
import { formatLength, inches } from './units.ts';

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
    ...[...new Set(bars.map(b => b.surface))].filter(s => !blockingIn(job, s)).map(s => ({ text: `Grab bar on ${s.name}: nobody has written down yet that solid wood (blocking) is in the wall behind both ends. It has to be in before the board goes on. Once it is, note “${BLOCKING_NOTE}” under Site, as work done.`, surface: s.id }))];
}
