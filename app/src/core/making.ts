// What it takes to make the painted or printed tile of a job: blanks for tests and spares, hours, cost, and by when to begin so that it is there when the wall is tiled.
// Every number is typed by the user or comes from their own kiln. What is not typed is named and never guessed. The paper and the screen say the same words, from here.
import { methodOf } from './decorPlace.ts';
import type { FieldLayer, Job, Print, WorkPlan } from './job.ts';
import { layoutSurface } from './layout.ts';
import { decorated, layersOf, together } from './prints.ts';
import { plural } from './words.ts';

export type Work = NonNullable<Print['work']>;
export const newWork = (by: Work['by'] = 'self'): Work => ({ by, tests: null, spare: null, artwork: null, each: null, rate: null, colors: null, price: null, days: null, kiln: null });
/** A pattern and its border are made together, so one of them speaks for both. */
export const madePrints = (job: Job): Print[] => (job.prints ?? []).filter(p => together(job, p)[0] === p && layersOf(job, p).length > 0);
/** Changes what is typed for a print, or for the one that speaks for it. */
export function withWork(job: Job, id: string, patch: Partial<Work>): Job {
  const p = job.prints?.find(p => p.id === id); if (!p) return job; const head = together(job, p)[0], work = { ...head.work ?? newWork(methodOf(head) && !methodOf(head)!.ownKiln ? 'shop' : 'self'), ...patch };
  return { ...job, prints: job.prints!.map(q => q.id === head.id ? { ...q, work } : q) };
}
/** The tiles that carry it, by the product they are painted on. A cut one starts as a whole blank too. */
export function blanksOf(job: Job, p: Print): Map<string, number> {
  const seen = new Map<string, Set<string>>();
  for (const q of together(job, p)) for (const l of layersOf(job, q)) for (const d of decorated(job, q, l)) { const all = seen.get(d.piece.material.id) ?? new Set<string>(); all.add(`${l.id}/${d.piece.tile}`); seen.set(d.piece.material.id, all); }
  return new Map([...seen].map(([id, all]) => [id, all.size]));
}
const extraOf = (count: number, percent: number | null): number => Math.ceil(+(count * (percent ?? 0) / 100).toFixed(6));
/** Blanks to buy beside the tile that is laid. Tests are made on the tile most of the picture lies on. */
export function moreBlanks(job: Job): Map<string, { count: number; why: string[] }> {
  const out = new Map<string, { count: number; why: string[] }>();
  for (const p of madePrints(job)) {
    if (!p.work || p.work.by === 'shop' && !p.work.tests && !p.work.spare) continue;
    const by = [...blanksOf(job, p)].sort((a, b) => b[1] - a[1]);
    by.forEach(([id, n], i) => {
      const tests = i ? 0 : p.work!.tests ?? 0, spare = extraOf(n, p.work!.spare), was = out.get(id) ?? { count: 0, why: [] }; if (!tests && !spare) return;
      out.set(id, { count: was.count + tests + spare, why: [...was.why, `${plural(tests + spare, 'blank')} more for ${p.name}: ${[tests ? `${tests} for tests` : '', spare ? `${plural(spare, 'spare')} for what is lost in making` : ''].filter(Boolean).join(' and ')}.`] });
    });
  }
  return out;
}

/** Ways that begin with tile that has no glaze yet, so that it cannot be the finished tile round it. */
const RAW = ['glaze-paint', 'raised-line', 'screen'];
/** What the buying list has to say about tile that is decorated: which blank it has to be, and that plain tile beside it is another product. */
export function blankNotes(job: Job): Map<string, string[]> {
  const out = new Map<string, string[]>(), laid = (id: string) => job.layers.filter(l => l.type === 'field' && l.material === id);
  for (const p of madePrints(job)) {
    const m = methodOf(p); if (!m) continue; if (p.work?.by === 'shop') { for (const [id, n] of blanksOf(job, p)) out.set(id, [...out.get(id) ?? [], `${plural(n, 'tile')} of it ${n === 1 ? 'carries' : 'carry'} ${p.name} and ${n === 1 ? 'is' : 'are'} made by a shop. ${m.id === 'ceramic-ink' ? m.blank : 'Ask whether the shop brings the blanks: then order that many less.'}`]); continue; }
    for (const [id, n] of blanksOf(job, p)) {
      const on = new Set(together(job, p).flatMap(q => layersOf(job, q).map(l => l.id))), all = new Set(laid(id).filter(l => !on.has(l.id)).map(l => l.id)), some = all.size > 0 || together(job, p).some(q => q.tiles !== null || q.lies === 'across' && q.repeat === 'none') && layersOf(job, p).some(l => (tilesOn(job, l) ?? 0) > n);
      out.set(id, [...out.get(id) ?? [], `${plural(n, 'tile')} of it ${n === 1 ? 'is' : 'are'} the ${n === 1 ? 'blank' : 'blanks'} for ${p.name}. ${m.blank}`, ...some && RAW.includes(m.id) ? ['The plain tile beside the picture is this product too. Glaze and fire it with the rest, or lay it as a finished tile of its own, and hold the two whites side by side first.'] : []]);
    }
  }
  return out;
}
const tilesOn = (job: Job, l: FieldLayer): number | undefined => { const own = layoutSurface(job, l.surface).layers.find(x => x.layer.id === l.id)?.pieces; return own && new Set(own.map(x => x.tile)).size; };

export type Making = {
  p: Print; work: Work | null; /** Tiles on the wall, and all that are made with tests and spares. */ tiles: number; made: number;
  /** Hours by hand; hours the kiln is hot or cooling, day and night; null while something for them is not typed. */ hands: number | null; kiln: number | null;
  /** All that is typed as cost, without the firings, which have a line of their own (myKiln.ts). */ cost: number | null; /** In words, what is still to be typed. */ missing: string[];
};
export function makingOf(job: Job, p: Print): Making {
  const work = p.work ?? null, tiles = [...blanksOf(job, p).values()].reduce((a, b) => a + b, 0), missing: string[] = [], method = methodOf(p);
  if (!method) missing.push('how it is made');
  if (!work) return { p, work, tiles, made: tiles, hands: null, kiln: null, cost: null, missing: [...missing, 'who makes the tiles, and how long that takes'] };
  const made = tiles + (work.tests ?? 0) + [...blanksOf(job, p).values()].reduce((t, n) => t + extraOf(n, work.spare), 0), need = <T>(v: T | null, words: string): T | null => { if (v === null) missing.push(words); return v; };
  if (work.by === 'shop') { need(work.price, 'what the shop asks'); need(work.days, 'how many days the shop takes'); return { p, work, tiles, made, hands: work.artwork ?? 0, kiln: null, cost: work.price === null ? null : cents(work.price + (work.artwork ?? 0) * (work.rate ?? 0)), missing: work.artwork && work.rate === null ? [...missing, 'what an hour of your work costs'] : missing }; }
  need(work.tests, 'how many tiles you make as tests'); need(work.spare, 'how many spares you make'); need(work.artwork, 'hours for artwork and tests'); need(work.each, 'minutes for one tile'); need(work.rate, 'what an hour of your work costs'); need(work.colors, 'what colors and decals cost');
  const hands = work.artwork === null || work.each === null ? null : +(work.artwork + work.each * made / 60).toFixed(2), rounds = p.firings?.length ?? 0;
  if (method?.ownKiln && (!rounds || !work.kiln)) missing.push(rounds ? 'loads and hours of your kiln' : 'the firings');
  // Tests go through every firing once, before the rest.
  const kiln = method && !method.ownKiln ? 0 : rounds && work.kiln ? (work.kiln.loads + (work.tests ? 1 : 0)) * rounds * work.kiln.hours : null;
  return { p, work, tiles, made, hands, kiln, cost: hands === null || work.rate === null || work.colors === null ? null : cents(hands * work.rate + work.colors), missing };
}
const cents = (n: number) => Math.round(n * 100) / 100;

const LINE = 'made-tile-';
/** The line of the estimate for making the tiles of a print; null while its cost is not known. */
const lineOf = (m: Making) => m.cost === null ? null : { id: `${LINE}${m.p.id}`.slice(0, 60), text: m.work!.by === 'shop' ? `Tile printed by a shop: ${m.p.name}, ${plural(m.tiles, 'tile')}` : `Painting or printing the tile: ${m.p.name}, ${plural(m.tiles, 'tile')}`, amount: m.cost, optional: false };
/** What the estimate says now for a print; null when nothing. */
export const makingInEstimate = (job: Job, p: Print): number | null => job.offer.lines.find(l => l.id === `${LINE}${p.id}`.slice(0, 60))?.amount ?? null;
/** The making of every print whose cost is known as a line of its own, in place of the one put there before. A line whose print is gone goes too. */
export function estimateMaking(job: Job): Job {
  const all = madePrints(job).map(p => makingOf(job, p)), lines = all.flatMap(m => lineOf(m) ?? []), there = new Set(madePrints(job).map(p => `${LINE}${p.id}`.slice(0, 60)));
  const kept = job.offer.lines.filter(l => !l.id.startsWith(LINE) || there.has(l.id)).map(l => { const now = lines.find(x => x.id === l.id); return now ? { ...now, optional: l.optional } : l; });
  const next = [...kept, ...lines.filter(l => !kept.some(k => k.id === l.id))]; return JSON.stringify(next) === JSON.stringify(job.offer.lines) ? job : { ...job, offer: { ...job.offer, lines: next } };
}
/** Prints of which the estimate says nothing, or something else than what is worked out now, in words. */
export const makingStale = (job: Job): string[] => job.offer.lines.length || job.offer.labor.length ? madePrints(job).flatMap(p => { const m = makingOf(job, p), told = makingInEstimate(job, p); return m.cost === null || m.cost === told ? [] : [told === null ? `Making the tile of ${p.name} (${job.currency}${m.cost.toFixed(2)}) is not in the estimate.` : `The estimate has ${job.currency}${told.toFixed(2)} for making the tile of ${p.name}; it is ${job.currency}${m.cost.toFixed(2)} now.`]; }) : [];

export type Workshop = { making: Making; /** Days from the first day of work: when its tiles have to be ready, and the last day to begin. Null while times are missing. */ ready: number; begin: number | null; /** Days by hand, days of the kiln, and days at a shop. */ hand: number; kiln: number; shop: number };
/** When the tiles have to be begun, counted back from the day their wall is tiled. The kiln runs day and night; by hand only on days that are worked; one print after the other, as with one pair of hands and one kiln. */
export function workshops(job: Job, plan: WorkPlan, /** The day on which the tile of a surface is begun; null when it is not in the plan. */ tiled: (surface: string) => number | null, works: (day: number) => boolean): Workshop[] {
  const all = madePrints(job).flatMap((p): { m: Making; ready: number }[] => { const days = together(job, p).flatMap(q => layersOf(job, q)).flatMap((l: FieldLayer) => tiled(l.surface) ?? []); return days.length ? [{ m: makingOf(job, p), ready: Math.min(...days) }] : []; }).sort((a, b) => b.ready - a.ready);
  let mine = Infinity;
  return all.map(({ m, ready }): Workshop => {
    const shop = m.work?.by === 'shop', out = { making: m, ready, hand: Math.ceil((m.hands ?? 0) / plan.hours - 1e-6), kiln: Math.ceil((m.kiln ?? 0) / 24 - 1e-6), shop: m.work?.days ?? 0 }, known = shop ? m.work!.days !== null : m.hands !== null && m.kiln !== null;
    if (!known) return { ...out, begin: null };
    let day = Math.min(ready, shop ? Infinity : mine) - (shop ? out.shop : out.kiln);
    for (let left = out.hand; left > 0;) { day--; if (works(day)) left--; }
    if (!shop) mine = day;
    return { ...out, begin: day };
  }).reverse();
}
/** How long it takes, in words: "2 days by hand, 11 days in the kiln". */
export const workshopTime = (w: Workshop): string => [w.hand ? `${plural(w.hand, 'day')} by hand` : '', w.kiln ? `${plural(w.kiln, 'day')} in the kiln, day and night` : '', w.shop ? `${plural(w.shop, 'day')} at the shop` : ''].filter(Boolean).join(', then ') || 'no time';
