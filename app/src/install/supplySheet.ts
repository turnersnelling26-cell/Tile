// An order to a supplier on paper: what, how many, by when and where to, with room to check it in when it comes. No price is on it, and it says so. It says what was written down in the order (core/supply.ts).
import type { Job, SupplyOrder, SupplyReturn } from '../core/job.ts';
import { dateWords } from '../core/orders.ts';
import { cameOf, LOT_WORDS, many, wantsLot, WHY_BACK } from '../core/supply.ts';
import { money } from '../core/words.ts';
import { escape as e } from '../make/cutfile.ts';
import { page } from './package.ts';

export function supplyHtml(job: Job, o: SupplyOrder): string {
  const from = job.offer.from.trim(), facts = [['For the job', job.name], ['Needed by', o.need ? dateWords(o.need) : ''], ['Deliver to', o.ship.trim()], ['Ordered by', from]].filter(([, v]) => v);
  const rows = o.lines.map((l, i) => { const came = cameOf(l), lots = l.came.map(c => c.lot).filter(Boolean); return `<tr><td class="n">${i + 1}</td><td>${e(l.sku || 'none')}</td><td>${e(l.name)}${l.maker ? `<br><span class="soft">${e(l.maker)}</span>` : ''}</td><td class="n"><b>${l.count}</b> ${e(l.count === 1 ? l.unit : many(l.unit))}</td><td class="n">${came || '<span class="write"></span>'}</td><td>${lots.length ? e([...new Set(lots)].join(', ')) : wantsLot(l, job) ? '<span class="write"></span>' : ''}</td></tr>`; });
  return page(`${job.name}: order ${o.number} to ${o.to}`, `<h1>Order ${o.number}</h1><p>To ${e(o.to)}, ${dateWords(o.on)}</p>
<table style="width:auto;margin:3mm 0 5mm">${facts.map(([k, v]) => `<tr><th>${k}</th><td style="white-space:pre-line">${e(v)}</td></tr>`).join('')}</table>
<table><tr><th class="n">No.</th><th>Item number</th><th>What</th><th class="n">Order</th><th class="n">Came</th><th>Shade and size lot</th></tr>${rows.join('')}</table>
${o.lines.some(l => wantsLot(l, job)) ? `<p>${LOT_WORDS}</p>` : ''}${o.note.trim() ? `<p style="white-space:pre-line">${e(o.note.trim())}</p>` : ''}
<p class="soft">Amounts are counted from the drawing, with ${job.rules.wastePercent}% waste for tile. No prices are given: please confirm price and date before shipping. The last two columns are for checking the delivery in, before the driver leaves.</p>`);
}

/** What goes back to the supplier, for their counter: the item numbers of the order it came on, and room for what they take, their fee and the credit. */
export function returnHtml(job: Job, o: SupplyOrder, b: SupplyReturn): string {
  const blank = '<span class="write"></span>', facts = [['From', `Order ${o.number} of ${dateWords(o.on)}`], ['For the job', job.name], ['Why', WHY_BACK[b.why]], ['We ask for', b.swap ? 'New goods in place of these' : 'A credit'], ['Returned by', job.offer.from.trim()]].filter(([, v]) => v);
  const rows = b.lines.map(({ key, count }, i) => { const l = o.lines.find(l => l.key === key), lots = [...new Set(l?.came.map(c => c.lot).filter(Boolean))]; return `<tr><td class="n">${i + 1}</td><td>${e(l?.sku || 'none')}</td><td>${e(l?.name ?? key)}${l?.maker ? `<br><span class="soft">${e(l.maker)}</span>` : ''}</td><td class="n"><b>${count}</b> ${e(l ? count === 1 ? l.unit : many(l.unit) : '')}</td><td>${lots.length ? e(lots.join(', ')) : ''}</td><td class="n">${blank}</td></tr>`; });
  const said = (words: string, value: string) => `<tr><td>${words}</td><td>${value || blank}</td></tr>`;
  return page(`${job.name}: return ${b.number} of order ${o.number} to ${o.to}`, `<h1>Return ${b.number} of order ${o.number}</h1><p>To ${e(o.to)}, ${dateWords(b.on)}</p>
<table style="width:auto;margin:3mm 0 5mm">${facts.map(([k, v]) => `<tr><th>${k}</th><td style="white-space:pre-line">${e(v)}</td></tr>`).join('')}</table>
<table><tr><th class="n">No.</th><th>Item number</th><th>What</th><th class="n">Goes back</th><th>Lot it came in</th><th class="n">Taken back</th></tr>${rows.join('')}</table>${b.note ? `<p style="white-space:pre-line">${e(b.note)}</p>` : ''}
<h3>Filled in at the counter</h3><table style="width:auto;min-width:110mm">${b.swap ? said('New goods will be here on', '') : said('Fee for taking it back', '') + (b.expect !== null && !b.credit ? said('Credit you told us, with tax', e(money(b.expect, job.currency))) : '') + said('Credit, with tax', b.credit ? `${e(money(b.credit.amount, job.currency))}, ${dateWords(b.credit.on)}` : '') + said('Credit note number', '')}${said('Received by', '')}${said('Date', '')}</table>
<p class="soft">Bring the receipt or invoice of the order. Whether opened packs or cut goods are taken back is up to the supplier.</p>`);
}
