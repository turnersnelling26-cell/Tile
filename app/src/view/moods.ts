// Ready ways to light a job for the 3D view and pictures, as a photographer of rooms would: light with a direction, from a window or from lamps where an electrician
// would set them. Worked out from the room round the job, so they fit any space. No browser code. For looks only: this is not a lighting plan.
import { Color } from 'three';
import { area, bounds, poly, type Point } from '../core/geometry.ts';
import { cutFrom, type Job, type Lamp, type Lighting } from '../core/job.ts';
import { SUNNY } from '../core/starter.ts';
import { toRoom } from '../core/surface.ts';
import { tidy } from '../core/units.ts';
import { intoRoom, lookOf, shellOf, type RoomBox, type Shell } from './shell.ts';

export const MOODS = {
  day: { words: 'Soft daylight', says: 'From the window, with the lamps low. Shows color and shine as on a bright day.' },
  evening: { words: 'Evening, lamps on', says: 'Warm recessed lights and a dark window. Shows how the room feels at night.' },
  graze: { words: 'Light along the wall', says: 'Narrow lamps close to the main tiled wall. Shows relief, texture and how level the tile is set.' },
  even: { words: 'Even and neutral', says: 'The same light everywhere. The best one to judge and compare colors by.' },
} as const satisfies Record<string, { words: string; says: string }>;
export type Mood = keyof typeof MOODS;
export const MOOD_IDS = Object.keys(MOODS) as Mood[];
/** The moods that make sense for a job: out of doors there are no lamps and no window, and the evening is the last hour of sun. */
export const moodsFor = (job: Job): Mood[] => shellOf(job) ? MOOD_IDS : ['day', 'evening', 'even'];
/** Words for a mood where it means something else out of doors. */
export const moodSays = (job: Job, m: Mood): { words: string; says: string } => m === 'evening' && !shellOf(job) ? { words: 'Last hour of sun', says: 'Low, warm sun and long shadows, as when one sits outside in the evening.' } : m === 'day' && !shellOf(job) ? { words: 'Sun', says: 'A clear day with the sun up.' } : MOODS[m];

/** Lamps are planned to give their part of the room this much light on average (lux), and stand about this far apart (mm). Our own starting values. */
const EVERY = 1200, WET_EVERY = 900, LENS = 100;
/** How far from the wall the lamps stand that shine along it, and how far apart (mm). */
const BESIDE = 230, ALONG = 520;

type Area = { box: RoomBox; every: number };
/** A row or grid of lamps over a part of the room, in its own directions. */
const grid = ({ box, every }: Area): Point[] => {
  const [w, d] = [box.p1 - box.p0, box.q1 - box.q0], [n, m] = [w, d].map(v => Math.max(1, Math.round(v / every)));
  return Array.from({ length: n * m }, (_, i): Point => [box.p0 + (i % n + 0.5) * w / n, box.q0 + (Math.floor(i / n) + 0.5) * d / m]);
};
const sizeOf = (b: RoomBox) => (b.p1 - b.p0) * (b.q1 - b.q0) / 1e6;

/** The shower: over its wet floor, or the recess it stands in, from its mouth to its back wall. */
function wetOf(job: Job, { box, held, recess, turnDeg }: Shell): RoomBox | null {
  const { to: into } = intoRoom(turnDeg), floor = job.surfaces.filter(s => s.wet && s.type === 'floor').map(s => s.outline.map(p => into(toRoom(s, p))));
  if (floor.length) { const b = bounds(floor); return { p0: b.x0, p1: b.x1, q0: b.y0, q1: b.y1 }; }
  if (!recess) return null;
  const { side, from, to } = recess;
  return side === 'back' ? { p0: from, p1: to, q0: box.q1, q1: held.q1 } : side === 'front' ? { p0: from, p1: to, q0: held.q0, q1: box.q0 } : side === 'left' ? { p0: held.p0, p1: box.p0, q0: from, q1: to } : { p0: box.p1, p1: held.p1, q0: from, q1: to };
}

/** Lamps close to the largest tiled wall, in a row along it, inside the room. */
function alongWall(job: Job, ceiling: number): Point[] {
  const walls = job.surfaces.filter(s => (s.type === 'wall' || s.type === 'panel') && Math.sin(s.place.tiltDeg * Math.PI / 180) > 0.9 && job.layers.some(l => l.surface === s.id));
  const size = (s: Job['surfaces'][number]) => { const b = bounds([s.outline]); return (b.x1 - b.x0) * (b.y1 - b.y0); }, wall = walls.sort((a, b) => size(b) - size(a))[0];
  if (!wall) return [];
  const b = bounds([wall.outline]), n = Math.max(1, Math.round((b.x1 - b.x0) / ALONG)), up = Math.min(b.y1, ceiling - wall.place.z);
  // Not over what hangs there: a cabinet would keep the light off the tile.
  const free = ([x, y]: Point) => !job.things.some(t => { const a = t.turnDeg * Math.PI / 180, u = (x - t.at.x) * Math.cos(a) + (y - t.at.y) * Math.sin(a), v = (x - t.at.x) * Math.sin(a) - (y - t.at.y) * Math.cos(a); return t.at.z > 900 && t.size[0] > 400 && t.size[1] > 200 && u > -100 && u < t.size[0] + 100 && v > -50 && v < t.size[1] + 100; });
  return Array.from({ length: n }, (_, i): Point => { const [x, y] = toRoom(wall, [b.x0 + (i + 0.5) * (b.x1 - b.x0) / n, up], BESIDE); return [x, y]; }).filter(free);
}

/** Strips under wall cabinets, which keep the light of the ceiling off a backsplash. */
const underCabinets = (job: Job, lumensPerMetre: number, kelvin: number): Lamp[] => job.things.filter(t => t.kind === 'wall-cabinets' && t.size[0] > 200).map((t, i) => {
  const { x, y } = t.at, a = t.turnDeg * Math.PI / 180, along = t.size[0] / 2, out = t.size[1] * 0.6; // seen from its front, a thing comes out of the wall towards -y at 0 degrees
  return { id: `mood-strip-${i + 1}`, name: `Light under ${t.name.toLowerCase()}`, at: { x: tidy(x + along * Math.cos(a) + out * Math.sin(a)), y: tidy(y + along * Math.sin(a) - out * Math.cos(a)), z: tidy(t.at.z - 8) }, size: [tidy(t.size[0] - 80), 30], turnDeg: t.turnDeg, lumens: Math.round(lumensPerMetre * t.size[0] / 1000), kelvin };
});

/** How much of the light its surfaces send back on average: the painted ones, the ceiling, a floor of middling color, and the tile by its own color. */
export function sendsBack(job: Job, { box, ceiling }: Pick<Shell, 'box' | 'ceiling'>): number {
  const light = (c: string) => { const { r, g, b } = new Color(c); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }, [w, d, h] = [box.p1 - box.p0, box.q1 - box.q0, ceiling].map(v => v / 1000), walls = 2 * (w + d) * h, floor = w * d;
  const tiled = job.surfaces.flatMap(s => { const l = job.layers.find(l => l.surface === s.id), m = l && job.materials.find(m => m.id === cutFrom(l)[0]); return m ? [{ size: area([poly(s.outline)]) / 1e6, light: light(m.color) }] : []; }), size = tiled.reduce((t, x) => t + x.size, 0), whole = walls + floor;
  const share = Math.min(0.8, size / whole), tile = size ? tiled.reduce((t, x) => t + x.light * x.size, 0) / size : 0;
  return Math.min(0.75, ((share * tile + (1 - share) * (walls * light(lookOf(job).paint) + floor * 0.3) / whole) * whole + floor * 0.85) / (whole + floor));
}
/** The camera set to the light there is, as any camera does: opened further in a dark room. `wanted` is the average light (lux) that needs no change. */
function metered(job: Job, shell: Shell, l: Lighting, wanted: number): Lighting {
  const { box, ceiling } = shell, [w, d, h] = [box.p1 - box.p0, box.q1 - box.q0, ceiling].map(v => v / 1000), all = 2 * (w * d + w * h + d * h), gone = 1 - sendsBack(job, shell);
  const lux = l.lamps.reduce((t, x) => t + x.lumens, 0) / all / gone + l.daylight * (l.throughWindow ? 0.4 / gone : 0.3); // a window gives what light.ts makes it give; without one part of the open daylight gets in
  return { ...l, brightness: Math.round(Math.min(3, Math.max(0.5, wanted / lux)) * 100) / 100 };
}

/** The light of a job in one of the moods. It takes the place of all light the job had. */
export function moodLight(job: Job, mood: Mood): Lighting {
  const shell = shellOf(job), from = job.lighting.daylightFromDeg;
  if (!shell) return mood === 'even' ? { daylight: 600, daylightFromDeg: from, brightness: 1, whiteBalance: 6500, lamps: [] } : mood === 'evening' ? { daylight: 700, daylightFromDeg: from, brightness: 0.75, whiteBalance: 5200, lamps: [] } : { ...SUNNY, daylightFromDeg: from, lamps: [] };
  const turn = intoRoom(shell.turnDeg), shower = wetOf(job, shell), room: Area = { box: shell.box, every: EVERY }, wet: Area | null = shower && { box: shower, every: WET_EVERY }, z = tidy(shell.ceiling);
  const window = shell.walls.some(w => w.window) || job.surfaces.some(s => s.openings.some(o => o.type === 'window')), apart = ([p, q]: Point) => !shower || p < shower.p0 || p > shower.p1 || q < shower.q0 || q > shower.q1;
  let count = 0;
  const cans = (at: Point[], lumens: number, kelvin: number, beam: number, name: string): Lamp[] => at.map(([x, y]) => ({ id: `mood-${++count}`, name: `${name} ${count}`, at: { x: tidy(x), y: tidy(y), z }, size: [LENS, LENS], turnDeg: 0, lumens: Math.round(lumens), kelvin, beam }));
  /** Enough lamps for an area to get `lux` if all their light fell on its floor. */
  const over = (a: Area | null, lux: number, kelvin: number, beam: number, name: string) => { if (!a) return []; const at = a === room ? grid(a).filter(apart) : grid(a); return cans(at.map(p => turn.from(p)), lux * sizeOf(a.box) / grid(a).length, kelvin, beam, name); };
  const base = { daylightFromDeg: from, ...window ? { throughWindow: true } : {} }; // in a room without one, daylight comes from behind the camera
  const set = (l: Omit<Lighting, 'brightness'>, wanted: number) => metered(job, shell, { ...l, brightness: 1 }, wanted);
  // An inside bath or powder room has no daylight at all, at noon neither: there its lights are on.
  if (mood === 'day' && !window) return lightsOn();
  switch (mood) {
    case 'day': return set({ ...base, daylight: 230, whiteBalance: 4900, lamps: [...over(wet, 420, 4800, 80, 'Shower light'), ...underCabinets(job, 250, 4800)] }, 290);
    case 'evening': return set({ ...base, daylight: 6, whiteBalance: 2950, lamps: [...over(wet, 420, 2900, 60, 'Shower light'), ...over(room, 200, 2900, 70, 'Recessed light'), ...underCabinets(job, 350, 2900)] }, 260);
    case 'graze': return set({ ...base, daylight: 45, whiteBalance: 3150, lamps: [...cans(alongWall(job, shell.ceiling), 420, 3200, 36, 'Wall light'), ...over(room, 90, 3000, 80, 'Recessed light'), ...underCabinets(job, 350, 3200)] }, 230);
    case 'even': return set({ daylight: 420, daylightFromDeg: from, whiteBalance: 5500, lamps: [...shower ? [panel(turn.from([(shower.p0 + shower.p1) / 2, (shower.q0 + shower.q1) / 2]), z, sizeOf(shower) * 350, 'Shower light', 'mood-a')] : [], panel(turn.from([(shell.box.p0 + shell.box.p1) / 2, (shell.box.q0 + shell.box.q1) / 2]), z, sizeOf(shell.box) * 250, 'Room light', 'mood-b')] }, 270);
  }
  /** Lamps that throw their light wide, up the walls too, as a ceiling light and the one over a mirror do, and a camera set to their color, so that white comes out white. */
  function lightsOn(): Lighting { return set({ ...base, daylight: 20, whiteBalance: ON, lamps: [...over(wet, 420, ON, WIDE, 'Shower light'), ...over(room, 320, ON, WIDE, 'Ceiling light'), ...underCabinets(job, 250, ON)] }, 330); }
}
/** Color (kelvin) and beam (degrees) of the lights in a room without a window. Our own. */
const ON = 4000, WIDE = 110;
const panel = ([x, y]: Point, z: number, lumens: number, name: string, id: string): Lamp => ({ id, name, at: { x: tidy(x), y: tidy(y), z }, size: [900, 600], turnDeg: 0, lumens: Math.round(lumens), kelvin: 5500 });

/** Whether a picture would come out dark: a room with walls on all sides, tiled or painted, without a window or a lamp in the job. A bathroom without a window has its light on. */
export function unlit(job: Job): boolean {
  const shell = shellOf(job); if (!shell || job.lighting.lamps.length || shell.walls.some(w => w.window) || job.surfaces.some(s => s.openings.some(o => o.type === 'window'))) return false;
  const { box: b } = shell, { to } = intoRoom(shell.turnDeg), closed = new Set<string>(shell.walls.map(w => w.name));
  for (const s of job.surfaces) if (shell.outer.has(s.id)) { const r = bounds([s.outline.map(p => to(toRoom(s, p)))]), near = (n: number, m: number) => Math.abs(n - m) < 300; if (r.y1 - r.y0 < 60) closed.add(near(r.y0, b.q0) ? 'front' : 'back'); else if (r.x1 - r.x0 < 60) closed.add(near(r.x0, b.p0) ? 'left' : 'right'); }
  return closed.size === 4;
}
/** The job as it is lit for a picture: with its own light, or, where that would be none at all, with the lights on. */
export const litFor = (job: Job): Job => unlit(job) ? { ...job, lighting: moodLight(job, 'day') } : job;

/** Which mood the light of a job is, if it is one. */
export const moodOf = (job: Job): Mood | null => moodsFor(job).find(m => JSON.stringify(sorted(moodLight(job, m))) === JSON.stringify(sorted(job.lighting))) ?? null;
const sorted = (l: Lighting) => [l.daylight, l.daylightFromDeg, l.brightness, l.whiteBalance, !!l.throughWindow, l.lamps.map(x => [x.at.x, x.at.y, x.at.z, x.size, x.lumens, x.kelvin, x.beam ?? null])];
