// The buying list on paper and as a table for a spreadsheet, from the same count as the screen.
import { cutFrom, type Job } from '../core/job.ts';
import { SEALERS, type OutOfDate } from '../core/assembly.ts';
import { amountOf, jobTakeoff, sumOf } from '../core/takeoff.ts';
import { KIND_WORDS, madeBy, money, perWords, plural } from '../core/words.ts';
import { escape as e } from '../make/cutfile.ts';
import { lateLines } from './late.ts';

/** What nobody has put in: once a part does something, it is on the list and no longer named here. */
export function leftOut(job: Job): string {
  const has = (role: RegExp) => job.parts.some(p => p.count > 0 && role.test(p.role ?? '')), spaced = (kind: RegExp) => job.parts.some(p => p.counts && kind.test(p.counts.by));
  const out = ['backer rod', ...has(/primer/) ? [] : ['primer'], ...has(/-board$/) ? [] : ['wall board and what holds it'], ...has(/^drain/) ? [] : ['drains'], ...has(/corners$/) ? [] : ['corners'], ...spaced(/^spacers$/) ? [] : ['spacers'], ...spaced(/^(clips|wedges)$/) ? [] : ['leveling clips'], ...job.layers.some(l => cutFrom(l).some(id => job.materials.some(m => m.id === id && m.type === 'stone'))) && !has(/^sealer$/) && !job.parts.some(p => p.count > 0 && SEALERS.includes(p.product)) ? ['sealer for the stone'] : []];
  return `Not counted, unless added by the piece: ${out.join(', ')} and tools. Tax, delivery and labor are never in this list.`;
}

/** The table of the list, to put in a page. What is not in it stands above it: under it, it could end up alone on a page. `prices` false: what it costs is left out, for whoever should not see it. Nothing is said of prices either when none is known. */
export function buyingTable(job: Job, notes = false, prices = true): string {
  const list = jobTakeoff(job), { items, parts, gaps, failed, undecided } = list, sum = sumOf(list), priced = prices && (items.some(p => p.cost !== null || p.material.price) || parts.some(p => p.part.price !== null)), cells = (price: string, cost: string) => priced ? `<td class="n">${price}</td><td class="n">${cost}</td>` : '';
  const rows = items.map(p => { const { material: m, packs, cost } = p; return `<tr><td>${e(m.name)}${madeBy(m) ? `, ${e(madeBy(m))}` : ''}${p.unit === 'stone' ? ' (for inlay)' : ''}${m.verified ? '' : ` <span class="bad">${m.product ? 'from the catalog' : 'not checked'}</span>`}${notes ? `<br><span class="soft">${[p.layers.join('; '), ...m.packFor ? [`Coverage for: ${m.packFor}.`] : [], ...p.notes.filter(n => priced || !n.startsWith('No price entered'))].map(e).join('<br>')}</span>` : ''}</td><td class="n">${amountOf(p, 'need', job.units)}${p.have ? `, ${p.have} on hand` : ''}</td><td class="n">${p.shared ? e(p.shared) : packs === null ? '' : plural(packs, m.pack.kind)}</td>${cells(m.price ? `${e(money(m.price.amount, job.currency))} per ${perWords(m)}` : '', cost === null ? '' : e(money(cost, job.currency)))}</tr>`; });
  rows.push(...parts.map(({ part: p, cost, shared }) => `<tr><td>${e(p.name)}${madeBy(p) ? `, ${e(madeBy(p))}` : ''}${p.verified ? '' : ` <span class="bad">${p.product ? 'from the catalog' : 'not checked'}</span>`}${notes && p.note ? `<br><span class="soft">${e(p.note)}</span>` : ''}</td>${shared ? `<td></td><td class="n">${e(shared)}</td>` : `<td class="n">${plural(p.count, p.unit)}</td><td class="n">${plural(p.count, p.unit)}</td>`}${cells(p.price === null ? '' : `${e(money(p.price, job.currency))} per ${p.unit}`, cost === null ? '' : e(money(cost, job.currency)))}</tr>`));
  const missing = [...(failed.length ? [`Not counted, because of a problem to fix first: ${failed.join(', ')}.`] : []), ...gaps, ...undecided ? [undecided] : []];
  return `<h3>To buy, with ${job.rules.wastePercent}% waste</h3><p class="soft">${leftOut(job)}${prices && !priced ? ' No price is entered for any of these.' : ''}</p>${missing.length ? `<ul class="bad">${missing.map(g => `<li>${e(g)}</li>`).join('')}</ul>` : ''}<table><tr><th>Material</th><th class="n">Amount</th><th class="n">Buy</th>${priced ? '<th class="n">Price</th><th class="n">Cost</th>' : ''}</tr>${rows.join('')}${priced ? `<tr><th colspan="4">${sum.label}</th><th class="n">${sum.amount === null ? '' : e(money(sum.amount, job.currency))}</th></tr>` : ''}</table>`;
}

/** One row per material, in the form spreadsheets open. Amounts are plain numbers with their unit in a column of their own. */
export function buyingCsv(job: Job, late: OutOfDate | null = null): string {
  const list = jobTakeoff(job), { items, parts, failed, gaps, undecided } = list, sum = sumOf(list), metric = job.units === 'mm';
  const cell = (v: string | number) => {
    // A cell that starts like a formula would be run by the spreadsheet.
    const text = typeof v === 'number' ? String(v) : /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  const size: Record<string, [string, number]> = { tiles: ['tiles', 1], sheets: ['sheets', 1], litres: ['litres', 1], area: metric ? ['m2', 1e6] : ['sq ft', 304.8 ** 2], length: metric ? ['m', 1000] : ['ft', 304.8] };
  size.stone = size.area;
  const rows = items.map(p => {
    const m = p.material, [unit, per] = size[p.unit], n = (v: number) => +(v / per).toFixed(3);
    return [m.name, m.maker, m.sku ?? '', KIND_WORDS[m.type], n(p.used), unit, p.unit === 'length' || p.unit === 'stone' ? p.need : n(p.need), p.unit === 'length' ? 'pieces' : p.unit === 'stone' ? 'tiles or slabs' : unit, p.packs ?? '', p.packs === null ? '' : m.pack.kind,
      m.price?.amount ?? '', m.price ? perWords(m) : '', p.cost ?? '', job.currency, m.verified ? 'yes' : 'no', p.layers.join('; '), [...m.packFor ? [`Coverage for: ${m.packFor}.`] : [], ...p.shared ? [`${p.shared}.`] : [], ...p.notes].join(' '), m.source];
  });
  rows.push(...parts.map(({ part: p, cost, shared }) => [p.name, p.maker, p.sku, 'Bought by the piece', p.count, p.unit, p.count, p.unit, p.count, p.unit, p.price ?? '', p.price === null ? '' : p.unit, cost ?? '', job.currency, p.verified ? 'yes' : 'no', p.note, shared ? `${shared}.` : '', p.source]));
  const head = ['Material', 'Brand and product', 'Item number', 'Kind', 'Used', 'Unit', `With ${job.rules.wastePercent}% waste`, 'Unit', 'Buy', 'Packs of', 'Price', 'Price per', 'Cost', 'Currency', 'Checked', 'Where', 'Notes', 'Source'];
  const end = [[sum.label, ...Array(11).fill(''), sum.amount ?? '', job.currency], ...failed.map(f => [`Not counted: ${f} has a problem to fix first.`]), ...gaps.map(g => [g]), ...undecided ? [[undecided]] : [], [leftOut(job)]];
  // The mark at the start tells Excel that the text is UTF-8.
  return '\ufeff' + [...lateLines(late).map(l => [l]), head, ...rows, ...end].map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
