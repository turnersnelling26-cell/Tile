// The one way pictures for people are taken, so that those of every job look like a set: the room alone and closed, lived in, in soft light of its own, from its doorway, upright and finely made.
// Worked out from the job, so nobody has to set light or camera. The job itself stays as it is. No browser code.
import { area, bounds, poly, type Box, type Point } from '../core/geometry.ts';
import type { Job, Surface } from '../core/job.ts';
import { toRoom } from '../core/surface.ts';
import { photo, wholeRoom, type Look } from './camera.ts';
import { moodLight } from './moods.ts';
import { lookOf } from './shell.ts';

/** Pixels. Four by five, as a shower or tub is higher than wide and its floor belongs in the picture. */
export const STANDARD = { width: 1440, height: 1800 } as const;
/** Surfaces no further apart than this (mm) are in one room; a niche or the inside of a window lies this near to its wall too. */
const TOUCHING = 300;

const boxOf = (s: Surface): Box => bounds([s.outline.map((p): Point => { const [x, y] = toRoom(s, p); return [x, y]; })]);
const apart = (a: Box, b: Box) => Math.max(a.x0 - b.x1, b.x0 - a.x1, a.y0 - b.y1, b.y0 - a.y1);

/** The rooms of a job, each with its surfaces: two bathrooms drawn side by side in one job are two. */
export function roomsOf(job: Pick<Job, 'surfaces'>): Surface[][] {
  const boxes = new Map(job.surfaces.map(s => [s, boxOf(s)])), left = new Set(job.surfaces), rooms: Surface[][] = [];
  for (const first of job.surfaces) {
    if (!left.delete(first)) continue;
    const room = [first];
    for (const s of room) for (const o of [...left]) if (apart(boxes.get(s)!, boxes.get(o)!) <= TOUCHING) { left.delete(o); room.push(o); }
    rooms.push(job.surfaces.filter(s => room.includes(s)));
  }
  return rooms;
}

/** The job with only the room this surface is in, for looking at. With one room it is the job itself: drawn beside another, both were taken for one wide open room, and no light or furniture fitted. */
export function oneRoom(job: Job, surface?: string): Job {
  const rooms = roomsOf(job); if (rooms.length < 2) return job;
  const room = rooms.find(r => r.some(s => s.id === surface)) ?? rooms[0], ids = new Set(room.map(s => s.id)), all = rooms.map(r => { const b = r.map(boxOf); return { r, b: { x0: Math.min(...b.map(b => b.x0)), y0: Math.min(...b.map(b => b.y0)), x1: Math.max(...b.map(b => b.x1)), y1: Math.max(...b.map(b => b.y1)) } }; });
  const { choices: _c, openChoice: _o, gone: _g, composed: _d, ...rest } = job;
  const nearest = (x: number, y: number) => all.reduce((m, o) => { const far = apart(o.b, { x0: x, y0: y, x1: x, y1: y }); return far < m.far ? { r: o.r, far } : m; }, { r: all[0].r, far: Infinity }).r;
  /** Whatever else belongs to surfaces that are left out, such as a warmed floor, goes with them. */
  const elsewhere = new Set(job.surfaces.map(s => s.id).filter(id => !ids.has(id))), here = (v: unknown): boolean => { const o = v as { surface?: string; surfaces?: string[] } | null; return !o || !elsewhere.has(o.surface!) && !(Array.isArray(o.surfaces) && o.surfaces.some(s => elsewhere.has(s))); };
  const kept = Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, Array.isArray(v) ? v.filter(here) : v])) as unknown as Job;
  return { ...kept, surfaces: room, things: job.things.filter(t => nearest(t.at.x, t.at.y) === room), views: [] };
}

/** From the doorway of a bath, as shares of the width of its main wall: how far back and to one side the camera stands, and how far before the wall it looks. And how high (mm), and how wide (degrees). By eye, beside the pictures of the gallery. */
const BACK = 2.62, ASIDE = 0.29, BEFORE = 0.3, HIGH = 1830, AT = 1000, WIDE = 47;
/** A wall narrower or wider than this is seen from as far as this one (mm). */
const LEAST = 1300, MOST = 2300;
const upright = (s: Surface) => Math.sin(s.place.tiltDeg * Math.PI / 180) > 0.9, size = (s: Surface) => area([poly(s.outline)]);

/** Where the picture of a room is taken from: a tiled shower or tub with a tiled floor before it from the doorway, with both in the picture. Anything else from where a photographer would stand before its main wall. */
export function standardLook(job: Job, aspect: number = STANDARD.width / STANDARD.height): Look {
  const laid = job.surfaces.filter(s => job.layers.some(l => l.surface === s.id)), wet = laid.filter(s => s.wet && s.type === 'wall' && upright(s)), wall = [...wet].sort((a, b) => size(b) - size(a))[0] as Surface | undefined;
  const front = wall && laid.some(s => s.type === 'floor' && !s.wet && !upright(s) && s.outline.some(p => { const [x, y, z] = toRoom(s, p), o = toRoom(wall, [0, 0]), n = toRoom(wall, [0, 0], 1); return z < wall.place.z + 1 && (x - o[0]) * (n[0] - o[0]) + (y - o[1]) * (n[1] - o[1]) > size(wall) / 1e4; }));
  if (!wall || !front) return photo(job, 'front', aspect) ?? wholeRoom(job, aspect);
  const b = bounds([wall.outline]), mid = (b.x0 + b.x1) / 2, w = Math.min(MOST, Math.max(LEAST, b.x1 - b.x0)), at = (u: number, out: number, z: number) => { const [x, y] = toRoom(wall, [u, 0], out); return { x, y, z }; };
  // It stands on the side with less in the way, so that a vanity does not hide the floor.
  const o = toRoom(wall, [mid, 0]), e = toRoom(wall, [mid + 1, 0]), lean = job.things.filter(t => t.at.z < 300 && t.size[2] > 500).reduce((sum, t) => { const a = t.turnDeg * Math.PI / 180, x = t.at.x + t.size[0] / 2 * Math.cos(a) + t.size[1] / 2 * Math.sin(a), y = t.at.y + t.size[0] / 2 * Math.sin(a) - t.size[1] / 2 * Math.cos(a); return sum + ((x - o[0]) * (e[0] - o[0]) + (y - o[1]) * (e[1] - o[1])) * t.size[0] * t.size[1]; }, 0);
  return { from: at(mid + (lean > 0 ? -1 : 1) * ASIDE * w, BACK * w, HIGH), to: at(mid, BEFORE * w, AT), fovDeg: WIDE };
}

/** Airier than the plain light of day, and more of it on the tile of a shower, most of all where a window behind makes its wall look gray. By eye. */
const BRIGHTER = 1.15;
/** What the standard picture of a room shows: that room alone, furnished, by day or, where it has no window, with its lights on. */
export function standardJob(job: Job, surface?: string): Job {
  const room = oneRoom(job, surface), light = moodLight(room, 'day');
  return { ...room, room: { ...lookOf(room), furnished: true }, lighting: { ...light, brightness: Math.round(light.brightness * BRIGHTER * 100) / 100, lamps: light.lamps.map(l => /^Shower light/.test(l.name) ? { ...l, lumens: Math.round(l.lumens * (light.throughWindow ? 2.4 : 1.25)), beam: 110 } : l) } };
}
