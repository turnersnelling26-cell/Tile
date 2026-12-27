// Things that stand in the room for pictures: cabinets, a range hood, a door, a tub, a shower head. They are in no list or sheet, and nothing is cut round
// them until the user asks for the holes a sink or a fitting needs, which are then ordinary openings of the surface. Each stands with its back against a wall, like a drawing on it: across, up, and out into the room.
import { boardThick } from './base.ts';
import { bounds, type Point } from './geometry.ts';
import { cutFrom, isDrawing, newId, type Job, type Opening, type Surface, type Thing } from './job.ts';
import { contains } from './layout.ts';
import { holeRing, roundOf } from './round.ts';
import { lengthMm } from './catalog.ts';
import { reshape, sidesOf } from './sides.ts';
import { newSurface } from './starter.ts';
import { toRoom, type Vec3 } from './surface.ts';
import { formatLength, inches, tidy } from './units.ts';

/** What can be added, with starting sizes of our own (in: width, depth, height, and how high it stands; `on`: how high above a counter or floor it is put on).
 *  The width of a baseboard is that of its wall. */
export const PRESETS = {
  'wall-cabinets': { words: 'Wall cabinets', kind: 'wall-cabinets', size: [36, 13, 30], up: 54, color: '#e8e6e0', finish: 'satin' },
  'base-cabinets': { words: 'Base cabinets', kind: 'base-cabinets', size: [36, 24, 34.5], up: 0, color: '#e8e6e0', finish: 'satin' },
  hood: { words: 'Range hood', kind: 'hood', size: [30, 20, 42], up: 66, color: '#b9bcbe', finish: 'satin' },
  door: { words: 'Door', kind: 'door', size: [36, 0.75, 82], up: 0, color: '#f2f0ea', finish: 'satin' },
  glass: { words: 'Glass screen', kind: 'glass', size: [30, 0.375, 78], up: 0, color: '#7fa396', finish: 'gloss' },
  counter: { words: 'Countertop', kind: 'box', size: [36, 25.5, 1.25], up: 34.75, color: '#8d8a84', finish: 'satin' },
  range: { words: 'Range with oven', kind: 'range', size: [30, 26, 36], up: 0, color: '#b9bcbe', finish: 'satin' },
  sink: { words: 'Sink, set in a counter', kind: 'sink', size: [30, 18, 9], up: 27.125, on: -8.875, color: '#b9bcbe', finish: 'satin' },
  basin: { words: 'Wash basin', kind: 'basin', size: [20, 16, 6], up: 34, on: 0, color: '#f7f7f4', finish: 'gloss' },
  faucet: { words: 'Faucet', kind: 'faucet', size: [4, 8, 12], up: 36, on: 0, color: '#b9bcbe', finish: 'gloss' },
  tub: { words: 'Bathtub', kind: 'tub', size: [60, 32, 20], up: 0, color: '#f7f7f4', finish: 'gloss' },
  toilet: { words: 'Toilet', kind: 'toilet', size: [15, 28, 30], up: 0, color: '#f7f7f4', finish: 'gloss' },
  'shower-head': { words: 'Shower head', kind: 'shower-head', size: [8, 16, 10], up: 72, color: '#b9bcbe', finish: 'gloss' },
  'shower-valve': { words: 'Shower valve', kind: 'shower-valve', size: [7, 3, 7], up: 44, color: '#b9bcbe', finish: 'gloss' },
  diverter: { words: 'Diverter', kind: 'diverter', size: [4.5, 2.5, 4.5], up: 54, color: '#b9bcbe', finish: 'gloss' },
  'tub-spout': { words: 'Tub spout', kind: 'tub-spout', size: [2.5, 6, 3], up: 24, color: '#b9bcbe', finish: 'gloss' },
  'towel-bar': { words: 'Towel bar', kind: 'towel-bar', size: [24, 3, 1.5], up: 48, color: '#b9bcbe', finish: 'gloss' },
  'hand-shower': { words: 'Hand shower on a bar', kind: 'hand-shower', size: [5, 6.5, 33], up: 40, color: '#b9bcbe', finish: 'gloss' },
  'glass-door': { words: 'Shower door, hinged glass', kind: 'glass-door', size: [28, 0.375, 78], up: 0.5, on: 0.5, color: '#7fa396', finish: 'gloss' },
  'glass-slider': { words: 'Shower door, sliding glass', kind: 'glass-slider', size: [60, 2.5, 76], up: 0, on: 0, color: '#7fa396', finish: 'gloss' },
  mirror: { words: 'Mirror', kind: 'mirror', size: [24, 1, 36], up: 42, color: '#3a3b3c', finish: 'satin' },
  mantel: { words: 'Mantel', kind: 'mantel', size: [72, 8, 6], up: 54, color: '#6f4c31', finish: 'satin' },
  vanity: { words: 'Vanity with basin and faucet', kind: 'vanity', size: [36, 21, 34.5], up: 0, color: '#a37d58', finish: 'satin' },
  towel: { words: 'Towel on a bar', kind: 'towel', size: [24, 3.5, 27], up: 21, color: '#efece4', finish: 'textured' },
  plant: { words: 'Potted plant', kind: 'plant', size: [22, 22, 38], up: 0, color: '#e4ded2', finish: 'matte' },
  bench: { words: 'Wooden bench', kind: 'bench', size: [42, 14, 18], up: 0, color: '#a37d58', finish: 'satin' },
  mat: { words: 'Bath mat', kind: 'mat', size: [32, 20, 0.6], up: 0, color: '#dcd6c9', finish: 'textured' },
  bottles: { words: 'Bottles', kind: 'bottles', size: [9, 2.75, 7.5], up: 36, on: 0, color: '#7a4a22', finish: 'gloss' },
  vase: { words: 'Vase with branches', kind: 'vase', size: [12, 12, 22], up: 36, on: 0, color: '#d9d2c4', finish: 'satin' },
  bowl: { words: 'Bowl of fruit', kind: 'bowl', size: [12, 12, 5], up: 36, on: 0, color: '#efece6', finish: 'satin' },
  // 27 in wide and 39 in high is what Whirlpool, Maytag and Lowe's call usual for front-loading machines, 32 to 34 in deep (their size guides, search summary of 2026-12-25).
  washer: { words: 'Washer, front-loading', kind: 'washer', size: [27, 33, 39], up: 0, color: '#d9dcdd', finish: 'gloss' },
  dryer: { words: 'Dryer, front-loading', kind: 'dryer', size: [27, 33, 39], up: 0, color: '#d9dcdd', finish: 'gloss' },
  'mud-bench': { words: 'Mudroom bench with hooks and cubbies', kind: 'mud-bench', size: [60, 18, 78], up: 0, color: '#e6e3da', finish: 'satin' },
  'patio-table': { words: 'Patio table with four chairs', kind: 'patio-table', size: [78, 78, 34], up: 0, color: '#9a7350', finish: 'satin' },
  planter: { words: 'Planter pot', kind: 'planter', size: [20, 20, 36], up: 0, color: '#8f8b84', finish: 'matte' },
  'bar-bottles': { words: 'Bottles of a bar, as many as fit the width', kind: 'bar-bottles', size: [30, 4, 13], up: 56, on: 0, color: '#4a2413', finish: 'gloss' },
  'bar-stool': { words: 'Bar stool', kind: 'bar-stool', size: [16, 16, 30], up: 0, color: '#8a5a34', finish: 'satin' },
  pendant: { words: 'Pendant lamp (only its shape: its light is a lamp of the lighting)', kind: 'pendant', size: [13, 13, 32], up: 70, color: '#1d1d1c', finish: 'satin' },
  baseboard: { words: 'Baseboard', kind: 'box', size: [96, 0.625, 5.5], up: 0, color: '#f4f2ec', finish: 'satin' },
  box: { words: 'Plain box', kind: 'box', size: [24, 18, 18], up: 0, color: '#c9c5bc', finish: 'matte' },
} as const satisfies Record<string, { words: string; kind: Thing['kind']; size: readonly [number, number, number]; up: number; on?: number; color: string; finish: Thing['finish'] }>;
export type Preset = keyof typeof PRESETS;
export const KINDS: Record<Thing['kind'], string> = { 'wall-cabinets': 'Wall cabinets', 'base-cabinets': 'Base cabinets', hood: 'Range hood', door: 'Door', glass: 'Glass screen', box: 'Plain box', range: 'Range', sink: 'Sink', basin: 'Wash basin', faucet: 'Faucet', tub: 'Bathtub', toilet: 'Toilet',
  'shower-head': 'Shower head', 'shower-valve': 'Shower valve', diverter: 'Diverter', 'tub-spout': 'Tub spout', 'towel-bar': 'Towel bar', mirror: 'Mirror', 'hand-shower': 'Hand shower', 'glass-door': 'Hinged glass door', 'glass-slider': 'Sliding glass door', mantel: 'Mantel', vanity: 'Vanity', towel: 'Towel on a bar', plant: 'Potted plant', bench: 'Bench', mat: 'Bath mat', bottles: 'Bottles', vase: 'Vase', bowl: 'Bowl', shelf: 'Shelf', 'corner-shelf': 'Corner shelf',
  washer: 'Washer', dryer: 'Dryer', 'mud-bench': 'Mudroom bench', 'patio-table': 'Patio table with chairs', planter: 'Planter pot', 'bar-bottles': 'Bottles of a bar', 'bar-stool': 'Bar stool', pendant: 'Pendant lamp' };
/** Things that only make a room look lived in, never part of the work. */
export const STAGING = new Set<Thing['kind']>(['vanity', 'towel', 'plant', 'bench', 'mat', 'bottles', 'vase', 'bowl', 'washer', 'dryer', 'mud-bench', 'patio-table', 'planter', 'bar-bottles', 'bar-stool', 'pendant']);
/** Moved in on the finished floor, so its tile runs on under them and is counted. */
export const MOVED_IN = new Set<Thing['kind']>(['washer', 'dryer', 'mud-bench', 'patio-table', 'planter', 'bar-stool']);
/** Things that hang on the wall. The others stand on something. */
export const HANGS = new Set<Thing['kind']>(['wall-cabinets', 'hood', 'shower-head', 'shower-valve', 'diverter', 'tub-spout', 'towel-bar', 'mirror', 'hand-shower', 'mantel', 'towel', 'shelf', 'corner-shelf']);

/** The upright plane at the back of a thing, from its lower left corner, seen from its front. */
export const backOf = (t: Pick<Thing, 'at' | 'turnDeg' | 'size'>): Surface => ({ ...newSurface('back', 'Back', 'wall', t.size[0], t.size[2]), place: { ...t.at, turnDeg: t.turnDeg, tiltDeg: 90 } });

/** How far the face of the tile on a surface stands off it (mm): the thickest there, with its mortar. */
export const faceOf = (job: Job, s: Surface): number => Math.max(0, ...job.layers.filter(l => l.surface === s.id).map(l => l.bed + Math.max(...cutFrom(l).map(id => job.materials.find(m => m.id === id)!.thickness))));
/** The lowest point of the floors of the room. */
const groundOf = (job: Job): number => Math.min(0, ...job.surfaces.filter(x => x.type === 'floor').map(x => Math.min(...x.outline.map(p => toRoom(x, p)[2]))));

const KITCHEN = new Set<Preset>(['range', 'hood', 'base-cabinets', 'wall-cabinets', 'counter']);
/** Where a part of a kitchen goes on a wall that is drawn: range and hood at the higher part of its tile, or over and under one another; cabinets and counter in the widest stretch that is left, at the height of the counter
 *  and over the tile. Mm along the wall and over the ground. `size`: as somebody gave it; null for the usual one, which gives way where it does not fit. */
function inKitchen(job: Job, preset: Preset, s: Surface, size: Thing['size'] | null, ground: number): { x: number; up: number; size: Thing['size'] } {
  const p = PRESETS[preset], usual = p.size.map(inches) as Thing['size'], b = bounds([s.outline]), foot = toRoom(s, [b.x0, b.y0])[2] - ground, over = foot > inches(20) && foot < inches(48), counter = over ? foot : inches(36), thick = inches(PRESETS.counter.size[2]);
  // The tile over the counter, and the part of it that goes higher, behind a range.
  const tops = s.outline.flatMap((p, i): { a: number; b: number; y: number }[] => { const q = s.outline[(i + 1) % s.outline.length]; return Math.abs(p[1] - q[1]) < 1 && p[1] > b.y0 + 1 ? [{ a: Math.min(p[0], q[0]), b: Math.max(p[0], q[0]), y: p[1] }] : []; }), raised = over ? tops.find(t => t.y > b.y1 - 1 && t.b - t.a < b.x1 - b.x0 - 1) : undefined, low = raised ? Math.max(b.y0, ...tops.filter(t => t !== raised).map(t => t.y)) : b.y1;
  const there = job.things.flatMap(t => { if (Math.abs((t.turnDeg - s.place.turnDeg) % 360) > 1) return []; const [x, , off] = onSurface(s, [t.at.x, t.at.y, t.at.z]), [x1] = onSurface(s, toRoom(backOf(t), [t.size[0], 0])); return Math.abs(off) < 100 && x1 > b.x0 && x < b.x1 ? [{ t, x0: x, x1 }] : []; }), of = (kind: Thing['kind']) => there.find(x => x.t.kind === kind);
  const [w0, d, h0] = size ?? usual;
  if (preset === 'range' || preset === 'hood') {
    const mate = preset === 'range' ? of('hood') : of('range'), mid = mate ? (mate.x0 + mate.x1) / 2 : raised ? (raised.a + raised.b) / 2 : (b.x0 + b.x1) / 2, end = raised && raised.y - b.y0 >= inches(24) && foot + raised.y - b.y0 <= inches(84) ? foot + raised.y - b.y0 : counter + inches(30);
    return { x: mid - w0 / 2, up: preset === 'range' ? 0 : end, size: size ?? [w0, d, preset === 'range' ? counter : h0] };
  }
  const up = preset === 'base-cabinets' ? 0 : preset === 'counter' ? counter - thick : over && low - b.y0 <= inches(24) ? foot + low - b.y0 : inches(p.up), high = size || preset !== 'base-cabinets' || !over ? h0 : counter - thick;
  // Beside the range and up to it, not across it, the higher tile behind it, a window, or what hangs or stands there already.
  const from = up + 1, to = up + high - 1, taken = [...raised && (preset === 'wall-cabinets' || !of('range')) ? [[raised.a, raised.b]] : [], ...there.filter(x => x.t.kind === 'range' || x.t.kind === 'hood' || x.t.at.z - ground < to && x.t.at.z - ground + x.t.size[2] > from && ['base-cabinets', 'wall-cabinets', 'box'].includes(x.t.kind)).map(x => [x.x0, x.x1]), ...preset === 'wall-cabinets' ? s.openings.filter(o => o.type === 'window').map(o => { const w = bounds([o.outline]); return [w.x0 - inches(3), w.x1 + inches(3)]; }) : []];
  const free = taken.reduce((all, [x, y]) => all.flatMap(([p, q]) => [[p, Math.min(q, x)], [Math.max(p, y), q]].filter(([a, z]) => z - a > inches(3))), [[b.x0, b.x1]]).sort((p, q) => q[1] - q[0] - p[1] + p[0]), [a, z] = !free.length || taken.length && size && free[0][1] - free[0][0] < w0 - 1 ? [b.x0, b.x1] : free[0], wide = !size && taken.length && free.length ? Math.min(w0, z - a) : w0;
  return { x: a > b.x0 + 1 ? a : z < b.x1 - 1 ? z - wide : (a + z) / 2 - wide / 2, up, size: [tidy(wide), d, tidy(high)] };
}

/** A new thing in the middle of a surface: against it when it is a wall, on it otherwise. Heights are from the floor of the room. A fitting or mirror hangs
 *  on the face of the tile, and parts of a kitchen go where they belong on their wall. `size`: where somebody gave another than the usual one. */
export function newThing(job: Job, preset: Preset, s?: Surface, size?: Thing['size']): Thing {
  const p: { words: string; kind: Thing['kind']; size: readonly number[]; up: number; on?: number; color: string; finish: Thing['finish'] } = PRESETS[preset];
  const [w, d, h] = size ?? p.size.map(inches), b = s && bounds([s.outline]), wall = s !== undefined && s.place.tiltDeg > 45, wide = preset === 'baseboard' && wall ? tidy(b!.x1 - b!.x0) : w;
  const out = s && (wall ? HANGS.has(p.kind) && p.kind !== 'wall-cabinets' && p.kind !== 'hood' && p.kind !== 'mantel' : true) ? faceOf(job, s) : 0;
  const [x, y, z] = s ? toRoom(s, [(b!.x0 + b!.x1) / 2 - wide / 2, wall ? 0 : (b!.y0 + b!.y1) / 2 + d / 2], out) : [0, 0, 0], ground = wall || !s ? groundOf(job) : z;
  if (s && wall && KITCHEN.has(preset)) { const k = inKitchen(job, preset, s, size ?? null, ground), [kx, ky] = toRoom(s, [k.x, 0]); return { id: newId(p.words, job.things.map(t => t.id)), name: p.words, kind: p.kind, at: { x: tidy(kx), y: tidy(ky), z: tidy(ground + k.up) }, size: k.size, turnDeg: s.place.turnDeg, color: p.color, finish: p.finish }; }
  return { id: newId(p.words, job.things.map(t => t.id)), name: p.words, kind: p.kind, at: { x: tidy(x), y: tidy(y), z: tidy(ground + inches(wall || !s ? p.up : p.on ?? p.up)) }, size: [wide, d, h], turnDeg: s?.place.turnDeg ?? 0, color: p.color, finish: p.finish };
}

/** More things for a job, each with an id of its own. */
export const withThings = (have: Thing[], more: Thing[]): Thing[] => more.reduce((all, t) => [...all, { ...t, id: newId(t.name, all.map(x => x.id)) }], have);

/** Baseboards along the foot of every upright wall that stands on the floor and does not get wet, with a gap at every opening that reaches the floor. */
export function baseboards(job: Job): Thing[] {
  const { kind, size: [, deep, high], color, finish, words } = PRESETS.baseboard, ground = groundOf(job), made: Thing[] = [];
  for (const s of job.surfaces) {
    if (s.type !== 'wall' || s.wet || Math.abs(s.place.tiltDeg - 90) > 5) continue;
    for (const { a, b, opening, inward } of sidesOf(s)) {
      if (opening || inward[1] < 0.99 || Math.abs(toRoom(s, a)[2] - ground) > FOOT) continue;
      let parts: [number, number][] = [[Math.min(a[0], b[0]), Math.max(a[0], b[0])]];
      for (const o of s.openings.map(o => bounds([o.outline])).filter(o => o.y0 < a[1] + inches(high))) parts = parts.flatMap(([p, q]): [number, number][] => [[p, Math.min(q, o.x0)], [Math.max(p, o.x1), q]]).filter(([p, q]) => q - p > FOOT);
      for (const [p, q] of parts) {
        const [x, y, z] = toRoom(s, [p, a[1]], faceOf(job, s));
        made.push({ id: newId(words, [...job.things, ...made].map(t => t.id)), name: `${words}, ${s.name}`, kind, at: { x: tidy(x), y: tidy(y), z: tidy(z) }, size: [tidy(q - p), inches(deep), inches(high)], turnDeg: s.place.turnDeg, color, finish });
      }
    }
  }
  return made;
}
/** A wall that ends this near the floor stands on it, and a piece shorter than this is left out (mm). */
const FOOT = 50;

/** Where pipes come out of the wall behind a fitting, as parts of its width and height, and starting sizes of our own for their holes (in). With `out`, they come
 *  up through the counter or floor it stands on, that part of its depth from the back. `plate`: how wide the part is that covers the hole, as a part of its width. */
export const PIPES: Partial<Record<Thing['kind'], { x: number; y: number; out?: number; d: number; plate?: number }>> = {
  'shower-head': { x: 0.5, y: 230 / 260, d: 1.25, plate: 60 / 203 }, 'shower-valve': { x: 0.5, y: 0.5, d: 4, plate: 1 }, diverter: { x: 0.5, y: 0.5, d: 3, plate: 1 }, 'tub-spout': { x: 0.5, y: 0.6, d: 1.25, plate: 1 },
  'hand-shower': { x: 51 / 122, y: 115 / 837, d: 1.25, plate: 60 / 122 }, faucet: { x: 28 / 95.3, y: 0, out: 28 / 202, d: 1.375, plate: 56 / 95.3 }, toilet: { x: 0.5, y: 0, out: 305 / 711, d: 4 },
};
/** How much of the rim of a sink lies on the counter (mm). */
const RIM = 12;
/** The id of the opening that belongs to a thing, so that it is found again after the thing is moved. */
export const holeId = (t: Pick<Thing, 'id'>): string => `for-${t.id}`.slice(0, 64);
/** A point of the room in a surface's own directions: right, up and off its face. */
export function onSurface(s: Surface, q: Vec3): Vec3 {
  const o = toRoom(s, [0, 0]);
  return [toRoom(s, [1, 0]), toRoom(s, [0, 1]), toRoom(s, [0, 0], 1)].map(a => a.reduce((t, v, i) => t + (v - o[i]) * (q[i] - o[i]), 0)) as Vec3;
}
/** Width and height of the square guard of the valve in the job that has to come through the tile, as its sheet says; null without one. Such as Delta's, whose front stands flush with
 *  the finished wall (instruction sheet 210108, page 2, read and looked at on 2026-12-25): a round hole of its width does not let it through. */
export function guardOf(job: Job): [number, number] | null {
  const m = job.parts.filter(p => p.count > 0 && p.fixture?.slot === 'rough-valve').map(p => /Plasterguard: ([\d/ ]+)" [^.;]*?by ([\d/ ]+)"/.exec(p.fixture!.notes)).find(m => m);
  return m ? [lengthMm(`${m[1].trim()} in`), lengthMm(`${m[2].trim()} in`)] : null;
}
/** The opening a sink or a fitting needs, and in which surface. Null when it needs none, or stands at no surface. `d`: the hole, when it is not the starting size. */
export function holeFor(job: Job, t: Thing, d?: number): { surface: Surface; opening: Opening } | null {
  const back = backOf(t), [w, deep, h] = t.size, pipe = PIPES[t.kind], front = facing(back);
  if (!pipe && t.kind !== 'sink') return null;
  // A sink hangs in a counter that lies between its bottom and its rim. A fitting stands on the face of the tile, or on the bare wall, counter or floor.
  const down = !pipe || pipe.out !== undefined, spot = pipe ? toRoom(back, [w * pipe.x, h * pipe.y], deep * (pipe.out ?? 0)) : toRoom(back, [w / 2, h], deep / 2), near = job.surfaces.flatMap(s => {
    const [x, y, off] = onSurface(s, spot), n = facing(s);
    const along = down ? n[2] : n.reduce((sum, v, i) => sum + v * front[i], 0);
    return along > 0.99 && (pipe ? off > -10 && off < 80 : off > -5 && off < h) && contains([s.outline], [x, y]) ? [{ s, at: [x, y] as Point, off: Math.abs(off) }] : [];
  });
  if (!near.length) return null;
  const { s, at } = near.reduce((a, b) => b.off < a.off ? b : a), before = s.openings.find(o => o.id === holeId(t));
  const guard = t.kind === 'shower-valve' ? guardOf(job) : null, outline = pipe ? holeRing({ at: [tidy(at[0]), tidy(at[1])], d: guard ? Math.max(d ?? 0, ...guard) : d ?? inches(pipe.d), ...guard ? { square: true } : {} })
    : [[RIM, RIM], [w - RIM, RIM], [w - RIM, deep - RIM], [RIM, deep - RIM]].map(([x, out]): Point => { const [u, v] = onSurface(s, toRoom(back, [x, h], out)); return [tidy(u), tidy(v)]; }).reverse();
  return { surface: s, opening: { id: holeId(t), name: before?.name ?? t.name, type: pipe ? 'pipe' : 'fixture', outline } };
}
/** The way a surface faces. */
const facing = (s: Surface): Vec3 => { const o = toRoom(s, [0, 0]); return toRoom(s, [0, 0], 1).map((v, i) => v - o[i]) as Vec3; };

/** Whether the hole of a thing is there: `none`, `here`, or `elsewhere` when the thing was moved or changed since. */
export function holeState(job: Job, t: Thing): 'none' | 'here' | 'elsewhere' {
  const s = job.surfaces.find(s => s.openings.some(o => o.id === holeId(t))), o = s?.openings.find(o => o.id === holeId(t)), want = holeFor(job, t, sizeOf(o));
  if (!o) return 'none';
  const [a, b] = [bounds([o.outline]), want ? bounds([want.opening.outline]) : null];
  return b && want!.surface === s && Math.max(Math.abs(a.x0 - b.x0), Math.abs(a.x1 - b.x1), Math.abs(a.y0 - b.y0), Math.abs(a.y1 - b.y1)) < 0.5 ? 'here' : 'elsewhere';
}
const sizeOf = (o: Opening | undefined): number | undefined => { if (o?.type !== 'pipe') return undefined; const b = bounds([o.outline]); return tidy(b.x1 - b.x0); };
/** The surfaces with the hole of a thing cut where it is now. A hole that was there before moves along and keeps its size, unless one is given. */
export function cutHole(job: Job, t: Thing, d?: number): Surface[] {
  const id = holeId(t), old = job.surfaces.flatMap(s => s.openings).find(o => o.id === id), want = holeFor(job, t, d ?? sizeOf(old));
  if (!want) return job.surfaces;
  return job.surfaces.map(s => {
    const had = s.openings.some(o => o.id === id);
    if (s === want.surface) return reshape(s, { openings: had ? s.openings.map(o => o.id === id ? want.opening : o) : [...s.openings, want.opening] });
    return had ? reshape(s, { openings: s.openings.filter(o => o.id !== id) }) : s;
  });
}

/** A thing that stands this near its line along the wall while it is dragged stays on it (mm). */
const STICKS = 100;
/** Where a thing is after it is dragged from one point of the room to another: over its wall when it hangs there, otherwise over the floor. It moves in whole steps. */
export function dragged(t: Thing, from: Vec3, to: Vec3, step: number): Thing['at'] {
  const back = backOf(t), o = toRoom(back, [0, 0]), way = (q: Vec3): Vec3 => q.map((v, i) => v - o[i]) as Vec3, axes = [way(toRoom(back, [1, 0])), way(toRoom(back, [0, 1])), way(toRoom(back, [0, 0], 1))];
  const [along, up, out] = axes.map(a => Math.round(a.reduce((n, v, i) => n + v * (to[i] - from[i]), 0) / step) * step), hangs = HANGS.has(t.kind), away = hangs || Math.abs(out) < STICKS ? 0 : out, rise = hangs ? up : 0;
  const at = [t.at.x, t.at.y, t.at.z].map((v, i) => tidy(v + along * axes[0][i] + rise * axes[1][i] + away * axes[2][i]));
  return { x: at[0], y: at[1], z: at[2] };
}

/** The tile stops short of a hole by the gap left at openings: the widest on this surface, or where the hole is (mm). */
export const gapAt = (job: Job, s: Surface, x?: Point): number => Math.max(0, ...job.layers.filter(l => l.surface === s.id && (!x || isDrawing(l) || l.region === null || contains([l.region], x))).map(l => l.edgeJoint));
/** What the makers' sheets say about the hole of a thing and the plate over it, once a real product was chosen (fixtures.ts). The hole of a shower head is that of
 *  its arm, whose flange covers it. A set's own numbers are those of its valve. */
export function asksOf(job: Job, t: Thing): { hole: [number, number] | null; plate: number | null; real: boolean } {
  const own = job.parts.find(p => p.id === t.part)?.fixture, from = t.kind === 'shower-head' ? own && job.parts.find(p => p.fixture?.slot === 'shower-arm')?.fixture : own?.slot === 'valve' && t.kind !== 'shower-valve' ? undefined : own;
  return { hole: from?.hole ?? (t.kind === 'shower-valve' ? bodyHole(job, t) : null), plate: from?.plate ?? null, real: own !== undefined };
}
/** The hole the valve body behind the wall asks for, when its trim gives none. Some sheets give one size for a thin wall and another for a thick one, and nothing between them is right:
 *  Kohler's K-8304 5 in for finished walls over 3/4 in and 4 in for less, American Standard's Flash 4 in for a standard wall and 3 1/2 in for a thin one (sheet M965906). Read on 2026-12-25.
 *  Tile on board is never the thin panel American Standard means. */
function bodyHole(job: Job, t: Thing): [number, number] | null {
  const body = job.parts.find(p => p.count > 0 && p.fixture?.slot === 'rough-valve' && p.fixture.hole), hole = body?.fixture?.hole; if (!hole) return null;
  if (body!.product === 'american-standard-flash-valve') return [hole[1], hole[1]];
  if (body!.product !== 'kohler-rite-temp-valve') return hole;
  const wall = holeFor(job, t)?.surface, thick = (wall ? faceOf(job, wall) : 0) + (boardThick(job) || inches(0.5)), one = thick > inches(0.75) ? hole[1] : hole[0]; return [one, one];
}
/** How wide the plate over a fitting's hole is: as its maker's sheet says, or as it is drawn for a stand-in. Null when the sheet does not say. */
function plateOf(job: Job, t: Thing): number | null {
  const { plate, real } = asksOf(job, t), part = PIPES[t.kind]?.plate;
  return real ? plate : part === undefined ? null : t.size[0] * part;
}

/** What is wrong between the fittings and the holes of a surface, in words for the user: a plate that leaves its hole open to view, and a hole left behind. */
export function fittingProblems(job: Job, s: Surface): string[] {
  const len = (n: number) => formatLength(n, job.units);
  return job.things.flatMap(t => {
    const o = s.openings.find(o => o.id === holeId(t)), size = sizeOf(o), part = PIPES[t.kind]?.plate;
    if (!o) return [];
    if (holeState(job, t) === 'elsewhere') return [`${t.name} was moved or changed, and its hole here was not. Under 3D view, In the room, move the hole or remove it.`];
    if (size === undefined || part === undefined) return [];
    const x = roundOf(o), gap = x ? gapAt(job, s, x.at) : 0, plate = plateOf(job, t), corner = (size + 2 * gap) * Math.SQRT2;
    if (x?.square && plate !== null && plate >= size + 2 * gap + 2 * COVER && plate < corner + 2 * COVER) return [`${t.name}: its hole is square and ${len(corner)} from corner to corner with the gap round it, and its plate about ${len(plate)} across. A round plate would leave the corners open: hold the plate against it before you cut.`];
    return plate !== null && plate < size + 2 * gap + 2 * COVER ? [`${t.name}: its plate is about ${len(plate)} across, and the hole in the tile ${len(size + 2 * gap)} with the gap round it. The plate has to cover it by at least ${len(COVER)} all round.`] : [];
  });
}
/** 1/8 in (mm): how far a plate should reach over the tile round a hole. A choice of our own. */
export const COVER = 3.175;

/** A thing turned about the middle of where it stands, or a glass door about its hinges. */
export function turned(t: Thing, deg: number): Thing {
  const mid = (x: Thing) => toRoom(backOf(x), t.kind === 'glass-door' ? [0, 0] : [x.size[0] / 2, 0], x.size[1] / 2), turnDeg = ((t.turnDeg + deg) % 360 + 360) % 360, a = mid(t), b = mid({ ...t, turnDeg });
  return { ...t, turnDeg, at: { x: tidy(t.at.x + a[0] - b[0]), y: tidy(t.at.y + a[1] - b[1]), z: t.at.z } };
}

/** Where sinks, and basins fixed under a counter, hang in base cabinets or in a countertop: from and to across it, how low they reach, how high their rim is, and from and to out from the wall. */
export type SinkIn = { from: number; to: number; low: number; rim: number; near: number; far: number };
export const sinksIn = (cabinets: Thing, things: Thing[]): SinkIn[] => things.flatMap(t => {
  if (t.kind !== 'sink' && t.kind !== 'basin') return [];
  const back = backOf(cabinets), own = backOf(t), corners = [0, t.size[0]].flatMap(x => [0, t.size[1]].map(out => onSurface(back, toRoom(own, [x, 0], out))));
  const [a, b] = [0, 2].map(i => [Math.min(...corners.map(c => c[i])), Math.max(...corners.map(c => c[i]))]), low = corners[0][1];
  return a[1] > 0 && a[0] < cabinets.size[0] && b[1] > 0 && b[0] < cabinets.size[1] && low < cabinets.size[2] - 1 ? [{ from: a[0], to: a[1], low, rim: low + t.size[2], near: b[0], far: b[1] }] : [];
});
