// What the tool rough_price does: a range for the first phone call, from a few sizes and the contractor's own rates. The rules are in src/core/rough.ts.
import { z } from 'zod';
import { readJob, writeJob } from '../src/core/job.ts';
import { noUsual, PER_WORDS, readUsual, writeUsual, type Usual } from '../src/core/price.ts';
import { jobFrom, newRough, noCosts, pastOf, rangeWords, readSize, ROUGH_KINDS, roughMessage, roughOf, spaceWords, withRate, type Past, type RoughCosts, type RoughKind, type RoughSpace } from '../src/core/rough.ts';
import { SQFT_MM2 } from '../src/core/units.ts';
import { money } from '../src/core/words.ts';
import type { Client } from './client.ts';

const size = z.union([z.string(), z.number()]).optional(), price = z.number().min(0).max(1e7).nullable().optional();
export const roughShape = {
  spaces: z.array(z.strictObject({ kind: z.enum(Object.keys(ROUGH_KINDS) as [RoughKind, ...RoughKind[]]), width: size.describe('Such as 5\' or 60 in; a bare 12 is 12 feet. Of a backsplash its length along the counter'), depth: size, height: size.describe('Top of the wall tile from the floor; of a backsplash above the counter; of one step for steps'), niches: z.number().int().min(0).max(4).optional(), bench: z.boolean().optional(), count: z.number().int().min(1).max(40).optional().describe('Steps'), tile: z.tuple([z.number().min(0), z.number().min(0)]).optional().describe('Cheapest and dearest tile for this space alone, as the user said'), old: z.boolean().optional().describe('Something old has to come out first') })).min(1).max(6),
  units: z.enum(['in', 'mm']).optional(),
  costs: z.strictObject({ tile: z.tuple([z.number().min(0), z.number().min(0)]).optional().describe('Cheapest and dearest tile, for one sq ft or m²'), wet: price.describe('Everything else bought for a shower or tub, by the area of its tile: board, waterproofing, pan, drain, mortar, grout, trim'), dry: price.describe('The same where it stays dry'), least: price.describe('The least they come out for'), room: z.number().min(0).max(100).optional().describe('Percent on top of the upper end') }).optional().describe('Only what the user said. Kept for the next call'),
  rates: z.array(z.strictObject({ work: z.string().describe('The words of the line in the answer, such as Set wall tile'), rate: z.number().min(0).max(1e7) })).optional().describe('Rates the user said for work the answer named as missing. Kept as their usual ones'),
  extra: price.describe('A sum for glass, fixtures and the like, as the user said it'),
  make_job: z.strictObject({ name: z.string().min(1), client: z.string().optional() }).optional().describe('Makes a job of it: the spaces drawn without tile, the rough price in its notes'),
};
export type RoughAsk = { [K in keyof typeof roughShape]?: z.infer<(typeof roughShape)[K]> };
export const ROUGH_SAYS = 'A rough price for the first phone call, before anybody has measured: a range from a few sizes, the contractor’s own kept rates and what they say tile and the rest cost, beside what clients agreed to pay for their own jobs of that kind. It names what is missing and gives no price until it is there: ask the user for it, never fill in a price or rate yourself. Answers with a message they can send. Sizes left out are usual ones and are named. For a real price draw the job (add_space) and use price_job.';

type Folder = Pick<Client, 'list' | 'read' | 'create' | 'shared' | 'setShared'>;
/** Fails in words. */
export async function roughPrice(client: Folder, a: RoughAsk, today: string): Promise<string> {
  const units = a.units ?? 'in', { text, rev } = await client.shared('usual'), was: Usual = text === null ? noUsual() : readUsual(text), taken: string[] = [], said: string[] = [];
  const spaces = a.spaces!.map(({ kind, width, depth, height, niches, bench, count, old, tile }): RoughSpace => {
    const s = newRough(kind, units), at = (v: string | number | undefined, key: 'width' | 'depth' | 'height') => { if (v === undefined) { if (s[key]) taken.push(`${key} of the ${ROUGH_KINDS[kind].toLowerCase()}`); return s[key]; } const mm = readSize(String(v), units, s, key); if (mm === null || mm <= 0) throw new Error(`“${v}” is no ${key}. Give it as 5' 3", 63 in or 1600 mm.`); return mm; };
    return { ...s, width: at(width, 'width'), depth: at(depth, 'depth'), height: at(height, 'height'), niches: niches ?? 0, bench: bench ?? false, count: count ?? s.count, out: old ?? false, ...tile ? { tile: [Math.min(...tile), Math.max(...tile)] as [number, number] } : {} };
  });
  const { tile, ...others } = a.costs ?? {}, costs: RoughCosts = { ...was.rough ?? noCosts(units), ...Object.fromEntries(Object.entries(others).filter(([, v]) => v !== undefined)), ...tile ? { tile: [Math.min(...tile), Math.max(...tile)] } : {} }, past: Past[] = [];
  let usual: Usual = a.costs ? { ...was, rough: costs } : was;
  if (a.rates?.length) { const all = roughOf(spaces, units, usual, costs, null, []), known = [...all.open, ...all.lines.flatMap(l => l.labor ?? [])]; for (const { work, rate } of a.rates) { const l = known.find(l => l.text.toLowerCase() === work.trim().toLowerCase()); if (!l) throw new Error(`No work here is called “${work}”. There is: ${known.map(l => l.text).join(', ')}.`); usual = withRate(usual, l, rate); } }
  if (usual !== was) { await client.setShared('usual', writeUsual(usual), rev); said.push('Kept for the next call: what the user said of their costs and rates.'); }
  for (const j of await client.list()) try { const { text } = await client.read(j.id), p = /"approvals":\s*\[\s*\{/.test(text) ? pastOf(readJob(text), j.id) : null; if (p) past.push(p); } catch { /* one that cannot be read says nothing */ }
  const currency = past[0]?.currency ?? '$', extra = a.extra ?? null, r = roughOf(spaces, units, usual, costs, extra, past, currency), per = PER_WORDS[costs.per], message = roughMessage(r, spaces, units, costs, usual, extra, currency);
  said.unshift(r.range ? `ROUGH PRICE: ${rangeWords(r.range, currency)} for ${spaces.map(s => spaceWords(s, units)).join('; ')}.` : `NO PRICE YET for ${spaces.map(s => spaceWords(s, units)).join('; ')}. Ask the user for: ${r.missing.join('; ')}. Give them as costs and rates; they are kept.`);
  if (taken.length) said.push(`Not said, so a usual size stands in: ${taken.join(', ')}.`);
  said.push('', ...r.lines.map(l => `- ${l.text}${l.detail ? ` (${l.detail})` : ''}: ${money(Math.round(l.low), currency)}${Math.round(l.low) === Math.round(l.high) ? '' : ` to ${money(Math.round(l.high), currency)}`}`), ...r.assumed.map(x => `- ${x}`));
  said.push('', r.past ? `Clients agreed to ${r.past.jobs.length} of the user’s own jobs of this kind, ${r.past.range ? `at rates that make ${rangeWords(r.past.range, currency)} here` : 'not held against this price, because it has spaces of several kinds'}: ${r.past.jobs.slice(0, 4).map(p => `${p.name} at ${money(Math.round(p.total / p.area * (costs.per === 'm2' ? 1e6 : SQFT_MM2) * 100) / 100, currency)} a ${per}${p.fixtures ? ' (may hold glass or fixtures)' : ''}`).join(', ')}.` : 'No client has agreed to a price for a job of this kind yet, so there is nothing of their own to hold it against.');
  if (r.goodsBefore) said.push(`Besides tile, those jobs took ${r.goodsBefore.map(n => money(Math.round(n * 100) / 100, currency)).join(' to ')} a ${per} of goods.`);
  if (message) said.push('', 'For the client:', message);
  if (a.make_job) { const { id } = await client.create(writeJob(jobFrom(r, spaces, units, a.make_job.name, a.make_job.client ?? '', today, currency))); said.push('', `Made the job ${id}, with these spaces drawn and no tile yet. Sizes were told, not measured.`); }
  return said.join('\n');
}
