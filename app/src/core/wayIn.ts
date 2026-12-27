// Which way x and y of a floor run for someone who comes in. A floor is drawn from its own corner, and the floor of a shower from the low edge at its drain: x may run from the right to the left as
// one stands at the entrance, and a picture composed by numbers alone comes out mirrored there.
import { bounds, type Point } from './geometry.ts';
import { doorsOf } from './doorways.ts';
import type { Job, Surface } from './job.ts';
import { toRoom } from './surface.ts';

/** `drawn`: nothing in the drawing says where one comes in, so the front of the space, as add_space names its sides, counts as the entrance. */
export type WayIn = { /** Straight in, on the surface itself, length 1. */ into: Point; by: 'door' | 'curb' | 'wall' | 'drawn'; /** Name of the doorway, or of the wall one looks at. */ name: string };

const unit = ([x, y]: Point): Point => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
/** A direction of the room as seen on the surface. */
const onto = (s: Surface, [x, y]: Point): Point => { const a = s.place.turnDeg * Math.PI / 180, c = Math.cos(a), n = Math.sin(a); return unit([x * c + y * n, -x * n + y * c]); };
/** The way a surface looks, in the plan of the room; for what lies flat, the way its y runs. */
const faces = (s: Surface): Point => { const o = toRoom(s, [0, 0]), p = toRoom(s, [0, 0], 1); return unit([p[0] - o[0], p[1] - o[1]]); };
/** mm: how far past a shower floor its curb and walls are looked for. */
const CURB = 300;
const isWall = (s: Surface) => s.type === 'wall' && Math.abs(s.place.tiltDeg - 90) < 20;

/** How one comes onto a floor: through its doorway; into a shower over its curb, or toward its back wall; else from the front. */
export function wayIn(job: Job, s: Surface): WayIn {
  const door = s.wet ? undefined : doorsOf(s)[0]; if (door) return { into: door.side.inward, by: 'door', name: door.door.name };
  if (s.wet) {
    const mid = (x: Surface): Point => { const b = bounds([x.outline]), p = toRoom(x, [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]); return [p[0], p[1]]; }, at = mid(s), b = bounds([s.outline]), reach = Math.hypot(b.x1 - b.x0, b.y1 - b.y0) + CURB;
    const near = job.surfaces.map(x => ({ x, far: Math.hypot(mid(x)[0] - at[0], mid(x)[1] - at[1]) })).filter(n => n.x !== s && n.far < reach).sort((p, q) => p.far - q.far).map(n => n.x);
    // The outer face of a curb looks at the one who comes in. Where it turns a corner, the run named plainly is the one across the entrance.
    const curbs = near.filter(x => /curb/.test(x.id) && /outside/.test(x.id)), curb = curbs.find(x => /curb-outside/.test(x.id)) ?? curbs[0];
    if (curb) { const [x, y] = faces(curb); return { into: onto(s, [-x, -y]), by: 'curb', name: curb.name }; }
    const back = near.find(x => isWall(x) && /back/.test(x.id)); if (back) { const [x, y] = faces(back); return { into: onto(s, [-x, -y]), by: 'wall', name: back.name }; }
  }
  return { into: [0, 1], by: 'drawn', name: '' };
}

/** From where to where a direction on the surface runs, as one stands at the entrance and looks in. */
function runs(way: Point, into: Point): string {
  const deep = way[0] * into[0] + way[1] * into[1], right = way[0] * into[1] - way[1] * into[0], side = right > 0 ? ['left', 'right'] : ['right', 'left'];
  return Math.abs(right) > 0.92 ? `from the ${side[0]} to the ${side[1]}` : Math.abs(deep) > 0.92 ? deep > 0 ? 'from the entrance inward' : 'from the far end toward the entrance' : deep > 0 ? `from the ${side[0]} at the entrance to the ${side[1]} at the far end` : `from the ${side[0]} at the far end to the ${side[1]} at the entrance`;
}
/** Which way x and y run on a floor, in words, and what to count by for a picture that is to be right for the one who comes in: null where the floor lies askew to the entrance. */
export function waysSaid(job: Job, s: Surface): { x: string; y: string; from: string; right: string | null; deep: string | null } {
  const w = wayIn(job, s), [a, b] = w.into, along = (u: Point): string | null => u[0] > 0.92 ? 'x' : u[0] < -0.92 ? 'w - x' : u[1] > 0.92 ? 'y' : u[1] < -0.92 ? 'h - y' : null;
  return { x: runs([1, 0], w.into), y: runs([0, 1], w.into), right: along([b, -a]), deep: along(w.into), from: w.by === 'door' ? `as you come in through ${w.name}` : w.by === 'curb' ? 'as you step in over the curb' : w.by === 'wall' ? `as you come in, looking at ${w.name}` : 'as you stand at its front (no doorway is drawn in this floor)' };
}
/** One line for each floor of a composition. */
export const floorWays = (job: Job, ids: string[]): string[] => ids.flatMap(id => {
  const s = job.surfaces.find(s => s.id === id); if (!s || s.type !== 'floor' || Math.abs(s.place.tiltDeg) > 45) return [];
  const { x, y, from, right, deep } = waysSaid(job, s), plain = right === 'x' && deep === 'y';
  return [`${s.name}: x runs ${x}, y ${y}, ${from}.${plain || ids.length > 1 || !right || !deep ? '' : ` So for a picture that is right for the one who comes in, count ${right} from the left to the right and ${deep} from the entrance inward.`}`];
});
