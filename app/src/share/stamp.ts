// What makes a printed page of a job into a PDF: the size of its paper, and at the foot of every page the job, the paper, the version, the day and the page number.
import { designOnly } from '../core/changes.ts';
import { spelledOut, type Job } from '../core/job.ts';
import { fingerprint } from '../core/marks.ts';

/** Short enough to read out on the telephone. It changes with the design, its products and its price, and not with what is written down on site. */
export const versionOf = (job: Job): string => { const m = fingerprint(spelledOut(designOnly(job))).toUpperCase(); return `${m.slice(0, 3)}-${m.slice(3, 6)}`; };

/** Letter where inches are used, A4 elsewhere, and twice that (Tabloid, in CSS “ledger”) for a drawing that would be too small. */
export const SHEETS = { in: { page: 'letter', large: 'ledger' }, mm: { page: 'A4', large: 'A3' } } as const;

/** Words inside a style sheet: nothing in a job's name can end them. */
const css = (s: string) => `"${s.replace(/[^\p{L}\p{N} .,:;()+-]/gu, c => `\\${c.codePointAt(0)!.toString(16)} `)}"`;
const cut = (s: string, most: number) => s.length > most ? `${s.slice(0, most - 1).trimEnd()}…` : s;
const WORDS = { en: ['Version', 'Page', 'of'], es: ['Versión', 'Página', 'de'] };

/** The page with its paper size and foot. A page that has a foot of its own (full-size templates) is not handed in here. */
export function stamped(html: string, job: Job, day: string): string {
  const { page, large } = SHEETS[job.units], upright = html.includes('size: portrait'), spanish = html.includes('<html lang="es">'), [version, leaf, of] = WORDS[spanish ? 'es' : 'en'], date = new Date(day);
  const on = spanish && !Number.isNaN(date.getTime()) ? date.toLocaleDateString('es', { dateStyle: 'long' }) : day;
  // The name of the page is “job: paper”, and the job is on the left already.
  const title = (/<title>([^<]*)<\/title>/.exec(html)?.[1] ?? '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
  const box = 'font: 7.5pt "Segoe UI", Arial, sans-serif; color: #5d676b; vertical-align: top; padding-top: 2.5mm; white-space: nowrap;';
  const foot = `@bottom-left { content: ${css(cut(title, upright ? 62 : 95))}; ${box} } @bottom-right { content: ${css(`${version} ${versionOf(job)}, ${on}. ${leaf} `)} counter(page) ${css(` ${of} `)} counter(pages); ${box} }`;
  const margin = upright ? '14mm 14mm 16mm' : '10mm 10mm 14mm';
  // At the left and not in the middle: a drawing that runs past the side of any page makes the browser print every page smaller, and no scale would be true.
  return html.replace('</body>', () => `<style>@page { size: ${page} ${upright ? 'portrait' : 'landscape'}; margin: ${margin}; ${foot} } @page large { size: ${large} landscape; margin: 10mm 10mm 14mm; ${foot} } .large { page: large } @page upright { size: ${page} portrait; margin: 10mm 10mm 14mm; ${foot} } .upright { page: upright } body { padding: 0; margin: 0 }</style></body>`);
}
