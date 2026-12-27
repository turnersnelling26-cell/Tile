// Where a picture is taken from. The live view, the still pictures and the tests all get their camera here.
import { flightsOf } from '../core/stairs.ts';
import { PerspectiveCamera, Vector3 } from 'three';
import type { Job, Surface, View } from '../core/job.ts';
import { area, bounds, poly, type Point } from '../core/geometry.ts';
import { contains } from '../core/layout.ts';
import { toRoom, type Vec3 } from '../core/surface.ts';
import { yardOf, type Yard } from './yard.ts';
import { inHouse } from './houseLook.ts';
import { intoRoom, outdoors, shellOf, standsAt, type Shell } from './shell.ts';

/** Of someone who stands and looks (mm), how near a wall they stand, the widest view that still looks natural, and how far from square on (degrees). */
export const EYE = 1600;
/** The camera of a picture of a room: lower than the eye and level, so that upright lines stay upright. */
const CAMERA = 1300;
const FROM_WALL = 250, WIDEST = 62, SIDEWAYS = 11;

/** Room millimetres with z up become the 3D scene's metres with y up. The only place that converts between them. */
export const toScene = ([x, y, z]: Vec3): Vector3 => new Vector3(x / 1000, z / 1000, -y / 1000);
export const fromScene = (v: { x: number; y: number; z: number }) => {
  const mm = (n: number) => Math.round(n * 1e4) / 10 + 0; // 0.1 mm is plenty for a camera; + 0 removes negative zero
  return { x: mm(v.x), y: mm(-v.z), z: mm(v.y) };
};

export type Look = Pick<View, 'from' | 'to' | 'fovDeg'>;

export function aim(camera: PerspectiveCamera, look: Look, aspect: number) {
  camera.position.copy(toScene([look.from.x, look.from.y, look.from.z]));
  camera.fov = look.fovDeg;
  camera.aspect = aspect;
  // From far away nothing stands close before the camera, and with a near plane that close, tile and the grout a hair below it can no longer be told apart: a large floor from above was striped with bands of its grout.
  const far = Math.hypot(look.to.x - look.from.x, look.to.y - look.from.y, look.to.z - look.from.z) / 1000; camera.near = far > 5 ? far / 50 : 0.02;
  camera.far = 200;
  camera.lookAt(toScene([look.to.x, look.to.y, look.to.z]));
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

/** Looking up or down no further than this (degrees), a photographer keeps the camera level and moves the lens instead; past the second angle nobody does, and between them it is done in part. */
const SHIFTS = [15, 27] as const;
/** How much of a look up or down is done by moving the lens (degrees). */
export const shiftOf = (tiltDeg: number): number => Math.sign(tiltDeg) * Math.min(Math.abs(tiltDeg), Math.max(0, SHIFTS[0] * (SHIFTS[1] - Math.abs(tiltDeg)) / (SHIFTS[1] - SHIFTS[0])));
/** The camera of a realistic picture. It stands where `aim` puts it and shows the same thing in the middle, equally large, but upright lines stay upright: what lies above or below is brought into
 *  the picture by moving the lens, as buildings are photographed. So a view that was saved while the camera leaned comes out straight too. */
export function photograph(camera: PerspectiveCamera, look: Look, aspect: number) {
  aim(camera, look, aspect);
  const { from, to, fovDeg } = look, flat = Math.hypot(to.x - from.x, to.y - from.y), down = Math.atan2(from.z - to.z, flat) * 180 / Math.PI, shift = shiftOf(down) * Math.PI / 180;
  if (Math.abs(shift) < 1e-4) return;
  const high = Math.tan(fovDeg * Math.PI / 360) / Math.cos(shift); // half of the picture, on a plane one unit ahead
  camera.lookAt(toScene([to.x, to.y, from.z - flat * Math.tan(down * Math.PI / 180 - shift)]));
  camera.fov = Math.atan(high) * 360 / Math.PI;
  camera.setViewOffset(aspect, 1, 0, Math.tan(shift) / (2 * high), aspect, 1);
  camera.updateMatrixWorld();
}

const xyz = ([x, y, z]: Vec3) => ({ x, y, z });

/** Square on to a surface, with all of it in the picture. */
export function straightOn(s: Surface, aspect: number): Look {
  const b = bounds([s.outline]), w = b.x1 - b.x0, h = b.y1 - b.y0, fovDeg = 30, half = Math.tan(fovDeg * Math.PI / 360);
  const reach = (across: number, up: number) => Math.max(up / 2 / half, across / 2 / (half * aspect)) * 1.08, u = (b.x0 + b.x1) / 2, v = (b.y0 + b.y1) / 2;
  // A floor has no up: a wide one in an upright picture, as when three are compared, is seen turned, or it would be a strip across it.
  const away = reach(w, h), turned = reach(h, w); if (Math.abs(Math.cos(s.place.tiltDeg * Math.PI / 180)) > 0.9 && turned < away * 0.85) return { from: xyz(toRoom(s, [u - turned * 1e-4, v], turned)), to: xyz(toRoom(s, [u, v])), fovDeg };
  // A hair below square, so that looking down at a floor still has an up: the top of the floor's drawing.
  return { from: xyz(toRoom(s, [u, v - away * 1e-4], away)), to: xyz(toRoom(s, [u, v])), fovDeg };
}

/** All of the job from the tiled side. Walls are seen from eye height inside the room, a little from one side, so that depth shows; a job that is mostly
 *  floor is seen from higher up, over the walls. */
export function wholeRoom(job: Job, aspect: number): Look {
  const points = job.surfaces.flatMap(s => s.outline.map(p => toRoom(s, p)));
  if (!points.length) return { from: { x: 0, y: -3000, z: 1600 }, to: { x: 0, y: 0, z: 1000 }, fovDeg: 40 };
  const low = [0, 1, 2].map(i => Math.min(...points.map(p => p[i]))), high = [0, 1, 2].map(i => Math.max(...points.map(p => p[i])));
  const to = low.map((l, i) => (l + high[i]) / 2) as Vec3, reach = Math.hypot(...low.map((l, i) => high[i] - l)) / 2;
  const facing = [0, 0, 0]; // the average way the surfaces face, by size
  for (const s of job.surfaces) {
    const b = bounds([s.outline]), size = (b.x1 - b.x0) * (b.y1 - b.y0), o = toRoom(s, [0, 0]);
    toRoom(s, [0, 0], 1).forEach((n, i) => { facing[i] += (n - o[i]) * size; });
  }
  let [x, y] = facing;
  if (Math.hypot(x, y) < 1e-6 * Math.hypot(...facing)) { x = 0; y = -1; }
  // How much of what is tiled lies flat. Bare walls round a tiled floor, and a counter below a backsplash, do not count.
  const tiled = job.surfaces.filter(s => job.layers.some(l => l.surface === s.id)), sizes = (tiled.length ? tiled : job.surfaces).map(s => ({ size: area([poly(s.outline)]), lies: Math.abs(Math.cos(s.place.tiltDeg * Math.PI / 180)) }));
  const flat = Math.hypot(x, y) || 1, floor = sizes.reduce((t, s) => t + s.size * s.lies, 0) / (sizes.reduce((t, s) => t + s.size, 0) || 1);
  // A kitchen or bathroom whose floor and walls are both tiled is seen from inside, looking down a little so that its floor shows too. A shower stays
  // level, so that its tall walls stand straight.
  const both = !outdoors(job) && !job.surfaces.some(s => s.type === 'floor' && s.wet) && tiled.some(s => s.type === 'floor' && !s.wet) && tiled.filter(s => s.type === 'wall' && uprightWall(s)).reduce((t, s) => t + area([poly(s.outline)]), 0) > 1e6;
  const yard = yardOf(job); if (yard) return inGarden(job, yard, aspect);
  const home = shellOf(job); if (home?.house) return inHouse(job, home, home.house, aspect);
  if (floor > 0.6 && !both || outdoors(job)) {
    const fovDeg = 40, lift = 0.08 + 0.3 * Math.min(1, floor * 1.2), away = reach / (Math.tan(fovDeg * Math.PI / 360) * Math.min(1, aspect));
    const over: Look = { from: xyz([to[0] + x / flat * away * 0.93, to[1] + y / flat * away * 0.93, to[2] + away * lift]), to: xyz(to), fovDeg };
    return overFloor(job, over, aspect) ?? over;
  }
  const shell = shellOf(job), square = Math.abs(x * y) / flat ** 2 < 0.05; // two walls that meet are seen from their corner already
  // The walls have to be in the picture; the near end of a floor or counter may run out of it. A tub under its surround is part of what is looked at.
  // The curb of a neo-angle shower runs slanted to its walls, and that shape only shows from a little above, with all of the curb in the picture.
  const walls = job.surfaces.filter(s => s.type === 'wall' || s.type === 'panel'), slanted = square ? [] : job.surfaces.filter(s => s.wet && s.type === 'other' && s.outline.length === 4 && Math.abs(s.place.tiltDeg) < 45 && walls.some(w => w.wet) && walls.every(w => Math.abs(Math.sin((s.place.turnDeg - w.place.turnDeg) * Math.PI / 90)) > 0.3)), above = [...walls, ...slanted].flatMap(s => s.outline.map(p => toRoom(s, p))), foot = Math.min(...above.map(p => p[2])), corners = !walls.length ? points : foot > 250 && foot < 800 && walls.some(s => s.wet) ? [...above, ...above.map(([p, q]): Vec3 => [p, q, 60])] : above;
  // Low work, such as a fireplace, from its own height: level at the height of tall walls, half of the picture would be bare wall over it.
  const eye = both ? CAMERA : Math.min(CAMERA, Math.max(950, (Math.min(...corners.map(p => p[2])) + Math.max(...corners.map(p => p[2]))) / 2 + 80)) + (slanted.length ? 350 : 0);
  const lookFrom = (deg: number): Look => {
  const turn = deg * Math.PI / 180, c = square ? Math.cos(turn) : 1, n = square ? Math.sin(turn) : 0, dir = [(x * c - y * n) / flat, (y * c + x * n) / flat];
  // As far back as the room goes, and then with a wider view.
  const { to: into } = intoRoom(shell?.turnDeg ?? 0), at = into(to), d = into(dir as [number, number]), box = shell?.box;
  const room = !box ? Infinity : Math.min(...([[d[0], at[0], box.p0, box.p1], [d[1], at[1], box.q0, box.q1]] as const).map(([v, p, a, b]) => Math.abs(v) < 1e-3 ? Infinity : ((v > 0 ? b : a) - p) / v)) - FROM_WALL;
  const look = (away: number, fovDeg: number): Look => ({ from: xyz([to[0] + dir[0] * away, to[1] + dir[1] * away, eye]), to: xyz([to[0], to[1], eye - (slanted.length ? 350 + away * LOOK_DOWN : both ? away * LOOK_DOWN : 0)]), fovDeg });
  const camera = new PerspectiveCamera(), fits = (l: Look) => { aim(camera, l, aspect); return corners.every(p => { const q = toScene(p).project(camera); return q.z < 1 && Math.max(Math.abs(q.x), Math.abs(q.y)) < 0.96; }); };
  for (let away = 1200; away < room; away += 100) if (fits(look(away, 40))) return look(away, 40);
  for (let fovDeg = 42; fovDeg <= WIDEST; fovDeg += 2) if (fits(look(room, fovDeg))) return look(room, fovDeg);
  return look(Math.max(1200, Math.min(room, reach * 3)), WIDEST);
  };
  // In a narrow bathroom a camera so far to one side stands at the wall, and half of the picture is bare paint: there it looks more straight ahead.
  const first = lookFrom(SIDEWAYS); if (!shell || !square) return first;
  const { to: into } = intoRoom(shell.turnDeg), { box } = shell, clear = ({ from }: Look) => { const [p, q] = into([from.x, from.y]), across = Math.abs(into([x, y])[0]) < Math.abs(into([x, y])[1]); return across ? Math.min(p - box.p0, box.p1 - p) / (box.p1 - box.p0) : Math.min(q - box.q0, box.q1 - q) / (box.q1 - box.q0); };
  return [first, ...[7, 4, 2, 0].map(lookFrom)].find(l => clear(l) >= ASIDE) ?? first;
}
/** The floor of a room, where a look at all of it from above would be from outside the room, with the void round it in the picture: as from the doorway, or a step behind
 *  the wall that is then left out, with nothing in the picture but the room. The place that shows the most floor. Null where the first look is from inside the room. */
function overFloor(job: Job, first: Look, aspect: number): Look | null {
  const shell = shellOf(job); if (!shell) return null;
  const turn = intoRoom(shell.turnDeg), { box: b, ceiling } = shell, at = turn.to([first.from.x, first.from.y]), aimed = turn.to([first.to.x, first.to.y]);
  if (at[0] > b.p0 && at[0] < b.p1 && at[1] > b.q0 && at[1] < b.q1 && first.from.z < ceiling) return null;
  const floors = job.surfaces.filter(s => s.type === 'floor').map(s => s.outline.map(p => turn.to(toRoom(s, p)))), all = bounds(floors), low = Math.min(...job.surfaces.filter(s => s.type === 'floor').flatMap(s => s.outline.map(p => toRoom(s, p)[2]))), n = 12;
  const spots = Array.from({ length: n * n }, (_, i): Point => [all.x0 + (i % n + 0.5) * (all.x1 - all.x0) / n, all.y0 + (Math.floor(i / n) + 0.5) * (all.y1 - all.y0) / n]).filter(p => floors.some(f => contains([f], p))); if (!spots.length) return null;
  // The inner corner of an L hides what lies round it. A wall seen from behind is left out of the picture, so it hides nothing.
  const walls = job.surfaces.filter(s => s.type === 'wall' && uprightWall(s)).map(s => { const w = bounds([s.outline]); return [[w.x0, 0], [w.x1, 0], [w.x0, 1]].map(([u, out]) => turn.to(toRoom(s, [u, w.y0], out))) as [Point, Point, Point]; });
  const side = (a: Point, c: Point, p: Point) => (c[0] - a[0]) * (p[1] - a[1]) - (c[1] - a[1]) * (p[0] - a[0]);
  const hidden = (eye: Point, p: Point) => walls.some(([a, c, front]) => side(a, c, eye) * side(a, c, front) > 0 && side(a, c, p) * side(a, c, eye) < 0 && side(eye, p, a) * side(eye, p, c) < 0);
  // In a room as small as a powder room, looking down at the floor leaves nothing else in the picture. There the camera is held flatter and wider, as for a picture of the room:
  // most of the floor, with the walls and what stands at them up to the height of a mirror.
  const small = Math.min(b.p1 - b.p0, b.q1 - b.q0) < SMALL_ROOM && Math.max(b.p1 - b.p0, b.q1 - b.q0) < 2 * SMALL_ROOM;
  const upright: [number, Vec3][] = small ? ([[0, b.p0], [0, b.p1], [1, b.q0], [1, b.q1]] as [0 | 1, number][]).flatMap(([i, v], side) => [0.1, 0.35, 0.65, 0.9].flatMap(u => [300, 900, 1500, 2000].map((z): [number, Vec3] => { const along = i ? b.p0 + u * (b.p1 - b.p0) : b.q0 + u * (b.q1 - b.q0); return [side, [...turn.from(i ? [along, v] : [v, along]), z]]; }))) : [];
  const camera = new PerspectiveCamera(), high = Math.min(small ? EYE - 100 : EYE + 150, ceiling - 300), rays = [-0.8, -0.4, 0, 0.4, 0.8]; let best: Look | null = null, most = -Infinity;
  // Which way one looks, over the wall one stands at or behind.
  for (const [way, across, near, usual] of [[[0, 1], [b.p0, b.p1], b.q0, first.from.y <= first.to.y], [[0, -1], [b.p0, b.p1], b.q1, false], [[1, 0], [b.q0, b.q1], b.p0, false], [[-1, 0], [b.q0, b.q1], b.p1, false]] as [Point, [number, number], number, boolean][]) {
    const i = way[0] ? 0 : 1, sign = way[i], middle = Math.min(Math.max(aimed[1 - i], across[0] + 400), across[1] - 400), spot = (along: number, z: number): Vec3 => { const p: Point = i ? [middle, along] : [along, middle]; return [...turn.from(p), z] as Vec3; };
    for (let back = -200; back <= 2600; back += 200) for (let fovDeg = 38; fovDeg <= WIDEST; fovDeg += 4) {
      // The foot of the picture lies where the room begins, or as far down as one looks from inside it.
      const steepest = Math.min(Math.atan2(high - low, Math.max(back, 0) + 30), 66 * Math.PI / 180), lowest = steepest - fovDeg * Math.PI / 360, stand = near - sign * back; if (lowest < 0.05) continue;
      for (const down of small ? [lowest, ...FLATTER.filter(d => d < lowest)] : [lowest]) {
      const look: Look = { from: xyz(spot(stand, high)), to: xyz(spot(stand + sign * 1000, high - Math.tan(down) * 1000)), fovDeg }; aim(camera, look, aspect);
      const through = (u: number, v: number, far: (p: Vec3, d: Vec3) => number): [Point, number] => { const o = fromScene(camera.position), e = fromScene(new Vector3(u, v, 0.5).unproject(camera)), p: Vec3 = [o.x, o.y, o.z], d: Vec3 = [e.x - o.x, e.y - o.y, e.z - o.z], t = far(p, d); return [turn.to([p[0] + d[0] * t, p[1] + d[1] * t]), t > 0 ? p[2] + d[2] * t : NaN]; };
      if (back > 0 && [-1, 1].some(u => [-1, 1].some(v => { const [p, z] = through(u, v, (o, d) => (near - turn.to(o)[i]) / turn.to(d)[i]); return !(p[1 - i] > across[0] - 1 && p[1 - i] < across[1] + 1 && z > low - 1 && z < ceiling); }))) continue;
      const eye: Point = i ? [middle, stand] : [stand, middle], seen = spots.filter(p => { if (hidden(eye, p)) return false; const q = toScene([...turn.from(p), low] as Vec3).project(camera); return q.z < 1 && Math.abs(q.x) < 0.98 && Math.abs(q.y) < 0.98; }).length / spots.length;
      const fills = rays.flatMap(u => rays.map(v => through(u, v, (o, d) => d[2] < 0 ? (low - o[2]) / d[2] : -1))).filter(([p, z]) => !Number.isNaN(z) && floors.some(f => contains([f], p))).length / rays.length ** 2;
      const shown = upright.filter(([w]) => w !== (i ? 2 : 0) + (sign > 0 ? 0 : 1)).filter(([, p]) => { const q = toScene(p).project(camera); return q.z < 1 && Math.abs(q.x) < 0.98 && Math.abs(q.y) < 0.98; }).length / (upright.length * 0.75 || 1);
      const score = seen + 0.5 * Math.min(fills, 0.6) + (usual ? small ? 0.3 : 0.12 : 0) - 1.4 * Math.max(0, down - 0.42) - (small ? 0.002 : 0.006) * Math.max(0, fovDeg - 46) + 1.3 * shown; if (score > most + 1e-9) { most = score; best = look; }
      }
    }
  }
  return best;
}
/** A room less wide than this (mm) and less than twice as long is looked at as a room and not only as a floor, and how far down the camera then may look besides (radians). */
const SMALL_ROOM = 2400, FLATTER = [0.12, 0.18, 0.24, 0.3, 0.36];
/** From the garden, at the height of someone's eyes or a little more, towards the house and from the side away from the sun, so that shadows fall across. */
function inGarden(job: Job, { turnDeg, held, ground, house, door, front, seen }: Yard, aspect: number): Look {
  const turn = intoRoom(turnDeg), sun = turn.to([Math.cos(job.lighting.daylightFromDeg * Math.PI / 180), Math.sin(job.lighting.daylightFromDeg * Math.PI / 180)]), side = seen || (sun[0] > 0 ? -1 : 1), deep = held.q1 - held.q0, long = Math.max(held.p1 - held.p0, deep);
  const tops = job.surfaces.flatMap(s => s.outline.map(p => toRoom(s, p))), mid = turn.from([(held.p0 + held.p1) / 2, held.q0 + deep * 0.5]), high = Math.max(...tops.map(p => p[2])), z = (ground + Math.max(high, door && !front ? house.floor + 700 : high)) / 2;
  // In an upright picture a patio is as wide as the picture and lies flat in the middle of a lot of lawn: there it is seen from as high as an upper window.
  const upright = front ? 0 : Math.max(0, Math.min(1, (1 - aspect) / 0.4)) * Math.min(3000, 0.55 * long);
  // The whole job, and the foot of the door it leads to.
  const all: Vec3[] = [...tops, ...door ? [[...turn.from([door.at + door.width / 2, house.q]), house.floor + (front ? 1000 : 900)] as Vec3] : []], camera = new PerspectiveCamera(), a = (front ? 15 : 24) * side * Math.PI / 180, way = turn.from([Math.sin(a), -Math.cos(a)]);
  const see = (away: number, up = z): Look => ({ from: xyz([mid[0] + way[0] * away, mid[1] + way[1] * away, ground + Math.min(2900, EYE + 150 + (front ? 0 : 0.2 * long)) + upright]), to: xyz([mid[0], mid[1], up]), fovDeg: 46 }), at = (l: Look) => { aim(camera, l, aspect); return all.map(p => toScene(p).project(camera)); };
  // Turned up or down until as much lies over the job as under it, or half of the picture is lawn.
  const level = (away: number): Look => { let up = z; for (let i = 0; i < 6; i++) { const ys = at(see(away, up)).map(q => q.y); up += (Math.max(...ys) + Math.min(...ys)) / 2 * Math.tan(23 * Math.PI / 180) * away; } return see(away, up); };
  for (let away = 1800; away < 30000; away += 100) { const l = level(away); if (at(l).every(q => q.z < 1 && Math.abs(q.x) < (front ? 0.9 : 0.96) && Math.abs(q.y) < 0.86)) return l; }
  return see(30000);
}
/** The part of the width of a room that is left between the camera and the wall beside it. */
const ASIDE = 0.3;

/** How far the first view of a room with a tiled floor looks down, as a share of its distance: about 10 degrees. */
const LOOK_DOWN = 0.18;
/** Places a photographer would stand for pictures of a job, besides `wholeRoom`. */
export const SHOTS = { front: 'Front', side: 'From one side', close: 'Close up', floor: 'Floor' } as const;
export type Shot = keyof typeof SHOTS;
/** A close-up stands this far from what it shows (mm), and turned from square on by one of these (degrees), the first that has room, so that light along the wall shows. */
const CLOSE = 1050, CLOSE_TURNS = [38, -38, 26, -26, 12, 0];
const uprightWall = (s: Surface) => (s.type === 'wall' || s.type === 'panel') && Math.sin(s.place.tiltDeg * Math.PI / 180) > 0.9;
const lies = (s: Surface) => Math.cos(s.place.tiltDeg * Math.PI / 180) > 0.9;

/** One of those places, or null where the job has nothing to show from there. */
export function photo(job: Job, shot: Shot, aspect: number): Look | null {
  const laid = job.surfaces.filter(s => job.layers.some(l => l.surface === s.id)), size = (s: Surface) => area([poly(s.outline)]), biggest = (of: Surface[]) => [...of].sort((a, b) => size(b) - size(a))[0] as Surface | undefined;
  // Walls with nothing on them yet are looked at as they are, for choices of tile are compared there: in a job where nothing is laid, and in a shower or tub, whose walls will be. Beside a floor other bare walls are paint. A niche may be in another wall than the largest.
  const tiled = shot === 'floor' || laid.some(uprightWall) || flightsOf(job).length ? laid : [...laid, ...job.surfaces.filter(s => uprightWall(s) && (!laid.length || s.wet))], walls = tiled.filter(uprightWall), main = biggest(walls), hollow = (s?: Surface) => !!s?.openings.some(o => o.type === 'niche');
  const shell = shellOf(job), wall = shot === 'close' && !hollow(main) ? biggest(walls.filter(hollow)) ?? main : main, camera = new PerspectiveCamera();
  const fits = (l: Look, points: Vec3[], fill: number) => { aim(camera, l, aspect); return points.every(p => { const q = toScene(p).project(camera); return q.z < 1 && Math.max(Math.abs(q.x), Math.abs(q.y)) < fill; }); };
  const turned = ([x, y]: number[], deg: number) => { const c = Math.cos(deg * Math.PI / 180), n = Math.sin(deg * Math.PI / 180); return [x * c - y * n, x * n + y * c]; };
  /** How far one can step back in a direction before the wall of the room. */
  const roomFrom = (at: number[], dir: number[]) => {
    if (!shell) return Infinity;
    const { to } = intoRoom(shell.turnDeg), a = to(at), d = to(dir), { box } = shell;
    return Math.min(...([[d[0], a[0], box.p0, box.p1], [d[1], a[1], box.q0, box.q1]] as const).map(([v, p, low, high]) => Math.abs(v) < 1e-3 ? Infinity : ((v > 0 ? high : low) - p) / v)) - FROM_WALL;
  };
  /** Steps back until all points are in the picture, then takes a wider view. */
  const back = (points: Vec3[], make: (away: number, fovDeg: number) => Look, room: number, fill: number) => {
    for (let away = 800; away < Math.min(room, 20000); away += 50) if (fits(make(away, 38), points, fill)) return make(away, 38);
    if (!Number.isFinite(room)) return null;
    for (let fovDeg = 40; fovDeg <= WIDEST; fovDeg += 1) if (fits(make(room, fovDeg), points, fill)) return make(room, fovDeg);
    return make(room, WIDEST);
  };
  if (shot === 'floor') {
    const floors = tiled.filter(s => lies(s) && s.type === 'floor'), floor = biggest(floors); if (!floor) return null;
    const points = floors.flatMap(s => s.outline.map(p => toRoom(s, p))), [x, y] = [0, 1].map(i => (Math.min(...points.map(p => p[i])) + Math.max(...points.map(p => p[i]))) / 2), mid: Vec3 = [x, y, points[0][2]];
    const dir = turned([0, -1], (wall ?? floor).place.turnDeg), steep = 48 * Math.PI / 180, top = (shell?.ceiling ?? Infinity) - FROM_WALL;
    return back(points, (away, fovDeg) => ({ from: xyz([mid[0] + dir[0] * away * Math.cos(steep), mid[1] + dir[1] * away * Math.cos(steep), mid[2] + away * Math.sin(steep)]), to: xyz(mid), fovDeg }), Math.min((top - mid[2]) / Math.sin(steep), roomFrom(mid, dir) / Math.cos(steep)), 0.94);
  }
  // Steps without a wall: from the foot, by someone who stands there. Close up: the nosing of a step in the middle, from beside it.
  const [flight] = wall ? [] : flightsOf(job);
  if (flight) {
    const near = shot === 'close', step = flight.steps[Math.min(1, flight.steps.length - 1)], riser = flight.steps[0].riser, at = near ? step.head : null, all = tiled.flatMap(s => s.outline.map(p => toRoom(s, p))), dir = turned([0, -1], riser.place.turnDeg + (shot === 'front' ? 0 : near ? 32 : 28));
    const mid: Vec3 = at ? toRoom(at.surface, [(at.a[0] + at.b[0]) / 2, (at.a[1] + at.b[1]) / 2]) : [0, 1, 2].map(i => (Math.min(...all.map(p => p[i])) + Math.max(...all.map(p => p[i]))) / 2) as Vec3, ground = Math.min(...all.map(p => p[2]));
    const see = (away: number, fovDeg: number): Look => ({ from: xyz([mid[0] + dir[0] * away, mid[1] + dir[1] * away, near ? mid[2] + away * 0.55 : Math.max(ground + CAMERA + 250, mid[2] + away * 0.22)]), to: xyz(mid), fovDeg });
    return near ? see(CLOSE, 45) : back(all, see, roomFrom(mid, dir), 0.88);
  }
  if (!wall) return null;
  const facing = turned([0, -1], wall.place.turnDeg);
  if (shot === 'close') {
    const niche = wall.openings.find(o => o.type === 'niche'), b = bounds([niche ? niche.outline : wall.outline]), v = niche ? (b.y0 + b.y1) / 2 : Math.max(b.y0 + 200, Math.min((b.y0 + b.y1) / 2, 1250 - wall.place.z)), at = toRoom(wall, [(b.x0 + b.x1) / 2, v]);
    const from = (deg: number, away: number): Vec3 => { const d = turned(facing, deg); return [at[0] + d[0] * away, at[1] + d[1] * away, at[2] + away * 0.12]; };
    // Wide enough for all of a niche, with some tile round it.
    const whole = niche ? niche.outline.map(p => toRoom(wall, p)) : [], see = (p: Vec3): Look => { for (let fovDeg = 38; fovDeg < WIDEST; fovDeg += 2) { const l = { from: xyz(p), to: xyz(at), fovDeg }; if (fits(l, whole, 0.8)) return l; } return { from: xyz(p), to: xyz(at), fovDeg: WIDEST }; };
    for (const away of [CLOSE, CLOSE * 0.8, CLOSE * 0.65]) for (const deg of CLOSE_TURNS) { const p = from(deg, away); if (!shell || standsAt(job, shell, [p[0], p[1]], 120)) return see(p); }
    return see(from(0, CLOSE));
  }
  // All tiled walls have to be in the picture.
  const points = tiled.filter(uprightWall).flatMap(s => s.outline.map(p => toRoom(s, p))), own = wall.outline.map(p => toRoom(wall, p)), mid = [0, 1].map(i => (Math.min(...own.map(p => p[i])) + Math.max(...own.map(p => p[i]))) / 2);
  // From one side, the camera looks towards the wall with the valve.
  const fitting = job.things.find(t => t.kind === 'shower-valve' || t.kind === 'shower-head' || t.kind === 'faucet' || t.kind === 'range'), along = turned([1, 0], wall.place.turnDeg), left = !fitting || (fitting.at.x - mid[0]) * along[0] + (fitting.at.y - mid[1]) * along[1] < 0;
  const low = Math.min(...points.map(p => p[2])), high = Math.max(...points.map(p => p[2])), tall = high - low > 1500;
  // Tall walls from the height of a camera, level; a backsplash from the eyes of someone at the counter.
  const eye = tall ? Math.min(CAMERA, (low + high) / 2 + 80) : Math.max(1100, Math.min(EYE, (low + high) / 2 + 150));
  const from = (dir: number[]) => back(points, (away, fovDeg) => ({ from: xyz([mid[0] + dir[0] * away, mid[1] + dir[1] * away, eye]), to: xyz([mid[0], mid[1], tall ? eye : (low + high) / 2]), fovDeg }), roomFrom(mid, dir), shot === 'front' ? 0.93 : 0.97);
  if (shot === 'front') return from(facing);
  // Only as far round as the back wall is still seen whole: a narrow room cuts it off otherwise, or the wall a recess lies in hides it.
  for (const deg of [27, 22, 17, 13, 9, 6]) { const look = from(turned(facing, left ? deg : -deg)); if (look && fits(look, own, 1) && own.every(p => seenPast(shell, look, p))) return look; }
  return null;
}
/** Whether a point in the recess is seen through its mouth. */
function seenPast(shell: Shell | null, { from }: Look, p: Vec3): boolean {
  if (!shell?.recess) return true;
  const { to } = intoRoom(shell.turnDeg), a = to([from.x, from.y]), b = to(p), { side, from: low, to: high } = shell.recess, { box } = shell, i = side === 'back' || side === 'front' ? 1 : 0, mouth = { back: box.q1, front: box.q0, left: box.p0, right: box.p1 }[side];
  if (Math.abs(b[i] - a[i]) < 1) return true;
  const at = a[1 - i] + (b[1 - i] - a[1 - i]) * (mouth - a[i]) / (b[i] - a[i]); return at > low - 1 && at < high + 1;
}
