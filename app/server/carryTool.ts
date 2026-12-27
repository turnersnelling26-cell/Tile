// What the tool carry_idea does: the rest of the room to go with the wall that speaks, in three ways seen side by side. The rules are in src/core/roomIdea.ts.
import { z } from 'zod';
import type { Job } from '../src/core/job.ts';
import type { Catalog } from '../src/core/products.ts';
import { familyOf } from '../src/core/fixtures.ts';
import { CARRIES, carriedWords, carry, leadOf, metalFor, type Carry, type Place } from '../src/core/roomIdea.ts';
import { shortName } from '../src/core/wear.ts';
import { compared } from './compare.ts';
import type { Eyes } from './eyes.ts';
import { bounds } from '../src/core/geometry.ts';
import { photo, type Look } from '../src/view/camera.ts';

const WAYS = Object.keys(CARRIES) as [Carry, ...Carry[]], PLACES = ['pan', 'floor', 'small', 'walls'] as const satisfies readonly Place[];
export const carryShape = {
  surfaces: z.array(z.string()).min(1).optional().describe('The walls or floor that speak. Left out: the last composition, or the largest tiled wall and those in the same tile'),
  take: z.enum(WAYS).optional().describe('Lays this way. Left out: nothing is changed, and all three come side by side in one picture'),
  leave: z.array(z.enum(PLACES)).optional().describe('Places that stay as they are. pan: shower floor; floor: of the room, and a hearth; small: niche, curb, bench; walls: the other tiled walls'),
};
export type CarryAsk = { [K in keyof typeof carryShape]?: z.infer<(typeof carryShape)[K]> };
export const CARRY_SAYS = `One idea for the whole room: takes the wall that speaks (composed, or just laid) and gives the shower floor, floor, niche, curb, bench and other tiled walls tile from the catalog that goes with it, by its real colors and by what its maker allows there. Three ways: ${WAYS.map(k => `${k} (${CARRIES[k][1]})`).join(' ')} The picture runs on into the niche; curb and bench take the color at its foot. It also names the metal that goes with the wall. Use it right after compose or lay_tile on the wall, look at the three, and take one; then change a single place with lay_tile where your eye says so. Replaces the field tile that lies in those places; anything with an inlay, mosaic or border stays. Undo takes it back in one step.`;

const metal = (job: Job, lead: ReturnType<typeof leadOf>) => { const chosen = [...new Set(job.parts.flatMap(p => p.fixture ? familyOf(p.fixture.finish) ?? [] : []))].filter(f => f !== 'white'), { family, why } = chosen.length === 1 ? { family: chosen[0], why: 'as the fittings already chosen for this job' } : metalFor(lead), wet = job.surfaces.some(s => s.wet); return `Metal that goes with it: ${family}, ${why}.${wet ? ` choose_fixtures with "finish": "${family}"; edge trim and grate in the same.` : ''}`; };
const seen = (lead: ReturnType<typeof leadOf>) => `The wall, dark to light: ${lead.tones.map(t => `${shortName(t.material)} ${t.material.color} ${Math.round(t.share * 100)}%`).join('; ')}. At its foot it is ${lead.foot}.`;

export function takeCarried(job: Job, c: Catalog, a: CarryAsk & { take: Carry }): { job: Job; text: string } {
  const lead = leadOf(job, a.surfaces), made = carry(job, c, a.take, lead, a.leave);
  return { job: made.job, text: [seen(lead), 'Laid:', ...carriedWords(made), metal(job, lead), 'Look at it from the entrance now. Run build_up next, or again if it was done already.'].join('\n') };
}
export async function showCarried(job: Job, c: Catalog, eyes: Eyes, a: CarryAsk): Promise<{ jpeg: Buffer; text: string }> {
  const lead = leadOf(job, a.surfaces), all = WAYS.map(way => carry(job, c, way, lead, a.leave)), jpeg = await together(eyes, all.map(x => ({ title: CARRIES[x.way][0], job: x.job })));
  return { jpeg, text: [seen(lead), ...all.map((x, i) => `${'ABC'[i]}. ${carriedWords(x).join('\n')}`), metal(job, lead), 'Nothing is changed yet. To lay one: the same call with “take”.'].join('\n\n') };
}
/** Two to four rooms in one picture, each seen as one stands in the door: like the front of a photographer, but from eye height and looking down enough that shower floor, curb and floor are in it. */
export async function together(eyes: Eyes, rooms: { title: string; job: Job }[], what: '3d' | 'picture' = '3d'): Promise<Buffer> {
  const job = rooms[0].job, wide = job.surfaces.some(s => s.type === 'wall' && job.layers.some(l => l.surface === s.id) && (b => b.x1 - b.x0 > 1.6 * (b.y1 - b.y0))(bounds([s.outline]))), size = wide ? { width: 1100, height: 1650 } : rooms.length === 3 ? { width: 1800, height: 1180 } : { width: 1400, height: 1500 };
  const aspect = wide ? 2 : rooms.length === 3 ? size.width / 3 / (size.height * 0.75) : rooms.length === 2 ? size.width / 2 / (size.height * 0.75) : size.width / size.height, l = photo(job, 'front', aspect), low = Math.min(...job.surfaces.map(s => s.place.z)), floors = job.surfaces.some(s => s.type === 'floor' && job.layers.some(l => l.surface === s.id));
  const look: Look | null = l && floors ? { from: { ...l.from, z: low + 1650 }, to: { ...l.to, z: low + 850 }, fovDeg: Math.max(l.fovDeg, 74) } : l;
  return (await compared(eyes, rooms.map(r => ({ ...r, parts: [], said: [] })), { what, ...size, ...look ? { look } : {} }, wide)).jpeg;
}
