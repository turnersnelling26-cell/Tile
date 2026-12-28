// The bill of materials: every product once, with what the drawings take, what is added for waste, and what to order. The same count as the buying list.
import type { Job, Part } from '../core/job.ts';
import { isTile } from '../core/job.ts';
import { amountOf, jobTakeoff, sumOf, type Purchase } from '../core/takeoff.ts';
import { faceWords } from '../core/tileShape.ts';
import { formatArea, formatLength, formatRun, type Units } from '../core/units.ts';
import { KIND_WORDS, madeBy, money, perWords, plural } from '../core/words.ts';
import { escape as e } from '../make/cutfile.ts';
import { leftOut } from './buying.ts';
import type { Sheet } from './package.ts';
import { numbersOf } from './views.ts';

type Line = { items: Purchase[]; parts: { part: Part; cost: number | null; shared?: string }[] };
/** One product is one line, also where it is counted in more ways: mortar for the tile and for the tray, band for corners and for seams. */
function linesOf(job: Job): { lines: Line[]; list: ReturnType<typeof jobTakeoff> } {
  const list = jobTakeoff(job), by = new Map<string, Line>(), at = (x: { name: string; maker: string; sku?: string }) => { const key = x.sku ? `${x.maker} ${x.sku}` : `${x.maker} ${x.name}`, had = by.get(key) ?? { items: [], parts: [] }; by.set(key, had); return had; };
  for (const p of list.items) at(p.material).items.push(p);
  // Valves, trim, glass and the like are not the tile setter's to order.
  for (const p of list.parts) if (!p.part.fixture) at(p.part).parts.push(p);
  return { lines: [...by.values()], list };
}
/** The first sentence of a note: where the thing goes. The rest is on the buying list. */
const first = (note: string) => /^.*?[.](?=\s+[A-Z]|$)/s.exec(note)?.[0] ?? note;
/** Grout by the pail and sealant by the tube, in what the job is measured in: litres, or US gallons and below a quarter of one fluid ounces. */
const wet = (litres: number, units: Units): string => units === 'mm' ? `${litres.toFixed(2)} litres` : litres < 0.946 ? `${(litres * 33.814).toFixed(1)} fl oz` : `${(litres / 3.78541).toFixed(2)} gal`;
/** What waste adds, in the unit it is counted in. */
function added(p: Purchase, job: Job): string {
  const more = p.need - p.used;
  if (p.unit === 'stone') return '';
  // Trim is bought in whole pieces: what is left of them is in the order, not waste.
  if (p.unit === 'length') return `+ <span>${formatRun(p.used * job.rules.wastePercent / 100, job.units)}</span>`;
  return more <= 0.004 ? '' : p.unit === 'litres' ? `+ <span>${wet(more, job.units)}</span>` : p.unit === 'area' ? `+ <span>${formatArea(more, job.units)}</span>` : `+ <span>${plural(Math.round(more), p.unit === 'tiles' ? 'tile' : 'sheet')}</span>`;
}
export function bomHtml(job: Job, list: Sheet[], prices: boolean): string {
  const { lines, list: all } = linesOf(job), { gaps, failed, undecided } = all, priced = prices && lines.some(l => l.items.some(p => p.cost !== null || p.material.price) || l.parts.some(p => p.part.price !== null)), names = list.toSorted((a, b) => b.surface.name.length - a.surface.name.length);
  /** The numbers of the surfaces a line of the buying list names. */
  const where = (layers: string[]) => { const on = layers.map(l => names.find(s => l === s.surface.name || l.startsWith(`${s.surface.name}:`) || l.startsWith(`${s.surface.name},`))?.number); return on.every(n => n !== undefined) ? on as number[] : on.filter(n => n !== undefined); };
  /** Which other line it comes out of, where only one can be meant. */
  const from = (line: Line, words: string) => { const name = (l: Line) => (l.items[0]?.material ?? l.parts[0].part), first = name(line).name.split(/[\s,]/)[0], other = lines.filter(l => l !== line && name(l).maker === name(line).maker && name(l).name.split(/[\s,]/)[0] === first && [...l.items, ...l.parts].every(x => !x.shared) && l.parts.length); return other.length === 1 ? `${words.split(', from the ')[0]}, from No. ${number.get(other[0])}` : words; };
  const cash = (v: number) => e(money(v, job.currency));
  const row = (line: Line): string => {
    const { items, parts } = line;
    const m = items[0]?.material, p = parts[0]?.part, on = numbersOf(items.flatMap(i => where(i.layers))), count = parts.filter(x => !x.shared).reduce((n, x) => n + x.part.count, 0), packs = items.every(i => i.packs === null && !i.shared) ? null : items.reduce((n, i) => n + (i.shared ? 0 : i.packs ?? 0), 0);
    const order = [...packs ? [plural(packs, m!.pack.kind)] : [], ...count ? [plural(count, parts.find(x => !x.shared)!.part.unit)] : []], costs = [...items.filter(i => !i.shared).map(i => i.cost), ...parts.filter(x => !x.shared).map(x => x.cost)], cost = costs.some(c => c !== null) ? costs.reduce<number>((n, c) => n + (c ?? 0), 0) : null;
    const price = m?.price ? `${cash(m.price.amount)} per ${perWords(m)}` : p && p.price !== null ? `${cash(p.price)} per ${p.unit}` : '', have = items.reduce((n, i) => n + (i.have ?? 0), 0), sum = order.length > 1 && packs && count && parts[0].part.unit === m!.pack.kind ? [plural(packs + count, m!.pack.kind)] : order;
    const about = m ? isTile(m) ? `${faceWords(m, v => formatLength(v, job.units))}, ${formatLength(m.thickness, job.units)} thick${m.finish ? `, ${m.finish}` : ''}` : KIND_WORDS[m.type] : '';
    return `<tr><td class="n">${number.get(line)}</td><td>${m && (isTile(m) || m.type === 'grout') ? `<span class="chip" style="background:${m.color}"></span>` : ''}<b>${e((m ?? p!).name)}</b>${madeBy(m ?? p!) ? `<br><span class="soft">${e(madeBy(m ?? p!))}</span>` : ''}</td><td>${about}${about && parts.length ? '<br>' : ''}${parts.filter(x => x.part.note).map(x => `<span class="soft">${e(first(x.part.note))}</span>`).join('<br>')}</td><td>${on}</td>
<td class="n">${items.map(i => i.unit === 'litres' ? wet(i.used, job.units) : amountOf(i, 'used', job.units)).join('<br>') || (count ? plural(count, p!.unit) : '')}</td><td class="n">${items.map(i => added(i, job)).join('<br>')}</td><td class="n"><b>${sum.join(' + ') || (items.some(i => i.shared) || parts.some(x => x.shared) ? `<span class="out">${e(from(line, [...items, ...parts].find(x => x.shared)!.shared!))}</span>` : items.length ? items[0].unit === 'litres' ? wet(items[0].need, job.units) : amountOf(items[0], 'need', job.units) : '')}</b>${have ? `<br>${+have.toFixed(2)} on hand` : ''}</td>${priced ? `<td class="n">${price}</td><td class="n">${cost === null ? '' : cash(cost)}</td>` : ''}</tr>`;
  };
  const kinds: [string, (l: Line) => boolean][] = [['Tile and stone', l => !!l.items[0] && (isTile(l.items[0].material) || l.items[0].material.type === 'set')], ['Setting, grout, sealant and trim', l => !!l.items[0] && l.items[0].material.type !== 'waterproofing' && !/band/i.test(l.items[0].material.name)], ['Behind the tile', () => true]], left = [...lines], sorted = kinds.map(([title, is]) => { const own = left.filter(is); own.forEach(l => left.splice(left.indexOf(l), 1)); return { title, own }; }), number = new Map(sorted.flatMap(k => k.own).map((l, i) => [l, i + 1])), sum = sumOf({ ...all, parts: all.parts.filter(p => !p.part.fixture), total: Math.round(lines.flatMap(l => [...l.items, ...l.parts]).reduce((n, x) => n + (x.cost ?? 0), 0) * 100) / 100, unpriced: lines.flatMap(l => [...l.items, ...l.parts]).filter(x => x.cost === null && !x.shared).length });
  const body = sorted.map(({ title, own }) => { return own.length ? `<tr class="kind-row"><td colspan="${priced ? 9 : 7}"><b>${title}</b></td></tr>${own.map(row).join('')}` : ''; }).join('');
  const missing = [...failed.length ? [`Not counted, because of a problem to fix first: ${failed.join(', ')}.`] : [], ...gaps, ...undecided ? [undecided] : []];
  return `<table data-bom=""><tr><th class="n">No.</th><th>Product</th><th>What it is</th><th>Surfaces</th><th class="n">In the drawings</th><th class="n">Added, ${job.rules.wastePercent}%</th><th class="n">Order</th>${priced ? '<th class="n">Price</th><th class="n">Cost</th>' : ''}</tr>${body}${priced ? `<tr><th colspan="8">${sum.label}</th><th class="n">${sum.amount === null ? '' : cash(sum.amount)}</th></tr>` : ''}</table>
${missing.length ? `<ul class="bad">${missing.map(t => `<li>${e(t)}</li>`).join('')}</ul>` : ''}<p class="soft">Estimated from the drawings: a whole tile is counted for every cut one, then the waste is added and rounded up to full packs. Measure on site before ordering. Fixtures and glass are not in this list. ${leftOut(job)}</p>`;
}
/** The look of it. */
export const BOM_STYLE = `[data-bom] { font-size: 8.5pt } [data-bom] td, [data-bom] th { padding: .7mm 2mm .7mm 0 } [data-bom] .kind-row td { background: #eef1f1; padding-left: 1.5mm; border-top: 1px solid #1d2224 } [data-bom] .kind-row { break-after: avoid } [data-bom] td:nth-child(2) { width: 78mm } [data-bom] td:nth-child(3) { width: 66mm } [data-bom] td.n .out { display: inline-block; width: 34mm; white-space: normal; font-weight: 400; font-size: 8pt }`;
