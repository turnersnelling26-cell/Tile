// A field of tile that ends along the outlines of its own tiles: a free edge against painted wall, or one shape that thins out into another tile, which is cut round it. Which tiles stay follows from a formula, as
// in compose.ts. Only whole tiles are left out, by name (`kept` of the layer), so layout, buying list, drawings and pictures all agree. The second tile is an ordinary layer behind, and layout.ts cuts it.
import { tooNarrow } from './checks.ts';
import { above, besides, ComposeError, lean, middle, NAMES, near, placeOf, SHAPED, smoothLine, within, type Shape } from './compose.ts';
import { FormulaError, readFormula, type Scope } from './formula.ts';
import { area, bounds, intersect, offset, poly, rect, ringArea, subtract, type Box, type Point, type Poly, type Ring } from './geometry.ts';
import type { FieldLayer, Job, Material } from './job.ts';
import { cover, type Cover } from './lay.ts';
import { cutToArea, layerAreas, layoutSurface, type Piece } from './layout.ts';
import { chance } from './patterns.ts';
import { toRoom } from './surface.ts';
import { formatLength } from './units.ts';

export type Drift = {
  /** Walls that stand side by side, from left to right as one sees them. */ surfaces: string[];
  /** A tile stays where this is more than 0; between 0 and 1 it is its chance. */ where: string; shapes?: Record<string, Shape>; seed?: number; /** mm in one of the units the formulas count in. */ unit: number;
  /** The tile that fills what the first leaves open. Left out: what lies behind stays, and where nothing does the wall is bare. */ into?: Omit<Cover, 'grout'> & { tile: string; grout?: string };
};
export type Drifted = { job: Job; layers: { surface: string; id: string; kept: number; left: number; /** Whole tiles taken away or put back so that the tile behind is not cut into slivers. */ moved: number; behind: string | null; /** Pieces of the tile behind that are cut round it, and those among them still narrow. */ round: number; narrow: number }[]; said: string[] };

/** Up to this difference (mm, 1/8 in) a thinner tile is leveled with mortar by itself; more is reported, and the setter decides. Our own choice. */
const MOST_BED = 3.2;
const isField = (l: { type: string }): l is FieldLayer => l.type === 'field';
/** The layer that is meant on a wall: the one that ends along its tiles already, or else the tile that covers it. */
export const driftOn = (job: Job, surface: string): FieldLayer | undefined => { const own = job.layers.filter((l): l is FieldLayer => isField(l) && l.surface === surface); return own.findLast(l => l.kept) ?? own.findLast(l => !l.region) ?? own.at(-1); };
/** What was asked for before on these walls. */
export const driftFor = (job: Job, surfaces?: string[]) => job.layers.find((l): l is FieldLayer => isField(l) && !!l.kept && (!surfaces || surfaces.includes(l.surface)))?.kept ?? null;
/** The three diamonds of a cube stay or go together. */
const groupOf = (l: FieldLayer, key: string) => l.pattern.type === 'cubes' ? key.split(':').slice(0, 2).join(':') : key;
const plain = ({ kept, ...l }: FieldLayer): FieldLayer => ({ ...l, region: kept ? kept.region : l.region });

export function drift(job: Job, d: Drift): Drifted {
  if (!d.surfaces.length) throw new ComposeError('Name the walls, from left to right.');
  const walls = d.surfaces.map(id => { const s = job.surfaces.find(s => s.id === id); if (!s) throw new ComposeError(`There is no surface “${id}”. There is: ${job.surfaces.map(s => s.id).join(', ')}.`); return s; });
  const shapes = Object.fromEntries(Object.entries(d.shapes ?? {}).map(([k, s]) => { const closed = 'area' in s, p = closed ? s.area : s.line; if (p.length < (closed ? 3 : 2)) throw new ComposeError(`The shape “${k}” needs at least ${closed ? 3 : 2} points.`); const line = smoothLine(p, closed); return [k, closed ? [...line, line[0]] : line]; }));
  const where = (() => { try { return readFormula(d.where, NAMES, Object.keys(shapes), SHAPED); } catch (e) { if (e instanceof FormulaError) throw new ComposeError(e.message); throw e; } })();
  // Places are counted as in compose: on round the corners, and up from the lowest foot.
  const boxes = walls.map(s => bounds([s.outline])), flat = walls.every(s => Math.abs(Math.sin(s.place.tiltDeg * Math.PI / 180)) < 0.5), foot = Math.min(...walls.map((s, i) => toRoom(s, [0, boxes[i].y0])[2]));
  const starts = boxes.map((_, i) => boxes.slice(0, i).reduce((n, b) => n + b.x1 - b.x0, 0)), ups = walls.map((s, i) => flat ? -boxes[i].y0 : toRoom(s, [0, 0])[2] - foot), w = starts.at(-1)! + boxes.at(-1)!.x1 - boxes.at(-1)!.x0, h = Math.max(...boxes.map((b, i) => b.y1 + ups[i]));
  const out: Drifted = { job, layers: [], said: [] };
  walls.forEach((s, i) => {
    const l = driftOn(out.job, s.id); if (!l) throw new ComposeError(`No field tile is laid on ${s.name} (${s.id}) yet. Lay the tile that is to end freely first, with lay_tile.`);
    const whole = plain(l), alone: Job = { ...out.job, layers: out.job.layers.map(x => x.id === l.id ? whole : x) }, pieces = layoutSurface(alone, s.id).layers.find(x => x.layer.id === l.id)!.pieces;
    if (!pieces.length) { out.said.push(`${s.name}: its tile covers nothing, so it was left out.`); return; }
    const groups = new Map<string, Group>(); for (const p of pieces) { const k = groupOf(l, p.tile), g = groups.get(k); if (g) g.pieces.push(p); else groups.set(k, { key: k, pieces: [p], stays: false }); }
    const sides = besides(l, job.materials.find(m => m.id === l.material)!), chances = new Map<Group, number>(); for (const g of groups.values()) {
      const m = middle(g.pieces.flatMap(p => p.whole)), x = (m[0] - boxes[i].x0 + starts[i]) / d.unit, y = (m[1] + ups[i]) / d.unit, [row, col] = placeOf(l, g.key), key = `${s.id}/${g.key}`;
      const own = { w: w / d.unit, h: h / d.unit, wall: i, lean: lean(g.pieces[0]), r: chance(key, 991) }, scopeAt = (x: number, y: number, col: number, row: number): Scope => ({ names: { ...own, x, y, col, row }, shaped: { above: k => above(shapes[k], [x, y]), to: k => near(shapes[k], [x, y]).far, along: k => near(shapes[k], [x, y]).along, inside: k => +within(shapes[k], [x, y]) },
        beside: n => sides.map(t => scopeAt(x + n * t.by[0] / d.unit, y + n * t.by[1] / d.unit, col + n * t.col, row + n * t.row)) }), v = where(scopeAt(x, y, col, row));
      if (!Number.isFinite(v)) throw new ComposeError(`“where” gave no number at ${x.toFixed(1)} across, ${y.toFixed(1)} up.`);
      chances.set(g, v);
    }
    // Where chance decides, another throw of the dice may leave no sliver beside the second tile.
    const draw = (seed: number) => { for (const [g, v] of chances) g.stays = v > 0 && (v >= 1 || chance(`${s.id}/${g.key}`, seed + 5000) < v); }, same = l.kept?.where === d.where && !d.into, luck = [...chances.values()].some(v => v > 0 && v < 1);
    const seeds = d.seed !== undefined ? [d.seed] : same ? [l.kept!.seed] : luck ? THROWS : [1]; let seed = seeds[0]; draw(seed);
    const all = [...groups.values()]; if (!all.some(g => g.stays)) throw new ComposeError(`“where” leaves no tile at all on ${s.name} (${s.id}). Places are counted in ${d.unit === 1 ? 'mm' : 'inches'} from the lower left; the wall is ${(w / d.unit).toFixed(1)} wide and ${(h / d.unit).toFixed(1)} high.`);
    let next: Job = { ...alone, layers: alone.layers.map(x => x.id === l.id ? keep(whole, d, seed, all, s.outline) : x) };
    if (all.every(g => g.stays)) { out.job = d.into ? next : { ...next, layers: next.layers.map(x => x.id === l.id ? whole : x) }; out.layers.push({ surface: s.id, id: l.id, kept: pieces.length, left: 0, moved: 0, behind: null, round: 0, narrow: 0 }); out.said.push(`${s.name}: every tile stays, so nothing ends freely there.`); return; }
    if (d.into) {
      const { tile: id, grout = l.grout, ...how } = d.into, m = next.materials.find(m => m.id === id); if (!m) throw new ComposeError(`There is no tile “${id}” in this job.`);
      try { next = cover(next, s, m, { mortar: l.mortar ?? undefined, joint: l.joint, ...how, grout, under: true }).job; next = { ...next, layers: next.layers.map(x => x.surface === s.id && x.id !== l.id && x.name === 'Field tile' && x.type === 'field' && x.material === id ? { ...x, name: 'Second tile' } : x) }; } catch (e) { throw new ComposeError((e as Error).message); }
    }
    let behind = next.layers.slice(0, next.layers.findIndex(x => x.id === l.id)).findLast((x): x is FieldLayer => isField(x) && x.surface === s.id && !x.region) ?? null, moved = 0, round = 0, narrow = 0;
    if (behind) {
      let best = calmer(next, behind, whole, all, !!d.into), stays = all.map(g => g.stays);
      for (const other of seeds.slice(1)) { if (!best.cost) break; draw(other); if (!all.some(g => g.stays)) continue; const tried = calmer(next, behind, whole, all, !!d.into); if (tried.cost < best.cost) { best = tried; seed = other; stays = all.map(g => g.stays); } }
      all.forEach((g, i) => { g.stays = stays[i]; }); moved = best.moved; round = best.round; narrow = best.narrow; const was = behind; behind = { ...behind, origin: best.origin };
      next = { ...next, layers: next.layers.map(x => x.id === was.id ? behind! : x.id === l.id ? keep(whole, d, seed, all, s.outline) : x) };
    }
    if (d.into && behind) { // the thinner tile is bedded that much thicker, as a setter does, so that both faces are level
      const thick = (x: FieldLayer) => next.materials.find(m => m.id === x.material)!.thickness, front = next.layers.find((x): x is FieldLayer => x.id === l.id && isField(x))!, step = thick(behind) + behind.bed - thick(front) - front.bed, low = step > 0 ? front : behind, by = Math.abs(step);
      if (by > 0.01 && by <= MOST_BED) { const bed = Math.round((low.bed + by) * 1e4) / 1e4; next = { ...next, layers: next.layers.map(x => x.id === low.id ? { ...low, bed } : x) }; out.said.push(`${s.name}: ${next.materials.find(m => m.id === low.material)!.name} is ${formatLength(by, job.units)} lower, so it is bedded ${formatLength(bed, job.units)} thick for level faces.`); }
    }
    out.job = next; out.layers.push({ surface: s.id, id: l.id, kept: all.reduce((n, g) => n + (g.stays ? g.pieces.length : 0), 0), left: all.reduce((n, g) => n + (g.stays ? 0 : g.pieces.length), 0), moved, behind: behind?.id ?? null, round, narrow });
  });
  return out;
}

type Group = { key: string; pieces: Piece[]; stays: boolean };
/** The layer with only the tiles that stay. Its area ends just past the highest and widest of them, so that whatever asks how far it goes knows. */
function keep(l: FieldLayer, d: Drift, seed: number, all: Group[], outline: Ring): FieldLayer {
  const b = bounds(all.flatMap(g => g.stays ? g.pieces.map(p => p.shape.outer) : [])), o = bounds([l.region ?? outline]), room = l.edgeJoint + 1, far = Math.max(l.joint, l.edgeJoint) + 5;
  const x0 = b.x0 - o.x0 < far ? o.x0 : b.x0 - room, y0 = b.y0 - o.y0 < far ? o.y0 : b.y0 - room, x1 = o.x1 - b.x1 < far ? o.x1 : b.x1 + room, y1 = o.y1 - b.y1 < far ? o.y1 : b.y1 + room;
  const within = [x0 === o.x0, y0 === o.y0, x1 === o.x1, y1 === o.y1].every(Boolean) ? l.region : l.region ? intersect([poly(l.region)], [poly(rect(x0, y0, x1 - x0, y1 - y0))])[0].outer : rect(x0, y0, x1 - x0, y1 - y0);
  return { ...l, trim: null, region: within ?? rect(o.x0, o.y0, o.x1 - o.x0, o.y1 - o.y0), kept: JSON.parse(JSON.stringify({ surfaces: d.surfaces, where: d.where, unit: d.unit, seed, omit: all.flatMap(g => g.stays ? [] : g.pieces.map(p => p.tile)).filter((k, i, a) => a.indexOf(k) === i), region: l.region, ...d.shapes && Object.keys(d.shapes).length ? { shapes: d.shapes } : {} })) };
}

// ---- The tile behind, without slivers ----
/** What a tile that is taken away or put back costs beside a sliver: so that the edge asked for stays, unless a sliver goes. And how many times all slivers are gone through. */
const MOVE = 0.4, ROUNDS = 6;
/** Starts tried for the tile behind: so many parts of a tile across and up; and how many of the best are gone into with single tiles moved. */
const TRIES = [6, 6], DEEPER = 6, THROWS = [1, 2, 3, 4, 5, 6];
const meet = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
/** Finds a start for the tile behind, and single tiles in front to take away or put back (`stays` is changed), that leave the fewest pieces nobody can cut or would want to see. Each tile behind is cut on its own by the
 *  few outlines near it, grown by the joint one by one. */
function calmer(job: Job, behind: FieldLayer, front: FieldLayer, all: Group[], free: boolean): { /** What is wrong with it, slivers first; 0 is nothing. */ cost: number; origin: Point; moved: number; round: number; narrow: number } {
  const m = job.materials.find(x => x.id === behind.material)!, room = layerAreas({ ...job, layers: job.layers.filter(x => x.id !== front.id) }, behind.surface).get(behind)!.room, asked = all.map(g => g.stays);
  const grown = all.map(g => g.pieces.flatMap(p => offset([p.shape], behind.joint))), box = grown.map(g => bounds(g.map(p => p.outer))), size = Math.max(50, ...box.slice(0, 50).map(b => Math.max(b.x1 - b.x0, b.y1 - b.y0)));
  const index = new Map<string, number[]>(), cells = (b: Box) => { const out: string[] = []; for (let x = Math.floor(b.x0 / size); x <= Math.floor(b.x1 / size); x++) for (let y = Math.floor(b.y0 / size); y <= Math.floor(b.y1 / size); y++) out.push(`${x},${y}`); return out; };
  box.forEach((b, i) => { for (const k of cells(b)) { const own = index.get(k); if (own) own.push(i); else index.set(k, [i]); } });
  const by = (b: Box) => [...new Set(cells(b).flatMap(k => index.get(k) ?? []))].filter(i => meet(b, box[i]));
  type Tile = { piece: Piece; near: number[]; /** What was found already, by which of the outlines near it stay: single tiles are tried again and again. */ known: Map<string, number> }; const tilesAt = (origin: Point): Tile[] => cutToArea({ ...behind, origin }, m, room, false, job).pieces.map(piece => ({ piece, near: by(bounds([piece.shape.outer])), known: new Map() })).filter(t => t.near.length);
  const cut = (t: Tile): Poly[] => { const on = t.near.filter(i => all[i].stays).flatMap(i => grown[i]); return on.length ? subtract([t.piece.shape], on).filter(p => area([p]) > 1) : []; };
  const badOf = (t: Tile): number => { const key = t.near.map(i => +all[i].stays).join(''), had = t.known.get(key); if (had !== undefined) return had; const n = cut(t).reduce((n, shape) => n + badness(job, behind, m, t.piece, shape), 0); t.known.set(key, n); return n; };
  const start = behind.origin, step = [m.size[0] + behind.joint, m.size[1] + behind.joint], sum = (tiles: Tile[]) => tiles.reduce((n, t) => n + badOf(t), 0), firsts = [{ origin: start, tiles: tilesAt(start), ends: 0 }];
  // Another start may leave narrow strips at the ends of the wall, which count as well, beyond those there are anyway.
  const ends = (origin: Point) => cutToArea({ ...behind, origin }, m, room, false, job).pieces.filter(p => p.cut && tooNarrow(job, behind, p)).length;
  if (free && all.length < 3000) for (let i = 0; i < TRIES[0]; i++) for (let j = 0; j < TRIES[1]; j++) if (i || j) { const origin: Point = [start[0] + step[0] * i / TRIES[0], start[1] + step[1] * j / TRIES[1]]; firsts.push({ origin, tiles: tilesAt(origin), ends: ends(origin) }); }
  firsts[0].ends = ends(start);
  let best = { cost: Infinity, origin: start, moved: 0, round: 0, narrow: 0, stays: asked };
  for (const { origin, tiles, ends } of firsts.map(f => ({ ...f, n: sum(f.tiles) + f.ends })).sort((a, b) => a.n - b.n).slice(0, DEEPER)) {
    all.forEach((g, i) => { g.stays = asked[i]; });
    const beside = new Map<number, Tile[]>(); for (const t of tiles) for (const i of t.near) { const own = beside.get(i); if (own) own.push(t); else beside.set(i, [t]); }
    for (let r = 0, changed = true; r < ROUNDS && changed; r++) {
      changed = false;
      for (const t of tiles) {
        if (!badOf(t)) continue; let least = -0.01, pick = -1;
        for (const i of t.near) { const own = beside.get(i)!, was = sum(own); all[i].stays = !all[i].stays; const by = sum(own) - was + (all[i].stays === asked[i] ? -MOVE : MOVE); all[i].stays = !all[i].stays; if (by < least) { least = by; pick = i; } }
        if (pick >= 0) { all[pick].stays = !all[pick].stays; changed = true; }
      }
    }
    let round = 0, narrow = 0; for (const t of tiles) for (const shape of cut(t)) if (area([t.piece.shape]) - area([shape]) > 1) { round++; if (badness(job, behind, m, t.piece, shape)) narrow++; }
    const moved = all.reduce((n, g, i) => n + (g.stays !== asked[i] ? 1 : 0), 0), cost = 5 * narrow + ends + MOVE * moved; if (all.some(g => g.stays) && cost < best.cost) best = { cost, origin, moved, round, narrow, stays: all.map(g => g.stays) };
  }
  all.forEach((g, i) => { g.stays = best.stays[i]; }); return best;
}
/** A part under this share of its tile is a crumb, however wide. Our own choice. */
const CRUMB = 1 / 12;
/** 0 for a piece that can be cut and set. A hole in the middle of a tile counts double: it cannot be sawn from an edge. */
function badness(job: Job, l: FieldLayer, material: Material, from: Piece, shape: Poly): number {
  const a = area([shape]), p: Piece = { ...from, material, shape, area: a, cut: true }; if (Math.abs(a - from.area) < 1 && !from.cut) return 0;
  return (shape.holes.length ? 2 : 0) + (a < CRUMB * ringArea(from.whole) || tooNarrow(job, l, p) ? 1 : 0);
}
