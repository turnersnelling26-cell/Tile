// Tile base along the foot of the walls of a room, as laundries, restrooms, kitchens and garages have it: cove base of the catalog by the piece, or strips cut from a tile of the job.
// It is a row of tile of its own in front of the wall tile, one piece high, so that it is drawn, cut, counted, grouted, set and priced like any other tile. Walls without tile get a face as
// high as the base. It stops at every door, and takes one corner piece at every outside corner.
import type { Item, Product } from './catalog.ts';
import { lengthMm } from './catalog.ts';
import { doorsOf } from './doorways.ts';
import { bounds, rect } from './geometry.ts';
import { newId, type FieldLayer, type Job, type Material, type Part, type Surface } from './job.ts';
import { layerAreas } from './layout.ts';
import { startsFor } from './outlets.ts';
import { asMaterial, asPart, type Catalog } from './products.ts';
import { repeatOf } from './rows.ts';
import { decideCorners, meetings, outsides, sidesOf, sideWhere, type SideName } from './sides.ts';
import { toRoom } from './surface.ts';
import { onSurface } from './things.ts';
import { wallsRound } from './spaces.ts';
import { newField, newOpening } from './starter.ts';
import { formatLength, tidy } from './units.ts';
import { roomBox } from './place.ts';

export type FootLayer = FieldLayer & { foot: number };
export const isFoot = (l: Job['layers'][number]): l is FootLayer => l.type === 'field' && l.foot !== undefined;
/** What the parts for outside corners are known by in the job: how many is worked out each time (takeoff.ts). */
export const BASE_CORNER = 'base-corner';

/** A bullnose as high as a base usually is (our own limits), with its rounded edge along the length: set upright on the floor it is what most tiled rooms have for a base. Narrower ones finish an edge. */
const LOW = 2.5 * 25.4, HIGH = 8 * 25.4;
const runsAsBase = (p: Product, i: Item): boolean => { const [long, high] = (i.size ?? []).map(n => n ? lengthMm(n) : 0); return /\bbullnose\b/i.test(`${p.name} ${i.name}`) && high >= LOW && high <= HIGH && long > high * 1.5; };
/** Trim of the catalog that is set along the foot of a wall: a run, not the single piece for a corner. Its maker's own words decide, or its shape where it is a bullnose. */
export const isBaseItem = (p: Product, i: Item): boolean => p.kind === 'tile-trim' && (/\bcove base\b|\bbuild up base\b/i.test(i.name) || runsAsBase(p, i)) && !/corner|\b(left|right)\b/i.test(i.name) && !!i.size?.[1];
/** The one of the same series made for outside corners in the same height. Only what its maker calls an outside corner: “BC”, left and right pieces are not explained in the source. */
export function cornerFor(p: Product, i: Item): Item | null {
  const high = i.size?.[1] ? lengthMm(i.size[1]) : 0, kind = i.name.split(',')[0].trim().toLowerCase();
  return p.items.find(x => x.name.split(',')[0].trim().toLowerCase() === `${kind} outcorner` && !!x.size && x.size.some(n => n && Math.abs(lengthMm(n) - high) < 1)) ?? null;
}
/** A base of the catalog as tile that is laid. What its source leaves out, thickness and color, is taken from the tile beside it, and said. */
export function baseMaterial(c: Catalog, p: Product, i: Item, id: string, like: Material): Material {
  const { covers: _, ...m } = asMaterial(c, p, i, id), thick = m.thickness || like.thickness;
  return { ...m, type: 'tile', shape: 'rectangle', thickness: thick, color: i.color ?? like.color, finish: p.face || like.finish, variation: like.variation, pack: i.pack.kind === 'box' ? { ...m.pack, kind: 'box' } : { ...m.pack, kind: 'piece', pieces: 1 },
    source: `${m.source.replace(/\. It gives no thickness, so how far it stands out is not known/, '')}${m.thickness ? '' : `. It gives no thickness: that of ${like.name} is assumed`}${i.color ? '' : `. Drawn in the color of ${like.name}: it is ordered by the color of the tile, and not every color has it`}` };
}

export type BaseWish = { floor: string; tile: Material; /** mm; that of the piece when left out. */ high?: number; grout?: string; mortar?: string; joint?: number; /** Sides of the floor that get none, such as behind cabinets. */ without?: SideName[]; corner?: { product: Product; item: Item } | null };
export type BaseMade = { job: Job; /** The layers of the base. */ layers: string[]; /** Walls that had no tile, and got a face as high as the base. */ faces: string[]; /** Rows of wall tile that now begin on top of it. */ above: string[] };

/** The walls that rise from a floor, with the side of the floor each stands at. */
function wallsOf(job: Job, floor: Surface): { wall: Surface; at: SideName | null }[] {
  return meetings(job).flatMap(m => {
    const [f, w] = m.one.surface.id === floor.id ? [m.one, m.other] : [m.other, m.one];
    return m.corner !== 'inside' || f.surface.id !== floor.id || f.opening || w.opening || w.surface.type !== 'wall' || w.surface.wet || Math.abs(w.surface.place.tiltDeg - 90) > 5 || sideWhere(w) !== 'bottom' ? [] : [{ wall: w.surface, at: sideWhere(f) }];
  }).filter((x, i, all) => all.findIndex(y => y.wall === x.wall) === i);
}
/** A face as high as the base on every side of the floor that has no wall in the job, open at its doorways. */
function bareWalls(job: Job, floor: Surface, high: number, without: SideName[]): Surface[] {
  const taken = job.surfaces.map(s => s.id), names = new Map<string, number>();
  return wallsRound(job, floor, high).flatMap((s): Surface[] => {
    const alone: Job = { ...job, surfaces: [floor, s] }, met = meetings(alone).find(m => m.corner === 'inside'), side = met && (met.one.surface.id === floor.id ? met.one : met.other), where = side ? sideWhere(side) : null;
    if (!side || where && without.includes(where)) return [];
    const room = floor.name.replace(/ floor$/i, ''), plain = `${room} base, ${where ?? `side ${side.side + 1}`}`, name = names.has(plain) ? `${plain} ${names.get(plain)!}` : plain, id = newId(name, taken), long = side.length; taken.push(id); names.set(plain, (names.get(plain) ?? 1) + 1);
    // Seen from inside the room a wall runs the other way than the side of the floor.
    const openings = doorsOf(floor).filter(d => d.side.side === side.side).map(({ door: d }) => newOpening(newId(d.id, []), d.name, 'door', tidy(long - d.from - d.width), 0, d.width, high));
    return [{ ...s, id, name, openings }];
  });
}

/** Puts every base where it belongs again: one piece high over the tile of the floor, whatever became of the corner between them. Tile over it goes along; that of `fresh` layers begins with a whole tile on it. */
export function settleBases(start: Job, fresh: string[] = []): Job {
  let job = start;
  for (const { id } of start.layers.filter(isFoot)) {
    const own = job.layers.find((l): l is FootLayer => l.id === id && isFoot(l))!, s = job.surfaces.find(x => x.id === own.surface); if (!s) continue;
    const face = !job.layers.some(l => l.surface === s.id && !isFoot(l)), b = bounds([s.outline]), foot = own.region ? bounds([own.region]) : b, top0 = foot.y1;
    // Its foot is where the tile stops over the floor: read off with the base as high as it may get.
    const tall = own.foot + 100, probe: Job = { ...job, surfaces: job.surfaces.map(x => x === s && face ? { ...s, outline: rect(b.x0, b.y0, b.x1 - b.x0, tall), openings: s.openings.map(o => { const q = bounds([o.outline]); return { ...o, outline: rect(q.x0, q.y0, q.x1 - q.x0, tall) }; }) } : x), layers: job.layers.map(l => l === own ? { ...own, region: null } : l) };
    const box = roomBox(layerAreas(probe, s.id).get(probe.layers.find(l => l.id === id)!)!.room); if (!box) continue;
    const top = tidy(box.y0 + own.foot + own.edgeJoint), m = job.materials.find(x => x.id === own.material)!, high = own.rotationDeg % 180 ? m.size[0] : m.size[1];
    // Cut from a larger tile, its finished upper edge is what shows: the cut goes to the floor.
    const next: FootLayer = { ...own, region: rect(b.x0, b.y0, b.x1 - b.x0, tidy(top - b.y0)) }; let origin: FieldLayer['origin'] = own.origin;
    job = { ...job, surfaces: job.surfaces.map(x => x === s && face ? probe.surfaces.find(y => y.id === s.id)! : x).map(x => x.id === s.id && face ? { ...x, outline: rect(b.x0, b.y0, b.x1 - b.x0, tidy(top - b.y0)), openings: x.openings.map(o => { const q = bounds([o.outline]); return { ...o, outline: rect(q.x0, q.y0, q.x1 - q.x0, tidy(top - q.y0)) }; }) } : x), layers: job.layers.map(l => l === own ? next : l) };
    const r = repeatOf(job, next); if (r) origin = [own.origin[0], tidy(own.origin[1] + box.y0 + own.foot - high - r.low[1])];
    job = { ...job, layers: job.layers.map((l): Job['layers'][number] => {
      if (l === next) return { ...next, origin };
      if (l.type !== 'field' || l.surface !== s.id || l.region || isFoot(l)) return l;
      const q = fresh.includes(l.id) ? repeatOf(job, l) : null, by = q ? (box.y0 + own.foot + l.joint - q.low[1]) % q.step[1] : fresh.includes(l.id) ? 0 : top - top0;
      return Math.abs(by) < 0.01 ? l : { ...l, origin: [l.origin[0], tidy(l.origin[1] + by)] };
    }) };
  }
  return job;
}

/** Takes the base of a room off again, with the faces that were made for it. */
export function withoutBase(job: Job, floor: Surface): Job {
  const on = new Set(wallsOf(job, floor).map(x => x.wall.id)), gone = new Set(job.layers.filter(l => isFoot(l) && on.has(l.surface)).map(l => l.id)); if (!gone.size) return job;
  const layers = job.layers.filter(l => !gone.has(l.id)), faces = new Set(job.surfaces.filter(s => on.has(s.id) && job.layers.some(l => gone.has(l.id) && l.surface === s.id) && !layers.some(l => l.surface === s.id)).map(s => s.id));
  return { ...job, layers, surfaces: job.surfaces.filter(s => !faces.has(s.id)), parts: layers.some(isFoot) ? job.parts : job.parts.filter(p => p.role !== BASE_CORNER) };
}

/** Lays base round a room, in place of the base there. Throws, in words, when it cannot be. */
export function layBase(start: Job, w: BaseWish): BaseMade {
  const was = start.surfaces.find(s => s.id === w.floor); if (!was || was.type !== 'floor' || Math.abs(was.place.tiltDeg) > 5) throw new Error('Base goes round a level floor of the job.');
  let job = withoutBase(start, was); const floor = job.surfaces.find(s => s.id === w.floor)!, [long, wide] = w.tile.size, high = w.high ?? Math.min(long, wide), turned = high > wide + 0.5;
  if (!(high > 0) || high > Math.max(long, wide) + 0.5) throw new Error(`${w.tile.name} is ${formatLength(Math.max(long, wide), job.units)} long, so it gives no base ${formatLength(high, job.units)} high in one piece.`);
  if (!job.materials.some(m => m.id === w.tile.id)) job = { ...job, materials: [...job.materials, w.tile] };
  const without = w.without ?? [], faces = bareWalls(job, floor, high, without).map(s => { const had = start.surfaces.find(x => x.id === s.id); return had ? { ...s, substrate: had.substrate, waterproofing: had.waterproofing, edges: had.edges } : s; }), beside = job.layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === floor.id && !l.region);
  job = { ...job, surfaces: [...job.surfaces, ...faces] };
  const walls = wallsOf(job, floor).filter(x => !(x.at && without.includes(x.at))).map(x => x.wall); if (!walls.length) throw new Error(`${floor.name} has no side left for a base.`);
  const layers: string[] = [], above: string[] = [];
  for (const s of walls) {
    const tile = job.layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === s.id && !l.region && !isFoot(l)), like = tile ?? beside, grout = w.grout ?? like?.grout ?? job.materials.find(m => m.type === 'grout')?.id; if (!grout) throw new Error('There is no grout in the job yet.');
    const id = newId(faces.includes(s) ? `${s.name.slice(0, 40)} tile` : `${s.name.slice(0, 40)} base`, job.layers.map(l => l.id)), b = bounds([s.outline]);
    const l: FootLayer = { ...newField(id, 'Base', s.id, w.tile.id, grout), pattern: { type: 'grid' }, mortar: w.mortar ?? like?.mortar ?? null, bed: like?.bed ?? newField('x', '', s.id).bed, joint: w.joint ?? like?.joint ?? newField('x', '', s.id).joint, ...like ? { edgeJoint: like.edgeJoint } : {}, rotationDeg: turned ? 90 : 0, region: rect(b.x0, b.y0, b.x1 - b.x0, Math.min(high, b.y1 - b.y0)), foot: high };
    job = { ...job, layers: [...job.layers, l] }; layers.push(id); if (tile) above.push(tile.id);
  }
  job = settleBases({ ...job, surfaces: decideCorners(job) }, above);
  // Side to side each run starts where its narrowest cut is widest. Its height is settled already.
  for (const id of layers) { const l = job.layers.find((x): x is FieldLayer => x.id === id)!, [best] = startsFor(job, l); if (best) job = { ...job, layers: job.layers.map(x => x === l ? { ...l, origin: [tidy(best.origin[0]), l.origin[1]] } : x) }; }
  return { job, layers, faces: faces.map(s => s.id), above };
}

/** mm: a doorway and the gap in the base for it may differ by this much, about 1/4 in: more shows beside the casing. Our own choice. */
const SAME_GAP = 6;
/** Doorways of a floor that do not lie where the base round it leaves its gap, and gaps for which the floor has no doorway. `again` lays the base as it is once more, for wall_base; null where tile goes up the
 *  wall, because there the door has to be cut out of the wall first. */
export function baseGaps(job: Job, floor: Surface): { text: string; wall: Surface; again: { floor: string; tile: string; height: number; without: SideName[] } | null }[] {
  if (floor.type !== 'floor' || !job.layers.some(isFoot)) return [];
  const feet = new Map(job.layers.filter(isFoot).map(l => [l.surface, l])), len = (n: number) => formatLength(n, job.units), doors = doorsOf(floor), out: ReturnType<typeof baseGaps> = [];
  const walls = meetings(job).flatMap(m => { const [f, w] = m.one.surface.id === floor.id ? [m.one, m.other] : [m.other, m.one], foot = feet.get(w.surface.id); return m.corner !== 'inside' || f.surface.id !== floor.id || f.opening || w.opening || !foot || sideWhere(w) !== 'bottom' ? [] : [{ side: f, wall: w.surface, foot }]; });
  const has = new Set(walls.map(x => sideWhere(x.side))), without = [...new Set(sidesOf(floor).flatMap(x => { const at = x.opening ? null : sideWhere(x); return at && !has.has(at) ? [at] : []; }))];
  for (const { side: f, wall, foot } of walls) {
    const again = job.layers.some(l => l.surface === wall.id && !isFoot(l)) ? null : { floor: floor.id, tile: foot.material, height: foot.foot, without }, b = bounds([wall.outline]), at = (d: number) => onSurface(wall, toRoom(floor, [f.a[0] + (f.b[0] - f.a[0]) * d / f.length, f.a[1] + (f.b[1] - f.a[1]) * d / f.length]))[0];
    const gaps = wall.openings.filter(o => o.type === 'door').flatMap(o => { const g = bounds([o.outline]); return g.y0 < b.y0 + SAME_GAP ? [{ name: o.name, x0: g.x0, x1: g.x1 }] : []; });
    const own = doors.filter(d => d.side.side === f.side).flatMap(({ door }) => { const [p, q] = [at(door.from), at(door.from + door.width)], x0 = Math.max(b.x0, Math.min(p, q)), x1 = Math.min(b.x1, Math.max(p, q)); return x1 - x0 > SAME_GAP ? [{ name: door.name, x0, x1 }] : []; });
    const meet = (p: { x0: number; x1: number }, q: { x0: number; x1: number }) => Math.max(0, Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0)), matched = new Set<(typeof gaps)[number]>(), from = (x: { x0: number }) => len(x.x0 - b.x0);
    for (const d of own) {
      const here = gaps.filter(g => meet(d, g) > 0), gap = here[0] ?? gaps.find(g => g.name === d.name), across = d.x1 - d.x0 - here.reduce((t, g) => t + meet(d, g), 0), open = here.reduce((t, g) => t + g.x1 - g.x0 - meet(d, g), 0); if (gap) matched.add(gap); for (const g of here) matched.add(g);
      if (across > SAME_GAP || open > SAME_GAP) out.push({ wall, again, text: gap ? `${d.name}: the doorway in the floor and the gap in the tile base of ${wall.name} do not coincide. Seen from the room the doorway starts ${from(d)} from the left end of that wall and is ${len(d.x1 - d.x0)} wide, the gap starts ${from(gap)} from it and is ${len(gap.x1 - gap.x0)} wide${across > SAME_GAP ? `, so base runs across ${len(across)} of the doorway` : ''}. ${again ? 'Lay the base again, once the doorway is where it belongs.' : 'Put the door in the wall where the doorway is, and lay the base again.'}` : `${d.name}: the tile base of ${wall.name} runs across this doorway without a gap. ${again ? 'Lay the base again.' : 'Cut the door out of the wall there, and lay the base again.'}` });
    }
    // A face made for the base has gaps for doorways only. A tiled wall may have a door that the floor knows nothing of.
    if (again) for (const g of gaps) if (!matched.has(g)) out.push({ wall, again, text: `${g.name}: the tile base of ${wall.name} has a gap ${len(g.x1 - g.x0)} wide, ${from(g)} from its left end, and the floor has no doorway there. Lay the base again, or give the floor its doorway.` });
  }
  return out;
}

/** Upright outside corners where base meets base: each takes one corner piece. Not those that are mitered. */
export const baseCorners = (job: Job): number => {
  const on = new Set(job.layers.filter(isFoot).map(l => l.surface)); if (!on.size) return 0;
  return outsides(job).filter(c => on.has(c.one.surface.id) && on.has(c.other.surface.id) && !c.one.opening && !c.other.opening && [c.one, c.other].every(x => Math.abs(x.inward[1]) < 0.1)).length / 2;
};
/** The corner piece as a line of the buying list, with its count from the drawing. */
export const withCorner = (job: Job, c: Catalog, corner: { product: Product; item: Item } | null): Job => {
  const rest = job.parts.filter(p => p.role !== BASE_CORNER); if (!corner) return { ...job, parts: rest };
  return { ...job, parts: [...rest, { ...asPart(c, corner.product, corner.item, newId(`base corner ${corner.item.name}`, rest.map(p => p.id)), baseCorners(job), 'outside corners of the base'), role: BASE_CORNER }] };
};
export const baseCornerParts = (job: Job, waste: number): Part[] => {
  const kept = job.parts.filter(p => p.role === BASE_CORNER), n = kept.length ? baseCorners(job) : 0;
  return n ? kept.map(p => ({ ...p, count: Math.ceil(+(n * waste).toFixed(6)), note: `${n} outside ${n === 1 ? 'corner' : 'corners'}` })) : [];
};

export type BaseRun = { surface: Surface; layer: FootLayer; /** mm along the wall, doors taken off. */ length: number };
/** Where the wall tile over a base is cut at its top: how high that row is, and the two wall heights nearest to this one that end with a whole tile. Null where it ends whole, or has no level rows. */
export function topCut(job: Job, s: Surface): { cut: number; heights: [number, number] } | null {
  const l = job.layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === s.id && !l.region && !isFoot(l)), r = l && repeatOf(job, l), box = l && roomBox(layerAreas(job, s.id).get(l)!.room); if (!l || !r || !box || !r.even[1]) return null;
  const step = r.step[1], up = ((box.y1 - r.low[1]) % step + step) % step; if (up >= r.tile[1] - 1 || up < 1) return null;
  const b = bounds([s.outline]), high = b.y1 - b.y0, less = high - up - l.joint; return { cut: up, heights: [less, less + step] };
}
/** Every base in the job, wall by wall. */
export const baseRuns = (job: Job): BaseRun[] => job.layers.filter(isFoot).flatMap(layer => { const surface = job.surfaces.find(s => s.id === layer.surface), laid = surface && layerAreas(job, surface.id).get(layer); return surface && laid ? [{ surface, layer, length: laid.room.reduce((t, p) => { const b = bounds([p.outer]); return t + b.x1 - b.x0; }, 0) }] : []; });
