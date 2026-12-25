// Where a picture is taken from. The live view, the still pictures and the tests all get their camera here.
import { PerspectiveCamera, Vector3 } from 'three';
import type { Job, Surface, View } from '../core/job.ts';
import { area, bounds, poly } from '../core/geometry.ts';
import { toRoom, type Vec3 } from '../core/surface.ts';
import { intoRoom, outdoors, shellOf } from './shell.ts';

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
  camera.near = 0.02;
  camera.far = 200;
  camera.lookAt(toScene([look.to.x, look.to.y, look.to.z]));
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

const xyz = ([x, y, z]: Vec3) => ({ x, y, z });

/** Square on to a surface, with all of it in the picture. */
export function straightOn(s: Surface, aspect: number): Look {
  const b = bounds([s.outline]), w = b.x1 - b.x0, h = b.y1 - b.y0, fovDeg = 30, half = Math.tan(fovDeg * Math.PI / 360);
  const away = Math.max(h / 2 / half, w / 2 / (half * aspect)) * 1.08, u = (b.x0 + b.x1) / 2, v = (b.y0 + b.y1) / 2;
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
  if (floor > 0.6 || outdoors(job)) {
    const fovDeg = 40, lift = 0.08 + 0.3 * Math.min(1, floor * 1.2), away = reach / (Math.tan(fovDeg * Math.PI / 360) * Math.min(1, aspect));
    return { from: xyz([to[0] + x / flat * away * 0.93, to[1] + y / flat * away * 0.93, to[2] + away * lift]), to: xyz(to), fovDeg };
  }
  const shell = shellOf(job), turn = SIDEWAYS * Math.PI / 180, square = Math.abs(x * y) / flat ** 2 < 0.05; // two walls that meet are seen from their corner already
  const c = square ? Math.cos(turn) : 1, n = square ? Math.sin(turn) : 0, dir = [(x * c - y * n) / flat, (y * c + x * n) / flat];
  // As far back as the room goes, and then with a wider view.
  const { to: into } = intoRoom(shell?.turnDeg ?? 0), at = into(to), d = into(dir as [number, number]), box = shell?.box;
  const room = !box ? Infinity : Math.min(...([[d[0], at[0], box.p0, box.p1], [d[1], at[1], box.q0, box.q1]] as const).map(([v, p, a, b]) => Math.abs(v) < 1e-3 ? Infinity : ((v > 0 ? b : a) - p) / v)) - FROM_WALL;
  const look = (away: number, fovDeg: number): Look => ({ from: xyz([to[0] + dir[0] * away, to[1] + dir[1] * away, CAMERA]), to: xyz([to[0], to[1], CAMERA]), fovDeg });
  // The walls have to be in the picture; the near end of a floor or counter may run out of it.
  const walls = job.surfaces.filter(s => s.type === 'wall' || s.type === 'panel'), corners = walls.length ? walls.flatMap(s => s.outline.map(p => toRoom(s, p))) : points;
  const camera = new PerspectiveCamera(), fits = (l: Look) => { aim(camera, l, aspect); return corners.every(p => { const q = toScene(p).project(camera); return q.z < 1 && Math.max(Math.abs(q.x), Math.abs(q.y)) < 0.96; }); };
  for (let away = 1200; away < room; away += 100) if (fits(look(away, 40))) return look(away, 40);
  for (let fovDeg = 42; fovDeg <= WIDEST; fovDeg += 2) if (fits(look(room, fovDeg))) return look(room, fovDeg);
  return look(Math.max(1200, Math.min(room, reach * 3)), WIDEST);
}
