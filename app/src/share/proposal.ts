// The proposal: one or two pages that say what will be done, with what, for how much, what is not included, and room to accept. Made from the job alone.
import { liveParts } from '../core/amounts.ts';
import { area } from '../core/geometry.ts';
import { cutFrom, settingOf, type Job, type Material } from '../core/job.ts';
import { priceOf, type Price } from '../core/price.ts';
import { faceWords } from '../core/tileShape.ts';
import { formatLength, SQFT_MM2 } from '../core/units.ts';
import { grouped, KIND_WORDS, madeBy, money, plural } from '../core/words.ts';
import { page, sheets, type Sheet } from '../install/package.ts';
import { escape as e } from '../make/cutfile.ts';
import { isCurrent, priceTable } from './presentation.ts';

const STYLE = `<style>@page { size: portrait; margin: 14mm } body { max-width: 182mm } .head { display: flex; justify-content: space-between; gap: 10mm; border-bottom: 2px solid #1d2224; padding-bottom: 4mm; margin-bottom: 5mm } .head .who { white-space: pre-line } .head .who::first-line { font-size: 14pt; font-weight: 600 } .head .when { text-align: right; white-space: nowrap }
h2 { margin: 7mm 0 1.5mm; font-size: 13pt; break-after: avoid } img.work { display: block; width: 100%; max-height: 95mm; object-fit: cover; margin: 4mm 0 } .lines { white-space: pre-line } table.price { max-width: none } table.price td, table.price th { padding: 1.6mm 2mm 1.6mm 0 } table.price tr:last-child th { font-size: 13pt; border-bottom: 2px solid #1d2224 } .box { display: inline-block; width: 4mm; height: 4mm; border: 1px solid #1d2224; vertical-align: -0.5mm; margin-right: 2mm } .sign { break-inside: avoid }</style>`;
const PATTERNS: Record<string, string> = { grid: 'straight joints', 'running-bond': 'rows', 'random-bond': 'uneven rows', 'fish-scale': 'fish scales', 'star-cross': 'star and cross', 'octagon-dot': 'octagon and dot', 'four-sizes': 'four sizes', courses: 'rows of different tile' };

/** A date some days on, in the same words as `day`. Null when the day cannot be read. */
export function until(day: string, days: number): string | null {
  const from = new Date(day);
  if (!days || Number.isNaN(from.getTime())) return null;
  from.setDate(from.getDate() + days);
  return from.toLocaleDateString('en-US', { dateStyle: 'long' });
}

/** An area as it is said, to the nearest whole square foot or tenth of a square metre: the lines of the price have the exact one. */
const areaWords = (mm2: number, units: Job['units']) => units === 'in' ? `about ${Math.max(1, Math.round(mm2 / SQFT_MM2))} sq ft` : `about ${Math.max(0.1, Math.round(mm2 / 1e5) / 10)} m²`;
/** What is laid in each space: every kind of tile once, with how much of it and where. */
function scope(job: Job, list: Sheet[]): string {
  const find = (id: string) => job.materials.find(m => m.id === id)!, len = (n: number) => formatLength(n, job.units), about = (n: number) => areaWords(n, job.units);
  return grouped(list.map(s => ({ name: s.surface.name, sheet: s }))).reduce<{ title: string; items: { item: { sheet: Sheet }; short: string }[] }[]>((all, g) => g.title || !all.length || all.at(-1)!.title ? [...all, { ...g }] : [...all.slice(0, -1), { title: '', items: [...all.at(-1)!.items, ...g.items] }], []).map(g => {
    const rows = new Map<string, { where: string[]; size: number; text: string }>();
    for (const { item: { sheet }, short } of g.items) for (const { layer: l, grouted } of sheet.layout?.layers ?? []) {
      const tiles = cutFrom(l).map(find), main = tiles[0], how = l.type === 'field' ? `${PATTERNS[l.pattern.type] ?? l.pattern.type.replaceAll('-', ' ')}${l.pattern.type === 'running-bond' ? `, each moved ${Math.round(l.pattern.offset * 100)}%` : ''}` : l.type === 'border' ? `border ${len(l.width)} wide` : l.type === 'inlay' ? `inlay “${l.name}”` : `mosaic “${l.name}”`;
      const faced = l.type === 'field' ? faceWords(main, len) : '', text = `<b>${e(tiles.length > 3 ? `${main.name} and ${tiles.length - 1} more` : tiles.map(t => t.name).join(', '))}</b>${madeBy(main) ? `, ${e(madeBy(main))}` : ''}${faced ? `, ${e(faced)}` : ''}${faced.includes(how) ? '' : `, ${e(how)}`}. ${e(find(l.grout).name)}, ${len(l.joint)} joints.`;
      const place = short.replace(/,.*/, ''), r = rows.get(text) ?? { where: [], size: 0, text };
      rows.set(text, { ...r, where: r.where.includes(place) ? r.where : [...r.where, place], size: r.size + area(grouted) });
    }
    return `${g.title ? `<h3>${e(g.title)}</h3>` : ''}<table>${[...rows.values()].map(r => `<tr><td>${r.text}<br><span class="soft">${e(r.where.join(', '))}</span></td><td class="n">${about(r.size)}</td></tr>`).join('')}</table>`;
  }).join('');
}

export function proposalHtml(job: Job, day: string, list: Sheet[] = sheets(job), p: Price = priceOf(job)): string {
  const { offer } = job, amount = (n: number) => e(money(n, job.currency)), holds = until(day, offer.validDays), picture = job.pictures.find(x => isCurrent(job, x));
  const behind = new Set(list.flatMap(s => settingOf(job, s.surface))), system = job.materials.filter(m => behind.has(m.id)).sort((a, b) => a.type.localeCompare(b.type)), standIn = (m: Material) => m.verified || m.product ? '' : ' <span class="soft">(product to be confirmed)</span>';
  const live = liveParts(job).filter(x => x.count > 0), parts = live.filter(x => !x.fixture), fixtures = live.filter(x => x.fixture), paragraphs = (title: string, text: string) => text.trim() ? `<h2>${title}</h2><p class="lines">${e(text.trim())}</p>` : '';
  const line = '<span class="write" style="min-width:50mm"></span>';
  return page(`${job.name}: proposal`, `${STYLE}<div class="head"><div class="who">${e(offer.from.trim() || 'Proposal')}</div><div class="when">${offer.from.trim() ? '<b>Proposal</b><br>' : ''}${e(day)}${holds ? `<br>Good until ${e(holds)}` : ''}</div></div>
<h1>${e(job.name)}</h1>${job.client ? `<p>For ${e(job.client)}</p>` : ''}${offer.intro.trim() ? `<p class="lines">${e(offer.intro.trim())}</p>` : ''}${picture ? `<img class="work" src="${picture.jpeg}" alt="${e(picture.name)}">` : ''}
<h2>The work</h2>${scope(job, list)}
${system.length || parts.length ? `<h2>Behind and around the tile</h2><ul>${system.map(m => `<li>${KIND_WORDS[m.type]}: ${e(m.name)}${madeBy(m) ? `, ${e(madeBy(m))}` : ''}${standIn(m)}</li>`).join('')}${parts.map(x => `<li>${e(x.name)}${madeBy(x) ? `, ${e(madeBy(x))}` : ''}: ${plural(x.count, x.unit)}</li>`).join('')}</ul>` : ''}
${fixtures.length ? `<h2>Fixtures and glass</h2><ul>${fixtures.map(x => `<li>${e(x.name)}${madeBy(x) ? `, ${e(madeBy(x))}` : ''}: ${plural(x.count, x.unit)}</li>`).join('')}</ul>` : ''}
<h2>Price</h2>${priceTable(job, p)}
${p.options.length ? `<h2>You can add</h2><table>${p.options.map(o => `<tr><td><span class="box"></span>${e(o.text)}${o.detail ? `, ${e(o.detail)}` : ''}</td><td class="n">+ ${amount(o.amount)}</td></tr>`).join('')}</table>${offer.taxPercent ? `<p class="soft">${offer.taxOn === 'everything' ? 'Tax is in these amounts.' : 'No tax is added to these amounts.'}</p>` : ''}` : ''}
${p.deposit ? `<p style="margin-top:4mm">To pay when the work is agreed: <b>${amount(p.deposit)}</b> (${offer.depositPercent}% of the total).</p>` : ''}
${paragraphs('Not included', offer.excludes)}${paragraphs('Conditions', offer.terms)}
<div class="sign"><h2>Accepted</h2><p style="margin-top:8mm">Name ${line} &nbsp; Signature ${line} &nbsp; Date <span class="write"></span></p></div>`);
}
