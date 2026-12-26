// The user's own kiln with their habits of loading and firing, kept for all jobs together, and what it means for the decorated tile of one job: loads, firings, days, cost.
import { formatLength, type Units } from './units.ts';
import { coneCelsius, firingCost, firingOrder, kilnDays, loadPlan, newKiln, reaches, type Batch, type Firing, type Kiln, type LoadPlan, type Way } from './kiln.ts';
import { methodOf } from './decorPlace.ts';
import type { Artwork, Job, Print } from './job.ts';
import { FormatError } from './schema.ts';
import { newWork, withWork } from './making.ts';
import { plural } from './words.ts';
import { together } from './prints.ts';
import { growth } from '../make/clay.ts';
import { madeFor } from '../make/printFiles.ts';
import { readTests, type TestTile } from './testTiles.ts';

/** All numbers in mm, hours and money, null until the user has typed them. */
export type MyKiln = {
  kiln: Kiln; way: 'flat' | 'setters'; setter: { tiles: number | null; height: number | null; width: number | null; depth: number | null };
  /** Percent of tiles made on top, for breakage and tests. */ spare: number | null; /** Between two tiles on a shelf. */ gap: number | null;
  /** Hours of one firing. */ heat: number | null; cool: number | null; /** What one firing costs. */ cost: number | null;
  /** How the colors tried on test tiles came out (testTiles.ts); what they mean for a job is in fired.ts. */ tests: TestTile[];
};
export const newMyKiln = (): MyKiln => ({ kiln: newKiln('My kiln'), way: 'flat', setter: { tiles: null, height: null, width: null, depth: null }, spare: null, gap: null, heat: null, cool: null, cost: null, tests: [] });

const SHAPES = ['rect', 'round'] as const, CONTROLS = ['manual', 'sitter', 'controller'] as const;
export function readMyKiln(text: string): MyKiln {
  let d: Record<string, unknown>; try { d = JSON.parse(text) as Record<string, unknown>; } catch { throw new FormatError('This file holds no kiln: it is not valid JSON.'); }
  if (typeof d !== 'object' || d === null || typeof d.kiln !== 'object' || d.kiln === null) throw new FormatError('This file holds no kiln.');
  const k = d.kiln as Record<string, unknown>, part = (v: unknown) => (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>, shelf = part(k.shelf), setter = part(d.setter);
  const num = (v: unknown, name: string, least = 0): number | null => { if (v === null || v === undefined) return null; if (typeof v !== 'number' || !Number.isFinite(v) || v < least || v > 1e6) throw new FormatError(`The kiln: ${name} must be a number.`); return v; }, size = (v: unknown, name: string) => num(v, name, 0.1);
  const pick = <T extends string>(v: unknown, all: readonly T[], name: string): T | null => { if (v === null || v === undefined) return null; if (!all.includes(v as T)) throw new FormatError(`The kiln: ${name} must be one of ${all.join(', ')}.`); return v as T; };
  const cone = k.cone === null || k.cone === undefined ? null : String(k.cone); if (cone !== null && coneCelsius(cone) === null) throw new FormatError(`The kiln: “${cone}” is no cone of the Orton chart, such as 06 or 6.`);
  return {
    kiln: { name: typeof k.name === 'string' ? k.name : 'My kiln', shape: pick(k.shape, SHAPES, 'its shape'), width: size(k.width, 'width'), depth: size(k.depth, 'depth'), diameter: size(k.diameter, 'diameter'), height: size(k.height, 'height'), shelf: { width: size(shelf.width, 'width of a shelf'), depth: size(shelf.depth, 'depth of a shelf'), diameter: size(shelf.diameter, 'diameter of a shelf'), thick: size(shelf.thick, 'thickness of a shelf') }, post: size(k.post, 'the posts'), shelves: num(k.shelves, 'the number of shelves', 1), cone, control: pick(k.control, CONTROLS, 'how it is controlled'), volts: num(k.volts, 'volts', 1) },
    way: pick(d.way, ['flat', 'setters'], 'how it is loaded') ?? 'flat', setter: { tiles: num(setter.tiles, 'tiles in a setter', 1), height: size(setter.height, 'height of a setter'), width: size(setter.width, 'width of a setter'), depth: size(setter.depth, 'depth of a setter') },
    spare: num(d.spare, 'spares'), gap: num(d.gap, 'the gap'), heat: num(d.heat, 'hours to heat'), cool: num(d.cool, 'hours to cool'), cost: num(d.cost, 'the cost of a firing'), tests: readTests(d.tests),
  };
}
export const writeMyKiln = (k: MyKiln): string => JSON.stringify({ ofKind: 'tile-kiln', ...k }, null, 2) + '\n';

export type FiringPlan = {
  /** The tiles as they go on a shelf, before spares. */ batches: Batch[]; load: LoadPlan;
  /** Hottest first. */ firings: (Firing & { /** Whether the kiln gets that hot; null when one of the two is not known. */ reached: boolean | null })[];
  /** Still to be typed or read on a label, and what goes wrong. */ missing: string[]; warnings: string[];
  /** Loads with that of the tests. */ rounds: number | null; days: number | null; cost: number | null;
};
/** Tests go through every firing once, before the rest: a load of its own. */
const testLoads = (job: Job, p: Print): number => together(job, p)[0].work?.tests ? 1 : 0;
/** Everything the kiln has to do for one print, a pattern with its border. Nothing is assumed: what is not typed is named as missing. */
export function firingPlan(job: Job, p: Print, my: MyKiln): FiringPlan {
  const bySize = Map.groupBy(together(job, p).flatMap(q => madeFor(job, q)), m => m.size.map(v => v.toFixed(1)).join('x')), len = (mm: number) => formatLength(mm, job.units);
  const batches = [...bySize.values()].map((all): Batch => { const layer = all[0].tiles[0].layer, tile = job.materials.find(m => m.id === layer.material), /* own clay goes in before it has shrunk */ [along, across] = tile && growth(tile) || [1, 1], thick = tile && tile.thickness * (along + across) / 2; return { label: `${len(all[0].size[0])} x ${len(all[0].size[1])}`, width: all[0].size[0] * along, height: all[0].size[1] * across, ...thick ? { thick } : {}, count: all.reduce((t, m) => t + m.tiles.length, 0) }; });
  const { setter } = my, way: Way = my.way === 'flat' ? { kind: 'flat' } : { kind: 'setters', tiles: setter.tiles, height: setter.height, ...setter.width !== null && setter.depth !== null ? { footprint: [setter.width, setter.depth] as [number, number] } : {} };
  const spare = together(job, p)[0].work?.spare ?? my.spare, load = loadPlan(my.kiln, batches, (spare ?? 0) / 100, way, my.gap ?? 0), missing = [...load.missing]; if (spare === null) missing.push('how many spares you make (percent)'); if (my.gap === null) missing.push('the gap between two tiles on the shelf');
  const plan = p.firings ?? [], { order, warnings } = firingOrder(plan), firings = order.map(f => ({ ...f, reached: f.cone ? reaches(my.kiln, f.cone) : null }));
  if (!plan.length) missing.push('the firings, each with the cone on the label of its color or glaze'); if (my.kiln.cone === null) missing.push('the highest cone of the kiln');
  const ready = spare !== null && my.gap !== null ? load.loads === null ? null : load.loads + testLoads(job, p) : null;
  return { batches, load, firings, missing, warnings: [...warnings, ...firings.filter(f => f.reached === false).map(f => `${f.what} needs cone ${f.cone}, and your kiln goes to cone ${my.kiln.cone} at most.`)], rounds: ready, days: plan.length ? kilnDays(ready, plan.length, my.heat, my.cool) : null, cost: plan.length ? firingCost(ready, plan.length, my.cost) : null };
}
/** Whether this print is made in an own kiln. */
export const inOwnKiln = (p: Print): boolean => !!methodOf(p)?.ownKiln;
export const kilnPrints = (job: Job): Print[] => (job.prints ?? []).filter(p => inOwnKiln(p) && together(job, p)[0] === p);

const FIRING_LINE = 'kiln-firings';
/** All firings of the job, and what they cost by the user's own price for one; null while a number for it is missing. */
export function jobFirings(job: Job, my: MyKiln): { firings: number; cost: number } | null {
  const plans = kilnPrints(job).map(p => firingPlan(job, p, my)); if (!plans.length || plans.some(p => p.cost === null)) return null;
  return { firings: plans.reduce((t, p) => t + p.rounds! * p.firings.length, 0), cost: Math.round(plans.reduce((t, p) => t + p.cost!, 0) * 100) / 100 };
}
/** What the estimate has for the firings now; null when it has none. */
export const firingInEstimate = (job: Job): number | null => job.offer.lines.find(l => l.id === FIRING_LINE)?.amount ?? null;
/** The firings as one line of the estimate, in place of the one put there before. The same job when their cost is not known. */
export function estimateFirings(job: Job, my: MyKiln): Job {
  const now = jobFirings(job, my); if (!now) return job;
  const line = { id: FIRING_LINE, text: `Firing the decorated tile, ${plural(now.firings, 'firing')}`, amount: now.cost, optional: false }, had = job.offer.lines.some(l => l.id === FIRING_LINE);
  return { ...job, offer: { ...job.offer, lines: had ? job.offer.lines.map(l => l.id === FIRING_LINE ? { ...line, optional: l.optional } : l) : [...job.offer.lines, line] } };
}

/** Loads and hours taken over into the job, for its work plan and spares, because the kiln itself is kept outside it. The same job when nothing changes. */
export function withKiln(job: Job, my: MyKiln): Job {
  let next = job;
  for (const p of kilnPrints(job)) {
    const work = p.work ?? newWork(); if (work.by === 'shop') continue;
    const { load } = firingPlan(job, p, my), kiln = load.loads !== null && my.heat !== null && my.cool !== null ? { loads: load.loads, hours: my.heat + my.cool } : /* A kiln that is not filled in here says nothing about the one the job was planned with. */ work.kiln, spare = work.spare ?? my.spare;
    if (!p.work || work.spare !== spare || JSON.stringify(work.kiln) !== JSON.stringify(kiln)) next = withWork(next, p.id, { spare, kiln });
  }
  return next;
}

/** The kiln in a few words. */
export function kilnLine({ kiln: k }: MyKiln, units: Units): string {
  const len = (mm: number | null) => mm === null ? '?' : formatLength(mm, units);
  return k.shape === null ? 'Not filled in yet.' : `${k.name}: ${k.shape === 'round' ? `round, ${len(k.diameter)}` : `${len(k.width)} x ${len(k.depth)}`} and ${len(k.height)} high inside, ${k.shelves ?? '?'} shelves of ${k.shape === 'round' ? len(k.shelf.diameter) : `${len(k.shelf.width)} x ${len(k.shelf.depth)}`}, to cone ${k.cone ?? '?'}.`;
}

/** The plain colors of a drawing, as they stand in it, most used first. Empty for a photo or scan. */
export function colorsOf(a: Artwork): string[] {
  if (a.kind !== 'svg') return [];
  const all = new Map<string, number>(), long = (c: string) => { const h = c.toLowerCase(); return h.length === 4 ? `#${[...h.slice(1)].map(x => x + x).join('')}` : h.slice(0, 7); };
  for (const [, c] of a.data.matchAll(/(?:fill|stroke|stop-color)\s*[=:]\s*["']?\s*(#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3})\b)/gi)) { const q = long(c); all.set(q, (all.get(q) ?? 0) + 1); }
  return [...all].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1)).map(([c]) => c);
}
