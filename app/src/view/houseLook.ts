// Where the first picture of a house of several rooms is taken from: in the largest room, or a step behind a wall of it that is then left out, so that its floor shows and a doorway with the next
// room behind it; or from above over all of them where no room is much larger than the others.
import { PerspectiveCamera, Vector3 } from 'three';
import { area, bounds, poly, type Point } from '../core/geometry.ts';
import type { Job } from '../core/job.ts';
import { toRoom, type Vec3 } from '../core/surface.ts';
import { backOf } from '../core/things.ts';
import { aim, fromScene, toScene, type Look } from './camera.ts';
import { roomAt, type House } from './house.ts';
import { intoRoom, standsAt, type Shell } from './shell.ts';

/** The largest room is looked into when it has at least this share of all floor. Our own choice, as are the places tried below. */
const MOST = 0.45, /** A wall nearer than this fills the picture (mm). */ NEAR = 1500;
const EYES = 1600, ACROSS = [0.15, 0.32, 0.5, 0.68, 0.85], BACK = [-2400, -1500, -700, 200, 900, 1600], TURNS = [-28, -14, 0, 14, 28], DOWN = [8, 13, 18], FOV = [50, 60];
const kept = new WeakMap<Job, Map<number, Look>>();

export function inHouse(job: Job, shell: Shell, house: House, aspect: number): Look {
  const known = kept.get(job)?.get(aspect); if (known) return known;
  const size = (r: House['main']) => area([poly(r.ring)]), look = size(house.main) < MOST * house.rooms.reduce((t, r) => t + size(r), 0) ? fromAbove(shell, house, aspect) : inMain(job, shell, house, aspect) ?? fromAbove(shell, house, aspect);
  if (!kept.has(job)) kept.set(job, new Map()); kept.get(job)!.set(aspect, look); return look;
}
const xyz = ([x, y, z]: Vec3) => ({ x, y, z });

/** All floors, steeply from above, so that no wall hides a room. */
function fromAbove(shell: Shell, house: House, aspect: number): Look {
  const turn = intoRoom(shell.turnDeg), b = bounds(house.rooms.map(r => r.ring)), c: Point = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], camera = new PerspectiveCamera(), steep = 74 * Math.PI / 180, z = house.main.floor.place.z;
  const corners = house.rooms.flatMap(r => r.ring.flatMap(p => [z, shell.ceiling].map(h => toScene([...turn.from(p), h] as Vec3)))), see = (away: number): Look => ({ from: xyz([...turn.from([c[0], c[1] - away * Math.cos(steep)]), z + away * Math.sin(steep)]), to: xyz([...turn.from(c), z]), fovDeg: 34 });
  for (let away = 3000; away < 60000; away += 250) { const l = see(away); aim(camera, l, aspect); if (corners.every(p => { const q = p.clone().project(camera); return q.z < 1 && Math.max(Math.abs(q.x), Math.abs(q.y)) < 0.95; })) return l; }
  return see(60000);
}

function inMain(job: Job, shell: Shell, house: House, aspect: number): Look | null {
  const turn = intoRoom(shell.turnDeg), main = house.main, b = bounds([main.ring]), z = main.floor.place.z, camera = new PerspectiveCamera(); let best: Look | null = null, most = -Infinity;
  // Every wall as a line seen from above, with what is open in it. One seen from behind is left out and hides nothing.
  const walls = [...shell.walls.map(w => ({ s: w.surface, holes: [...w.through ?? [], ...w.open.map(o => o.ring)].map(r => bounds([r])) })), ...job.surfaces.filter(s => shell.beside.has(s.id)).map(s => ({ s, holes: s.openings.filter(o => o.type === 'door').map(o => bounds([o.outline])) }))].map(({ s, holes }) => { const o = toRoom(s, [0, 0]), u = toRoom(s, [1, 0]), n = toRoom(s, [0, 0], 1), r = bounds([s.outline]); return { o, u: [u[0] - o[0], u[1] - o[1]], n: [n[0] - o[0], n[1] - o[1]], from: r.x0, to: r.x1, holes }; });
  const doors = shell.walls.filter(w => !w.lit).flatMap(w => (w.through ?? []).map(h => { const at = bounds([h]), o = toRoom(w.surface, [0, 0]), n = toRoom(w.surface, [0, 0], 1); return { corners: h.map(p => toScene(toRoom(w.surface, p))), mid: toRoom(w.surface, [(at.x0 + at.x1) / 2, 0]), n: [n[0] - o[0], n[1] - o[1]] }; }));
  // What stands as high as a counter in the way hides the floor in the doorway.
  const stands = job.things.filter(t => t.at.z < 900 && t.at.z + t.size[2] > 700).map(t => bounds([[0, t.size[0]].flatMap(x => [0, t.size[1]].map((y): Point => { const [p, q] = toRoom(backOf(t), [x, 0], y); return [p, q]; }))])), blocked = (a: Point, c: Vec3) => stands.some(q => Array.from({ length: 30 }, (_, i) => [a[0] + (c[0] - a[0]) * i / 30, a[1] + (c[1] - a[1]) * i / 30]).some(([x, y]) => x > q.x0 && x < q.x1 && y > q.y0 && y < q.y1));
  // How much of the room is in the picture: places all over its floor, and what stands in it.
  const spots = Array.from({ length: 100 }, (_, i): Point => [b.x0 + (i % 10 + 0.5) * (b.x1 - b.x0) / 10, b.y0 + (Math.floor(i / 10) + 0.5) * (b.y1 - b.y0) / 10]).filter(p => roomAt(house, p) === main).map(p => toScene([...turn.from(p), z] as Vec3));
  const things = job.things.filter(t => roomAt(house, turn.to([t.at.x, t.at.y])) === main || t.size[2] > 300).map(t => toScene(toRoom(backOf(t), [t.size[0] / 2, t.size[2] / 2], t.size[1] / 2)));
  const rays = [-0.9, -0.65, -0.4, -0.2, 0, 0.2, 0.4, 0.65, 0.9].flatMap(u => [-0.9, -0.65, -0.4, -0.15, 0.1, 0.35, 0.7].map((v): Point => [u, v]));
  for (const [i, sign] of [[1, 1], [1, -1], [0, 1], [0, -1]] as const) for (const part of ACROSS) for (const back of BACK) {
    const across = i ? b.x0 + part * (b.x1 - b.x0) : b.y0 + part * (b.y1 - b.y0), near = i ? (sign > 0 ? b.y0 : b.y1) : sign > 0 ? b.x0 : b.x1, deep = near - sign * back, eye: Point = i ? [across, deep] : [deep, across], spot = turn.from(eye), inside = roomAt(house, eye);
    // From outside the house, or from where someone can stand in the room.
    if (inside ? inside !== main || !standsAt(job, shell, spot, 300) : back < 0 || house.rooms.some(r => r !== main && (q => eye[0] > q.x0 - 500 && eye[0] < q.x1 + 500 && eye[1] > q.y0 - 500 && eye[1] < q.y1 + 500)(bounds([r.ring])))) continue;
    const seen = walls.filter(w => (spot[0] - w.o[0]) * w.n[0] + (spot[1] - w.o[1]) * w.n[1] > 0);
    for (const deg of TURNS) for (const down of DOWN) for (const fovDeg of FOV) {
      const a = deg * Math.PI / 180, way: Point = i ? [Math.sin(a), sign * Math.cos(a)] : [sign * Math.cos(a), Math.sin(a)], d = turn.from(way), look: Look = { from: xyz([...spot, z + EYES]), to: xyz([spot[0] + d[0] * 1000, spot[1] + d[1] * 1000, z + EYES - Math.tan(down * Math.PI / 180) * 1000]), fovDeg };
      aim(camera, look, aspect); let floor = 0, next = 0, none = 0, close = 0, empty = 0;
      for (const [u, v] of rays) {
        const e = fromScene(new Vector3(u, v, 0.5).unproject(camera)), r = [e.x - spot[0], e.y - spot[1], e.z - z - EYES], ground = r[2] < 0 ? -EYES / r[2] : Infinity; let hit = Infinity;
        for (const w of seen) { const to = r[0] * w.n[0] + r[1] * w.n[1]; if (to >= 0) continue; const t = -((spot[0] - w.o[0]) * w.n[0] + (spot[1] - w.o[1]) * w.n[1]) / to; if (t >= hit) continue; const x = (spot[0] + r[0] * t - w.o[0]) * w.u[0] + (spot[1] + r[1] * t - w.o[1]) * w.u[1], h = EYES + r[2] * t; if (x > w.from && x < w.to && h > -20 && h < shell.ceiling && !w.holes.some(q => x > q.x0 && x < q.x1 && h < q.y1)) hit = t; }
        if (hit < ground) { if (hit * Math.hypot(...r) < NEAR) close++; continue; }
        const at = ground < Infinity ? roomAt(house, turn.to([spot[0] + r[0] * ground, spot[1] + r[1] * ground])) : null; if (at === main) floor++; else if (at) next++; else none++;
      }
      // Nothing but the room in the lower corners of the picture either.
      for (const u of [-1, 1]) { const e = fromScene(new Vector3(u, -1, 0.5).unproject(camera)), t = -EYES / (e.z - z - EYES); if (!(t > 0) || !roomAt(house, turn.to([spot[0] + (e.x - spot[0]) * t, spot[1] + (e.y - spot[1]) * t]))) empty++; }
      // A doorway counts by how squarely one looks at it, how large it is in the picture, and how much of it is there.
      const door = Math.max(0, ...doors.map(({ corners, mid, n: [p, q] }) => { const far = Math.hypot(mid[0] - spot[0], mid[1] - spot[1]), square = ((spot[0] - mid[0]) * p + (spot[1] - mid[1]) * q) / far; if (square < 0.2 || blocked(spot, mid)) return 0; const at = corners.map(c => c.clone().project(camera)); if (at.some(c => c.z > 1 || Math.abs(c.x) > 0.93 || Math.abs(c.y) > 0.97)) return 0; const xs = at.map(c => c.x), wide = Math.max(...xs) - Math.min(...xs); return Math.min(1, wide / 0.2) * (0.4 + 0.6 * Math.min(1, square / 0.95)); }));
      const share = (at: Vector3[]) => at.filter(p => { const c = p.clone().project(camera); return c.z < 1 && Math.abs(c.x) < 0.95 && Math.abs(c.y) < 0.95; }).length / (at.length || 1);
      const n = rays.length, score = 0.6 * Math.min(floor / n, 0.4) + 0.9 * share(spots) + 0.25 * share(things) + 0.75 * door + Math.min(next / n, 0.1) - 0.8 * close / n - 0.35 * empty - 1.6 * none / n - (fovDeg - 50) * 0.004 - Math.abs(deg) * 0.001 - (down - 8) * 0.003; if (score > most + 1e-9) { most = score; best = look; }
    }
  }
  return best;
}
