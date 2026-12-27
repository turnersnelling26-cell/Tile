// What the tool goes_with takes and says: tile like the one a customer picked or wished for, what goes with it, and where it cannot go. The rules are in src/core/goesWith.ts.
import { z } from 'zod';
import { against, AT, canLie, fight, goesWith, readLead, leadFrom, mayLie, type At, type Mate, type Read1, type Role } from '../src/core/goesWith.ts';
import { FAMILIES } from '../src/core/fixtures.ts';
import type { Job } from '../src/core/job.ts';
import type { Item, Product } from '../src/core/catalog.ts';
import { howNear } from '../src/core/nearColor.ts';
import { wishLine } from '../src/core/picks.ts';
import type { Catalog } from '../src/core/products.ts';
import { CarryError, leadOf } from '../src/core/roomIdea.ts';
import { CHIPS, placesOf, WIDE_FLOOR } from '../src/core/suggest.ts';
import { colorGap } from '../src/core/wear.ts';

const PLACES = Object.keys(AT) as [At, ...At[]];
export const matchShape = {
  picks: z.array(z.union([z.string().min(1).max(200), z.strictObject({ product: z.string(), item: z.string().optional() })])).min(1).max(6).optional().describe('Tile that was picked, the one that leads first: as said ("the bee hive one in ash gray"), or exact {"product", "item"}'),
  wish: z.string().min(1).max(400).optional().describe('Instead of picks, a tile in words: color, shape, size, face, look ("petrol glazed 2x8", "patterned cement look", "clay hexagon")'),
  place: z.enum(PLACES).optional().describe('Where the first one is to lie. Left out: by the job, else the shower walls or, where its maker does not allow that, the floor'),
  job: z.string().optional().describe('Id of a job. Its picks, or the wall that is laid, lead when neither “picks” nor “wish” is given; only places that it has are answered'),
};
export type MatchAsk = { [K in keyof typeof matchShape]?: z.infer<(typeof matchShape)[K]> };
export const MATCH_SAYS = 'From one tile, or a tile described in words, to everything round it, in one call and without a job: similar tile of all makers, nearest first; what goes with it (shower floor, bathroom floor, niche, curb, a quiet second wall tile, trim, metal edge, a real grout); and a plain warning where it cannot go. Each comes with one reason and the exact product and item for lay_tile and use_product. Colors that pull against each other are left out. Use it when a customer names a tile or a wish and before you compose; when the wall is laid in a job, carry_idea lays the rest by the same rules. Changes nothing.';
export class MatchError extends Error {}

const ROLES: Record<Role, string> = { pan: 'Shower floor', floor: 'Bathroom floor', niche: 'Niche', curb: 'Curb', wall: 'Second wall tile', trim: 'Trim', edge: 'Metal edge', grout: 'Grout' };
const ids = (x: { p: Product; i: Item }) => JSON.stringify({ product: x.p.id, item: x.i.sku ?? x.i.name }).replace('","', '", "').replaceAll('":"', '": "');
const named = (x: { p: Product; i: Item }) => `${x.p.maker} ${x.p.name.split(', ')[0]}, ${x.i.name}`.replace('Custom Building Products Prism Ultimate Performance Grout', 'Custom Prism');
const tinted = (color: string | null, guessed: boolean) => color ? ` ${color}${guessed ? '~' : ''}` : '';

/** Which tile leads, and the others that were picked. */
function leads(c: Catalog, a: MatchAsk, job: Job | null, read1: (said: string) => Read1): { read: Read1[]; from: string } {
  const exact = (product: string, item?: string): Read1 => {
    const p = c.products.find(p => p.id === product); if (!p) throw new MatchError(`There is no product “${product}” in the catalog. Give the tile in words, or its id from find_products.`);
    if (p.kind !== 'tile' && p.kind !== 'mosaic') throw new MatchError(`${p.id} is no tile. Give the tile that leads; what goes with it is the answer.`);
    const want = item?.trim().toLowerCase(), hits = want ? p.items.filter(i => i.sku?.toLowerCase() === want || i.name.toLowerCase() === want) : p.items, loose = hits.length ? hits : p.items.filter(i => want!.split(/[\s,]+/).every(w => i.name.toLowerCase().includes(w)));
    if (!loose.length) throw new MatchError(`${p.id} has no item “${item}”. It has: ${p.items.slice(0, 12).map(i => i.sku ?? i.name).join(' | ')}${p.items.length > 12 ? ` and ${p.items.length - 12} more` : ''}.`);
    return { said: item ? `${product}, ${item}` : product, lead: leadFrom(c, p, loose[0]), how: loose.length > 1 ? 'near' : 'sure', note: loose.length > 1 ? `It has ${p.items.length} items and none was named: this is the first.` : '' };
  };
  if (a.picks) return { read: a.picks.map(p => typeof p === 'string' ? read1(p) : exact(p.product, p.item)), from: '' };
  if (a.wish) return { read: [read1(a.wish)], from: '' };
  if (!job) throw new MatchError('Say what leads: “picks” (tile that was picked), “wish” (a tile in words), or “job”.');
  const sure = job.wishes?.picks.filter(p => p.state === 'sure') ?? []; if (sure.length) return { read: sure.slice(0, 6).map(p => read1(p.said)).map((r, n) => r.how === 'sure' ? r : exact(sure[n].tiles[0].product, sure[n].tiles[0].item)), from: 'The picks of the job.' };
  try { const m = leadOf(job).footTile, p = c.products.find(p => p.id === m.product), i = p?.items.find(i => m.sku ? i.sku === m.sku : m.name.endsWith(i.name)); if (p && i) return { read: [{ said: m.name, lead: leadFrom(c, p, i), how: 'sure', note: '' }], from: 'The tile laid in the job.' }; } catch (e) { if (!(e instanceof CarryError)) throw e; }
  const words = [job.wishes?.words, ...job.wishes?.likes ?? []].filter(Boolean).join('; '); if (words) return { read: [read1(words)], from: 'The wish of the job.' };
  throw new MatchError('This job has no picks, no wish and no real tile laid. Give “picks” or “wish”.');
}

export function matchText(c: Catalog, a: MatchAsk, job: Job | null = null): string {
  const { places, setting } = job ? placesOf(job) : { places: null, setting: 'room' as const }, by: At[] = a.place ? [a.place] : setting === 'patio' ? ['outdoors'] : places && Object.keys(places).length ? [...places.wet ? [places.pan ? 'shower' as const : 'tub' as const] : [], ...places.walls ? ['wall' as const] : [], ...places.floor ? ['floor' as const] : [], ...places.pan ? ['shower floor' as const] : []] : [/\bfloor\b|pattern|encaustic/i.test(a.wish ?? '') ? 'floor' : 'shower', 'floor', 'wall'];
  if (!by.length) by.push('shower'); const rules = job?.rules, ok = by.map(at => canLie(at, rules)), { read, from } = leads(c, a, job, said => { const tries = ok.map(can => readLead(c, said, can)); return tries.find((t, n) => t.lead && t.how !== 'none' && mayLie(t.lead, ok[n])) ?? tries[0]; });
  const first = read.find(r => r.lead); if (!first) return `NOTHING FOUND. ${read.map(r => `“${r.said}”: ${r.note}`).join(' ')} Describe the tile by color, shape, size and face, such as "pale sage glossy 3 x 12", or search with find_products.`;
  const lead = first.lead!, at = by.find((_, n) => mayLie(lead, ok[n])) ?? by[0], set = goesWith(c, lead, at, { rules }), has = (r: Role) => !places || !(r === 'pan' && !places.pan || r === 'floor' && !places.floor || r === 'curb' && !job!.surfaces.some(s => /curb/i.test(s.id)));
  let mates = set.mates.filter(m => has(m.role)).map(m => /bathroom floor/.test(m.why) && !has('floor') ? { ...m, why: 'Quieter, so the wall alone speaks.' } : m); const said: string[] = [];
  for (const r of read) if (r !== first) {
    if (!r.lead) { said.push(`- “${r.said}”: NOT IN THE CATALOG. ${r.note}`); continue; }
    const x = r.lead, clash = fight(lead.color, x.color), can = (k: At) => mayLie(x, canLie(k, rules)), role: Role | null = clash || !x.cand ? null : CHIPS(x.cand) && can('shower floor') && at !== 'shower floor' ? 'pan' : WIDE_FLOOR(x.cand) && can('floor') && at !== 'floor' ? 'floor' : can('shower') ? 'wall' : can('floor') && at !== 'floor' ? 'floor' : null;
    said.push(`- “${r.said}” is ${named(x)}${tinted(x.color, x.guessed)} ${ids(x)}. ${r.note ? `${r.note.trim()} ` : ''}${clash ? 'IT PULLS AGAINST THE FIRST: two clear colors far apart. Let each lead a design of its own.' : role && has(role) ? `Goes with the first as the ${ROLES[role].toLowerCase()}.` : `Same family, but ${against(c, x, undefined, at)[0]?.replace(/\.$/, '').replace(/^N/, 'n') ?? 'there is no second place for it here'}.`}`);
    if (role && has(role)) mates = [{ role, p: x.p, i: x.i, color: x.color, guessed: x.guessed, why: 'Picked by the customer.' } satisfies Mate, ...mates.filter(m => m.role !== role)];
  }
  const order: Role[] = at === 'outdoors' ? ['floor', 'wall', 'grout'] : at === 'floor' || at === 'shower floor' ? ['wall', 'pan', 'floor', 'grout', 'edge'] : ['pan', 'floor', 'curb', 'wall', 'grout', 'trim', 'edge'], niche = at === 'shower' || at === 'tub', guess = lead.guessed || [...set.similar, ...mates].some(x => x.guessed), rows = order.flatMap(role => { const of = mates.filter(m => m.role === role); return of.map((m, n) => `- ${n ? 'or' : at === 'outdoors' && role === 'floor' ? 'Beside it on the ground' : role === 'wall' && order[0] === 'wall' ? 'Wall tile' : at === 'outdoors' && role === 'wall' ? 'Wall outdoors' : ROLES[role]}: ${named(m)}${tinted(m.color, m.guessed)} ${ids(m)}. ${m.why}`); });
  return [
    job && wishLine(job), `${first.how === 'sure' ? 'THE TILE' : 'NEAREST TILE'}${from ? ` (${from.replace(/\.$/, '').toLowerCase()})` : ''}, on the ${AT[at]}: ${named(lead)}${tinted(lead.color, lead.guessed)} ${ids(lead)}.${first.note ? ` ${first.note}` : ''}`,
    set.warnings.length ? `WHERE IT CANNOT GO:\n${set.warnings.map(w => `- ${w}`).join('\n')}` : '', said.length ? `ALSO PICKED:\n${said.join('\n')}` : '',
    set.similar.length ? `SIMILAR, may lie there too:\n${set.similar.map(s => `- ${named(s)}${tinted(s.color, s.guessed)} ${ids(s)}: ${howNear(colorGap(lead.color, s.color))} in color, ${s.why}`).join('\n')}` : 'SIMILAR: nothing in the catalog is near it in color and shape and may lie there.',
    `GOES WITH IT:\n${[...rows, ...niche ? ['- Niche: the wall tile runs on into it, in the same grout.', ...mates.filter(m => m.role === 'niche' && m.i !== lead.i).map(m => `- or in the niche: ${named(m)}${tinted(m.color, m.guessed)} ${ids(m)}. ${m.why}`)] : [], `- Metal: ${set.metals.map(m => `${FAMILIES[m.family].toLowerCase()}, ${m.why}`).join('; or ')}.`, ...set.none.filter(n => !/shower floor/i.test(n) || has('pan')).map(n => `- ${n}`)].join('\n')}`,
    `${guess ? '~ is a stand-in: a color guessed from its name, not read from its maker’s picture. ' : ''}See a real sample of each before ordering. ${job ? 'Lay it with lay_tile; carry_idea then lays the rest by the same rules.' : 'Then lay_tile or use_product with these ids.'}`,
  ].filter(Boolean).join('\n\n');
}
