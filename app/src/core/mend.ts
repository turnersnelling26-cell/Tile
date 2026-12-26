// What the app draws better today than when a job was made, or what no longer fits after a size changed, and can put right in one press. It never does so by itself: the job may have been priced, approved or cut already.
import { misfits, refitted } from './artSize.ts';
import { plateSized } from './boxes.ts';
import { valveHoles } from './fixtures.ts';
import type { Job } from './job.ts';
import { fitSills, longSills } from './sides.ts';
import { FREE_WALL, thicken, thinWalls } from './stand.ts';
import { formatLength } from './units.ts';

export const MENDS = ['side-walls', 'sills', 'valve-holes', 'outlets', 'art'] as const;
export type MendKind = typeof MENDS[number];
export type Mend = { kind: MendKind; /** What is drawn now, and why that is worse. */ why: string; /** What the button does. */ does: string };
const names = (all: string[]) => [...new Set(all)].join(', ');

/** What could be put right here. Empty for a job that is up to date. */
export function mends(job: Job): Mend[] {
  const walls = thinWalls(job), sills = longSills(job), holes = valveHoles(job), plates = plateSized(job), art = misfits(job);
  return [
    ...walls.length ? [{ kind: 'side-walls' as const, why: `${names(walls.map(t => t.wall.name))}: drawn without thickness, so the floor outside is cut to the face of the tile inside.`, does: 'Give the wall its thickness' }] : [],
    ...sills.length ? [{ kind: 'sills' as const, why: `${names(sills.map(c => c.one.surface.name))}: runs on under the sides, so the wall tile below needs a notch at both ends. Between the sides, it is cut straight.`, does: 'Fit the sill between the sides' }] : [],
    ...holes.length ? [{ kind: 'valve-holes' as const, why: `${names(holes.map(h => `${h.opening.name} on ${h.surface.name}`))}: ${holes[0].square ? 'the hole is round, and the guard of this valve is square' : `the sheet of the valve behind it asks for a hole of ${formatLength(holes[0].d, job.units)}`}.`, does: holes[0].square ? 'Make the hole square' : 'Cut the hole to the valve' }] : [],
    ...plates.length ? [{ kind: 'outlets' as const, why: `${names(plates.map(p => `${p.opening.name} on ${p.surface.name}`))}: drawn as large as the cover plate, so the plate would not hide the cut in the tile.`, does: 'Cut to the box, under the plate' }] : [],
    ...art.length ? [{ kind: 'art' as const, why: `${names(art.map(m => `${m.layer.name} on ${m.surface.name}`))}: drawn to fit, and the size has changed since. It would be cut off at an edge or leave a strip bare.`, does: 'Draw it again for the new size' }] : [],
  ];
}

/** The job with those put right. `thick`: of the side walls, with the boards on both sides (mm). Tile keeps its place, so the cuts beside what changed are other ones. */
export function mended(job: Job, kinds: readonly MendKind[], thick = FREE_WALL): { job: Job; notes: string[] } {
  const notes: string[] = [], there = mends(job).filter(m => kinds.includes(m.kind)), is = (k: MendKind) => there.some(m => m.kind === k); let now = job;
  if (is('side-walls')) { now = thicken(now, thick); const left = thinWalls(now), done = thinWalls(job).filter(t => !left.some(l => l.wall.id === t.wall.id && l.floor.id === t.floor.id));
    if (done.length) notes.push(`${names(done.map(t => t.floor.name))} now ends ${formatLength(thick, job.units)} from the face inside ${names(done.map(t => t.wall.name))}. Look for the best start of its tile again.`);
    if (left.length) notes.push(`${names(left.map(t => t.floor.name))} would be cut in two by ${names(left.map(t => t.wall.name))}. Draw that floor by hand.`); }
  if (is('sills')) { notes.push(`Between their sides now: ${names(longSills(now).map(c => c.one.surface.name))}. The wall tile round the opening is cut straight.`); now = { ...now, surfaces: fitSills(now) }; }
  if (is('valve-holes')) { const holes = valveHoles(now); notes.push(`${holes[0].square ? 'Square' : `${formatLength(holes[0].d, job.units)} wide`} now: ${names(holes.map(h => h.opening.name))}, on the wall, its board and the cut list.`);
    now = { ...now, surfaces: now.surfaces.map(s => ({ ...s, openings: s.openings.map(o => { const h = holes.find(x => x.surface.id === s.id && x.opening.id === o.id); return h ? { ...o, outline: h.outline } : o; }) })) }; }
  if (is('outlets')) { const plates = plateSized(now); notes.push(`Drawn as the box now, smaller than its plate on every side: ${names(plates.map(p => p.opening.name))}. Measure the real box before the tile is cut.`);
    now = { ...now, surfaces: now.surfaces.map(s => ({ ...s, openings: s.openings.map(o => { const p = plates.find(x => x.surface.id === s.id && x.opening.id === o.id); return p ? { ...o, outline: p.outline } : o; }) })) }; }
  if (is('art')) { const r = refitted(now); now = r.job; notes.push(...r.notes); }
  return { job: now, notes };
}
