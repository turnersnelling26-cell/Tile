// The surroundings of a job out of doors, for the 3D view and pictures only: the house a patio or steps belong to, lawn, planting, a fence, trees and the sky.
// As with the room indoors (shell.ts), it is worked out from the job itself, so it always fits and nothing remembers it. Nothing here is measured, bought or
// listed, and house and garden are our own drawing, not anybody's. A panel that stands alone out of doors has no yard: nothing says where its house would be.
import { BufferAttribute, BufferGeometry, Color, Matrix4, MeshPhysicalMaterial, Vector3 } from 'three';
import { area, bounds, offset, poly, rect, subtract, type Point, type Poly, type Ring } from '../core/geometry.ts';
import { doorsOf } from '../core/doorways.ts';
import type { Job, RoomLook, Surface } from '../core/job.ts';
import { endsAtFloor, flightsOf } from '../core/stairs.ts';
import { newSurface } from '../core/starter.ts';
import { toRoom } from '../core/surface.ts';
import { intoRoom, outdoors, type RoomBox } from './shell.ts';
import { hash, randoms, type Skin } from './slab.ts';
import { solids, type Solid } from './solid.ts';
import { partsOf } from './things.ts';

/** mm, all our own: how far the house goes on past the job, how high its wall is, how far the eaves stand out, and the garden round the job. */
const PAST = 3600, WALL = 2850, EAVES = 480, BODY = 4000, SIDE = 5200, FRONT = 8500, FENCE = 1830, BED = 780;
/** The front of the house lies this far behind the job, so that tile on it stands proud (mm), and one board of siding shows this much. */
const BEHIND = 25, BOARD = 178;
/** A door a patio opens to, and one at the top of steps (mm). */
const SLIDER = { width: 1830, height: 2030 }, ENTRY = { width: 915, height: 2030 }, WINDOW = { width: 1150, low: 850, high: 2030 };
/** What the front of the house is made of, and the color each starts with. All are our own likeness of what is usual. */
export type HouseWall = NonNullable<RoomLook['house']>['wall'];
export const HOUSE_COLORS: Record<HouseWall, string> = { siding: '#bdb7a7', brick: '#83513f', stucco: '#d2cabd', stone: '#c6bcab' };
/** mm: a floor this large is a patio, also when steps lead up to it; one called an entry, porch or stoop lies before a front door all the same. */
const PATIO = 5e6, ENTRANCE = /\b(porch|entry|entrance|stoop|front)\b/i;
const upright = (s: Surface) => Math.sin(s.place.tiltDeg * Math.PI / 180) >= 0.9, lies = (s: Surface) => Math.cos(s.place.tiltDeg * Math.PI / 180) > 0.7, sizeOf = (s: Surface) => area([poly(s.outline)]);

export type Yard = {
  /** Which way it is turned: `p` along the house, `q` towards it. */ turnDeg: number; held: RoomBox;
  /** The lowest place of the job, where the lawn is (mm). */ ground: number;
  /** The front of the house, how far it reaches, the height of its floor, and what of its wall the job itself covers. */
  house: { q: number; from: number; to: number; floor: number; taken: Ring[] };
  door: { at: number; width: number; height: number; entry: boolean } | null; /** Left end and width of each window. */ windows: number[];
  /** Steps lead up to a front door from the street; a patio lies behind the house, with a fence round it. */ front: boolean;
  /** Footprints of what the job lays, in `p` and `q`. */ laid: Ring[]; /** What the front of the house is made of. */ skin: { wall: HouseWall; color: string };
  /** From which side it is best seen: -1 left, 1 right, when steps lie at that side of a patio; 0 when it does not matter. */ seen: -1 | 0 | 1;
  /** Low walls and counters of which the job tiles only the top: what is built under it, in `p` and `q`, up to its height. */ low: { ring: Ring; top: number }[];
};

export function yardOf(job: Job): Yard | null {
  if (!outdoors(job)) return null;
  const [flight] = flightsOf(job), floors = job.surfaces.filter(s => lies(s) && s.type === 'floor').sort((a, b) => sizeOf(b) - sizeOf(a)), walls = job.surfaces.filter(s => s.type === 'wall' && upright(s) && sizeOf(s) > 5e5).sort((a, b) => sizeOf(b) - sizeOf(a));
  // Steps that lead up from the garden belong to their patio: the house stands behind the patio, not at the top of the steps.
  const own = new Set(flight?.steps.flatMap(s => s.tread && s.tread.surface !== endsAtFloor(flight) ? [s.tread.surface] : [])), big = floors.find(s => !own.has(s) && sizeOf(s) > PATIO), patio = big && !ENTRANCE.test(big.name) ? big : null;
  // The house is where the floor has its door; without one, behind it.
  const way = !walls.length && (patio ?? (flight ? null : floors[0])) || null, ways = way ? doorsOf(way).filter(d => d.door.next !== 'outside').sort((a, b) => b.door.width - a.door.width) : [], inward = ways[0]?.side.inward ?? [0, -1], aside = Math.round(Math.atan2(inward[0], -inward[1]) * 180 / Math.PI) || 0;
  const lead = walls[0] ?? way ?? flight?.steps[0].riser ?? floors[0]; if (!lead) return null;
  const turnDeg = lead.place.turnDeg + (lead === way ? aside : 0), turn = intoRoom(turnDeg), plan = (s: Surface) => s.outline.map(p => turn.to(toRoom(s, p))), b = bounds(job.surfaces.map(plan)), held = { p0: b.x0, p1: b.x1, q0: b.y0, q1: b.y1 };
  const highest = (s: Surface) => Math.max(...s.outline.map(p => toRoom(s, p)[2])), ground = Math.min(...job.surfaces.flatMap(s => s.outline.map(p => toRoom(s, p)[2])));
  const top = flight?.steps.at(-1), q = walls[0] ? plan(walls[0])[0][1] : way ? Math.max(...plan(way).map(p => p[1])) : held.q1;
  // Its floor is level with what leads to it: the landing, or the high side of the patio.
  const at = way ?? top?.tread?.surface ?? top?.riser ?? floors.find(s => plan(s).some(p => Math.abs(p[1] - q) < 60)), into = ways[0]?.door, floor = (at ? highest(at) : ground) + Math.max(0, -(into?.lower ?? 0));
  const taken = job.surfaces.filter(s => upright(s) && plan(s).every(p => Math.abs(p[1] - q) < 60)).map((s): Ring => { const o = bounds([s.outline.map((p, i): Point => [plan(s)[i][0], toRoom(s, p)[2]])]); return rect(o.x0, o.y0, o.x1 - o.x0, o.y1 - o.y0); }).filter(r => r[2][1] > floor + 5);
  const from = held.p0 - PAST, to = held.p1 + PAST, clear = (x: number, w: number) => taken.every(r => r[0][0] > x + w + 120 || r[1][0] < x - 120);
  const place = at ? bounds([plan(at)]) : b, front = flight !== undefined && !walls.length && !patio, entry = front || !patio && flight !== undefined || !!into && into.width < 1200, size = entry ? ENTRY : SLIDER;
  // A doorway that is drawn is where the door is, as wide as it is.
  const said = into && ways[0] ? [into.from, into.from + into.width].map(d => { const { a, b, length } = ways[0].side, t = d / length; return turn.to(toRoom(at!, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]))[0]; }) : null;
  const mid = said ? (said[0] + said[1]) / 2 : (place.x0 + place.x1) / 2, wide = said ? Math.abs(said[1] - said[0]) : Math.min(size.width, Math.max(ENTRY.width, place.x1 - place.x0 - 300));
  const door = clear(mid - wide / 2, wide) ? { at: mid - wide / 2, width: wide, height: size.height, entry } : null;
  const windows = [mid - wide / 2 - 900 - WINDOW.width, mid + wide / 2 + 900].filter(x => x > from + 300 && x + WINDOW.width < to - 300 && clear(x, WINDOW.width));
  const look = job.room?.house, wall = look?.wall ?? 'siding', heads = job.surfaces.filter(upright).map(s => ({ s, z: highest(s) }));
  const low = job.surfaces.filter(s => lies(s) && s.type !== 'floor' && sizeOf(s) > 5e4 && highest(s) > ground + 150 && !flight?.steps.some(x => x.tread?.surface === s)).map(s => ({ ring: plan(s), top: Math.min(...s.outline.map(p => toRoom(s, p)[2])) }))
    // A box that is tiled all round has its own sides, and needs nothing inside.
    .filter(({ ring, top }) => heads.filter(({ s, z }) => Math.abs(z - top) < 30 && plan(s).every(p => { const b = bounds([ring]); return p[0] > b.x0 - 30 && p[0] < b.x1 + 30 && p[1] > b.y0 - 30 && p[1] < b.y1 + 30; })).length < 4);
  const steps = patio && flight ? bounds([plan(flight.steps[0].riser)]) : null, off = steps ? ((steps.x0 + steps.x1) / 2 - (held.p0 + held.p1) / 2) / (held.p1 - held.p0) : 0, seen = off > 0.2 ? 1 : off < -0.2 ? -1 : 0;
  return { turnDeg, held, ground, seen, house: { q, from, to, floor, taken }, door, windows, front, laid: floors.map(plan), skin: { wall, color: look?.color ?? HOUSE_COLORS[wall] }, low };
}

/** What stands between someone at `spot` and the job: the fences they are outside of, and the house once they are past its front. */
export function hiddenOf({ turnDeg, held, house, front }: Yard, spot: Point): string[] {
  const [p, q] = intoRoom(turnDeg).to(spot), out: string[] = [];
  if (q > house.q - 50) out.push('yard-house', 'yard-roof', 'yard-fence-house-left', 'yard-fence-house-right');
  if (!front) { if (p < held.p0 - SIDE + 80) out.push('yard-fence-left'); if (p > held.p1 + SIDE - 80) out.push('yard-fence-right'); if (q < Math.min(held.q0, house.q) - FRONT + 80) out.push('yard-fence-front'); }
  return out;
}

/** Triangles with a color and a slope of their own at each corner, in metres: `p`, `q` and up. */
class Heap {
  at: number[] = []; slope: number[] = []; tone: number[] = []; index: number[] = [];
  add(points: Vector3[], n: Vector3, color: number[]) { const first = this.at.length / 3; for (const p of points) { this.at.push(p.x, p.y, p.z); this.slope.push(n.x, n.y, n.z); this.tone.push(...color); } for (let i = 2; i < points.length; i++) this.index.push(first, first + i - 1, first + i); }
  done(): BufferGeometry { const g = new BufferGeometry(); for (const [name, all] of [['position', this.at], ['normal', this.slope], ['color', this.tone]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(all), 3)); g.setIndex(new BufferAttribute(new Uint32Array(this.index), 1)); return g; }
}
const tone = (hex: string, light: number) => new Color(hex).multiplyScalar(light).toArray();
const UP = new Vector3(0, 0, 1);

/** A round mass of leaves, darker inside and below, where less light gets in. Sizes in metres. */
function foliage(heap: Heap, seed: string, mid: Vector3, r: Vector3, count: number, leaf: number, color: string) {
  const random = randoms(hash(seed));
  for (let i = 0; i < count; i++) {
    const up = 2 * random() - 1, round = random() * 2 * Math.PI, s = Math.sqrt(1 - up * up), dir = new Vector3(s * Math.cos(round), s * Math.sin(round), up), deep = 0.72 + 0.32 * Math.sqrt(random());
    const at = dir.clone().multiply(r).multiplyScalar(deep).add(mid), n = dir.clone().add(new Vector3(random() - 0.5, random() - 0.5, random() - 0.2)).normalize(), u = new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).cross(n).normalize(), v = n.clone().cross(u), long = leaf * (0.7 + 0.6 * random());
    heap.add([at.clone().addScaledVector(u, -long / 2), at.clone().addScaledVector(v, -long * 0.22), at.clone().addScaledVector(u, long / 2), at.clone().addScaledVector(v, long * 0.22)], n, tone(color, (0.35 + 0.65 * (deep - 0.72) / 0.32) * (0.8 + 0.4 * random()) * (0.8 + 0.2 * up)));
  }
}
/** A tree: a crown of several masses on a trunk. */
function tree(crown: Heap, trunks: Solid[], seed: string, p: number, q: number, ground: number, high: number, leaves: number, leaf: number, low = 0.62) {
  const random = randoms(hash(seed)), wide = high * 0.3, color = ['#5f7a3c', '#6a8444', '#557239', '#74884a'][Math.floor(random() * 4)];
  for (let i = 0; i < 6; i++) { const a = i * 2.4 + random(), out = i ? wide * 0.55 : 0, r = wide * (0.62 + 0.25 * random()); foliage(crown, `${seed}/${i}`, new Vector3(p + out * Math.cos(a), q + out * Math.sin(a), ground + high * (low + (i ? 0.16 * random() - 0.04 : 0.14))), new Vector3(r, r, r * 0.82), leaves / 6, leaf, color); }
  trunks.push({ shape: poly(Array.from({ length: 9 }, (_, i): Point => { const a = i / 9 * 2 * Math.PI, w = high * 16; return [p * 1000 + Math.cos(a) * w, q * 1000 + Math.sin(a) * w]; })), color: tone('#6d5c4a', 0.8 + 0.4 * random()) as Solid['color'] });
}

/** Smooth noise from 0 to 1 that joins up after `n` steps across; the rows run on. */
function noise(seed: number, n: number) {
  const random = randoms(seed), all = Array.from({ length: n * n }, random), ease = (t: number) => t * t * (3 - 2 * t), at = (i: number, j: number) => all[((j % n) + n) % n * n + ((i % n) + n) % n];
  return (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), u = ease(x - i), v = ease(y - j); return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; };
}
/** Short grass seen from above: strokes of many greens, and patches that are a little paler. */
let grass: Skin | null = null;
export function turf(px: number): Skin {
  if (grass?.px === px) return grass;
  const world = 3200, data = new Uint8Array(px * px * 4), random = randoms(hash('turf')), patch = noise(11, 8), fine = noise(12, 64);
  for (let j = 0, i = 0; j < px; j++) for (let k = 0; k < px; k++, i += 4) { const light = 0.62 + 0.2 * patch(k / px * 8, j / px * 8) + 0.16 * fine(k / px * 64, j / px * 64); data.set([92 * light, 112 * light, 52 * light, 255], i); }
  const strokes = px * px / 14, long = px / world * 34;
  for (let s = 0; s < strokes; s++) {
    const x = random() * px, y = random() * px, a = random() * 2 * Math.PI, light = 0.6 + 0.5 * random(), dry = random() < 0.08 ? 1.25 : 1;
    for (let t = 0; t < long; t++) { const i = ((Math.floor(y + Math.sin(a) * t) + px) % px * px + (Math.floor(x + Math.cos(a) * t) + px) % px) * 4; data[i] = 108 * light * dry; data[i + 1] = 130 * light; data[i + 2] = 60 * light; }
  }
  return grass = { px, world, data };
}

export type Put = (name: string, g: BufferGeometry, m: MeshPhysicalMaterial, at?: Matrix4) => void;
const plain = (color: string, roughness: number) => new MeshPhysicalMaterial({ color, roughness });
const flat = (shapes: Poly[]): Solid[] => shapes.map(shape => ({ shape }));
/** Profiles in `q` and up, drawn out along the house. */
const ALONG = new Matrix4().makeBasis(new Vector3(0, 1, 0), new Vector3(0, 0, 1), new Vector3(1, 0, 0));

type Part = { name: string; geometry: BufferGeometry; material: MeshPhysicalMaterial; at?: Matrix4 };
let last: { key: string; parts: Part[] } | null = null;
/** Degrees to either side of a low sun where no tree is planted: its shade would lie over the whole tile, in shapes as large as the leaves are drawn. */
const CLEARING = 48;
/** Draws the yard. `sunFrom` is where a low sun stands (degrees, in the room), so that nothing is planted before it. It is the same after every change of tile, so the last one is kept: each scene gets copies of its own, which it may throw away, of the same numbers. */
export function grow(yard: Yard, put: Put, level: (z: number, turnDeg: number) => Matrix4, placed: (s: Surface) => Matrix4, turfed: MeshPhysicalMaterial['map'], sunFrom: number | null = null) {
  const key = JSON.stringify([yard, sunFrom]);
  if (last?.key !== key) { const parts: Part[] = []; plant(yard, (name, geometry, material, at) => { parts.push({ name, geometry, material, at }); }, level, placed, sunFrom); last = { key, parts }; }
  for (const { name, geometry, material, at } of last.parts) {
    const g = new BufferGeometry(), m = material.clone(); for (const [k, a] of Object.entries(geometry.attributes)) g.setAttribute(k, new BufferAttribute(a.array, a.itemSize)); if (geometry.index) g.setIndex(new BufferAttribute(geometry.index.array, 1));
    if (name === LAWN && turfed) { m.map = turfed; m.color.set('#ffffff'); }
    put(name, g, m, at);
  }
}
const LAWN = 'yard-ground/lawn';

/** Names begin with `yard-`. `level` is where a flat drawing in the yard's own directions lies in the scene. */
function plant(yard: Yard, put: Put, level: (z: number, turnDeg: number) => Matrix4, placed: (s: Surface) => Matrix4, sunFrom: number | null) {
  const { held, ground, house: h, door, windows, front, laid, turnDeg, skin, low } = yard, zero = level(0, turnDeg), turn = intoRoom(turnDeg), random = randoms(hash('yard'));
  const wall = { ...newSurface('yard', 'House', 'wall', 1, 1), place: (([x, y]) => ({ x, y, z: 0, turnDeg, tiltDeg: 90 }))(turn.from([0, h.q + BEHIND])) }, face = placed(wall), along = zero.clone().multiply(ALONG);
  const PAINT = skin.color, WHITE = '#f1efe9', trim = () => plain(WHITE, 0.5), top = h.floor + WALL, sill = Math.max(ground + 150, h.floor - 90), lot = { p0: held.p0 - SIDE, p1: held.p1 + SIDE, q0: Math.min(held.q0, h.q) - FRONT };

  // The house: a body, siding with its laps, corner boards, a footing, eaves and roof. What the job covers and what opens stays free of siding.
  const doorway = door && rect(door.at - 90, h.floor - 90, door.width + 180, door.height + 180), panes = windows.map(x => rect(x - 90, h.floor + WINDOW.low - 90, WINDOW.width + 180, WINDOW.high - WINDOW.low + 180)), holes = [...h.taken, ...doorway ? [doorway] : [], ...panes], front0 = h.q + BEHIND;
  put('yard-house/body', solids(flat([poly(rect(h.from, ground - 50, h.to - h.from, top - ground + 50))]), -BODY, -30), plain(PAINT, 0.8), face);
  put('yard-house/footing', solids(flat(subtract([poly(rect(h.from, ground - 50, h.to - h.from, sill - ground + 50))], h.taken.map(poly))), -31, -8), plain('#a8a49b', 0.95), face);
  const cuts = [...new Set([h.from, h.to, ...holes.flatMap(r => [r[0][0], r[1][0]])])].sort((a, b) => a - b).filter(x => x >= h.from && x <= h.to), cover = (i: number) => holes.filter(r => r[0][0] < (cuts[i - 1] + cuts[i]) / 2 && r[1][0] > (cuts[i - 1] + cuts[i]) / 2);
  if (skin.wall !== 'siding') masonry(skin, rect(h.from, sill, h.to - h.from, top - sill), holes, put, face);
  else for (let i = 1; i < cuts.length; i++) { const laps: Solid[] = []; for (let z = sill; z < top; z += BOARD) {
    const free = cover(i).reduce<[number, number][]>((parts, r) => parts.flatMap(([a, b]): [number, number][] => r[2][1] <= a || r[0][1] >= b ? [[a, b]] : [[a, r[0][1]], [r[2][1], b]]), [[z, Math.min(top, z + BOARD)]]).filter(([a, b]) => b - a > 1);
    // Each board leans out towards its foot, over the one below.
    const out = (v: number) => front0 + 14 * (v - z) / BOARD; for (const [a, b] of free) laps.push({ shape: poly([[out(a), a], [front0 + 31, a], [front0 + 31, b], [out(b), b]]) });
  } put(`yard-house/siding-${i}`, solids(laps, cuts[i - 1], cuts[i]), plain(PAINT, 0.7), along); }
  if (skin.wall === 'siding') put('yard-house/corners', solids(flat([rect(h.from, sill, 110, top - sill), rect(h.to - 110, sill, 110, top - sill)].map(poly)), -30, 12, 2), trim(), face);
  // The eaves: a soffit, a board along its front, and the roof that rises behind it.
  const out = h.q - EAVES, back = h.q + BODY / 2, rise = (back - out) * 0.42;
  put('yard-roof/eaves', solids(flat([poly([[out, top], [h.q + BODY + EAVES, top], [h.q + BODY + EAVES, top + 150], [back, top + 150 + rise], [out, top + 150]])]), h.from - 300, h.to + 300), trim(), along);
  put('yard-roof/shingles', solids(flat([poly([[out - 40, top + 180], [out - 40, top + 150], [back, top + 150 + rise], [h.q + BODY + EAVES, top + 150], [h.q + BODY + EAVES, top + 180], [back, top + 185 + rise]])]), h.from - 340, h.to + 340), plain('#5b5955', 0.95), along);

  const glass = () => new MeshPhysicalMaterial({ color: '#23292c', roughness: 0.03, ior: 2.1 }), frame = (r: Ring, by: number): Poly[] => { const b = bounds([r]); return subtract([poly(r)], [poly(rect(b.x0 + by, b.y0 + by, b.x1 - b.x0 - 2 * by, b.y1 - b.y0 - 2 * by))]); };
  windows.forEach((x, i) => {
    const r = rect(x, h.floor + WINDOW.low, WINDOW.width, WINDOW.high - WINDOW.low), half = (WINDOW.low + WINDOW.high) / 2 + h.floor;
    put(`yard-house/window-${i}-casing`, solids(flat(subtract([poly(panes[i])], [poly(r)])), -30, 18, 3), trim(), face);
    put(`yard-house/window-${i}-sash`, solids(flat([...frame(r, 45), poly(rect(x + 45, half - 22, WINDOW.width - 90, 44))]), -30, 2, 2), trim(), face);
    put(`yard-house/window-${i}-pane`, solids(flat([poly(r)]), -30, -14), glass(), face);
  });
  if (door && doorway) {
    const r = rect(door.at, h.floor, door.width, door.height);
    put('yard-house/door-casing', solids(flat(subtract([poly(rect(door.at - 90, h.floor, door.width + 180, door.height + 90))], [poly(r)])), -30, 18, 3), trim(), face);
    put('yard-house/door-sill', solids(flat([poly(rect(door.at - 90, h.floor - 90, door.width + 180, 90))]), -30, 10, 3), plain('#8e8c88', 0.6), face);
    if (door.entry) {
      const at = face.clone().multiply(new Matrix4().makeTranslation(door.at / 1000, h.floor / 1000, -0.03));
      for (const part of partsOf({ kind: 'door', size: [door.width, 40, door.height], color: '#3d5148', finish: 'satin' } as Job['things'][number], [])) put(`yard-house/door-${part.name}`, part.geometry, part.metal ? new MeshPhysicalMaterial({ color: '#4c4a46', roughness: 0.4, metalness: 1 }) : plain('#3d5148', 0.45), at);
    } else {
      const mid = door.at + door.width / 2, leaves = [rect(door.at, h.floor, door.width / 2 + 35, door.height), rect(mid - 35, h.floor, door.width / 2 + 35, door.height)];
      put('yard-house/slider-fixed', solids(flat(frame(leaves[1], 70)), -30, -6, 2), trim(), face); put('yard-house/slider-leaf', solids(flat(frame(leaves[0], 70)), -8, 12, 2), trim(), face);
      put('yard-house/slider-glass', solids(flat([poly(r)]), -30, -16), glass(), face);
      put('yard-house/slider-pull', solids(flat([poly(rect(door.at + 22, h.floor + 930, 26, 230))]), 12, 34, 4), new MeshPhysicalMaterial({ color: '#4c4a46', roughness: 0.4, metalness: 1 }), face);
    }
  }

  // A low wall under a cap that is tiled: plastered. The floor ends at it, so it is set back by no more than a joint.
  low.forEach(({ ring, top: to }, i) => put(`yard-low/${i}`, solids(flat(offset([poly(ring)], -5)), ground - 60, to - 2, 3), plain(skin.wall === 'stucco' ? skin.color : HOUSE_COLORS.stucco, 0.95), zero));

  // The ground: lawn up to the job and to beds along the house; a path that leads to steps.
  const path = front ? [rect((door ? door.at + door.width / 2 : (held.p0 + held.p1) / 2) - 650, held.q0 - 30000, 1300, 30000)] : [], beds = [rect(h.from, h.q - BED, h.to - h.from, BED)];
  const own = laid.map(poly), bed = subtract(beds.map(poly), [...offset(own, 20)]).filter(p => area([p]) > 5e4), far = 60000, hard = [...own, ...path.map(poly)];
  const lawn = subtract([poly(rect(held.p0 - far, held.q0 - far, held.p1 - held.p0 + 2 * far, h.q - held.q0 + far + 30000))], [...hard, ...bed]), slabAt = ([x, y]: Point): Point => [x / 1000, y / 1000];
  put(LAWN, solids(lawn.map(shape => ({ shape, slab: { along: [1, 0], at: slabAt } })), ground - 60, ground - 12), plain('#6b7d42', 1), zero);
  put('yard-ground/mulch', solids(flat(bed), ground - 60, ground + 4, 12), plain('#4e3a2c', 1), zero);
  if (path.length) for (let y = held.q0 - 3, i = 0; y > held.q0 - 24000; y -= 1300, i++) put(`yard-ground/path-${i}`, solids(flat([poly(rect(path[0][0][0], y - 1294, 1300, 1294))]), ground - 60, ground - 2, 5), plain('#9c988e', 0.92), zero);
  // Blades of grass where one looks closely: round the job, fewer further off.
  const blades = new Heap(), NEAR = 2.6, reach = 1000 * NEAR, soft = subtract([poly(rect(held.p0 - reach, held.q0 - reach, held.p1 - held.p0 + 2 * reach, h.q - held.q0 + reach))], [...hard, ...bed]), whole = bounds(soft.map(p => p.outer)), count = Math.min(60000, area(soft) / 1e6 * 1500);
  const blocked = [...hard, ...bed].map(p => ({ r: p.outer, b: bounds([p.outer]) }));
  for (let i = 0; i < count * 1.5 && blades.index.length < count * 3; i++) {
    const x = whole.x0 + random() * (whole.x1 - whole.x0), y = whole.y0 + random() * (whole.y1 - whole.y0), away = Math.hypot(Math.max(held.p0 - x, 0, x - held.p1), Math.max(held.q0 - y, 0));
    if (random() < away / reach || blocked.some(({ r, b }) => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1 && within([x, y], r))) continue;
    const a = random() * 2 * Math.PI, high = 0.022 + 0.03 * random(), lean = high * 0.7 * random(), foot = new Vector3(x / 1000, y / 1000, (ground - 14) / 1000), across = new Vector3(Math.cos(a), Math.sin(a), 0).multiplyScalar(0.0024);
    blades.add([foot.clone().sub(across), foot.clone().add(across), foot.clone().add(new Vector3(-Math.sin(a) * lean, Math.cos(a) * lean, high))], UP, tone(random() < 0.07 ? '#a39a5c' : '#71893f', 0.7 + 0.6 * random()));
  }
  const leafy = (roughness = 0.75) => new MeshPhysicalMaterial({ vertexColors: true, roughness, side: 2 });
  put('yard-plants/blades', blades.done(), leafy(), zero);

  // Shrubs in the beds, round ones and taller ones in turn, clear of the glass.
  const shrubs = new Heap(), cores: { mid: Vector3; r: Vector3 }[] = [];
  for (const p of bed) { const b = bounds([p.outer]); for (let x = b.x0 + 480, i = 0; x < b.x1 - 300; x += 760 + 420 * random(), i++) {
    if (yard.front && x > yard.held.p0 - 620 && x < yard.held.p1 + 620) continue; // or it stands before the steps in the first view
    const under = windows.some(w => x > w - 300 && x < w + WINDOW.width + 300), tall = !under && i % 3 === 1, r = tall ? new Vector3(0.24, 0.24, 0.62) : new Vector3(0.31, 0.31, 0.27).multiplyScalar(0.9 + 0.3 * random()), mid = new Vector3(x / 1000, (b.y0 + b.y1) / 2000 + 0.02, (ground + 4) / 1000 + r.z * 0.92);
    foliage(shrubs, `shrub/${Math.round(x)}`, mid, r, tall ? 2600 : 1900, tall ? 0.05 : 0.042, tall ? '#54703f' : ['#66803f', '#7b8c5a'][i % 2]); cores.push({ mid, r: r.clone().multiplyScalar(0.74) });
  } }
  put('yard-plants/shrubs', shrubs.done(), leafy(0.55), zero);
  const inner = new Heap(); for (const { mid, r } of cores) ball(inner, mid, r); put('yard-plants/shade', inner.done(), leafy(1), zero);

  // Behind a house, a fence of upright boards. In front of it, open lawn.
  if (!front) {
    const runs: [side: string, from: Point, turned: number, length: number][] = [['left', [lot.p0, lot.q0], 90, h.q + 300 - lot.q0], ['right', [lot.p1, h.q + 300], -90, h.q + 300 - lot.q0], ['front', [lot.p1, lot.q0], 180, lot.p1 - lot.p0], ['house-left', [lot.p0, h.q + 300], 0, h.from - lot.p0], ['house-right', [h.to, h.q + 300], 0, lot.p1 - h.to]];
    for (const [side, from, turned, length] of runs) if (length > 100) {
      const [x, y] = turn.from(from), at = placed({ ...wall, place: { x, y, z: ground, turnDeg: turnDeg + turned, tiltDeg: 90 } }), pickets: Solid[] = [];
      for (let u = 0; u < length; u += 146) pickets.push({ shape: poly(rect(u, 40, Math.min(140, length - u), FENCE - 40 + 5 * random())), color: tone('#a98b69', 0.82 + 0.3 * random()) as Solid['color'] });
      put(`yard-fence-${side}/boards`, solids(pickets, 0, 18, 2), new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.85 }), at);
      put(`yard-fence-${side}/rail`, solids(flat([poly(rect(0, FENCE - 4, length, 38))]), -32, 50, 3), plain('#8f7557', 0.85), at);
    }
  }
  // Trees over the fence and behind the house, and a line of them far off, which hides where the ground ends.
  const crowns = new Heap(), trunks: Solid[] = [], z = ground / 1000, [p0, p1, q0, q1] = [lot.p0, lot.p1, lot.q0, h.q + BODY].map(v => v / 1000);
  const mid: Point = [(held.p0 + held.p1) / 2000, (held.q0 + held.q1) / 2000], shades = (p: number, q: number) => { if (sunFrom === null) return false; const [x, y] = turn.from([p - mid[0], q - mid[1]]), o = turn.from([0, 0]), off = Math.atan2(y - o[1], x - o[0]) * 180 / Math.PI - sunFrom; return Math.abs(((off % 360) + 540) % 360 - 180) < CLEARING; };
  ([[p0 - 3, q1 - 1, 8.5], [p1 + 3.4, q1 + 1.5, 9.5], [p0 - 4, (q0 + q1) / 2, 7], [p1 + 3.6, (q0 + q1) / 2 - 1.5, 7.5], [(p0 + p1) / 2 + 3, q1 + 7, 11], [(p0 + p1) / 2 - 5, q1 + 6, 10], [p0 + 3, q0 - 4, 8], [p1 - 2, q0 - 5, 9]] as const).filter(t => (!front || t[1] > q0 + 3) && !shades(t[0], t[1])).forEach(([p, q, high], i) => tree(crowns, trunks, `tree/${i}`, p, q, z, high, 5400, 0.17));
  for (let i = 0; i < 30; i++) { const a = i / 30 * 2 * Math.PI, r = 34 + 8 * random(), [p, q] = [(p0 + p1) / 2 + r * Math.cos(a), (q0 + q1) / 2 + r * Math.sin(a)]; if (!shades(p, q)) tree(crowns, trunks, `far/${i}`, p, q, z, 9 + 5 * random(), 1500, 0.55, 0.3); }
  put('yard-plants/crowns', crowns.done(), leafy(0.8), zero);
  put('yard-plants/trunks', solids(trunks, ground - 50, ground + 4200), new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.95 }), zero);
}
/** Brick, stone or plaster on the front of the house, cut round what is in it. Sizes in mm: a common brick with its joint, and squared stone in courses of several heights. */
function masonry({ wall, color }: Yard['skin'], area: Ring, holes: Ring[], put: Put, face: Matrix4) {
  const whole = subtract([poly(area)], holes.map(poly)), b = bounds([area]); if (wall === 'stucco') { put('yard-house/stucco', solids(flat(whole), -31, 0), plain(color, 0.97), face); return; }
  const random = randoms(hash(wall)), brick = wall === 'brick', gap = brick ? 10 : 12, courses: Solid[] = [], boxes = holes.map(r => bounds([r]));
  put('yard-house/mortar', solids(flat(whole), -31, brick ? -6 : -5), plain(brick ? '#b9b1a4' : '#cfc7b5', 0.97), face);
  for (let y = b.y0, row = 0; y < b.y1 - gap; row++) {
    const high = Math.min(brick ? 57 : [140, 190, 240][Math.floor(random() * 3)], b.y1 - y);
    for (let x = b.x0 - (brick ? row % 2 * 102 : random() * 300); x < b.x1;) {
      const long = brick ? 194 : 220 + 380 * random(), piece = { x0: Math.max(x, b.x0), x1: Math.min(x + long, b.x1), y0: y, y1: y + high }, shade = () => (brick ? 0.8 : 0.78) + (brick ? 0.36 : 0.36) * random(); x += long + gap;
      // Here and there two flat stones lie in the height of one, or it would look like concrete block.
      const half = !brick && high > 180 && random() < 0.35 ? (high - gap) / 2 : 0, stones = half ? [{ ...piece, y1: y + half }, { ...piece, y0: y + half + gap }] : [piece];
      for (const one of stones) { const tint = shade(), left = boxes.reduce((parts, h) => parts.flatMap(p => p.x1 <= h.x0 || p.x0 >= h.x1 || p.y1 <= h.y0 || p.y0 >= h.y1 ? [p]
        : [{ ...p, x1: h.x0 }, { ...p, x0: h.x1 }, { x0: Math.max(p.x0, h.x0), x1: Math.min(p.x1, h.x1), y0: p.y0, y1: h.y0 }, { x0: Math.max(p.x0, h.x0), x1: Math.min(p.x1, h.x1), y0: h.y1, y1: p.y1 }]), [one]);
        for (const p of left) if (p.x1 - p.x0 > 8 && p.y1 - p.y0 > 8) courses.push({ shape: poly(rect(p.x0, p.y0, p.x1 - p.x0, p.y1 - p.y0)), color: tone(color, tint) as Solid['color'] }); }
    }
    y += high + gap;
  }
  put(`yard-house/${wall}`, solids(courses, -28, 0, brick ? 1.5 : 4), new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.92 }), face);
}
/** A plain dark ball inside a shrub, so that one does not see through it. */
function ball(heap: Heap, mid: Vector3, r: Vector3) {
  const at = (i: number, j: number) => { const a = i / 12 * 2 * Math.PI, b = j / 6 * Math.PI; return new Vector3(Math.cos(a) * Math.sin(b), Math.sin(a) * Math.sin(b), Math.cos(b)); }, color = tone('#33421f', 0.7);
  for (let j = 0; j < 6; j++) for (let i = 0; i < 12; i++) { const ring = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)]; heap.add(ring.map(p => p.clone().multiply(r).add(mid)), ring[0].clone().add(ring[2]).normalize(), color); }
}
function within([x, y]: Point, r: Ring): boolean { let inside = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) inside = !inside; return inside; }
