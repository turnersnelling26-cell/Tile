// What the tool carry_idea does: the rest of the room to go with the wall that speaks, in three ways seen side by side. The rules are in src/core/roomIdea.ts.
import { z } from 'zod';
import type { Job } from '../src/core/job.ts';
import type { Catalog } from '../src/core/products.ts';
import { CARRIES, carriedWords, carry, leadOf, metalOf, type Carry, type Place } from '../src/core/roomIdea.ts';
import { shortName } from '../src/core/wear.ts';
import { compared } from './compare.ts';
import type { Eyes } from './eyes.ts';
import { PerspectiveCamera } from 'three';
import { bounds } from '../src/core/geometry.ts';
import { toRoom } from '../src/core/surface.ts';
import { aim, photo, toScene, type Look } from '../src/view/camera.ts';

const WAYS = Object.keys(CARRIES) as [Carry, ...Carry[]], PLACES = ['pan', 'floor', 'small', 'walls'] as const satisfies readonly Place[];
export const carryShape = {
  surfaces: z.array(z.string()).min(1).optional().describe('The walls or floor that speak. Left out: the last composition, or the largest tiled wall and those in the same tile'),
  take: z.enum(WAYS).optional().describe('Lays this way. Left out: nothing is changed, and all three come side by side in one picture'),
  leave: z.array(z.enum(PLACES)).optional().describe('Places that stay as they are. pan: shower floor; floor: of the room, and a hearth; small: niche, curb, bench; walls: the other tiled walls'),
  without: z.array(z.enum(['hexagon', 'round', 'rectangle'])).optional().describe('Shapes that the client does not want, such as ["hexagon"]; nothing in them is offered. Give the same again with “take”'),
};
export type CarryAsk = { [K in keyof typeof carryShape]?: z.infer<(typeof carryShape)[K]> };
export const CARRY_SAYS = `One idea for the whole room: takes the wall that speaks (composed, or just laid) and gives the shower floor, floor, niche, curb, bench and other tiled walls tile from the catalog that goes with it, by its real colors and by what its maker allows there. Three ways: ${WAYS.map(k => `${k} (${CARRIES[k][1]})`).join(' ')} The picture runs on into the niche; curb and bench take the color at its foot. It also names the metal that goes with the wall, and taking a way gives the metal edge trim and drain grate already in the job that finish where their maker sells the same thing in it. Use it right after compose or lay_tile on the wall, look at the three, and take one; then change a single place with lay_tile where your eye says so. Replaces the field tile that lies in those places; anything with an inlay, mosaic or border stays. Undo takes it back in one step.`;

const metal = (job: Job, lead: ReturnType<typeof leadOf>) => { const { family, why } = metalOf(job, lead), wet = job.surfaces.some(s => s.wet); return `Metal that goes with it: ${family}, ${why}.${wet ? ` choose_fixtures with "finish": "${family}"; edge trim that comes later in the same.` : ''}`; };
const seen = (lead: ReturnType<typeof leadOf>) => `The wall, dark to light: ${lead.tones.map(t => `${shortName(t.material)} ${t.material.color} ${Math.round(t.share * 100)}%`).join('; ')}. At its foot it is ${lead.foot}.`;

export function takeCarried(job: Job, c: Catalog, a: CarryAsk & { take: Carry }): { job: Job; text: string } {
  const lead = leadOf(job, a.surfaces), made = carry(job, c, a.take, lead, a.leave, a.without);
  return { job: made.job, text: [seen(lead), 'Laid:', ...carriedWords(made), metal(job, lead), 'Look at it from the entrance now. Run build_up next, or again if it was done already.'].join('\n') };
}
export async function showCarried(job: Job, c: Catalog, eyes: Eyes, a: CarryAsk): Promise<{ jpeg: Buffer; text: string }> {
  const lead = leadOf(job, a.surfaces), all = WAYS.map(way => carry(job, c, way, lead, a.leave, a.without)), jpeg = await together(eyes, all.map(x => ({ title: CARRIES[x.way][0], job: x.job })));
  return { jpeg, text: [seen(lead), ...all.map((x, i) => `${'ABC'[i]}. ${carriedWords(x).join('\n')}`), metal(job, lead), 'Nothing is changed yet. To lay one: the same call with “take”.'].join('\n\n') };
}
/** The narrowest view from there that still holds every tiled wall and the floor of the shower, so that the design fills the picture and not the ceiling. A room floor may run out of it: one stands on it. */
export function closest(job: Job, l: Look, aspect: number): Look {
  const camera = new PerspectiveCamera(), laid = job.surfaces.filter(s => job.layers.some(l => l.surface === s.id)), main = laid.filter(s => s.type === 'wall' || s.wet), points = (main.length ? main : laid.filter(s => s.type !== 'floor')).flatMap(s => s.outline.map(p => toRoom(s, p)));
  if (points.length) for (let fovDeg = 34; fovDeg < l.fovDeg; fovDeg += 1) { aim(camera, { ...l, fovDeg }, aspect); if (points.every(p => { const q = toScene(p).project(camera); return q.z < 1 && Math.max(Math.abs(q.x), Math.abs(q.y)) < 0.97; })) return { ...l, fovDeg }; }
  return l;
}
/** Two to six rooms in one picture, each seen as one stands in the door: like the front of a photographer, but from eye height and looking down enough that shower floor, curb and floor are in it. */
export async function together(eyes: Eyes, rooms: { title: string; letter?: string; job: Job }[], what: '3d' | 'picture' = '3d'): Promise<Buffer> {
  const job = rooms[0].job, /* a patio is seen across the lawn */ yard = job.surfaces.length > 0 && job.surfaces.every(s => s.type === 'floor' && s.outdoors), wide = yard || job.surfaces.some(s => s.type === 'wall' && job.layers.some(l => l.surface === s.id) && (b => b.x1 - b.x0 > 1.6 * (b.y1 - b.y0))(bounds([s.outline]))), many = rooms.length > 4, size = wide ? { width: many ? 1800 : 1100, height: 1650 } : many ? { width: 1800, height: 1500 } : rooms.length === 3 ? { width: 1800, height: 1180 } : { width: 1400, height: 1500 };
  const aspect = wide ? 2 : many ? size.width / 3 / (size.height / 2) : rooms.length === 3 ? size.width / 3 / (size.height * 0.75) : rooms.length === 2 ? size.width / 2 / (size.height * 0.75) : size.width / size.height, l = photo(job, 'front', aspect), low = Math.min(...job.surfaces.map(s => s.place.z)), floors = job.surfaces.some(s => s.type === 'floor' && job.layers.some(l => l.surface === s.id));
  // Where only a floor is tiled one looks down on it; steps are looked at in their own middle, and not at the door above them.
  const laid = job.surfaces.filter(s => job.layers.some(l => l.surface === s.id)), flat = !yard && laid.length > 0 && laid.every(s => s.type === 'floor' && !s.wet), steps = !yard && laid.length > 0 && laid.every(s => s.type === 'floor' || s.type === 'other') && laid.some(s => s.type === 'other' && !s.wet);
  const at = laid.flatMap(s => s.outline.map(p => toRoom(s, p))), [xs, ys, heights] = [0, 1, 2].map(k => at.map(p => p[k])), middle = (n: number[]) => (Math.min(...n) + Math.max(...n)) / 2, mid = middle(heights), near = Math.min(...ys), deep = Math.max(...ys) - near;
  const look = flat ? { from: { x: middle(xs), y: near + 80, z: low + 1650 }, to: { x: middle(xs), y: near + 80 + Math.min(deep * 0.62, 2400), z: low }, fovDeg: 72 } : l && steps ? closest(job, { from: l.from, to: { ...l.to, z: mid }, fovDeg: 74 }, aspect) : l && floors ? closest(job, { from: { ...l.from, z: low + 1650 }, to: { ...l.to, z: low + 850 }, fovDeg: 74 }, aspect) : l;
  return (await compared(eyes, rooms.map(r => ({ ...r, parts: [], said: [] })), { what, ...size, ...look ? { look } : {} }, wide)).jpeg;
}
