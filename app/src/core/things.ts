// Things that stand in the room for pictures: cabinets, a range hood, a door, a glass screen, a plain box. Nothing is cut round them and they are in
// no list or sheet. Each stands with its back against a wall, like a drawing on it: across, up, and out into the room.
import { bounds } from './geometry.ts';
import { newId, type Job, type Surface, type Thing } from './job.ts';
import { newSurface } from './starter.ts';
import { toRoom } from './surface.ts';
import { inches, tidy } from './units.ts';

/** What can be added, with starting sizes of our own (in: width, depth, height, and how high it stands). The width of a baseboard is that of its wall. */
export const PRESETS = {
  'wall-cabinets': { words: 'Wall cabinets', kind: 'wall-cabinets', size: [36, 13, 30], up: 54, color: '#e8e6e0', finish: 'satin' },
  'base-cabinets': { words: 'Base cabinets', kind: 'base-cabinets', size: [36, 24, 34.5], up: 0, color: '#e8e6e0', finish: 'satin' },
  hood: { words: 'Range hood', kind: 'hood', size: [30, 20, 42], up: 66, color: '#b9bcbe', finish: 'satin' },
  door: { words: 'Door', kind: 'door', size: [36, 0.75, 82], up: 0, color: '#f2f0ea', finish: 'satin' },
  glass: { words: 'Glass screen', kind: 'glass', size: [30, 0.375, 78], up: 0, color: '#7fa396', finish: 'gloss' },
  baseboard: { words: 'Baseboard', kind: 'box', size: [96, 0.625, 5.5], up: 0, color: '#f4f2ec', finish: 'satin' },
  box: { words: 'Plain box', kind: 'box', size: [24, 18, 18], up: 0, color: '#c9c5bc', finish: 'matte' },
} as const satisfies Record<string, { words: string; kind: Thing['kind']; size: readonly [number, number, number]; up: number; color: string; finish: Thing['finish'] }>;
export type Preset = keyof typeof PRESETS;
export const KINDS: Record<Thing['kind'], string> = { 'wall-cabinets': 'Wall cabinets', 'base-cabinets': 'Base cabinets', hood: 'Range hood', door: 'Door', glass: 'Glass screen', box: 'Plain box' };

/** The upright plane at the back of a thing, from its lower left corner, seen from its front. */
export const backOf = (t: Pick<Thing, 'at' | 'turnDeg' | 'size'>): Surface => ({ ...newSurface('back', 'Back', 'wall', t.size[0], t.size[2]), place: { ...t.at, turnDeg: t.turnDeg, tiltDeg: 90 } });

/** A new thing in the middle of a surface: against it when it is a wall, on it otherwise. Heights are from the floor of the room. */
export function newThing(job: Job, preset: Preset, s?: Surface): Thing {
  const { words, kind, size, up, color, finish } = PRESETS[preset], [w, d, h] = size.map(inches), b = s && bounds([s.outline]), wall = s !== undefined && s.place.tiltDeg > 45;
  const wide = preset === 'baseboard' && wall ? tidy(b!.x1 - b!.x0) : w, room = job.surfaces.filter(x => x.type === 'floor').map(x => Math.min(...x.outline.map(p => toRoom(x, p)[2])));
  const [x, y, z] = s ? toRoom(s, [(b!.x0 + b!.x1) / 2 - wide / 2, wall ? 0 : (b!.y0 + b!.y1) / 2 + d / 2]) : [0, 0, 0], ground = wall || !s ? Math.min(0, ...room) : z;
  return { id: newId(words, job.things.map(t => t.id)), name: words, kind, at: { x: tidy(x), y: tidy(y), z: tidy(ground + inches(up)) }, size: [wide, d, h], turnDeg: s?.place.turnDeg ?? 0, color, finish };
}
