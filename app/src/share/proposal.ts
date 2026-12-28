// The proposal: one or two pages that say what will be done, with what, for how much, what is not included, and room to accept. Made from the job alone.
import { liveParts } from '../core/amounts.ts';
import { designs, traits, type Design } from '../core/choices.ts';
import { area } from '../core/geometry.ts';
import { glassToClient } from '../core/glassOrder.ts';
import { NOT_STONE, printedOn } from '../core/printed.ts';
import { methodOf } from '../core/decorPlace.ts';
import { printsOn, together } from '../core/prints.ts';
import { cutFrom, settingOf, type Job, type Material } from '../core/job.ts';
import { priceOf, type Price } from '../core/price.ts';
import { faceWords } from '../core/tileShape.ts';
import { areaWords, formatLength } from '../core/units.ts';
import { grouped, KIND_WORDS, madeBy, money, laidWords, plural } from '../core/words.ts';
import { daysToClient } from '../install/daySheet.ts';
import { page, sheets, type Sheet } from '../install/package.ts';
import { escape as e } from '../make/cutfile.ts';
import { isCurrent, priceTable } from './presentation.ts';

/** The look of the papers a client signs. */
export const STYLE = `<style>@page { size: portrait; margin: 14mm } body { max-width: 182mm } .head { display: flex; justify-content: space-between; gap: 10mm; border-bottom: 2px solid #1d2224; padding-bottom: 4mm; margin-bottom: 5mm } .head .who { white-space: pre-line } .head .who::first-line { font-size: 14pt; font-weight: 600 } .head .when { text-align: right; white-space: nowrap }
h2 { margin: 7mm 0 1.5mm; font-size: 13pt; break-after: avoid } img.work { display: block; width: 100%; max-height: 95mm; object-fit: cover; margin: 4mm 0 } .lines { white-space: pre-line } table.price { max-width: none } table.price td, table.price th { padding: 1.6mm 2mm 1.6mm 0 } table.price tr:last-child th { font-size: 13pt; border-bottom: 2px solid #1d2224 } .box { display: inline-block; width: 4mm; height: 4mm; border: 1px solid #1d2224; vertical-align: -0.5mm; margin-right: 2mm } .sign { break-inside: avoid } .choose { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 6mm } .choose > div { break-inside: avoid; border-top: 2px solid #1d2224; padding-top: 2mm } .choose img { display: block; width: 100%; aspect-ratio: 3 / 2; object-fit: cover } .choose h3 { margin: 2.5mm 0 0.5mm; font-size: 12pt } .choose p { margin: 1.5mm 0 } .choose .sum { font-size: 13pt; font-weight: 600 } section.one { break-before: page } section.one > h2 { font-size: 16pt; margin-top: 0 }</style>`;

/** A date some days on, in the same words as `day`. Null when the day cannot be read. */
export function until(day: string, days: number): string | null {
  const from = new Date(day);
  if (!days || Number.isNaN(from.getTime())) return null;
  from.setDate(from.getDate() + days);
  return from.toLocaleDateString('en-US', { dateStyle: 'long' });
}

/** What is laid in each space: every kind of tile once, with how much of it and where. */
function scope(job: Job, list: Sheet[]): string {
  const find = (id: string) => job.materials.find(m => m.id === id)!, len = (n: number) => formatLength(n, job.units), about = (n: number) => areaWords(n, job.units);
  return grouped(list.map(s => ({ name: s.surface.name, sheet: s }))).reduce<{ title: string; items: { item: { sheet: Sheet }; short: string }[] }[]>((all, g) => g.title || !all.length || all.at(-1)!.title ? [...all, { ...g }] : [...all.slice(0, -1), { title: '', items: [...all.at(-1)!.items, ...g.items] }], []).map(g => {
    const rows = new Map<string, { where: string[]; size: number; text: string }>();
    for (const { item: { sheet }, short } of g.items) for (const { layer: l, grouted } of sheet.layout?.layers ?? []) {
      const tiles = cutFrom(l).map(find), main = tiles[0], how = l.type === 'field' ? laidWords(l, main) : l.type === 'border' ? `border ${len(l.width)} wide` : l.type === 'inlay' ? `inlay “${l.name}”` : `mosaic “${l.name}”`;
      const faced = l.type === 'field' ? faceWords(main, len) : '', text = `<b>${e(tiles.length > 3 ? `${main.name} and ${tiles.length - 1} more` : tiles.map(t => t.name).join(', '))}</b>${madeBy(main) ? `, ${e(madeBy(main))}` : ''}${faced ? `, ${e(faced)}` : ''}${faced.includes(how) ? '' : `, ${e(how)}`}. ${e(find(l.grout).name)}, ${len(l.joint)} joints.${printedOn(job, l.id) ? ` ${NOT_STONE}` : printsOn(job, l.id).filter(p => together(job, p)[0] === p).map(p => { const m = methodOf(p); return ` With the picture “${e(p.name)}” on it${m ? `, ${e(m.name.replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase()))}` : ''}.`; }).join('')}`;
      const place = short.replace(/,.*/, ''), r = rows.get(text) ?? { where: [], size: 0, text };
      rows.set(text, { ...r, where: r.where.includes(place) ? r.where : [...r.where, place], size: r.size + area(grouted) });
    }
    return `${g.title ? `<h3>${e(g.title)}</h3>` : ''}<table>${[...rows.values()].map(r => `<tr><td>${r.text}<br><span class="soft">${e(r.where.join(', '))}</span></td><td class="n">${about(r.size)}</td></tr>`).join('')}</table>`;
  }).join('');
}

/** What the work costs: the table, what can be added, and what is paid when it is agreed. */
export function priceHtml(job: Job, p: Price, h: 'h2' | 'h3' = 'h2'): string {
  const { offer } = job, amount = (n: number) => e(money(n, job.currency)), title = (words: string) => `<${h}>${words}</${h}>`;
  return `${priceTable(job, p)}
${p.options.length ? `${title('You can add')}<table>${p.options.map(o => `<tr><td><span class="box"></span>${e(o.text)}${o.detail ? `, ${e(o.detail)}` : ''}</td><td class="n">+ ${amount(o.amount)}</td></tr>`).join('')}</table>${offer.taxPercent ? `<p class="soft">${offer.taxOn === 'everything' ? 'Tax is in these amounts.' : 'No tax is added to these amounts.'}</p>` : ''}` : ''}
${p.deposit ? `<p style="margin-top:4mm">To pay when the work is agreed: <b>${amount(p.deposit)}</b> (${offer.depositPercent}% of the total).</p>` : ''}`;
}
/** What is laid, what holds and trims it, the fixtures, and the price of one design. */
export function design(job: Job, list: Sheet[], p: Price, h: 'h2' | 'h3' = 'h2'): string {
  const title = (words: string) => `<${h}>${words}</${h}>`;
  const behind = new Set(list.flatMap(s => settingOf(job, s.surface))), system = job.materials.filter(m => behind.has(m.id)).sort((a, b) => a.type.localeCompare(b.type)), standIn = (m: Material) => m.verified || m.product ? '' : ' <span class="soft">(product to be confirmed)</span>';
  const live = liveParts(job).filter(x => x.count > 0), parts = live.filter(x => !x.fixture), fixtures = live.filter(x => x.fixture), glass = glassToClient(job);
  return `${title('The work')}${scope(job, list)}
${system.length || parts.length ? `${title('Behind and around the tile')}<ul>${system.map(m => `<li>${KIND_WORDS[m.type]}: ${e(m.name)}${madeBy(m) ? `, ${e(madeBy(m))}` : ''}${standIn(m)}</li>`).join('')}${parts.map(x => `<li>${e(x.name)}${madeBy(x) ? `, ${e(madeBy(x))}` : ''}: ${plural(x.count, x.unit)}</li>`).join('')}</ul>` : ''}
${fixtures.length || glass.length ? `${title('Fixtures and glass')}<ul>${fixtures.map(x => `<li>${e(x.name)}${madeBy(x) ? `, ${e(madeBy(x))}` : ''}: ${plural(x.count, x.unit)}</li>`).join('')}${glass.map(g => `<li>${e(g.place)}: ${e(g.what)}</li>`).join('')}</ul>` : ''}
${title('Price')}${priceHtml(job, p, h)}`;
}

/** One design as it is offered: with its drawings and price, and a picture (a data URL) where there is one. */
export type Offered = Design & { list: Sheet[]; price: Price; picture?: string };
/** The designs that go on the proposal: all that are ticked, or the open one when none is. */
export function offered(job: Job): Offered[] {
  const all = designs(job), shown = all.filter(d => d.shown);
  return (shown.length ? shown : all.filter(d => d.open)).map(d => ({ ...d, list: sheets(d.job), price: priceOf(d.job), picture: d.job.pictures.find(x => isCurrent(d.job, x))?.jpeg }));
}

/** The first page of a proposal with several designs: side by side, with only what tells them apart, then what they have in common. */
function compare(of: Offered[]): string {
  const facts = of.map(d => traits(d.job)), what = [...new Set(facts.flatMap(f => f.map(t => t.what)))], is = (i: number, w: string) => facts[i].find(t => t.what === w)?.is ?? '', alike = what.filter(w => of.every((_, i) => is(i, w) === is(0, w)));
  return `<h2>Choose one</h2><div class="choose" style="--n:${Math.min(3, of.length)}">${of.map((d, i) => `<div data-choice="${e(d.letter)}">${d.picture ? `<img src="${d.picture}" alt="${e(d.name)}">` : ''}<h3>${d.letter}. ${e(d.name)}</h3><p class="sum">${d.price.total ? e(money(d.price.total, d.job.currency)) : 'No price yet'}</p>${d.price.total && (d.price.missing.length || d.price.gaps.length) ? '<p class="bad">Not everything is in this price yet.</p>' : ''}${d.note.trim() ? `<p class="lines">${e(d.note.trim())}</p>` : ''}${what.filter(w => !alike.includes(w)).map(w => `<p><span class="soft">${e(w)}</span><br>${e(is(i, w) || 'None')}</p>`).join('')}</div>`).join('')}</div>
${alike.length ? `<h3>The same in ${of.length === 2 ? 'both' : 'all'}</h3><ul>${alike.map(w => `<li>${e(w)}: ${e(is(0, w))}</li>`).join('')}</ul>` : ''}`;
}

/** `unfinished`: the build-up of the open design is not up to date. The client reads this paper, so it says only that the price can still change, not which part is missing. */
export function proposalHtml(job: Job, day: string, of: Offered[] = offered(job), unfinished = false): string {
  const { offer } = job, holds = until(day, offer.validDays), paragraphs = (title: string, text: string) => text.trim() ? `<h2>${title}</h2><p class="lines">${e(text.trim())}</p>` : '', line = '<span class="write" style="min-width:50mm"></span>', [one] = of, several = of.length > 1, days = several ? null : daysToClient(one.job);
  return page(`${job.name}: proposal`, `${STYLE}<div class="head"><div class="who">${e(offer.from.trim() || 'Proposal')}</div><div class="when">${offer.from.trim() ? '<b>Proposal</b><br>' : ''}${e(day)}${holds ? `<br>Good until ${e(holds)}` : ''}</div></div>
<h1>${e(job.name)}</h1>${job.client ? `<p>For ${e(job.client)}</p>` : ''}${offer.intro.trim() ? `<p class="lines">${e(offer.intro.trim())}</p>` : ''}${unfinished && of.some(d => d.open) ? '<p class="bad" data-late="">Draft: this price can still change.</p>' : ''}${!several && one.picture ? `<img class="work" src="${one.picture}" alt="${e(one.name)}">` : ''}
${several ? `${compare(of)}${of.map(d => `<section class="one"><h2>${d.letter}. ${e(d.name)}</h2>${design(d.job, d.list, d.price, 'h3')}</section>`).join('')}` : design(one.job, one.list, one.price)}
${days ? `<h2>When</h2><p data-when="">${e(days)}.</p><p class="soft">This is our plan, not a promise: mortar and grout dry more slowly when it is cold or damp, and what is found behind old tile can take longer.</p>` : ''}${paragraphs('Not included', offer.excludes)}${paragraphs('Conditions', offer.terms)}
${of.every(d => !d.price.total) ? '<p class="bad" data-no-price="">Not to be signed yet: the price is missing.</p>' : `<div class="sign"><h2>Accepted</h2>${several ? `<p>Mark one:</p>${of.map(d => `<p><span class="box"></span><b>${d.letter}. ${e(d.name)}</b>${d.price.total ? `, ${e(money(d.price.total, d.job.currency))}` : ''}</p>`).join('')}` : ''}<p style="margin-top:8mm">Name ${line} &nbsp; Signature ${line} &nbsp; Date <span class="write"></span></p></div>`}`);
}
