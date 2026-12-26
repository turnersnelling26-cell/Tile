// An order to a supplier on paper: what, how many, by when and where to, with room to check it in when it comes. No price is on it, and it says so. It says what was written down in the order (core/supply.ts).
import type { Job, SupplyOrder, SupplyReturn } from '../core/job.ts';
import { dateWords } from '../core/orders.ts';
import { backWords, brokenOf, cameOf, LOT_WORDS, many, pieceOf, wantsLot, WHY_BACK } from '../core/supply.ts';
import { money, plural } from '../core/words.ts';
import { escape as e } from '../make/cutfile.ts';
import { page } from './package.ts';

export function supplyHtml(job: Job, o: SupplyOrder): string {
  const from = job.offer.from.trim(), facts = [['For the job', job.name], ['Needed by', o.need ? dateWords(o.need) : ''], ['Deliver to', o.ship.trim()], ['Ordered by', from]].filter(([, v]) => v);
  const rows = o.lines.map((l, i) => { const came = cameOf(l), lots = l.came.map(c => c.lot).filter(Boolean); return `<tr><td class="n">${i + 1}</td><td>${e(l.sku || 'none')}</td><td>${e(l.name)}${l.maker ? `<br><span class="soft">${e(l.maker)}</span>` : ''}</td><td class="n"><b>${l.count}</b> ${e(l.count === 1 ? l.unit : many(l.unit))}</td><td class="n">${came || '<span class="write"></span>'}${brokenOf(o, l.key) ? `<br><span class="soft">${e(plural(brokenOf(o, l.key), pieceOf(job, l.key)))} broken or wrong</span>` : ''}</td><td>${lots.length ? e([...new Set(lots)].join(', ')) : wantsLot(l, job) ? '<span class="write"></span>' : ''}</td></tr>`; });
  return page(`${job.name}: order ${o.number} to ${o.to}`, `<h1>Order ${o.number}</h1><p>To ${e(o.to)}, ${dateWords(o.on)}</p>
<table style="width:auto;margin:3mm 0 5mm">${facts.map(([k, v]) => `<tr><th>${k}</th><td style="white-space:pre-line">${e(v)}</td></tr>`).join('')}</table>
<table><tr><th class="n">No.</th><th>Item number</th><th>What</th><th class="n">Order</th><th class="n">Came</th><th>Shade and size lot</th></tr>${rows.join('')}</table>
${o.lines.some(l => wantsLot(l, job)) ? `<p>${LOT_WORDS}</p>` : ''}${o.note.trim() ? `<p style="white-space:pre-line">${e(o.note.trim())}</p>` : ''}
<p class="soft">Amounts are counted from the drawing, with ${job.rules.wastePercent}% waste for tile. No prices are given: please confirm price and date before shipping. The last two columns are for checking the delivery in, before the driver leaves.</p>`);
}

/** What goes back to the supplier, for their counter: the item numbers of the order it came on, and room for what they take, their fee and the credit. */
export function returnHtml(job: Job, o: SupplyOrder, b: SupplyReturn): string {
  const some = b.lines.some(x => x.box !== undefined), one = b.lines.length === 1 ? pieceOf(job, b.lines[0].key) : 'piece';
  const blank = '<span class="write"></span>', facts = [['From', `Order ${o.number} of ${dateWords(o.on)}`], ['For the job', job.name], ['Why', WHY_BACK[b.why]], ['We ask for', b.swap ? 'New goods in place of these' : 'A credit'], ['Returned by', job.offer.from.trim()]].filter(([, v]) => v);
  const rows = b.lines.map((x, i) => { const { key, count, box } = x, l = o.lines.find(l => l.key === key), lots = [...new Set(l?.came.map(c => c.lot).filter(Boolean))]; return `<tr><td class="n">${i + 1}</td><td>${e(l?.sku || 'none')}</td><td>${e(l?.name ?? key)}${l?.maker ? `<br><span class="soft">${e(l.maker)}</span>` : ''}</td><td class="n"><b>${count}</b> ${e(backWords(job, o, x).slice(String(count).length + 1))}${box !== undefined ? `<br><span class="soft">${box === null ? 'out of a box' : `a box holds ${box}`}</span>` : ''}</td><td>${lots.length ? e(lots.join(', ')) : ''}</td><td class="n">${blank}</td></tr>`; });
  const said = (words: string, value: string) => `<tr><td>${words}</td><td>${value || blank}</td></tr>`;
  return page(`${job.name}: return ${b.number} of order ${o.number} to ${o.to}`, `<h1>Return ${b.number} of order ${o.number}</h1><p>To ${e(o.to)}, ${dateWords(b.on)}</p>
<table style="width:auto;margin:3mm 0 5mm">${facts.map(([k, v]) => `<tr><th>${k}</th><td style="white-space:pre-line">${e(v)}</td></tr>`).join('')}</table>
<table><tr><th class="n">No.</th><th>Item number</th><th>What</th><th class="n">${b.why === 'broken' && b.lines.every(x => x.box !== undefined) ? 'Broken' : 'Goes back'}</th><th>Lot it came in</th><th class="n">Taken back</th></tr>${rows.join('')}</table>${b.note ? `<p style="white-space:pre-line">${e(b.note)}</p>` : ''}
<h3>Filled in at the counter</h3><table style="width:auto;min-width:110mm">${b.swap ? said('New goods will be here on', b.here ? `Came ${dateWords(b.here)}` : '') : said('Fee for taking it back', '') + (b.expect !== null && !b.credit ? said(some ? 'Credit we expect' : 'Credit you told us, with tax', e(money(b.expect, job.currency))) : '') + said('Credit, with tax', b.credit ? `${e(money(b.credit.amount, job.currency))}, ${dateWords(b.credit.on)}` : '') + said('Credit note number', '')}${said('Received by', '')}${said('Date', '')}</table>
${some ? `<p>These came broken or wrong in boxes that were delivered; the rest of ${b.lines.length === 1 ? 'the box' : 'each box'} stays with us.${b.swap ? ` Please send the new ${e(plural(2, one).slice(2))} from the same shade and size lot.` : ''}</p>` : ''}
<p class="soft">Bring the receipt or invoice of the order. ${some ? 'Take photos of the broken pieces and of the label on the box: the supplier may ask for them.' : 'Whether opened packs or cut goods are taken back is up to the supplier.'}</p>`);
}
