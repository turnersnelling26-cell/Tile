// Fingerprints: short texts that change when a design does, so the app can tell that what was approved, or shown in a picture, is
// no longer what the job says. They find changes; they do not prove that a file was not tampered with.
import { coverColor } from './fixtures.ts';
import type { Approval, Artwork, Job, Material, Surface } from './job.ts';
import { layoutSurface, type SurfaceLayout } from './layout.ts';
import type { Ring } from './geometry.ts';
import { crossed } from './surface.ts';

/** 64 bits of the text, by the public-domain cyrb53 method (without cutting its result to 53 bits). */
export function fingerprint(text: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ a >>> 16, 2246822507) ^ Math.imul(b ^ b >>> 13, 3266489909);
  b = Math.imul(b ^ b >>> 16, 2246822507) ^ Math.imul(a ^ a >>> 13, 3266489909);
  return [b, a].map(n => (n >>> 0).toString(16).padStart(8, '0')).join('');
}

/** To 0.01 mm. Real sizes often end in a round number of hundredths and a half, where noise in the last digit would tip the rounding:
 *  the small shift keeps them clear of that. */
const near = (v: number) => Math.round((v + 0.00317) * 100);
/** An outline from its lowest corner on, so it does not matter where the drawing of it started. */
function ringText(r: Ring): string {
  const p = r.map(([x, y]) => [near(x), near(y)]);
  let first = 0;
  p.forEach((q, i) => { if (q[0] < p[first][0] || (q[0] === p[first][0] && q[1] < p[first][1])) first = i; });
  return [...p.slice(first), ...p.slice(0, first)].join(' ');
}

/** What a material is and looks like, without its price, source and what a pack holds. */
const product = ({ name, maker, type, shape, size, point, thickness, color, finish, variation, veins, relief, marks, bumps, surface, edge, grain, sku, motif }: Material) => ({ name, maker, ...(sku ? { sku } : {}), type, shape, size, ...(point ? { point } : {}), thickness, color, finish, variation, veins, relief, ...(marks ? { marks } : {}), ...(bumps ? { bumps } : {}), ...(surface ? { surface } : {}), ...(edge ? { edge } : {}), ...(grain === 'any' ? {} : { grain }), ...(motif ? { motif } : {}) });
const productOf = (job: Job, id: string | null) => { const m = job.materials.find(x => x.id === id); return m ? product(m) : null; };

const artMarks = new WeakMap<object, string>();
/** A picture is large and does not change, so its fingerprint is worked out once. */
export const artMark = (a: Artwork): string => artMarks.get(a) ?? (artMarks.set(a, fingerprint(a.data)), artMarks.get(a)!);
/** What lies on the tile of these layers. */
export const printsMark = (job: Job, layers: string[]) => (job.prints ?? []).filter(p => p.layers.some(l => layers.includes(l))).map(({ id: _, name: __, art, ...p }) => [artMark(job.artworks!.find(a => a.id === art)!), p]);

/** The fingerprint of one surface as it will be built: every piece, what it is made of, and what holds, fills and trims it. */
export function surfaceMark(job: Job, s: Surface, layout: SurfaceLayout): string {
  const made = new Map<Material, string>(), of = (m: Material) => made.get(m) ?? (made.set(m, fingerprint(JSON.stringify(product(m)))), made.get(m)!);
  const pieces = layout.layers.flatMap(l => l.pieces.map(p => `${of(p.material)}${p.turn ? ` turned ${p.turn}` : ''} ${[p.shape.outer, ...p.shape.holes].map(ringText).join('/')}`)).sort();
  const layers = layout.layers.map(({ layer: l }) => JSON.stringify([productOf(job, l.grout), productOf(job, l.mortar), l.joint, l.bed, l.groutRecess, ...(l.type === 'field' && l.trim ? [productOf(job, l.trim.strip), l.trim.shows] : [])])).sort();
  const setting = [s.type, s.substrate, productOf(job, s.waterproofing), s.movementJoints.map(j => [j.runs, j.at, j.width, productOf(job, j.sealant), ...j.profile ? [productOf(job, j.profile)] : []]),
    s.edges.map(e => JSON.stringify([e.opening, e.side, productOf(job, e.sealant), e.strips.map(id => productOf(job, id)), e.free, e.against, e.laps, ...e.doors?.length ? [e.doors.map(d => [d.from, d.width, d.next, d.lower, productOf(job, d.profile), d.plain])] : []])).sort()];
  const prints = printsMark(job, job.layers.filter(l => l.surface === s.id).map(l => l.id));
  return fingerprint(JSON.stringify([...prints.length ? [prints] : [], ringText(s.outline), s.openings.map(o => ringText(o.outline)).sort(), setting, layers, pieces]));
}

/** The fingerprint of every surface with something laid on it; null where it cannot be laid out. */
export function jobMarks(job: Job): Map<string, string | null> {
  return new Map(job.surfaces.filter(s => job.layers.some(l => l.surface === s.id)).map(s => {
    if (crossed(job, s)) return [s.id, null];
    try { return [s.id, surfaceMark(job, s, layoutSurface(job, s.id))]; } catch { return [s.id, null]; }
  }));
}

/** Trim that takes the place of tile along an edge (caps.ts): it is seen, unlike a profile there. */
const capped = (job: Job) => job.surfaces.flatMap(s => s.edges.flatMap(e => !e.free ? [] : e.strips.flatMap(id => { const m = job.materials.find(x => x.id === id); return m?.covers ? [[s.id, e.opening, e.side, m.covers, m.thickness, m.color, m.finish]] : []; })));
const shows = (g: NonNullable<Job['glass']>[number]) => !!g.height && !!g.use && g.use !== 'none';
/** The fingerprint of everything a picture shows. It is taken from what was entered, not from the pieces, so it is quick. */
export function sceneMark(job: Job): string {
  const surfaces = job.surfaces.map(({ outline, openings, place, color, edges, movementJoints, type }) => ({ type, outline, openings: openings.map(o => [o.type, o.outline]), place, color, corners: edges.filter(e => e.against || e.laps !== null).map(e => [e.opening, e.side, e.against, e.laps]), movementJoints }));
  // Fields that say nothing are left out, so that pictures from before there were such fields stay up to date. How tile is bought does not show.
  const layers = job.layers.map(({ name: _, ...l }) => l.type !== 'field' ? l.type === 'mosaic' && !l.shades.length ? { ...l, shades: undefined } : l : { ...l, trim: l.trim ?? undefined, mix: l.mix ?? undefined, swaps: l.swaps.length ? l.swaps : undefined, turns: l.turns?.length ? l.turns : undefined, soldAs: undefined }), named = JSON.stringify(layers);
  return fingerprint(JSON.stringify([surfaces, named, job.materials.filter(m => named.includes(`"${m.id}"`)).map(({ name: _, maker: __, ...look }) => [look.id, look.shape, look.size, look.thickness, look.color, look.finish, look.variation, look.veins, look.relief, ...look.point ? [look.point] : [], ...look.marks || look.bumps ? [{ marks: look.marks, bumps: look.bumps }] : [], ...look.surface || look.edge ? [{ surface: look.surface, edge: look.edge }] : [], ...look.motif ? [{ motif: look.motif }] : []]),
    { ...job.lighting, lamps: job.lighting.lamps.map(({ name: _, ...l }) => l) }, ...job.things.length ? [job.things.map(({ name: _, id: __, part: ___, ...t }) => t)] : [], ...job.room ? [{ room: job.room }] : [], ...coverColor(job) ? [{ cover: coverColor(job) }] : [], ...job.prints?.length ? [{ prints: printsMark(job, job.layers.map(l => l.id)) }] : [], /* glass made to measure that is drawn (madePanes) */ ...job.glass?.some(shows) ? [{ glass: job.glass.filter(shows).map(g => [g.surface, g.side, g.use, g.height, g.pane, g.from, g.hinge, g.widths?.bottom, g.rim, g.metal]) }] : [], ...capped(job).length ? [{ caps: capped(job) }] : []]));
}

export type Standing = { surface: string; name: string; /** new: laid after the approval, or not part of it. broken: it cannot be laid out now. */ state: 'same' | 'changed' | 'gone' | 'new' | 'broken' };
/** Each surface of the job compared with what was approved. */
export function standing(job: Job, approval: Approval, marks = jobMarks(job)): Standing[] {
  const nameOf = (id: string) => job.surfaces.find(s => s.id === id)?.name;
  return [...approval.surfaces.map(({ surface, name, mark }): Standing => {
    const now = marks.get(surface);
    return { surface, name: nameOf(surface) ?? name, state: now === undefined ? 'gone' : now === null ? 'broken' : now === mark ? 'same' : 'changed' };
  }), ...[...marks.keys()].filter(id => !approval.surfaces.some(s => s.surface === id)).map((id): Standing => ({ surface: id, name: nameOf(id)!, state: 'new' }))];
}
/** Everything that was agreed to: the approvals, and each change order the client said yes to, as an approval of the job with that change. */
export const agreements = (job: Job): Approval[] => [...job.approvals, ...(job.orders ?? []).filter(o => o.state === 'agreed').map((o): Approval => ({ id: o.id, by: o.settled?.by ?? '', role: 'client', on: o.settled?.on ?? o.on, note: `Change order ${o.number}`, surfaces: o.surfaces, total: null, job: o.job }))];
/** The latest approval of a surface by each kind of person, when the surface is no longer as they saw it. */
export function outdated(job: Job, surface: string, mark: string): Approval[] {
  const latest = new Map<Approval['role'], Approval>();
  for (const a of agreements(job)) if (a.surfaces.some(s => s.surface === surface) && a.on >= (latest.get(a.role)?.on ?? '')) latest.set(a.role, a);
  return [...latest.values()].filter(a => a.surfaces.find(s => s.surface === surface)!.mark !== mark);
}
