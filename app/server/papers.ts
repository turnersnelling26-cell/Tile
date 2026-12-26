// The printed papers of a job, from the same code the app prints with, and all of them together as they go into its folder.
import { prepsOf } from '../src/core/prep.ts';
import type { Job } from '../src/core/job.ts';
import { newId } from '../src/core/job.ts';
import type { Catalog } from '../src/core/products.ts';
import { planDays } from '../src/core/days.ts';
import { tellable } from '../src/install/daySheet.ts';
import { buyingCsv } from '../src/install/buying.ts';
import { lateNow } from '../src/install/late.ts';
import { boardsOf } from '../src/install/boardSheet.ts';
import { wetOf } from '../src/install/wetSheet.ts';
import { madeGlass } from '../src/core/glassOrder.ts';
import { boardHtml, glassHtml, clientPlanHtml, planHtml, wetHtml, heatHtml, tearoutHtml, prepHtml, buyingHtml, labelsHtml, packageHtml, sheets } from '../src/install/package.ts';
import { proposalHtml } from '../src/share/proposal.ts';
import { presentationHtml } from '../src/share/presentation.ts';
import { billHtml } from '../src/share/bill.ts';
import { kilnHtml } from '../src/install/kilnPage.ts';
import type { MyKiln } from '../src/core/myKiln.ts';
import { returnHtml, supplyHtml } from '../src/install/supplySheet.ts';
import { changeOrderHtml } from '../src/share/changeOrder.ts';
import { closingHtml } from '../src/share/closing.ts';
import { bookHtml, type Reader } from '../src/share/book.ts';
import { stamped } from '../src/share/stamp.ts';
import { speak, type Speech } from '../src/install/spanish.ts';
export { offered, proposalHtml } from '../src/share/proposal.ts';
export { buyingCsv, boardsOf, wetOf };

/** A paper as a page to be made into a PDF, or a file as it is. */
export type JobPaper = { name: string } & ({ html: string; text?: undefined } | { html?: undefined; text: string });

/** Every paper this job has something to say on. `left` collects what stayed in English. */
export async function papersOf(job: Job, day: string, { catalog, proposal, speech = 'en', left, shown = job, kiln }: { catalog: Catalog; /** The user's own, for tile they decorate and fire themselves. */ kiln?: MyKiln; /** The proposal, where its pictures have to be made first. */ proposal?: () => Promise<string>; speech?: Speech; left?: Set<string>; /** The job with the pictures for its book, where some were made for it. */ shown?: Job }): Promise<JobPaper[]> {
  const late = lateNow(job, catalog), list = sheets(job), crew: [string, string][] = [['installer-package', packageHtml(job, day, list, true, late)], ['labels', labelsHtml(job, list)]], office: [string, string][] = [];
  if (boardsOf(job).length) crew.push(['backer-board', boardHtml(job, day)]);
  if (wetOf(job).faces.length) crew.push(['waterproofing', wetHtml(job, day)]);
  if (madeGlass(job).length) crew.push(['glass-order', glassHtml(job, day)]);
  if (job.tearout) crew.push(['tear-out', tearoutHtml(job, day)]);
  if (prepsOf(job).length) crew.push(['floor', prepHtml(job, day)]);
  const firing = kiln ? kilnHtml(job, kiln, day) : null; if (firing) crew.push(['kiln', firing]);
  if (job.heat?.length) crew.push(['floor-warming', heatHtml(job, day)]);
  if (job.plan) { crew.push(['work-plan', planHtml(job, job.plan, day)]); if (tellable(job.plan, planDays(job, job.plan))) office.push(['days-for-the-client', clientPlanHtml(job, job.plan, day)]); }
  office.push(['buying-list', buyingHtml(job, day, late)], ['presentation', presentationHtml(job, day, list)]);
  if (job.offer.labor.length || job.offer.lines.length || job.choices) office.push(['proposal', await (proposal?.() ?? proposalHtml(job, day, undefined, !!late))]);
  for (const o of job.orders ?? []) if (o.state !== 'declined') office.push([`change-order-${o.number}`, changeOrderHtml(job, o)]);
  for (const b of job.bills ?? []) office.push([`invoice-${newId(b.name, [])}`, billHtml(job, b)]);
  for (const o of job.supply ?? []) office.push([`order-${o.number}`, supplyHtml(job, o)], ...(o.back ?? []).map((b): [string, string] => [`order-${o.number}-return-${b.number}`, returnHtml(job, o, b)]));
  if (job.site.closing?.finished) office.push(['closing-file', closingHtml(job, catalog, day)]);
  // The complete book first, then the copies for each reader.
  const book = (reader: Reader) => bookHtml(shown, day, { catalog, reader, list, late }), books: [string, string][] = [['book', book('complete')], ['book-client', book('client')], ['book-buyer', book('buyer')]];
  crew.unshift(['book-installer', book('installer')]);
  const spoken = speech === 'en' ? [] : crew.map(([name, html]): [string, string] => { const said = speak(html, job, speech); said.left.forEach(l => left?.add(l)); return [`${name}${speech === 'es' ? '-es' : '-es-en'}`, said.html]; });
  return [...[...books, ...crew, ...office, ...spoken].map(([name, html]) => ({ name, html: stamped(html, job, day) })), { name: 'buying-list', text: buyingCsv(job, late) }];
}

/** How many pages a PDF from our own press has. It writes every page as an object that can be read as it is. */
export const pagesIn = (pdf: Buffer): number => pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length ?? 0;
