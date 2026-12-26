// What a paper says near its top when the build-up is not up to date: that nobody orders from it, what is missing and what is no longer needed.
import { GROUP_WORDS } from '../core/amounts.ts';
import { outOfDate, type OutOfDate } from '../core/assembly.ts';
import type { Job } from '../core/job.ts';
import type { Catalog } from '../core/products.ts';
import { plural } from '../core/words.ts';
import { escape as e } from '../make/cutfile.ts';

/** What the build-up of a job lacks or has left over now. A drawing that cannot be laid out says so elsewhere. */
export function lateNow(job: Job, c: Catalog | null): OutOfDate | null { try { return c && outOfDate(job, c); } catch { return null; } }

/** The first sentence, for a cover or a spreadsheet. */
export const lateTitle = (late: OutOfDate): string => late.lines.length ? 'The buying list is not complete yet. Do not order from it.' : 'The buying list is out of date. Do not order from it.';
/** Every thing that is missing, once, with the surfaces it is for where those are few enough to say anything. */
const missing = (late: OutOfDate): string[] => [...Map.groupBy(late.lines, l => l.does)].map(([does, all]) => { const on = [...new Set(all.flatMap(l => l.on))]; return on.length > 2 ? does : `${does}: ${on.map(g => GROUP_WORDS[g]).join(', ')}`; });
const over = (late: OutOfDate): string[] => late.extra.map(x => `${x.name}: ${plural(x.count, x.unit)}`);
const MISSING = 'Drawn after the list was worked out, so not counted:', OVER = 'Still counted, though it is no longer in the drawing:';

/** Nothing when the list is right. */
export function lateHtml(late: OutOfDate | null): string {
  if (!late) return '';
  const part = (title: string, items: string[]) => items.length ? `<p>${title}</p><ul>${items.map(x => `<li>${e(x)}</li>`).join('')}</ul>` : '';
  return `<div class="bad" data-late=""><p><b>${lateTitle(late)}</b></p>${part(MISSING, missing(late))}${part(OVER, over(late))}<p>Bring the list up to date in the app, then print this again.</p></div>`;
}
/** The same as lines of a spreadsheet. */
export const lateLines = (late: OutOfDate | null): string[] => !late ? [] : [lateTitle(late), ...late.lines.length ? [MISSING, ...missing(late)] : [], ...late.extra.length ? [OVER, ...over(late)] : []];
