// The start that keeps the smallest cut as large as it can be: what a setter looks for with a story pole, tried at every sixteenth of an inch instead of in a few places.
//
// Rows that run on round the corners of a room are moved together, so one height is found for all walls of a shower. Side to side each surface is on its own.
import { rowsWith } from './courses.ts';
import type { Point, Poly } from './geometry.ts';
import type { FieldLayer, Job } from './job.ts';
import { layoutSurface, type LayerPieces } from './layout.ts';
import { baysOf, openJoints } from './movement.ts';
import { repeatOf, type Axis, type Repeat } from './place.ts';
import { findSurface } from './surface.ts';
import { floorsWith, inDoorways, runThrough, throughs } from './through.ts';
import { tidy } from './units.ts';

/** Edges of the area that count (mm). Shorter ones are the returns of an outline, and round openings, outlets. As in place.ts. */
const SHORT = 60, SIDE = 150;
/** mm between the starts that are tried, about 1/16 in. */
const FINE = 1.5875;
/** mm: a cut that is this close to a whole tile is one. */
const WHOLE = 0.5;
/** mm: less than this cannot be cut off a tile cleanly, about the width of a blade. Our own choice. */
const BLADE = 3;
const mod = (n: number, by: number) => ((n % by) + by) % by;

/** One straight edge that tile is cut to: where it is, across it, at both of its ends, and where the tiles that touch it begin. */
type Edge = { at: Point; /** The tile begins here: a left or bottom edge. */ first: boolean; starts: number[]; tile: number; step: number; /** From where to where the area goes that way. */ span: Point; /** Beside a door jamb: only a cut narrower than this counts (mm), so that no doorway decides the start of a room for less. */ cap?: number };

/** `shift`: how far the tile at a place was moved apart by movement joints; `joints`: where those lie that go along with the tile, which are no edges to it. */
function edgesOf(room: Poly[], { pieces }: LayerPieces, r: Repeat, axis: Axis, shift: (v: number) => number, joints: Point[], hidden: (a: Point, b: Point) => boolean, jamb: (a: Point, b: Point) => boolean, least: number): Edge[] {
  const tile = r.tile[axis], step = r.step[axis], back = (v: number) => v - shift(v);
  const all = joints.length ? room.flatMap(p => p.outer.map(q => q[axis])) : [], whole: Point = [back(Math.min(...all)), back(Math.max(...all))]; // from end to end of the floor, as if the joints were closed
  return room.flatMap(({ outer, holes }) => { const ends: Point = [Math.min(...outer.map(q => q[axis])), Math.max(...outer.map(q => q[axis]))], span: Point = joints.length ? whole : ends; return [outer, ...holes].flatMap(ring => ring.flatMap((a, i): Edge[] => {
    const b = ring[(i + 1) % ring.length], long = Math.hypot(b[0] - a[0], b[1] - a[1]), n: Point = [-(b[1] - a[1]) / long, (b[0] - a[0]) / long]; // into the area
    if (hidden(a, b)) return [];
    if (long < (ring === outer ? SHORT : SIDE) || Math.abs(n[axis]) < 0.98 || joints.some(j => j.some(v => Math.abs(v - a[axis]) < 0.1 && Math.abs(v - b[axis]) < 0.1))) return [];
    const other = axis ? 0 : 1, [lo, hi] = [Math.min(a[other], b[other]), Math.max(a[other], b[other])], deep = (p: Point) => (p[0] - a[0]) * n[0] + (p[1] - a[1]) * n[1], starts: number[] = [];
    for (const p of pieces) {
      // Beside this edge, over more than a joint's width of it.
      const own = p.shape.outer, near = own.filter(q => deep(q) < step + 1 && deep(q) > -1), sides = own.map(q => q[other]);
      if (!near.length || Math.min(hi, Math.max(...sides)) - Math.max(lo, Math.min(...sides)) < 10) continue;
      const low = Math.min(...p.whole.map(q => q[axis])), start = mod(low - shift(joints.length ? low + tile / 2 : 0), step);
      if (!starts.some(s => { const d = Math.abs(s - start); return Math.min(d, step - d) < 0.2; })) starts.push(start);
    }
    return starts.length ? [{ at: [back(a[axis]), back(b[axis])], first: n[axis] > 0, starts, tile, step, span, ...jamb(a, b) && { cap: Math.min(least, tile / 2) } }] : [];
  })); });
}
/** The smallest cut at an edge once the tile is moved by `by`, and no more than `most` (mm). */
function leastAt(e: Edge, by: number, most = e.tile / 2): number {
  let least = Infinity;
  for (const s of e.starts) {
    // One tile reaches from side to side, as in a niche: it could not be better.
    const low = e.span[0] + WHOLE - mod(e.span[0] + WHOLE - s - by, e.step);
    if (low + e.tile >= e.span[1] - WHOLE) { least = Math.min(least, most); continue; }
    // How much of the tile is left at the edge. Where the edge runs across a joint on its way, there is a tip of nothing.
    const [p, q] = e.at.map(at => e.first ? s + e.tile + by - at : at - s - by), lap = Math.floor((p - WHOLE) / e.step) !== Math.floor((q - WHOLE) / e.step);
    least = lap ? 0 : Math.min(least, ...[p, q].map(x => { const left = mod(x - WHOLE, e.step) + WHOLE; return left >= e.tile - WHOLE ? most : Math.min(left, most); }));
  }
  return least;
}
/** Whether the tile almost ends at an edge once it is moved by `by`: the edge falls inside a joint, which makes the gap wider than was asked for, or less than a blade's width has to come off the tile. */
const almost = (e: Edge, by: number): boolean => e.starts.some(s => e.at.some(at => { const left = mod((e.first ? s + e.tile + by - at : at - s - by) - WHOLE, e.step) + WHOLE; return left > e.tile - BLADE && Math.abs(left - e.tile) > WHOLE + 0.01; }));
/** Shares of a tile, smallest first, so that a sliver counts more than anything else: `half` with every cut of half a tile or more taken as good, `full` by their full size. */
type Score = { half: number[]; almost: number; full: number[] };
const scoreOf = (edges: Edge[], by: number): Score => {
  const shares = (most: number) => edges.map(e => leastAt(e, by, Math.min(most * e.tile, e.cap ?? Infinity)) / e.tile).sort((a, b) => a - b);
  return { half: shares(0.5), almost: edges.filter(e => almost(e, by)).length, full: shares(1) };
};
/** Larger smallest cuts first. Where they are about alike, no edge that is just missed, and then the last bit of size, which also makes the cuts at both ends of a wall alike. Both limits are our own choice. */
function better(a: Score, b: Score): boolean {
  for (let i = 0; i < a.half.length; i++) if (Math.abs(a.half[i] - b.half[i]) > 0.02) return a.half[i] > b.half[i];
  if (a.almost !== b.almost) return a.almost < b.almost;
  for (let i = 0; i < a.full.length; i++) if (Math.abs(a.full[i] - b.full[i]) > 0.004) return a.full[i] > b.full[i];
  return false;
}
/** How far to move, the shortest of the best ways. */
function bestMove(edges: Edge[]): number {
  if (!edges.length) return 0;
  const step = edges[0].step, tries = [0], near = (d: number) => { const by = mod(d, step); return by > step / 2 ? by - step : by; };
  // Tile or joint in the middle, and one tile from side to side; exact, so before the starts in between.
  for (const e of edges) for (const s of e.starts) { const middle = (e.span[0] + e.span[1]) / 2; tries.push(near(middle - e.tile / 2 - s), near(middle + (step - e.tile) / 2 - s)); }
  for (let d = FINE; d <= step / 2; d += FINE) tries.push(d, -d);
  // Whole tile at an edge is a single place, between the others.
  for (const e of edges) for (const s of e.starts) for (const at of e.at) tries.push(near(e.first ? at - s : at - s - e.tile));
  let best = 0, score = scoreOf(edges, 0);
  for (const d of tries) { const now = scoreOf(edges, d); if (better(now, score)) { best = d; score = now; } }
  return best;
}

type Laid = { layer: FieldLayer; r: Repeat; edges: Edge[] };
function look(job: Job, id: string, axis: Axis): Laid | null {
  const layer = job.layers.find((l): l is FieldLayer => l.id === id && l.type === 'field'), r = layer && repeatOf(job, layer);
  if (!layer || !r || !r.even[axis]) return null;
  try { const own = layoutSurface(job, layer.surface).layers.find(l => l.layer.id === id)!; const s = findSurface(job, layer.surface), bays = baysOf(job, layer)?.[axis], open = s.movementJoints.length ? openJoints(job, s) : null;
    return { layer, r, edges: edgesOf(own.room, own, r, axis, v => bays?.find(x => v <= x.to)?.by ?? 0, s.movementJoints.filter(j => open!.has(j.id) && (j.runs === 'up') === (axis === 0)).map(j => [j.at - j.width / 2, j.at + j.width / 2]), inDoorways(s), inDoorways(s, true), job.rules.minPiece) }; } catch { return null; }
}
const move = (job: Job, by: Map<string, Point>): Job => by.size ? { ...job, layers: job.layers.map(l => { const d = by.get(l.id); return d && l.type === 'field' ? { ...l, origin: [tidy(l.origin[0] + d[0]), tidy(l.origin[1] + d[1])] } : l; }) } : job;

/** mm more that the smallest cut has to gain before it is worth telling. Our own choice. */
const TELL = 12;
/** What the smallest cut of a layer could be, where it is under half a tile and a start with a clearly larger one exists. */
export function largerCut(job: Job, id: string): { was: number; now: number } | null {
  const layer = job.layers.find(l => l.id === id), tile = layer?.type === 'field' && job.materials.find(m => m.id === layer.material), best = tile && largestCuts(job, [id]);
  return best && best.was < Math.min(...tile.size) / 2 && best.now > best.was + TELL ? { was: best.was, now: best.now } : null;
}

export type Largest = { job: Job; /** The layers that moved. */ moved: string[]; /** The smallest cut at the edges of all layers it looked at, before and after (mm, and no more than half a tile). */ was: number; now: number };
/** Moves the tile of these layers, and up or down whatever runs on from them round the corners, so that the smallest cuts are as large as they can be. Null when none of them lies in straight rows. */
export function largestCuts(start: Job, ids: string[]): Largest | null {
  let job = start;
  const ways = throughs(start), seen = new Set<string>(), done = new Set<string>(), smallest = (j: Job) => Math.min(...[...seen].flatMap(id => ([0, 1] as const).flatMap(axis => look(j, id, axis)?.edges.map(e => ({ e, cut: leastAt(e, 0) })).filter(({ e, cut }) => !e.cap || cut < e.cap - 0.01).map(x => x.cut) ?? [])));
  for (const id of ids) {
    const layer = job.layers.find(l => l.id === id);
    if (!layer || !look(job, id, 0) && !look(job, id, 1)) continue;
    seen.add(id);
    // Floors that tile runs through, room after room, move as one: the start that is best for all of them.
    const rooms = done.has(id) || !ways.length ? [] : floorsWith(job, id, ways);
    if (rooms.length > 1) {
      job = runThrough(job, id, ways); const turn = (l: string) => findSurface(job, l).place.turnDeg, own = rooms.filter(g => turn(g.surface) === turn(layer.surface));
      for (const g of rooms) { done.add(g.id); if (look(job, g.id, 0) || look(job, g.id, 1)) seen.add(g.id); }
      const [x, y] = ([0, 1] as const).map(axis => bestMove(own.flatMap(g => look(job, g.id, axis)?.edges ?? [])));
      if (x || y) job = runThrough(move(job, new Map(own.map(g => [g.id, [x, y]]))), id, ways);
      continue;
    }
    if (done.has(id) && ways.length && floorsWith(job, id, ways).length > 1) continue;
    if (!done.has(id)) {
      const group = rowsWith(job, layer), level = move(job, new Map(group.filter(g => g.up).map(g => [g.layer.id, [0, g.up]]))), all = group.flatMap(g => look(level, g.layer.id, 1) ?? []);
      for (const g of group) { done.add(g.layer.id); if (look(job, g.layer.id, 1)) seen.add(g.layer.id); }
      // Heights are measured up each wall. Walls of one room lean so little that they can share one move.
      const by = bestMove(all.flatMap(a => a.edges));
      job = move(level, new Map(by ? all.map(a => [a.layer.id, [0, by]]) : []));
    }
    const across = look(job, id, 0), by = across ? bestMove(across.edges) : 0;
    if (by) job = move(job, new Map([[id, [by, 0]]]));
  }
  if (!seen.size) return null;
  const [was, now] = [smallest(start), smallest(job)];
  return { job, was, now, moved: job.layers.filter((l, i) => JSON.stringify(l) !== JSON.stringify(start.layers[i])).map(l => l.id) };
}
