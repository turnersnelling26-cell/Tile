// Movement joints put into a floor or a large wall in one go: spread within the limit, over the joints of the slab, at the rows of the tile, wide enough, and
// filled with sealant or with a real profile in the height of the tile.
import type { Item, Product } from './catalog.ts';
import { lengthMm } from './catalog.ts';
import { openSides, sealAll, spacingFor } from './edges.ts';
import { area, bounds, intersect, poly, rect } from './geometry.ts';
import type { Job, MovementJoint, Surface } from './job.ts';
import { layoutSurface } from './layout.ts';
import { leadOf, longest, MOVEMENT_SOURCE, openJoints, seated, widthFor } from './movement.ts';
import { jointAt, leads, longThrough, runThrough, settle, type Through } from './through.ts';
import { itemName, useProduct, type Catalog } from './products.ts';
import { repeatOf } from './rows.ts';
import { fitting, finishesOf } from './stairs.ts';
import { findSurface } from './surface.ts';
import { formatLength, formatSpan, tidy } from './units.ts';

export type SlabJoint = { runs: MovementJoint['runs']; /** On the surface (mm). */ at: number; moves: boolean };
export type JointWish = {
  /** Joints of the slab under each floor. What is not named keeps those it has. */ slab?: Record<string, SlabJoint[]>;
  /** Where the tile joint for a saw cut goes: right over it, or at the nearest row of tile, which needs a crack isolation membrane. Joints that move are always followed. */ saw?: 'over' | 'nearest';
  /** Starts the tile so that a grout joint falls on the joint of the slab. */ start?: boolean;
  /** Width (mm) in place of the one the sources give, and the yearly swing of the tile's face in °F. */ width?: number; swing?: number;
  /** Id of a sealant of the job, or a profile of the catalog with its color. Left out: what is there. */ sealant?: string; profile?: { product: string; finish?: string };
  /** Puts sealant into corners and edges too that have none. */ edges?: boolean;
};
/** Profiles for a joint in a tiled floor, narrowest first. Left out: those for thin coverings, for joints of the building, and for walls and corners. */
export const jointProfiles = (c: Catalog): Product[] => c.products.filter(p => /^schluter-dilex-(bws|bwb|akws|edp|ksn-aluminum|ksn-stainless)$/.test(p.id)).sort((a, b) => seen(a.items[0]) - seen(b.items[0]));
/** mm of a profile that show between the tiles: the width its price list gives. */
export const seen = (i: Item): number => i.size?.[1] ? lengthMm(i.size[1]) : 0;

/** Surfaces that tile runs across further than the limit, or that have joints. Shower floors are too small for them. */
export const jointed = (job: Job): Surface[] => job.surfaces.filter(s => leadOf(job, s) && (s.movementJoints.length > 0 || Math.max(...longest(s)) > spacingFor(job, s) + 1 || longThrough(job, x => spacingFor(job, x)).some(x => x.t.b.id === s.id)));
/** Dry or outdoor floors with tile, whose slab may have joints. */
export const overSlab = (job: Job): Surface[] => job.surfaces.filter(s => s.type === 'floor' && (!s.wet || s.outdoors) && leadOf(job, s) && Math.max(...longest(s)) > 1000);

const slabOf = (s: Surface): SlabJoint[] => s.movementJoints.flatMap(j => j.slab ? [{ runs: j.runs, ...j.slab }] : []);
/** Joints for one surface: over those of the slab, and evenly between them as many as the limit asks for. */
export function spread(job: Job, s: Surface, o: { width: number; slab?: SlabJoint[]; saw?: JointWish['saw']; sealant: string | null; profile?: string }): MovementJoint[] {
  const b = bounds([s.outline]), limit = spacingFor(job, s), fill = { width: o.width, sealant: o.sealant, ...o.profile ? { profile: o.profile } : {} };
  const out: MovementJoint[] = [];
  for (const [runs, low, high] of [['up', b.x0, b.x1], ['across', b.y0, b.y1]] as const) {
    const fixed = (o.slab ?? []).filter(x => x.runs === runs && x.at > low + 1 && x.at < high - 1).sort((p, q) => p.at - q.at).map((x, i): MovementJoint => ({ id: `${runs}-slab-${i + 1}`, runs, at: tidy(x.at), ...fill, slab: { at: tidy(x.at), moves: x.moves } }));
    const stays = (j: MovementJoint) => !!j.slab && (j.slab.moves || o.saw !== 'nearest'), stops = [low, ...fixed.map(j => j.at), high], more = stops.slice(1).map((v, i) => Math.max(0, Math.ceil((v - stops[i] - o.width) / limit - 1e-9) - 1));
    for (let round = 0; ; round++) {
      let n = 0;
      const between = stops.slice(1).map((v, i) => Array.from({ length: more[i] }, (_, k): MovementJoint => ({ id: `${runs}-${++n}`, runs, at: tidy(stops[i] + (v - stops[i]) * (k + 1) / (more[i] + 1)), ...fill })));
      const all = seated(job, s, [...fixed, ...between.flat()], j => !stays(j)), at = (j: MovementJoint) => all.find(x => x.id === j.id)!.at;
      // Moved to the rows, a part may have become longer than the limit: one more joint there.
      let short = true;
      between.forEach((own, i) => { const line = [i ? at(fixed[i - 1]) + o.width / 2 : low, ...own.flatMap(j => [at(j) - o.width / 2, at(j) + o.width / 2]), i < fixed.length ? at(fixed[i]) - o.width / 2 : high]; for (let k = 0; k < line.length; k += 2) if (line[k + 1] - line[k] > limit + 1) { short = false; more[i]++; break; } });
      if (short || round > 200) { out.push(...all.sort((p, q) => p.at - q.at)); break; }
    }
  }
  return out;
}

/** The tile moved so that joints of the slab fall between two rows. The one nearest the middle counts in each direction. */
function startOver(job: Job, s: Surface, slab: SlabJoint[], width: number): Job {
  const l = leadOf(job, s), r = l && repeatOf(job, l), b = bounds([s.outline]); if (!l || !r) return job;
  const origin: [number, number] = [...l.origin];
  for (const axis of [0, 1] as const) {
    const mid = axis ? (b.y0 + b.y1) / 2 : (b.x0 + b.x1) / 2, j = slab.filter(x => (x.runs === 'up') === (axis === 0)).sort((p, q) => Number(q.moves) - Number(p.moves) || Math.abs(p.at - mid) - Math.abs(q.at - mid))[0];
    if (!j || !r.even[axis]) continue;
    // The tile beyond the starting one, on the side the joint is.
    const way = j.at >= r.low[axis] + r.tile[axis] / 2 ? 1 : -1, edge = (way > 0 ? r.low[axis] + r.tile[axis] : r.low[axis]), step = r.step[axis], off = (((j.at - way * width / 2 - edge) % step) + step) % step;
    origin[axis] = tidy(origin[axis] + (off > step / 2 ? off - step : off));
  }
  return { ...job, layers: job.layers.map(x => x === l ? { ...l, origin } : x) };
}

/** Tile cut because of the joints: how many more pieces are cut than without them. */
export function cutBy(job: Job, s: Surface): number {
  const cuts = (j: Job) => layoutSurface(j, s.id).layers.reduce((n, l) => n + l.pieces.filter(p => p.cut).length, 0);
  try { return Math.max(0, cuts(job) - cuts({ ...job, surfaces: job.surfaces.map(x => x.id === s.id ? { ...x, movementJoints: [] } : x) })); } catch { return 0; }
}
/** One line about the joints of a surface as they are. */
export function jointLine(job: Job, s: Surface): string {
  const len = (n: number) => formatLength(n, job.units), far = (n: number) => formatSpan(n, job.units), n = (runs: MovementJoint['runs']) => s.movementJoints.filter(j => j.runs === runs).length, [across, up] = longest(s), limit = spacingFor(job, s);
  if (!s.movementJoints.length) return `no movement joint yet; tile runs ${far(Math.max(across, up))}, and your limit is ${far(limit)}`;
  const say = [n('up') && `${n('up')} up`, n('across') && `${n('across')} across`].filter(Boolean).join(' and '), wide = [...new Set(s.movementJoints.map(j => len(j.width)))].join(' and '), cut = s.movementJoints.length - openJoints(job, s).size, more = cutBy(job, s), cuts = `${more} more ${more === 1 ? 'cut' : 'cuts'}`;
  return `${s.movementJoints.length === 1 ? 'one movement joint' : `${s.movementJoints.length} movement joints`} (${say}), ${wide} wide; the largest part is ${far(across)} by ${far(up)}; ${cut === 0 ? `at the edges of the tile, which moves apart there${more > 2 ? `; rows that are offset are cut at them, ${cuts}` : ''}` : `${cut === s.movementJoints.length ? 'cut through the tile' : `${cut} of them cut through the tile`}${more ? `, ${cuts}` : ''}`}`;
}

/** A joint in a doorway that tile goes on through, on the floor it leads into: at a row where one ends in the doorway, or else cut through the tile there. */
function atDoor(job: Job, t: Through, width: number, fill: Pick<MovementJoint, 'sealant' | 'profile'>): MovementJoint | null {
  const s = findSurface(job, t.b.id), to = jointAt(t); if (!to) return null;
  const b = bounds([s.outline]), across = (v: number) => area(intersect([poly(to.runs === 'across' ? rect(b.x0, v - 0.5, b.x1 - b.x0, 1) : rect(v - 0.5, b.y0, 1, b.y1 - b.y0))], [poly(s.outline)])), names = new Set(s.movementJoints.map(j => j.id));
  let n = 1; while (names.has(`door-${n}`)) n++;
  const j: MovementJoint = { id: `door-${n}`, runs: to.runs, at: tidy(to.at + to.inward * width / 2), width, sealant: fill.sealant, ...fill.profile ? { profile: fill.profile } : {} }, own = seated(job, s, [...s.movementJoints, j], x => x === j).find(x => x.id === j.id)!;
  return (own.at - to.at) * to.inward >= width / 2 - 0.01 && Math.abs(own.at - to.at) < 200 && Math.abs(across(own.at) - across(j.at)) < 1 ? own : j;
}

export type Jointed = { job: Job; said: string[]; open: string[] };
/** Puts the joints into these surfaces, or into all that need or have some. Those that were there go. */
export function putJoints(start: Job, c: Catalog | null, ids: string[] | null, wish: JointWish = {}): Jointed {
  let job = start;
  const said: string[] = [], open: string[] = [], given = Object.keys(wish.slab ?? {}), list = ids ?? [...new Set([...jointed(start).map(s => s.id), ...given])], len = (n: number) => formatLength(n, start.units);
  for (const id of list) {
    let s = findSurface(job, id);
    const l = leadOf(job, s); if (!l) { open.push(`${s.name}: no field tile yet, so no joints. Lay the tile first.`); continue; }
    const tile = job.materials.find(m => m.id === l.material)!, slab = wish.slab?.[id] ?? slabOf(s), had = s.movementJoints[0], inside = bounds([s.outline]), missed = slab.filter(x => x.runs === 'up' ? x.at <= inside.x0 + 1 || x.at >= inside.x1 - 1 : x.at <= inside.y0 + 1 || x.at >= inside.y1 - 1);
    if (missed.length) open.push(`${s.name}: ${missed.length === 1 ? 'a joint of the slab lies' : `${missed.length} joints of the slab lie`} outside the floor and ${missed.length === 1 ? 'was' : 'were'} left out.`);
    // What fills them.
    let profile: string | undefined, sealant: string | null = null, wide = 0;
    if (wish.profile && c) {
      const p = jointProfiles(c).find(x => x.id === wish.profile!.product); if (!p) throw new Error(`There is no joint profile “${wish.profile.product}”. There is: ${jointProfiles(c).map(x => x.id).join(', ')}.`);
      const words = (wish.profile.finish ?? '').toLowerCase().split(/[\s,]+/).filter(Boolean), item = fitting(p, tile.thickness).find(i => words.every(w => i.name.toLowerCase().includes(w)));
      if (!item) throw new Error(`${p.name} has no height${words.length ? ` in “${wish.profile.finish}”` : ''} for tile ${len(tile.thickness)} thick.${finishesOf(p, tile.thickness).length ? ` It has: ${finishesOf(p, tile.thickness).join('; ')}.` : ' Choose another profile.'}`);
      const used = useProduct(job, c, p, item); job = used.job; s = findSurface(job, id); profile = used.id; wide = seen(item);
      said.push(`${itemName(p, item)}${item.sku ? `, item ${item.sku}` : ''}: ${len(lengthMm(item.thickness!))} high for tile ${len(tile.thickness)} thick, ${len(wide)} of it shows.`);
      for (const f of p.facts) if (/^(use|limit|pool chemicals)/i.test(f.label)) open.push(`${p.name}, ${f.label.toLowerCase()}: ${f.value}.`);
    } else if (wish.sealant === undefined && had?.profile) { profile = had.profile; wide = had.width; }
    else sealant = wish.sealant ?? had?.sealant ?? s.edges.find(e => e.sealant)?.sealant ?? job.surfaces.flatMap(x => x.edges).find(e => e.sealant)?.sealant ?? job.materials.find(m => m.type === 'sealant')?.id ?? null;
    // How wide: by how far they will be apart, so first with the narrow ones.
    const make = (width: number): [Job, MovementJoint[]] => { const moved = wish.start && slab.length ? startOver(job, s, slab, width) : job; return [moved, spread(moved, findSurface(moved, id), { width, slab, saw: wish.saw, sealant, ...profile ? { profile } : {} })]; };
    const put = ([j, joints]: [Job, MovementJoint[]]): Job => ({ ...j, surfaces: j.surfaces.map(x => x.id === id ? { ...x, movementJoints: joints } : x) }), grout = l.joint;
    let made: Job;
    if (wide || wish.width) made = put(make(wide || wish.width!));
    else { const narrow = Math.max(grout, widthFor(s, 0, wish.swing)); made = put(make(narrow)); const need = Math.max(grout, widthFor(s, Math.max(...longest(findSurface(made, id))) + narrow, wish.swing)); if (need > narrow + 0.01) made = put(make(need)); }
    job = made; s = findSurface(job, id);
    if (!s.movementJoints.length) { said.push(`${s.name}: none needed, tile runs ${formatSpan(Math.max(...longest(s)), job.units)} at most and your limit is ${formatSpan(spacingFor(job, s), job.units)}.`); continue; }
    said.push(`${s.name}: ${jointLine(job, s)}.`);
    if (wide && s.outdoors && wide < widthFor(s, Math.max(...longest(s))) - 0.2) open.push(`${s.name}: the profile is narrower than what is asked for outdoors at this spacing. Take a wider one, or sealant.`);
    const off = s.movementJoints.filter(j => j.slab && Math.abs(j.slab.at - j.at) > j.width / 2);
    if (off.length) open.push(`${s.name}: the tile joint lies ${off.map(j => len(Math.abs(j.slab!.at - j.at))).join(' and ')} beside the saw cut of the slab. That needs a crack isolation membrane its maker approves for it, over the whole floor, and only where the slab does not move up or down there. The further it lies, the more is asked of the membrane (${MOVEMENT_SOURCE.slab}).`);
    if (!sealant && !profile) open.push(`${s.name}: no sealant is in the job yet. build_up chooses one in the color of the grout.`);
    if (sealant && s.type === 'floor') open.push(`Ask the maker of the sealant whether it may be walked on: for floors with traffic the TCNA names a Shore hardness of 35 or more, and urethane rather than silicone (${MOVEMENT_SOURCE.sealant}).`);
  }
  // Tile that runs on through doorways is one length: a joint in the doorway where that is too long.
  const tried = new Set<string>(), named = new Set(ids ?? job.surfaces.map(s => s.id));
  for (;;) {
    const x = longThrough(job, s => spacingFor(job, s)).find(x => !tried.has(`${x.t.a.id} ${x.t.b.id} ${x.t.door.id}`) && (named.has(x.t.a.id) || named.has(x.t.b.id))); if (!x) break;
    const { t, length } = x; tried.add(`${t.a.id} ${t.b.id} ${t.door.id}`);
    const like = [...t.a.movementJoints, ...t.b.movementJoints][0], sealant = like ? like.sealant : wish.sealant ?? job.surfaces.flatMap(s => s.edges).find(e => e.sealant)?.sealant ?? job.materials.find(m => m.type === 'sealant')?.id ?? null;
    const j = atDoor(job, t, like?.width ?? wish.width ?? Math.max(leadOf(job, t.b)!.joint, widthFor(t.b, 0, wish.swing)), { sealant, profile: like?.profile }); if (!j) { open.push(`${t.b.name}: tile runs ${formatSpan(length, job.units)} through the doorway (${t.door.name}), and the floors are turned to each other, so put a movement joint there by hand.`); continue; }
    job = { ...job, surfaces: job.surfaces.map(s => s.id === t.b.id ? { ...s, movementJoints: [...s.movementJoints, j] } : s) };
    said.push(`${t.b.name}: a joint in the doorway (${t.door.name}), because tile ran ${formatSpan(length, job.units)} from ${t.a.name} on through it.`);
  }
  for (const id of leads(job)) job = settle(job, runThrough(job, id));
  const fill = job.surfaces.flatMap(s => s.movementJoints).find(j => j.sealant)?.sealant ?? job.surfaces.flatMap(s => s.edges).find(e => e.sealant)?.sealant ?? job.materials.find(m => m.type === 'sealant')?.id;
  if (wish.edges && fill) { const n = job.surfaces.reduce((t, s) => t + openSides(job, s).length, 0); if (n) { job = { ...job, surfaces: sealAll(job, fill) }; said.push('Corners and edges that had none get sealant too.'); } }
  // A profile that no joint uses any more leaves with the change.
  if (c) { const own = new Set(jointProfiles(c).map(p => p.id)), used = new Set(job.surfaces.flatMap(s => s.movementJoints.flatMap(j => j.profile ?? []))); job = { ...job, materials: job.materials.filter(m => !m.product || !own.has(m.product) || used.has(m.id) || !start.surfaces.some(s => s.movementJoints.some(j => j.profile === m.id))) }; }
  return { job, said: [...new Set(said)], open: [...new Set(open)] };
}
