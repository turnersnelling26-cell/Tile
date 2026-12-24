// Mortar, sealant, waterproofing and trim for the sample jobs. What packs hold and cost is made up: no real product or shop.
import { sealAll } from '../src/core/edges.ts';
import { decideCorners, edgeAt, meetings, metBy, sidesOf, withEdge } from '../src/core/sides.ts';
import type { Job, Material } from '../src/core/job.ts';
import { newMaterial } from '../src/core/starter.ts';
import { inches, SQFT_MM2 } from '../src/core/units.ts';

const source = 'Made up for the sample job.';
const make = (type: 'mortar' | 'sealant' | 'waterproofing' | 'strip', id: string, name: string, pack: Partial<Material['pack']>, amount: number, more: Partial<Material> = {}): Material => {
  const m = newMaterial(type);
  return { ...m, id, name, pack: { ...m.pack, ...pack }, price: { amount, per: 'pack' }, source, ...more };
};

/** What a pack of a material holds and costs. */
export function sell(job: Job, id: string, pack: Partial<Material['pack']>, amount: number, per: NonNullable<Material['price']>['per']): void {
  const m = job.materials.find(x => x.id === id)!;
  Object.assign(m, { pack: { ...m.pack, ...pack }, price: { amount, per }, source });
}
/** Prices for the stones of an inlay, all sold by the 24 x 24 in tile. */
export const sellStones = (job: Job): void => job.materials.filter(m => m.id.startsWith('stone-')).forEach((m, i) => sell(job, m.id, { pieces: 1 }, 48 + 6 * (i % 5), 'pack'));

/** Beds all tile, waterproofs what gets wet, seals every corner, and adds a trim material to use. */
export function addSetting(job: Job, substrate: string): void {
  job.materials.push(make('mortar', 'sample-mortar', 'Tile mortar', { area: 60 * SQFT_MM2 }, 32), make('sealant', 'sample-sealant', 'Matching sealant', { litres: 0.3 }, 14),
    make('strip', 'sample-trim', 'Metal edge trim', {}, 21, { size: [inches(98.5), inches(3 / 8)] }));
  for (const l of job.layers) l.mortar = 'sample-mortar';
  for (const s of job.surfaces) if (job.layers.some(l => l.surface === s.id)) s.substrate = substrate;
  if (job.surfaces.some(s => s.wet)) {
    job.materials.push(make('waterproofing', 'sample-membrane', 'Liquid waterproofing', { area: 100 * SQFT_MM2 }, 165), make('strip', 'sample-band', 'Waterproofing band', { kind: 'roll' }, 28, { size: [inches(394), inches(5)] }));
    for (const s of job.surfaces) if (s.wet) s.waterproofing = 'sample-membrane';
  }
  job.surfaces = decideCorners(job);
  job.surfaces = sealAll(job, 'sample-sealant');
  // Band in every inside corner of the wet surfaces, entered on one of the two.
  const all = meetings(job);
  for (const s of job.surfaces.filter(x => x.wet)) for (const x of sidesOf(s)) if (all.some(m => m.corner === 'inside' && m.one.surface.id === s.id && m.one.opening === null && !x.opening && m.one.side === x.side && m.other.surface.wet)) s.edges = withEdge(x, { strips: [...edgeAt(x).strips, 'sample-band'] });
}
/** Trim along some sides of a surface, or all round one of its openings. Where tile laps over the next, 1/8 in of the trim shows. */
export function addTrim(job: Job, surface: string, sides: number[], opening: string | null = null): void {
  const s = job.surfaces.find(x => x.id === surface)!;
  for (const side of sides) s.edges = withEdge(sidesOf(s).find(x => (x.opening?.id ?? null) === opening && x.side === side)!, { strips: ['sample-trim'], free: metBy(sidesOf(s).find(x => (x.opening?.id ?? null) === opening && x.side === side)!, meetings(job)).length === 0, ...(edgeAt(sidesOf(s).find(x => (x.opening?.id ?? null) === opening && x.side === side)!).laps === null ? {} : { laps: inches(1 / 8) }) });
}
