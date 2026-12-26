// What the builders of showers and other spaces share: turning measurements into ordinary surfaces of the job.
//
// A space is worked out in its own directions: x runs right, y runs away from someone standing in front of it, z is up.
import { newId, type Opening, type Surface } from './job.ts';
import { rect, type Point, type Ring } from './geometry.ts';
import { newOpening, newSurface } from './starter.ts';
import { tidy } from './units.ts';

/** Where the space's own zero is in the room, and how far it is turned. */
export type Place = { x: number; y: number; z: number; turnDeg: number };
export type Spot = [number, number, number];
/** A recess in a wall. `across` is from the left end of the wall, seen from in front; `up` is a height in the space. */
export type Recess = { across: number; up: number; width: number; height: number; depth: number; /** A niche that is bought ready-made, in this size (niches.ts). */ ready?: Opening['ready'] };

const turnTidy = (deg: number) => tidy(((deg + 180) % 360 + 360) % 360 - 180) || 0;

/** `taken` holds the ids of surfaces already in the job. */
export function builder(title: string, place: Place, taken: string[], wetByDefault: boolean) {
  const surfaces: Surface[] = [], ids = [...taken], turn = place.turnDeg * Math.PI / 180, cos = Math.cos(turn), sin = Math.sin(turn);
  const put = (name: string, type: Surface['type'], [x, y, z]: Spot, turnDeg: number, tiltDeg: number, outline: Ring, wet = wetByDefault): Surface => {
    const full = `${title} ${name}`, id = newId(full, ids);
    ids.push(id);
    const surface: Surface = {
      ...newSurface(id, full, type, 1, 1), wet, outline: outline.map(([u, v]) => [tidy(u), tidy(v)]),
      place: { x: tidy(place.x + x * cos - y * sin), y: tidy(place.y + x * sin + y * cos), z: tidy(place.z + z), turnDeg: turnTidy(place.turnDeg + turnDeg), tiltDeg },
    };
    surfaces.push(surface);
    return surface;
  };
  /** A plumb face standing at `from`. `bottom` and `top` give its height at points along it, left to right. */
  const upright = (name: string, type: Surface['type'], from: Point, turnDeg: number, bottom: Point[], top: Point[], wet = wetByDefault) => {
    const low = Math.min(...bottom.map(p => p[1]));
    return put(name, type, [...from, low], turnDeg, 90, [...bottom, ...[...top].reverse()].map(([u, z]) => [u, z - low]), wet);
  };
  /** A sloped face over part of the floor plan. It rises from `low` in the direction it is turned to: 0 is towards the back. */
  const sloped = (name: string, type: Surface['type'], plan: Point[], low: Spot, turnDeg: number, fall: number) => {
    const t = turnDeg * Math.PI / 180, c = Math.cos(t), n = Math.sin(t), stretch = Math.hypot(1, fall);
    return put(name, type, low, turnDeg, Math.atan(fall) * 180 / Math.PI, plan.map(([x, y]) => [(x - low[0]) * c + (y - low[1]) * n, ((y - low[1]) * c - (x - low[0]) * n) * stretch]));
  };
  /** The faces inside a recess of a wall that starts at `start` and is turned by `t`. The sill falls towards the room by `k`. */
  const inside = (name: string, start: Point, t: number, { across: u, up, width: w, height: h, depth: d }: Recess, k: number, faces: { back: boolean; sill: boolean }) => {
    const a = t * Math.PI / 180, rise = faces.sill ? k * d : 0;
    const spot = (across: number, into: number): Point => [start[0] + across * Math.cos(a) - into * Math.sin(a), start[1] + across * Math.sin(a) + into * Math.cos(a)];
    if (faces.back) upright(`${name}, back`, 'other', spot(u, d), t, [[0, up + rise], [w, up + rise]], [[0, up + h], [w, up + h]]);
    if (faces.sill) sloped(`${name}, sill`, 'other', [spot(u, 0), spot(u + w, 0), spot(u + w, d), spot(u, d)], [...spot(u, 0), up], t, k);
    put(`${name}, top`, 'other', [...spot(u, d), up + h], t, 180, rect(0, 0, w, d));
    upright(`${name}, left`, 'other', spot(u, 0), t + 90, [[0, up], [d, up + rise]], [[0, up + h], [d, up + h]]);
    upright(`${name}, right`, 'other', spot(u + w, d), t - 90, [[0, up + rise], [d, up]], [[0, up + h], [d, up + h]]);
  };
  /** Opens a niche in a wall and adds its inside. */
  const niche = (wall: Surface, start: Point, t: number, n: Recess, name: string, title: string, k: number) => {
    wall.openings = [...wall.openings, { ...newOpening(newId('niche', wall.openings.map(o => o.id)), title, 'niche', tidy(n.across), tidy(n.up - (wall.place.z - place.z)), n.width, n.height), ...n.ready ? { ready: n.ready } : {} }];
    inside(name, start, t, n, k, { back: true, sill: true });
  };
  return { surfaces, put, upright, sloped, inside, niche };
}
