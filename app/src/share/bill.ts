// An invoice on one page: what is billed, how it stands in the agreed total, what was paid on it, and where to pay. It says what was written down in the bill (core/bills.ts).
import { approvedJob } from '../core/approve.ts';
import { openOn, paidOn } from '../core/bills.ts';
import type { Bill, Job } from '../core/job.ts';
import { agreedOf, dateWords } from '../core/orders.ts';
import { money } from '../core/words.ts';
import { page } from '../install/package.ts';
import { escape as e } from '../make/cutfile.ts';
import { STYLE } from './proposal.ts';

export function billHtml(job: Job, b: Bill): string {
  const cash = (n: number) => e(n < 0 ? `−${money(-n, job.currency)}` : money(n, job.currency)), row = (text: string, n: number, soft = '') => `<tr><td>${e(text)}${soft ? `<br><span class="soft">${e(soft)}</span>` : ''}</td><td class="n">${cash(n)}</td></tr>`;
  const from = (job.offer.from.trim() || (agreedOf(job) ? approvedJob(agreedOf(job)!.contract).offer.from.trim() : '')), after = b.agreed === null ? null : Math.round((b.agreed - b.before - b.amount) * 100) / 100, credit = b.amount < 0;
  return page(`${job.name}: invoice ${b.name}`, `${STYLE}<style>table.price { width: 100% } table.price td + td, table.price th + th { width: 38mm }</style><div class="head"><div class="who">${e(from || 'Invoice')}</div><div class="when"><b>${credit ? 'Credit' : 'Invoice'} ${e(b.name)}</b><br>${dateWords(b.on)}${b.due && !credit ? `<br>Due ${dateWords(b.due)}` : ''}</div></div>
<h1>${credit ? 'Credit' : 'Invoice'}</h1>${job.client ? `<p>For ${e(job.client)}</p>` : ''}<p>${e(job.name)}</p>
<table class="price" style="margin-top:6mm">${row(b.text, b.amount, b.tax ? `Tax of ${b.tax < 0 ? '−' : ''}${money(Math.abs(b.tax), job.currency)} is in this amount.` : '')}${b.paid.map(p => row(`Paid on ${dateWords(p.on)}${p.how ? `, ${p.how}` : ''}`, -p.amount)).join('')}<tr><th>${openOn(b) < 0.005 && paidOn(b) ? 'Paid. Nothing is open' : credit ? 'To your credit' : 'To pay'}</th><th class="n">${cash(openOn(b) < 0 && paidOn(b) ? 0 : Math.abs(openOn(b)))}</th></tr></table>
${b.note.trim() ? `<h2>How to pay</h2><p class="lines">${e(b.note.trim())}</p>` : ''}
${b.agreed === null ? '' : `<h2>Where the job stands</h2><table class="price" data-account="">${row('Agreed in all, with change orders', b.agreed)}${b.before ? row('Billed before', -b.before) : ''}${row('This invoice', -b.amount)}<tr><th>Still to be billed</th><th class="n">${cash(after!)}</th></tr></table>`}`);
}
