// Metal shelves that are held in the grout joints: in a corner of a shower or across a niche, at a joint of the tile, on the buying list with their item number.
import { lengthMm, type Item, type Product } from './catalog.ts';
import { courses } from './courses.ts';
import { readInside, tileAt } from './fitted.ts';
import { area, bounds, intersect, poly, rect } from './geometry.ts';
import { newId, type FieldLayer, type Job, type Surface, type Thing } from './job.ts';
import { asPart, itemName, type Catalog } from './products.ts';
import { nookAt, type End } from './seats.ts';
import { findSurface, toRoom } from './surface.ts';
import { faceOf, onSurface } from './things.ts';
import { formatLength, inches, tidy } from './units.ts';

/** Shelves of the catalog the app can place. `end`: how wide a corner shelf still is at its far end (mm), from the same page as its size. */
const SHELVES: Record<string, { in: 'corner' | 'niche'; end: number }> = {
  'schluter-shelf-e-triangular': { in: 'corner', end: 0 }, 'schluter-shelf-e-pentagonal': { in: 'corner', end: 75 }, 'schluter-shelf-e-quadrilateral': { in: 'corner', end: 62 }, 'schluter-shelf-n': { in: 'niche', end: 0 },
};
/** mm: the tabs of a corner shelf stand in the joint (page 160 of Schluter's price list). */
const TAB = 2;
/** mm: how much wider than the shelf a niche may be. Our own choice: Schluter makes it for niches of 12 in (305 mm). */
const PLAY = 8;
/** Ours to start from. */
export const usualUp = (job: Job) => job.units === 'in' ? inches(44) : 1100;

export type ShelfChoice = { p: Product; i: Item; in: 'corner' | 'niche' };
export const shelfChoices = (c: Catalog, where: 'corner' | 'niche'): ShelfChoice[] => c.products.flatMap(p => SHELVES[p.id]?.in === where ? p.items.map(i => ({ p, i, in: where })) : []);
/** The first word of an item's name is its pattern, the rest its finish. */
export const designOf = (i: Item) => { const [design, finish = ''] = i.name.split(', '); return { design, finish }; };

/** The level joint of the tile nearest to a height in the room, or null where the tile has none. */
function jointNear(job: Job, l: FieldLayer | undefined, z: number): number | null { const c = l && courses(job, l); return c ? c.z + Math.round((z - c.z) / c.pitch) * c.pitch : null; }

export type Shelved = { job: Job; thing: string; notes: string[] };
type Where = { surface: string; /** A corner of the wall, or a niche in it. */ at: End | { opening: string }; /** Above the foot of the wall; left out, a usual height, or the middle of the niche. */ up?: number };
/** Puts a shelf in, at the joint nearest to the height asked for. Throws, in words, when it cannot be there. */
export function addShelf(job: Job, c: Catalog, { surface, at, up }: Where, { p, i, in: kind }: ShelfChoice): Shelved {
  const wall = findSurface(job, surface), f = (n: number) => formatLength(n, job.units), [w, d] = i.size!.map(x => tidy(lengthMm(x!))), h = tidy(lengthMm(i.thickness ?? '5/32 in')), notes: string[] = [];
  let on: Surface, x: number, z: number, layer: FieldLayer | undefined;
  if (typeof at === 'object') {
    if (kind !== 'niche') throw new Error(`${p.name} is made for a corner, not for a niche.`);
    const o = wall.openings.find(q => q.id === at.opening), is = o && readInside(job, wall, o); if (!o || !is || is === 'other' || !is.ids.has('back')) throw new Error(`${o?.name ?? 'It'} is no niche with an inside as the app builds it.`);
    const wide = is.box.x1 - is.box.x0; if (wide < w - 1 || wide > w + PLAY) throw new Error(`${p.name} is ${f(w)} wide and made for a niche of 12 in; ${o.name} is ${f(wide)}.`);
    if (d > is.depth + 1) throw new Error(`${p.name} is ${f(d)} deep, and ${o.name} only ${f(is.depth)}.`);
    on = findSurface(job, is.ids.get('back')!); const b = bounds([on.outline]), low = toRoom(on, [0, b.y0])[2], high = toRoom(on, [0, b.y1])[2], want = up === undefined ? (low + high) / 2 : toRoom(wall, [0, bounds([wall.outline]).y0 + up])[2];
    layer = tileAt(job, on, [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]); z = jointNear(job, layer, want) ?? want; x = b.x0 + (b.x1 - b.x0 - w) / 2;
    if (z < low + 50 || z > high - 50) throw new Error(`No joint of the tile leaves room above and below a shelf in ${o.name}.`);
    if (o.ready && c.products.find(q => q.id === o.ready!.product)?.items.some(q => q.sku === o.ready!.item && /shel/.test(q.name))) notes.push('A shelf comes with this ready-made niche. Leave one of the two out.');
  } else {
    if (kind !== 'corner') throw new Error(`${p.name} is made for a niche, not for a corner.`);
    const n = nookAt(job, wall, at); if (!n) throw new Error(`At the ${at} end of ${wall.name} no plumb wall meets it in an inside corner near to square.`);
    const want = toRoom(wall, [0, bounds([wall.outline]).y0 + (up ?? usualUp(job))])[2], spot = onSurface(wall, [n.at[0], n.at[1], want]);
    layer = tileAt(job, wall, [spot[0] + (at === 'left' ? d : -d), spot[1]]); z = jointNear(job, layer, want) ?? want; on = n.right; x = onSurface(on, [n.at[0], n.at[1], z])[0] + faceOf(job, n.left);
    for (const [s, from, long] of [[n.right, x, w], [n.left, onSurface(n.left, [n.at[0], n.at[1], z])[0] - d, d]] as const) {
      const y = onSurface(s, [n.at[0], n.at[1], z])[1], own = [poly(rect(from, y - 5, long, 10))], hit = s.openings.find(o => area(intersect(own, [poly(o.outline)])) > 1); if (hit) throw new Error(`It would run into ${hit.name} in ${s.name}.`);
      if (area(intersect(own, [poly(s.outline)])) < long * 10 - 50) throw new Error(`${s.name} is not long or high enough for it there.`);
    }
  }
  if (!layer) notes.push('There is no tile yet, so it is not set to a joint. Lay the tile and put it in again.');
  else if (jointNear(job, layer, z) === null) notes.push('This tile has no level joints all along, so the shelf is where you asked and its joint has to be cut.');
  else notes.push('It lies in a level joint of the tile. Move the rows and it has to be put in again.');
  if (layer && kind === 'corner' && layer.joint < TAB) notes.push(`Its tabs are 3/32 in thick, and the joint is ${f(layer.joint)}.`);
  const [px, py, pz] = toRoom(on, [x, onSurface(on, [on.place.x, on.place.y, z])[1] - h / 2], faceOf(job, on)), name = `${kind === 'niche' ? 'Niche shelf' : 'Corner shelf'}, ${wall.name}`, had = job.parts.find(q => q.product === p.id && q.sku === i.sku);
  const part = had?.id ?? newId(`${p.maker} ${i.sku}`, job.parts.map(q => q.id)), t: Thing = { id: newId(name, job.things.map(q => q.id)), name, kind: kind === 'niche' ? 'shelf' : 'corner-shelf', at: { x: tidy(px), y: tidy(py), z: tidy(pz) }, size: [w, d, h], turnDeg: on.place.turnDeg, color: i.color!, finish: 'satin', part, ...kind === 'corner' ? { end: SHELVES[p.id].end } : {} };
  return { job: countShelves({ ...job, things: [...job.things, t], parts: had ? job.parts : [...job.parts, asPart(c, p, i, part, 1, DRAWN)] }), thing: t.id, notes };
}
const DRAWN = 'On the drawing: ', isShelf = (t: Thing) => t.kind === 'shelf' || t.kind === 'corner-shelf';
/** As many on the buying list as are drawn, each with its place. Call it when shelves were moved or taken away. */
export function countShelves(job: Job): Job {
  if (!job.parts.some(p => SHELVES[p.product] && p.note.startsWith(DRAWN))) return job;
  const floor = Math.min(...job.surfaces.filter(s => s.type === 'floor').flatMap(s => s.outline.map(p => toRoom(s, p)[2])));
  return { ...job, parts: job.parts.flatMap(p => {
    if (!SHELVES[p.product] || !p.note.startsWith(DRAWN)) return [p];
    const all = job.things.filter(t => t.part === p.id); return all.length ? [{ ...p, count: all.length, note: DRAWN + all.map(t => t.name + (Number.isFinite(floor) ? `, ${formatLength(t.at.z - floor, job.units)} above the lowest floor` : '')).join('; ') }] : [];
  }) };
}
export const shelvesIn = (job: Job): Thing[] => job.things.filter(isShelf);
export const takeShelf = (job: Job, id: string): Job => { const t = job.things.find(x => x.id === id); if (!t || !isShelf(t)) throw new Error(`There is no shelf “${id}”.`); return countShelves({ ...job, things: job.things.filter(x => x !== t) }); };
export const shelfName = (x: ShelfChoice) => `${x.p.maker} ${itemName(x.p, x.i)}`;
