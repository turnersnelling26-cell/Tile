// What the tools say about orders to suppliers: what is on order, what came, and what is on no order yet.
import type { Job } from '../src/core/job.ts';
import { cameOf, isLate, many, needsOf, SHELVES, stateOf, supplyOf, type Shelf } from '../src/core/supply.ts';

const STATE = { written: 'written, not marked as sent', sent: 'on its way', part: 'partly here', came: 'all here' };
export function supplied(job: Job, today: string): string {
  const { open, says } = supplyOf(job, needsOf(job)), of = (n: number, unit: string) => `${n} ${n === 1 ? unit : many(unit)}`;
  const orders = (job.supply ?? []).map(o => [`Order ${o.number} to ${o.to}, ${o.on}: ${STATE[stateOf(o)]}${o.need ? `, needed by ${o.need}` : ''}${isLate(o, today) ? ', LATE' : ''}.`, ...o.lines.map(l => { const came = cameOf(l), lots = [...new Set(l.came.map(c => c.lot).filter(Boolean))]; return `  ${of(l.count, l.unit)} ${l.name}${l.sku ? `, item ${l.sku}` : ''}${came ? `; ${came} here${lots.length ? `, lot ${lots.join(', ')}` : ''}` : ''} (${l.key})`; })].join('\n'));
  const left = (Object.keys(SHELVES) as Shelf[]).flatMap(s => { const here = open.filter(n => n.shelf === s); return here.length ? [`  ${SHELVES[s]} (${s}):`, ...here.map(n => `    ${n.loose || of(n.missing, n.unit)} ${n.name}${n.maker ? `, ${n.maker}` : ''}${n.sku ? `, item ${n.sku}` : ''} (${n.key})`)] : []; });
  return [...orders, ...says.map(s => `Look at this: ${s}`), left.length ? `On no order yet:\n${left.join('\n')}` : 'Everything on the buying list is ordered.'].join('\n\n');
}
