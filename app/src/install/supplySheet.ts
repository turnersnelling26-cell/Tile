// An order to a supplier on paper: what, how many, by when and where to, with room to check it in when it comes. No price is on it, and it says so. It says what was written down in the order (core/supply.ts).
import type { Job, SupplyOrder } from '../core/job.ts';
import { dateWords } from '../core/orders.ts';
import { cameOf, LOT_WORDS, many, wantsLot } from '../core/supply.ts';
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
