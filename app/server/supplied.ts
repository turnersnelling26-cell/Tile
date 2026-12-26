// What the tools say about orders to suppliers: what is on order, what came, and what is on no order yet.
import type { Job } from '../src/core/job.ts';
import { mayGoBack } from '../src/core/result.ts';
import { creditsOf, hereOf, isLate, many, needsOf, replaced, SHELVES, stateOf, supplyOf, WHY_BACK, type Shelf } from '../src/core/supply.ts';
import { money } from '../src/core/words.ts';

const STATE = { written: 'written, not marked as sent', sent: 'on its way', part: 'partly here', came: 'all here' };
export function supplied(job: Job, today: string): string {
  const needs = needsOf(job), { open, says } = supplyOf(job, needs), may = mayGoBack(job, undefined, needs), credits = creditsOf(job), cash = (n: number) => money(n, job.currency), of = (n: number, unit: string) => `${n} ${n === 1 ? unit : many(unit)}`;
  const orders = (job.supply ?? []).map(o => [`Order ${o.number} to ${o.to}, ${o.on}: ${STATE[stateOf(o)]}${o.need ? `, needed by ${o.need}` : ''}${isLate(o, today) ? ', LATE' : ''}.`, ...o.lines.map(l => { const came = hereOf(o, l), lots = [...new Set(l.came.map(c => c.lot).filter(Boolean))]; return `  ${of(l.count, l.unit)} ${l.name}${l.sku ? `, item ${l.sku}` : ''}${came ? `; ${came} here${lots.length ? `, lot ${lots.join(', ')}` : ''}` : ''} (${l.key})`; }),
    ...(o.back ?? []).map(b => `  Return ${b.number}, ${b.on}, ${WHY_BACK[b.why].toLowerCase()}: ${b.lines.map(x => { const l = o.lines.find(l => l.key === x.key); return `${of(x.count, l?.unit ?? 'pack')} ${l?.name ?? x.key}`; }).join('; ')}. ${replaced(o, b) ? 'The new goods in their place are here' : b.swap ? 'New goods come in their place: check them in with “came”' : b.credit ? `${cash(b.credit.amount)} credited on ${b.credit.on}` : `Credit AWAITED${b.expect === null ? '' : `, ${cash(b.expect)} expected`}: counted only once it came`}.${b.note ? ` ${b.note}` : ''}`)].join('\n'));
  const left = (Object.keys(SHELVES) as Shelf[]).flatMap(s => { const here = open.filter(n => n.shelf === s); return here.length ? [`  ${SHELVES[s]} (${s}):`, ...here.map(n => `    ${n.loose || of(n.missing, n.unit)} ${n.name}${n.maker ? `, ${n.maker}` : ''}${n.sku ? `, item ${n.sku}` : ''} (${n.key})`)] : []; });
  const back = [...credits.got ? [`Credits that came for returns: ${cash(credits.got)}. They lower what the job cost (job_result).`] : [], ...may.lines.length || may.ask.length ? [['Could go back for a credit, if the packs are unopened and the supplier takes them:', ...may.lines.map(x => `  ${of(x.count, x.line.unit)} ${x.line.name}, order ${x.order.number} to ${x.order.to}: ${x.why} (${x.line.key})`), ...may.ask.map(a => `  ${a}`)].join('\n')] : []];
  return [...orders, ...back, ...says.map(s => `Look at this: ${s}`), left.length ? `On no order yet:\n${left.join('\n')}` : 'Everything on the buying list is ordered.'].join('\n\n');
}
