// Where a picture is taken from. The live view, the still pictures and the tests all get their camera here.
import { PerspectiveCamera, Vector3 } from 'three';
import type { Job, Surface, View } from '../core/job.ts';
import { bounds } from '../core/geometry.ts';
import { toRoom, type Vec3 } from '../core/surface.ts';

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

/** All of the job from the tiled side: walls from about where a person stands, and from higher up the more of the job is floor. */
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
  const flat = Math.hypot(x, y) || 1, fovDeg = 40, lift = 0.08 + 0.3 * Math.min(1, Math.abs(facing[2]) / (Math.hypot(...facing) || 1) * 1.2), half = Math.tan(fovDeg * Math.PI / 360) * Math.min(1, aspect), away = reach / half;
  return { from: xyz([to[0] + x / flat * away * 0.93, to[1] + y / flat * away * 0.93, to[2] + away * lift]), to: xyz(to), fovDeg };
}
