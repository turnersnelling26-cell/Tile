// Doorways of a tiled floor: where its tile meets the floor of the next room, and the threshold or transition strip that is set there. A doorway is kept with the side of the floor it is in
// (`doors` of an edge, job.ts), so that whatever moves the sides takes it along. Which profile is for what comes from the maker's price list, as the catalog quotes it.
import { lengthMm, type Item, type Product } from './catalog.ts';
import { cutFrom, newId, type Doorway, type Job, type Material, type Surface } from './job.ts';
import { usedBy } from './library.ts';
import { bedAt } from './floorDrain.ts';
import { layerWords, riseOf, type Rise } from './prep.ts';
import { itemName, useProduct, type Catalog } from './products.ts';
import { edgeAt, LEFT_OVER, sidesOf, withEdge, type Side } from './sides.ts';
import { formatCut, formatLength, inches, tidy } from './units.ts';
import type { Point } from './geometry.ts';

/** mm: floors that differ by no more than this are taken as level, about 1/16 in. Our own choice. */
export const LEVEL = 1.6;
/** What the next floor is, in words. */
export const NEXT_WORDS: Record<Doorway['next'], string> = { unknown: 'not said yet', tile: 'tile, which goes on', wood: 'wood', vinyl: 'vinyl', carpet: 'carpet', concrete: 'bare concrete', 'other tile': 'another tile, already there', other: 'another floor', outside: 'outside' };
/** mm: a way through wider than this, 42 in, is an opening without a door unless somebody says otherwise. Our own choice. */
export const WIDEST_DOOR = inches(42);
/** Whether it is an opening without a door in it. */
export const isOpen = (d: Doorway): boolean => d.open ?? d.width > WIDEST_DOOR + 0.05;
/** A common way through a wall to start from: 32 in. Our own choice. */
export const newDoorway = (s: Surface, x: Side, units: Job['units'], more: Partial<Doorway> = {}): Doorway => {
  const all = doorsOf(s), n = Array.from({ length: all.length + 1 }, (_, i) => all.length + 1 + i).find(i => !all.some(a => a.door.name === `Door ${i}`)), width = Math.min(units === 'in' ? inches(32) : 800, x.length), name = more.name ?? `Door ${n}`;
  return { id: newId(name, all.map(a => a.door.id)), name, from: Math.max(0, (x.length - width) / 2), width, next: 'unknown', lower: null, profile: null, plain: false, ...more };
};

export type DoorIn = { side: Side; door: Doorway };
/** The doorways of a floor, side by side. */
export const doorsOf = (s: Surface): DoorIn[] => s.edges.some(e => e.doors?.length) ? sidesOf(s).flatMap(side => side.opening ? [] : (edgeAt(side).doors ?? []).map(door => ({ side, door }))) : [];
/** The sides of a floor with one doorway changed, put on another side, added (`was` null) or taken out (`now` null). */
export function putDoor(s: Surface, was: DoorIn | null, now: { side: number; door: Doorway } | null): Surface {
  const at = (x: Surface, i: number) => sidesOf(x).find(y => !y.opening && y.side === i)!;
  if (was && now && was.side.side === now.side) return { ...s, edges: withEdge(was.side, { doors: edgeAt(was.side).doors!.map(d => d === was.door ? now.door : d) }) };
  const without = was ? { ...s, edges: withEdge(was.side, { doors: edgeAt(was.side).doors!.filter(d => d !== was.door) }) } : s; if (!now) return without;
  const side = at(without, now.side);
  return { ...without, edges: withEdge(side, { doors: [...edgeAt(side).doors ?? [], now.door].sort((a, b) => a.from - b.from) }) };
}

/** What a doorway asks for: nothing, a flush strip, one that slopes down, or something that goes up, which no profile of the catalog is made for, or the sill of an outside door, which comes with that door. Null while it is not known. */
export type Need = 'none' | 'level' | 'down' | 'up' | 'sill';
export function needOf(d: Doorway): Need | null {
  if (d.plain) return 'none';
  if (d.next === 'outside') return 'sill';
  if (d.next === 'unknown' || d.lower === null && d.next !== 'tile') return null;
  const n = d.lower ?? 0;
  return n > LEVEL ? 'down' : n < -LEVEL ? 'up' : d.next === 'tile' ? 'none' : 'level';
}
/** The profiles for each, the usual one first. From Schluter's price list of 2023, pages 13 and 16 to 21, as quoted in the catalog: DECO for “same-height surface coverings such as wood or carpet”, RENO-TK
 *  “to floor coverings at lower elevations, typically carpet”, RENO-U “floor coverings at lower elevations or finished concrete”, RENO-RAMP for wheels, RENO-V where the next floor is of any height,
 *  SCHIENE as a plain edge. Their order is our own. */
const DECO = ['schluter-deco-anodized', 'schluter-deco-stainless', 'schluter-deco-brass'], TK = ['schluter-reno-tk-anodized', 'schluter-reno-tk-metal'], U = ['schluter-reno-u-anodized', 'schluter-reno-u-metal'], SLOPES = ['schluter-reno-ramp', 'schluter-reno-v'];
const EDGE = ['schluter-schiene-anodized', 'schluter-schiene-stainless', 'schluter-schiene-aluminum', 'schluter-schiene-brass', 'schluter-schiene-trendline'];
const madeFor = (d: Doorway): string[] => { const n = needOf(d); return n === 'level' ? [...DECO, ...EDGE] : n === 'down' ? d.next === 'carpet' ? [...TK, ...U, ...SLOPES] : [...U, ...SLOPES] : []; };
const KNOWN = new Set([...DECO, ...TK, ...U, ...SLOPES, ...EDGE]);

/** The tile that ends in a doorway: how thick, and how far its face stands over what it is built on (mm), with mortar, mat and board but without a sloped bed or leveler: more than that no profile covers. Null when none is laid. */
export function tileThere(job: Job, s: Surface): { thick: number; face: number } | null {
  const fields = job.layers.filter(l => l.surface === s.id && l.type === 'field'), thick = (id: string) => job.materials.find(m => m.id === id)!.thickness;
  const own = fields.length ? fields : job.layers.filter(l => l.surface === s.id); if (!own.length) return null;
  return { thick: Math.max(...own.flatMap(l => cutFrom(l).map(thick))), face: riseOf(job, s)!.cover };
}
/** The middle of a doorway on its side. */
const middle = ({ side, door }: DoorIn): Point => { const t = Math.min(1, Math.max(0, (door.from + door.width / 2) / side.length)); return [side.a[0] + (side.b[0] - side.a[0]) * t, side.a[1] + (side.b[1] - side.a[1]) * t]; };
/** How high the new floor stands over the bare one in a doorway. */
export const riseAt = (job: Job, s: Surface, x: DoorIn): Rise | null => riseOf(job, s, middle(x));
/** To 1/16 in, or 1 mm: the mortar in the sum is not known any closer. */
const near = (mm: number, units: Job['units']) => tidy(units === 'mm' ? Math.round(mm) : Math.round(mm / 1.5875) * 1.5875);
/** For a floor past the door whose height over the bare floor is known: how far it lies below the face of the tile (mm), and both heights in words. Null while no tile is laid. */
export function lowerBy(job: Job, s: Surface, x: DoorIn, overSlab: number): { lower: number; said: string } | null {
  const r = riseAt(job, s, x); if (!r) return null;
  const cut = (mm: number) => formatCut(mm, job.units), lower = near(r.over - overSlab, job.units);
  return { lower, said: `${s.name}, ${x.door.name}: the face of the new tile stands ${cut(r.over)} over the bare floor (${layerWords(job, r.layers)}), and the next floor ${formatLength(overSlab, job.units)}, so that floor is ${lower ? `${cut(Math.abs(lower))} ${lower > 0 ? 'lower' : 'higher'}` : 'level with the tile'}.${job.build ? '' : ' Nothing is planned under the tile yet: a mat or board raises it, so give the height again after build_up.'}` };
}
/** The next floor stays where it is when this one is built up higher or lower: heights that were entered before follow, and a transition that no longer fits is taken out, so that the doorway is open again.
 *  The first build-up of a job moves nothing by its mat or board, because nobody knows whether they were thought of when the height was said; that is pointed out instead. */
export function keepDoors(was: Job, now: Job): { job: Job; said: string[] } {
  let job = now; const said: string[] = [], cut = (mm: number) => formatCut(mm, now.units);
  for (const s of now.surfaces) {
    const old = was.surfaces.find(o => o.id === s.id); if (!old || old === s && was.layers === now.layers && was.materials === now.materials && was.parts === now.parts && was.prep === now.prep) continue;
    for (const { door: d } of doorsOf(s)) {
      const before = doorsOf(old).find(o => o.door.id === d.id), own = job.surfaces.find(o => o.id === s.id)!, x = doorsOf(own).find(o => o.door.id === d.id)!; if (!before || before.door.lower !== d.lower || before.door.next !== d.next || d.next === 'outside' || d.next === 'unknown') continue;
      const a = riseAt(was, old, before), b = riseAt(now, s, x); if (!a || !b) continue;
      // Tile that runs on lies level with this one, unless a sloped bed lifts only this floor.
      if (d.lower === null && (d.next !== 'tile' || !bedAt(was, s.id) === !bedAt(now, s.id))) continue;
      const cover = b.cover - a.cover, by = b.raised - a.raised + (was.build ? cover : 0);
      if (Math.abs(by) <= LEVEL) { if (!was.build && now.build && Math.abs(cover) > LEVEL && d.lower !== null) said.push(`${s.name}, ${d.name}: what lies under the tile now lifts it by ${cut(cover)}, to ${cut(b.over)} over the bare floor (${layerWords(now, b.layers)}). The next floor is still down as ${nextWords(d, now.units)}. If that was measured without it, give its height over the bare floor (doors, over_slab).`); continue; }
      const lower = Math.min(500, Math.max(-500, near((d.lower ?? 0) + by, now.units))), moved: Doorway = { ...d, lower, plain: false }, fits = lower <= b.cover + 1 && madeFor(moved).includes(now.materials.find(m => m.id === d.profile)?.product ?? '');
      const next = { ...job, surfaces: job.surfaces.map(o => o === own ? putDoor(own, x, { side: x.side.side, door: { ...moved, profile: fits ? d.profile : null } }) : o) }; job = clear(job, next);
      said.push(`${s.name}, ${d.name}: the new tile now stands ${cut(b.over)} over the bare floor, before it was ${cut(a.over)}. The next floor was ${nextWords({ ...d, lower: d.lower ?? 0 }, now.units)}; it is now ${nextWords(moved, now.units)}.${fits || !d.profile ? '' : ' Its transition no longer fits and is taken out.'}`);
    }
  }
  return { job, said };
}
/** Whether a profile of this height goes with the tile: as for any other trim (`trimProblems`), its leg lies in the mortar, so it is sold by the thickness of the tile. */
const goes = (high: number, thick: number) => high >= thick - 0.3 && high <= thick + 3.2;

export type Offer = { product: Product; item: Item; finish: string };
export const finishOf = (i: Item): string => i.name.split(', ')[0];
/** The profiles that fit a doorway, the first being the one that is taken when nobody says: in each finish the lowest that is not under the tile. */
export function offersFor(job: Job, c: Catalog, s: Surface, d: Doorway): Offer[] {
  const tile = tileThere(job, s); if (!tile || needOf(d) === 'down' && d.lower! > tile.face + 1) return [];
  const width = (i: Item) => i.size?.[1] ? lengthMm(i.size[1]) : 0;
  const all = madeFor(d).flatMap(id => { const product = c.products.find(p => p.id === id); if (!product) return [];
    const fit = product.items.filter(i => i.thickness && goes(lengthMm(i.thickness), tile.thick)).sort((a, b) => lengthMm(a.thickness!) - lengthMm(b.thickness!) || width(a) - width(b));
    return [...Map.groupBy(fit, finishOf)].map(([finish, [item]]): Offer => ({ product, item, finish })); });
  // The metal that the job has already goes on, within the profile that comes first.
  const used = new Set(job.surfaces.flatMap(x => x.edges.flatMap(e => [...e.strips, ...(e.doors ?? []).flatMap(y => y.profile ?? [])])).concat(job.layers.flatMap(l => l.type === 'field' && l.trim ? [l.trim.strip] : [])));
  const metal = job.materials.flatMap(m => used.has(m.id) ? m.name.split(', ') : []), line = (o: Offer) => o.product.name.split(', ')[0], first = all[0];
  const best = first && (all.find(o => line(o) === line(first) && metal.includes(o.finish)) ?? all.find(o => line(o) === line(first) && o.finish === 'Satin anodized aluminum') ?? first);
  return best ? [best, ...all.filter(o => o !== best)] : [];
}

export type Transition = { job: Job; said: string; open: string };
const clear = (was: Job, job: Job): Job => { const gone = new Set(was.surfaces.flatMap(s => doorsOf(s).flatMap(x => x.door.profile ?? []))); return { ...job, materials: job.materials.filter(m => !gone.has(m.id) || !m.product || usedBy(job, m.id).length > 0) }; };
/** Puts a transition into one doorway: the offer given, or the first that fits. One that nothing uses any more leaves the job. */
export function setTransition(job: Job, c: Catalog, surface: string, door: string, want?: { product: string; finish?: string }): Transition {
  const s = job.surfaces.find(x => x.id === surface)!, x = doorsOf(s).find(y => y.door.id === door)!, d = x.door, name = `${s.name}, ${d.name}`, n = needOf(d), len = (mm: number) => formatLength(mm, job.units), tile = tileThere(job, s);
  if (n === 'none') return { job, said: '', open: '' };
  if (n === null || !tile) return { job, said: '', open: n === null ? `${name}: ${asks(d)}` : `${name}: lay the tile first, because its thickness decides the height of the profile.` };
  const all = offersFor(job, c, s, d), o = want ? all.find(y => y.product.id === want.product && (!want.finish || y.finish === want.finish)) : all[0];
  if (!o) return { job, said: '', open: want ? `${name}: ${want.product}${want.finish ? ` in ${want.finish}` : ''} does not go there. ${n === 'sill' ? `It is a strip for indoors: ${SILL}.` : all.length ? `What does: ${[...new Set(all.map(y => `${y.product.id} (${all.filter(z => z.product === y.product).map(z => z.finish).join(', ')})`))].join('; ')}.` : ''}`.trim() : `${name}: ${noProfile(job, s, d)}` };
  const put = useProduct(job, c, o.product, o.item), next = { ...put.job, surfaces: put.job.surfaces.map(y => y === s ? putDoor(s, x, { side: x.side.side, door: { ...d, profile: put.id } }) : y) };
  return { job: clear(job, next), said: `${name}: ${itemName(o.product, o.item)}${o.item.sku ? `, item ${o.item.sku}` : ''}, ${len(lengthMm(o.item.thickness!))} high for tile ${len(tile.thick)} thick, cut ${len(d.width)} long. ${o.product.about}`, open: '' };
}
const stale = (job: Job, s: Surface, d: Doorway): boolean => { const m = job.materials.find(x => x.id === d.profile), t = tileThere(job, s); return !!m?.product && KNOWN.has(m.product) && !!t && needOf(d) !== 'none' && (!goes(m.thickness, t.thick) || !madeFor(d).includes(m.product)); };
/** Every doorway that needs a transition and has none gets the usual one. */
export function setTransitions(start: Job, c: Catalog): { job: Job; said: string[]; open: string[] } {
  const said: string[] = [], open: string[] = []; let job = start;
  for (const s of start.surfaces) for (const { door } of doorsOf(s)) if (!door.profile || stale(job, s, door)) {
    // One whose tile has changed since keeps its kind and finish, in the new height.
    const m = job.materials.find(x => x.id === door.profile), like = m && offersFor(job, c, s, door).find(o => o.product.id === m.product && m.name.split(', ').includes(o.finish)), r = setTransition(job, c, s.id, door.id, like ? { product: like.product.id, finish: like.finish } : undefined); job = r.job; if (r.said) said.push(r.said); if (r.open) open.push(r.open); }
  return { job, said, open };
}

/** What an outside door leaves to settle: its sill comes with the door, so no product is named. */
const SILL = 'the tile stops at the outside door, and which sill or threshold it meets there is not settled. Find out which sill the door has or gets, how high it stands over the tile, and leave a joint for sealant along it';
const asks = (d: Doorway) => d.next === 'unknown' ? 'nobody has said what floor is on the other side, and how much higher or lower than the tile it is' : 'nobody has said how much higher or lower than the tile the other floor is';
/** “wood, 1/4 in lower”. */
export function nextWords(d: Doorway, units: Job['units']): string {
  const n = d.next === 'outside' ? null : d.lower;
  return `${NEXT_WORDS[d.next]}${d.next === 'unknown' || n === null ? '' : Math.abs(n) < 0.05 ? d.next === 'tile' ? '' : ', level with the tile' : `, ${formatLength(Math.abs(n), units)} ${n > 0 ? 'lower' : 'higher'}`}`;
}
const coverWords = (job: Job, s: Surface): string => { const extra = riseOf(job, s)!.layers.slice(2).flatMap(l => l.what === 'backer board' ? ['board'] : l.what === 'mat' || l.what === 'membrane' ? [l.what] : []); return extra.length ? `tile, mortar and ${extra.join(' and ')}` : 'tile and mortar'; };
/** Why the catalog has nothing for a doorway, in words. */
function noProfile(job: Job, s: Surface, d: Doorway): string {
  const t = tileThere(job, s), len = (mm: number) => formatLength(mm, job.units);
  // From a patio one steps up into the house, over the sill of its outside door: that is as it should be, and no reducer goes there.
  return needOf(d) === 'sill' || s.outdoors && needOf(d) === 'up' ? SILL : needOf(d) === 'up' ? `the next floor is ${len(-d.lower!)} higher than the tile, and no profile of the catalog is made to go up from tile. Plan a threshold or a reducer on that floor, or a thicker build-up under this one`
    : t && d.lower! > t.face + 1 ? `the next floor is ${len(d.lower!)} lower, more than the ${formatCut(t.face, job.units)} that ${coverWords(job, s)} take up, so it is a step down and no profile covers it`
    : `no profile of the catalog for it comes in a height for tile ${t ? len(t.thick) : '?'} thick`;
}

/** What is still open about the doorways of a floor, in words for the user. Nothing while no tile is laid. */
export function doorProblems(job: Job, s: Surface): string[] {
  const doors = doorsOf(s), t = doors.length ? tileThere(job, s) : null; if (!t) return [];
  const len = (mm: number) => formatLength(mm, job.units), end = (text: string) => `${text}.`;
  return doors.flatMap(({ side, door: d }) => {
    const r = riseAt(job, s, { side, door: d })!, lifted = r.raised > LEVEL ? `. The new tile stands ${formatCut(r.over, job.units)} over the bare floor there, ${formatCut(r.raised, job.units)} of it ${bedAt(job, s.id) ? 'sloped mortar bed' : 'self-leveler'}` : '';
    const at = `${d.name} (${side.name.replace(/^Side/, 'side')})`, n = needOf(d), m = d.profile ? job.materials.find(x => x.id === d.profile) : undefined, out: string[] = [];
    if (d.from + d.width > side.length + LEFT_OVER / 25) out.push(`${at} runs past the end of its side, which is ${len(side.length)} long.`);
    if (doors.some(o => o.side.side === side.side && o.door !== d && o.door.from <= d.from && (o.door.from < d.from || doors.findIndex(z => z.door === o.door) < doors.findIndex(z => z.door === d)) && o.door.from + o.door.width > d.from + 1)) out.push(`${at} lies over another doorway of the same side.`);
    if (n === null) out.push(end(`${at}: ${asks(d)}. Until then no transition is on the buying list${lifted}`));
    else if (n !== 'none' && !m) out.push(end(n === 'sill' || n === 'up' || n === 'down' && d.lower! > t.face + 1 ? `${at}: ${noProfile(job, s, d)}${lifted}. Once that is settled, mark it as needing no profile` : `${at}: no transition chosen where the tile meets ${nextWords(d, job.units)}. Choose one under Setting, or say that none is needed${lifted}`));
    else if (m && n !== 'none') {
      if (m.product && KNOWN.has(m.product) && !madeFor(d).includes(m.product)) out.push(end(`${at}: ${m.name} is not the profile for ${nextWords(d, job.units)}. Choose another`));
      if (m.product && KNOWN.has(m.product) && m.thickness && !goes(m.thickness, t.thick)) out.push(end(`${at}: ${m.name} is ${len(m.thickness)} high and the tile is ${len(t.thick)} thick. Choose the height that goes with the tile`));
    }
    return out;
  });
}
/** Doorways of a floor on a sloped bed whose height was entered as if the bed were not there, or whose next floor really lies as high as the bed: the numbers to compare. */
export const liftedDoors = (job: Job, s: Surface): string[] => bedAt(job, s.id) ? doorsOf(s).flatMap(x => {
  const r = riseAt(job, s, x), d = x.door, cut = (mm: number) => formatCut(mm, job.units); if (!r || d.lower === null || d.next === 'outside' || r.over - d.lower <= r.raised + LEVEL) return [];
  return [`${d.name}: the sloped mortar bed brings the new tile to ${cut(r.over)} over the bare floor. The next floor is down as ${nextWords(d, job.units)}, which puts it ${cut(r.over - d.lower)} over the bare floor. Measure whether it lies that high.`];
}) : [];
/** Doorways that need a transition and have none, for the gaps of the buying list. */
export const bareDoors = (job: Job): string[] => job.surfaces.flatMap(s => tileThere(job, s) ? doorsOf(s).filter(({ door: d }) => !d.profile && needOf(d) !== 'none').map(({ door }) => `${s.name}, ${door.name}`) : []);
/** For the installer: what goes into a doorway and what lies past it. `chosen` is false while something is open. */
export function doorWords(job: Job, { side, door: d }: DoorIn): { text: string; chosen: boolean } {
  const len = (mm: number) => formatLength(mm, job.units), m: Material | undefined = job.materials.find(x => x.id === d.profile), n = needOf(d), place = `starts ${len(d.from)} from corner ${side.side + 1}`, next = `${d.next === 'unknown' ? '' : d.next === 'outside' ? '; leads outside' : `; next floor: ${nextWords(d, job.units)}`}${isOpen(d) ? '; an opening without a door' : ''}`;
  return { chosen: !!m || n === 'none', text: `${m ? `${m.name}; cut it ${len(d.width)} long` : n === 'none' ? d.next === 'tile' && !d.plain ? 'the tile goes on, no transition' : d.next === 'outside' ? 'the tile stops at the sill of the outside door' : 'no transition needed' : n === 'sill' ? 'sill of the outside door not settled' : 'transition not decided'}; ${place}${next}` };
}
