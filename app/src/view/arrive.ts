// Lets what is new in a room arrive before the eyes of someone who watches: tile lands on its wall one after the other, in an order that shows the idea, and fittings grow into their place.
// What lay there before stays until the new tile is upon it, so a wall that is composed anew is never bare.
// The graphics card moves the tile. Each knows only when its turn is, so a wall of thousands costs no more than one that stands still.
import { Box3, BufferAttribute, Color, Matrix4, Mesh, type MeshPhysicalMaterial, Vector3 } from 'three/webgpu';
import { attribute, positionLocal, uniform, varying, vec3 } from 'three/tsl';
import type { Job } from '../core/job.ts';
import { bounds } from '../core/geometry.ts';
import { toRoom } from '../core/surface.ts';
import type { Built } from './scene.ts';
import { hash } from './slab.ts';
import { STARTS } from './solid.ts';

export type Arriving = { /** From the bottom up, or from dark to light. */ order: 'up' | 'tone'; ms: number; /** Whose tile arrives. What only shifts by a hair elsewhere just lies there. */ surfaces: string[] };
/** What lay and stood in a room before: only what is not in it arrives. */
export type Was = { tiles: Set<string>; things: Set<string> };
type Piece = Built['layouts'] extends Map<string, infer L> ? L extends { layers: { pieces: (infer P)[] }[] } ? P : never : never;

/** How much of the whole time one tile takes to land, and how far off the wall it starts (metres). */
const LANDS = 0.22, OFF = 0.11;
/** So far on its way, a new tile is a few millimetres off the old one, which goes then. */
const COVERS = 0.62;
/** A tile that is there. Its place counts and not its number: moved tile has landed anew. */
const mark = (surface: string, layer: string, p: Piece) => { const b = bounds([p.shape.outer]); return `${surface}/${layer}/${p.material.id}/${p.turn ?? 0}/${[b.x0, b.y0, b.x1, b.y1].map(Math.round).join()}`; };
const thingMark = (t: Job['things'][number]) => `${t.id}/${t.kind}/${t.part ?? ''}/${t.color}/${t.size.map(Math.round).join()}`;
export function whatLies(built: Built, job: Job): Was {
  return { tiles: new Set([...built.layouts].flatMap(([s, l]) => l.layers.flatMap(({ layer, pieces }) => pieces.map(p => mark(s, layer.id, p))))), things: new Set(job.things.map(thingMark)) };
}

export class Arrival {
  #now = uniform(0);
  #spent = 0;
  readonly #ms: number;
  readonly #things: { mesh: Mesh; to: Matrix4; mid: Vector3; from: number }[] = [];
  readonly #last: MeshPhysicalMaterial[] = [];
  /** How many tiles are on their way. */ tiles = 0;
  /** Tile of the last room that stands in this one until it is covered. */ readonly stays: Mesh[] = [];
  constructor({ scene, layouts }: Built, job: Job, was: Was | null, { order, ms, surfaces }: Arriving, spent = 0, last: { built: Built; job: Job } | null = null) {
    this.#ms = ms; this.#spent = spent;
    const colors = new Map<string, number>(), light = (p: Piece) => { let l = colors.get(p.material.id); if (l === undefined) { const { r, g, b } = new Color(p.material.color); colors.set(p.material.id, l = Math.sqrt(0.21 * r + 0.72 * g + 0.07 * b)); } return l; };
    const lie = job.surfaces.flatMap(s => (layouts.get(s.id)?.layers ?? []).map(({ layer, pieces }) => ({ s, layer, pieces: pieces.map(p => {
      const b = bounds([p.shape.outer]), at: [number, number] = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], [x, y, z] = toRoom(s, at);
      return { p, at, up: Math.abs(Math.cos(s.place.tiltDeg * Math.PI / 180)) > 0.7 ? (x + y) * 0.7 : z, new: surfaces.includes(s.id) && !was?.tiles.has(mark(s.id, layer.id, p)) };
    }) })));
    // One measure for all walls, so that a band rises level round the room.
    const coming = lie.flatMap(l => l.pieces.filter(p => p.new)); this.tiles = coming.length;
    const range = (of: number[]) => { let a = Infinity, b = -Infinity; for (const v of of) { a = Math.min(a, v); b = Math.max(b, v); } return (v: number) => b - a > 1e-6 ? (v - a) / (b - a) : 0; };
    const high = range(coming.map(c => c.up)), tone = range(coming.map(c => light(c.p)));
    const meshes = scene.children.filter((o): o is Mesh => o instanceof Mesh), due = new Map<string, { at: [number, number]; turn: number }[]>(), there = new Set<string>();
    if (coming.length) for (const { s, layer, pieces } of lie) {
      if (!pieces.some(p => p.new)) continue;
      const turn = pieces.map(c => { if (!c.new) return -1; const up = high(c.up), chance = hash(c.p.tile) % 97 / 97; return Math.min(1, Math.max(0, (order === 'tone' ? tone(light(c.p)) * 0.62 + up * 0.3 : up * 0.92) + chance * 0.08)); });
      const near = nearest(pieces.map(p => p.at)), all = due.get(s.id) ?? []; due.set(s.id, all); pieces.forEach((c, i) => { all.push({ at: c.at, turn: turn[i] }); if (!c.new) there.add(mark(s.id, layer.id, c.p)); });
      for (const mesh of meshes) if (mesh.name.startsWith(`${s.id}/${layer.id}/tile`)) this.#wear(mesh, near, turn, true);
        // How a joint rises to its tile is no thicker than a hair, and in the air it would look like scratches.
        else if (mesh.name === `${s.id}/${layer.id}/hollow`) { const m = mesh.material as MeshPhysicalMaterial; m.visible = false; this.#last.push(m); }
    }
    if (last) for (const [id, all] of due) {
      const s = job.surfaces.find(s => s.id === id)!, old = last.job.surfaces.find(s => s.id === id); if (!old || JSON.stringify([old.place, old.outline]) !== JSON.stringify([s.place, s.outline])) continue;
      const next = nearest(all.map(a => a.at));
      for (const { layer, pieces } of last.built.layouts.get(id)?.layers ?? []) {
        // What lies in the new room too is shown there.
        const mids = pieces.map(p => { const b = bounds([p.shape.outer]); return [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2] as [number, number]; }), turn = pieces.map((p, i) => there.has(mark(id, layer.id, p)) ? -1 : Math.max(0, all[next(...mids[i])].turn));
        if (turn.every(t => t < 0)) continue;
        const near = nearest(mids);
        for (const mesh of [...last.built.scene.children]) if (mesh instanceof Mesh && mesh.name.startsWith(`${id}/${layer.id}/tile`)) { this.#wear(mesh, near, turn, false); this.stays.push(mesh); }
      }
    }
    if (was) job.things.filter(t => !was.things.has(thingMark(t))).forEach((t, i) => {
      const own = meshes.filter(m => m.name.startsWith(`thing:${t.id}/`)), box = new Box3(); for (const m of own) box.expandByObject(m);
      for (const mesh of own) this.#things.push({ mesh, to: mesh.matrix.clone(), mid: box.getCenter(new Vector3()), from: Math.min(0.55, i * 0.12) });
    });
    this.#set();
  }
  get any() { return this.tiles > 0 || this.#things.length > 0; }
  get spent() { return this.#spent; }
  get done() { return this.#spent >= this.#ms; }
  tick(ms: number) { this.#spent += ms; this.#set(); }
  #set() {
    const now = Math.min(1, this.#spent / this.#ms); this.#now.value = now;
    if (now >= 1) for (const m of this.#last) m.visible = true;
    for (const { mesh, to, mid, from } of this.#things) {
      const k = Math.max(0, Math.min(1, (now - from) / 0.45)), size = Math.max(0.001, 1 - (1 - k) ** 3);
      mesh.matrix.makeTranslation(mid.x, mid.y + (1 - size) * 0.12, mid.z).scale(new Vector3(size, size, size)).multiply(new Matrix4().makeTranslation(-mid.x, -mid.y, -mid.z)).multiply(to); mesh.matrixWorldNeedsUpdate = true;
    }
  }
  /** Tells every corner of a mesh when its tile lands, or when it is covered. */
  #wear(mesh: Mesh, near: (x: number, y: number) => number, turn: number[], comes: boolean) {
    const g = mesh.geometry, at = g.getAttribute('position'), n = at.count, times = new Float32Array(n), starts = STARTS.get(g) ?? [];
    starts.forEach((from, i) => {
      const to = starts[i + 1] ?? n; if (to <= from) return;
      let x = 0, y = 0; for (let v = from; v < to; v++) { x += at.getX(v); y += at.getY(v); }
      times.fill(turn[near(x / (to - from) * 1000, y / (to - from) * 1000)] ?? -1, from, to);
    });
    g.setAttribute('lands', new BufferAttribute(times, 1));
    const when = attribute<'float'>('lands', 'float'), way = this.#now.sub(when.mul(1 - LANDS)).div(LANDS).clamp(0, 1), left = way.oneMinus(), here = when.lessThan(0);
    const look = mesh.material as MeshPhysicalMaterial & { positionNode?: unknown; maskNode?: unknown };
    if (comes) look.positionNode = positionLocal.add(vec3(0, 0, here.select(0, left.mul(left).mul(left).mul(OFF))));
    else look.positionNode = positionLocal;
    look.maskNode = comes ? varying(here.select(1, way)).greaterThan(0.001) : varying(here.select(1, way)).lessThan(COVERS);
    look.needsUpdate = true;
  }
}

/** Which of many points lies nearest: a net of squares, so that not all are asked for each. */
function nearest(points: [number, number][]): (x: number, y: number) => number {
  const b = bounds([points]), size = Math.max(5, Math.sqrt((b.x1 - b.x0 + 1) * (b.y1 - b.y0 + 1) / points.length)), net = new Map<string, number[]>();
  points.forEach(([x, y], i) => { const k = `${Math.floor(x / size)},${Math.floor(y / size)}`; const l = net.get(k); if (l) l.push(i); else net.set(k, [i]); });
  return (x, y) => {
    const cx = Math.floor(x / size), cy = Math.floor(y / size); let best = -1, far = Infinity;
    for (let r = 0; r < 40; r++) {
      // One ring further out than the first hit: what is nearer can lie past a corner.
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; for (const k of net.get(`${cx + i},${cy + j}`) ?? []) { const d = (points[k][0] - x) ** 2 + (points[k][1] - y) ** 2; if (d < far) { far = d; best = k; } } }
      if (best >= 0 && far <= (r * size) ** 2) break;
    }
    return best;
  };
}
