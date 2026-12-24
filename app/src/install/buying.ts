// The buying list on paper and as a table for a spreadsheet, from the same count as the screen.
import type { Job } from '../core/job.ts';
import { amountOf, jobTakeoff } from '../core/takeoff.ts';
import { KIND_WORDS, money, perWords, plural } from '../core/words.ts';
import { escape as e } from '../make/cutfile.ts';

export const LEFT_OUT = 'Not counted: backer rod, primer, wall board and what holds it, spacers, tax, delivery and labor.';

/** The table of the list, to put in a page. */
export function buyingTable(job: Job, notes = false): string {
  const { items, total, unpriced, gaps, failed } = jobTakeoff(job);
  const rows = items.map(p => { const { material: m, packs, cost } = p; return `<tr><td>${e(m.name)}${m.maker ? `, ${e(m.maker)}` : ''}${p.unit === 'stone' ? ' (for inlay)' : ''}${m.verified ? '' : ' <span class="bad">not checked</span>'}${notes ? `<br><span class="soft">${[p.layers.join('; '), ...p.notes].map(e).join('<br>')}</span>` : ''}</td><td class="n">${amountOf(p, 'need', job.units)}${p.have ? `, ${p.have} on hand` : ''}</td><td class="n">${packs === null ? '' : plural(packs, m.pack.kind)}</td><td class="n">${m.price ? `${e(money(m.price.amount, job.currency))} per ${perWords(m)}` : ''}</td><td class="n">${cost === null ? '' : e(money(cost, job.currency))}</td></tr>`; });
  const missing = [...(failed.length ? [`Not counted, because of a problem to fix first: ${failed.join(', ')}.`] : []), ...gaps];
  return `<h3>To buy, with ${job.rules.wastePercent}% waste</h3>${missing.length ? `<ul class="bad">${missing.map(g => `<li>${e(g)}</li>`).join('')}</ul>` : ''}<table><tr><th>Material</th><th class="n">Amount</th><th class="n">Buy</th><th class="n">Price</th><th class="n">Cost</th></tr>${rows.join('')}<tr><th colspan="4">${unpriced ? `Total so far, without ${plural(unpriced, 'item')} that ${unpriced === 1 ? 'has' : 'have'} no cost` : 'Total'}</th><th class="n">${e(money(total, job.currency))}</th></tr></table><p class="soft">${LEFT_OUT}</p>`;
}

/** One row per material, in the form spreadsheets open. Amounts are plain numbers with their unit in a column of their own. */
export function buyingCsv(job: Job): string {
  const { items, total, unpriced, failed, gaps } = jobTakeoff(job), metric = job.units === 'mm';
  const cell = (v: string | number) => {
    // A cell that starts like a formula would be run by the spreadsheet.
    const text = typeof v === 'number' ? String(v) : /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  const size: Record<string, [string, number]> = { tiles: ['tiles', 1], sheets: ['sheets', 1], litres: ['litres', 1], area: metric ? ['m2', 1e6] : ['sq ft', 304.8 ** 2], length: metric ? ['m', 1000] : ['ft', 304.8] };
  size.stone = size.area;
  const rows = items.map(p => {
    const m = p.material, [unit, per] = size[p.unit], n = (v: number) => +(v / per).toFixed(3);
    return [m.name, m.maker, KIND_WORDS[m.type], n(p.used), unit, p.unit === 'length' || p.unit === 'stone' ? p.need : n(p.need), p.unit === 'length' ? 'pieces' : p.unit === 'stone' ? 'tiles or slabs' : unit, p.packs ?? '', p.packs === null ? '' : m.pack.kind,
      m.price?.amount ?? '', m.price ? perWords(m) : '', p.cost ?? '', job.currency, m.verified ? 'yes' : 'no', p.layers.join('; '), p.notes.join(' ')];
  });
  const head = ['Material', 'Brand and product', 'Kind', 'Used', 'Unit', `With ${job.rules.wastePercent}% waste`, 'Unit', 'Buy', 'Packs of', 'Price', 'Price per', 'Cost', 'Currency', 'Checked', 'Where', 'Notes'];
  const end = [[unpriced ? `Total so far, ${plural(unpriced, 'item')} without a cost` : 'Total', ...Array(10).fill(''), total, job.currency], ...failed.map(f => [`Not counted: ${f} has a problem to fix first.`]), ...gaps.map(g => [g]), [LEFT_OUT]];
  // The mark at the start tells Excel that the text is UTF-8.
  return '\ufeff' + [head, ...rows, ...end].map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
