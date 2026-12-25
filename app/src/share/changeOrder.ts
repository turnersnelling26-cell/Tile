// A change order on paper: what changes, with the changed surfaces before and after, what that costs, the new total, and room to sign. What it says was written down
// when the order was made (core/orders.ts); only the drawings are made again, from the two designs that were kept.
import { layoutSurface } from '../core/layout.ts';
import { readJob, type Job, type Order } from '../core/job.ts';
import { baseOf, before, compare, dateWords, dayWordsOf, signed } from '../core/orders.ts';
import { money, plural } from '../core/words.ts';
import { page } from '../install/package.ts';
import { escape as e } from '../make/cutfile.ts';
import { colorNote, colorSvg } from './presentation.ts';
import { STYLE } from './proposal.ts';

const MOST = 4;
const LOOK = `<style>.twice { display: grid; grid-template-columns: 1fr 1fr; gap: 6mm; align-items: end; margin: 2mm 0 5mm; break-inside: avoid } .twice b { display: block; font-weight: 400; color: #5d676b } .twice svg { max-width: 100%; height: auto; -webkit-print-color-adjust: exact; print-color-adjust: exact } h3.what { margin: 4mm 0 0 } table.sums { margin-top: 5mm } table.price, table.sums { width: 100% } ul.changes { margin: 1mm 0; padding-left: 5mm } ul.changes li { margin-bottom: 1mm }</style>`;

/** The surfaces that look different, before and after. A few are enough: the largest first. */
function drawings(job: Job, o: Order): string {
  const was = baseOf(job, o), now = readJob(o.job), seen = compare(was, now).seen, size = (j: Job, id: string) => { const s = j.surfaces.find(s => s.id === id); if (!s) return 0; const x = s.outline.map(p => p[0]), y = s.outline.map(p => p[1]); return (Math.max(...x) - Math.min(...x)) * (Math.max(...y) - Math.min(...y)); };
  const ids = [...seen].sort((a, b) => Math.max(size(now, b), size(was, b)) - Math.max(size(now, a), size(was, a)));
  const draw = (j: Job, id: string, none: string) => { const s = j.surfaces.find(s => s.id === id); if (!s || !j.layers.some(l => l.surface === id)) return `<p class="soft">${none}</p>`; try { const laid = layoutSurface(j, id); return colorSvg(j, s, laid, [84, 62]) + colorNote(j, s, laid, [84, 62]); } catch { return '<p class="soft">Not drawn</p>'; } };
  const shown = ids.slice(0, MOST).map(id => `<div data-surface="${e(id)}"><h3 class="what">${e((now.surfaces.find(s => s.id === id) ?? was.surfaces.find(s => s.id === id))!.name)}</h3><div class="twice"><div><b>As agreed before</b>${draw(was, id, 'Not there before')}</div><div><b>With this change</b>${draw(now, id, 'Left out')}</div></div></div>`);
  return shown.length ? `<h2>Before and after</h2>${shown.join('')}${ids.length > MOST ? `<p class="soft">${plural(ids.length - MOST, 'smaller surface')} ${ids.length - MOST === 1 ? 'is' : 'are'} not drawn here.</p>` : ''}` : '';
}

export function changeOrderHtml(job: Job, o: Order): string {
  const own = readJob(o.job), { offer, currency } = own, { contract, earlier, total } = before(job, o), line = '<span class="write" style="min-width:42mm"></span>', row = (text: string, amount: string, detail = '') => `<tr><td>${e(text)}${detail ? `<br><span class="soft">${e(detail)}</span>` : ''}</td><td class="n">${amount}</td></tr>`, plus = (n: number) => e(signed(n, currency));
  const priced = o.lines.length > 0 || o.extras.length > 0 || o.tax !== 0, lines = offer.itemized ? [...o.lines.map(l => row(l.text, plus(l.amount), l.detail)), ...o.extras.map(x => row(x.text, plus(x.amount))), ...o.tax ? [row(`Tax, ${offer.taxPercent}%${offer.taxOn === 'materials' ? ' on materials' : ''}`, plus(o.tax))] : []] : [];
  const sums = total === null ? '' : `<table class="price sums" data-sums="">${row(`Agreed on ${dateWords(contract.on)}`, e(money(contract.total!, currency)))}${earlier.map(x => row(`Change order ${x.number}${x.title ? `, ${x.title}` : ''}`, plus(x.amount))).join('')}${row(`This change, number ${o.number}`, plus(o.amount))}<tr><th>New total</th><th class="n">${e(money(Math.round((total + o.amount) * 100) / 100, currency))}</th></tr></table>`;
  const end = o.state === 'agreed' && o.settled ? `<p>Recorded as agreed by ${e(o.settled.by)} on ${dateWords(o.settled.on)}.</p>` : o.state === 'declined' ? `<p class="bad">Declined${o.settled ? ` by ${e(o.settled.by)} on ${dateWords(o.settled.on)}` : ''}. The work stays as it was agreed before.</p>` : '';
  return page(`${job.name}: change order ${o.number}`, `${STYLE}${LOOK}<div class="head"><div class="who">${e(offer.from.trim() || `Change order ${o.number}`)}</div><div class="when">${offer.from.trim() ? `<b>Change order ${o.number}</b><br>` : ''}${dateWords(o.on)}</div></div>
<h1>${e(o.title.trim() || `Change order ${o.number}`)}</h1><p>${e(job.name)}${job.client ? `, for ${e(job.client)}` : ''}</p>${o.reason.trim() ? `<p class="lines">${e(o.reason.trim())}</p>` : ''}
<h2>What changes</h2>${o.changes.length ? `<ul class="changes">${o.changes.map(c => `<li>${e(c)}</li>`).join('')}</ul>` : '<p>Only the price below.</p>'}<p class="soft">Everything else stays as it was agreed.</p>
<h2>Price of this change</h2>${priced ? `<table class="price">${lines.join('')}<tr><th>This change</th><th class="n">${plus(o.amount)}</th></tr></table>` : '<p>It costs nothing more.</p>'}${sums}
${o.days === null ? '' : `<p style="margin-top:4mm">${dayWordsOf(o.days)}</p>`}${o.note.trim() ? `<p class="lines">${e(o.note.trim())}</p>` : ''}
${drawings(job, o)}
<div class="sign"><h2>Agreed</h2>${end}${o.state === 'declined' ? '' : `<p>I agree to this change and its price. It is part of the work agreed on ${dateWords(contract.on)}.</p><p style="margin-top:8mm">Client ${line} &nbsp; Signature ${line} &nbsp; Date <span class="write"></span></p><p style="margin-top:8mm">Contractor ${line} &nbsp; Signature ${line} &nbsp; Date <span class="write"></span></p>`}</div>`);
}
