// The sheet for an accessible bathroom: the heights to build to, what the drawing has beside the published limits, and what only the product or a trial can show. It is in the
// installer's package once somebody asked for access in this job. A guide, never a code review.
import { ACCESS_KINDS, ACCESS_SOURCE, accessOf, limitWords, type Access, type AccessState } from '../core/access.ts';
import { blockingIn, barWood, grabBars } from '../core/blocking.ts';
import type { Job } from '../core/job.ts';
import { inches } from '../core/units.ts';
import { escape as e, fixed as n } from '../make/cutfile.ts';
import { page } from './package.ts';

const INK = '#1d2224', BANDS = ['#e7d9b8', '#b9dce2', '#d3e2c4'], HEADS: Record<AccessState, string> = { not: 'Does not fit the limits', open: 'Not known yet', fits: 'Fits the limits' };
/** A wall with the heights to build to over its floor, 1:16. `large` has larger, shorter words, for a small place on the screen. */
export function heightsSvg(job: Job, a: Access, large = false): string {
  const k = 16, f = large ? 1.9 : 1, W = inches(large ? 32 : 46), H = inches(54), L = (v: number) => limitWords(v, job.units), out: string[] = [], text = (x: number, y: number, words: string, more = '') => `<text x="${n(x)}" y="${n(-y)}" font-size="${n(2.7 * k * f)}" dominant-baseline="central" ${more}>${e(words)}</text>`;
  out.push(`<path fill="#f4f5f4" stroke="${INK}" stroke-width="${n(0.25 * k)}" d="M0 0V${n(-H)}H${n(W)}V0"/><path fill="#dfe3e2" stroke="${INK}" stroke-width="${n(0.35 * k)}" d="M${n(-6 * k)} 0H${n(W + 6 * k)}V${n(4 * k * f)}H${n(-6 * k)}Z"/>`);
  // A label that would touch the one above it moves down, and its line with it.
  const at = new Map<unknown, number>(); let above = Infinity; for (const h of [...a.heights].sort((p, q) => q.from + q.to - p.from - p.to)) { above = Math.min(inches((h.from + h.to) / 2), above - 7.8 * k * f); at.set(h, above); }
  a.heights.forEach((h, i) => { const l = at.get(h)!, y0 = inches(h.from), y1 = inches(h.to), m = (y0 + y1) / 2;
    out.push(`<rect data-height="${h.from}-${h.to}" x="0" y="${n(-y1)}" width="${n(W)}" height="${n(y1 - y0)}" fill="${BANDS[i % BANDS.length]}" stroke="${INK}" stroke-width="${n(0.25 * k)}"/><path fill="none" stroke="${INK}" stroke-width="${n(0.25 * k)}" d="M${n(W)} ${n(-m)}L${n(W + 9 * k)} ${n(-l)}"/>`, text(W + 10 * k, l + 1.9 * k * f, `${L(h.from)} to ${L(h.to)}`, 'font-weight="700"'), text(W + 10 * k, l - 1.9 * k * f, large ? h.short : h.what)); });
  out.push(text(W / 2, -2 * k * f, 'Finished floor', 'text-anchor="middle"'));
  const x = -7 * k, y = -H - k, w = W + (large ? 66 : 78) * k, h = H + (2 + 4 * f) * k;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="surface" style="max-width: none" data-access-heights="" role="img" aria-label="Heights over the finished floor" width="${n(w / k)}mm" height="${n(h / k)}mm" viewBox="${n(x)} ${n(y)} ${n(w)} ${n(h)}" font-family="Arial, sans-serif">${out.join('')}</svg>`;
}
/** Where the wood of the bars that are drawn goes, by the wall. */
export const accessWood = (job: Job): string[] => grabBars(job).filter(b => !blockingIn(job, b.surface)).map(b => `${b.surface.name}: ${barWood(job, b)}.`);

/** Nothing where nobody asked for access. */
export function accessSection(job: Job): string {
  if (!job.access) return '';
  const a = accessOf(job), wood = accessWood(job), rows = (s: AccessState) => a.lines.filter(l => l.state === s);
  const table = (s: AccessState) => rows(s).length ? `<h3>${HEADS[s]}</h3><table data-access="${s}" style="font-size: 9pt; line-height: 1.25"><tr><th style="width: 19%">What</th><th style="width: 26%">In this job</th><th style="width: 27%">Limit</th><th>What to do</th><th class="n">Section</th></tr>${rows(s).map(l => `<tr style="break-inside: avoid"><td><b>${e(l.what)}</b></td><td${s === 'not' ? ' class="bad"' : ''}>${e(l.here)}</td><td>${e(l.limit)}</td><td>${e(l.fix)}</td><td class="n">${l.sections[0]}</td></tr>`).join('')}</table>` : '';
  return `<section data-access-sheet=""><h2>Accessible bathroom</h2><p><b>${e(ACCESS_KINDS[a.kind].name)}</b></p><p>${e(ACCESS_KINDS[a.kind].about)}</p><p class="bad">${e(a.notes.join(' '))}</p>
<div class="columns" style="grid-template-columns: max-content 1fr; break-inside: avoid"><div><h3>Heights over the finished floor</h3>${heightsSvg(job, a)}</div><div><h3>Wood in the wall</h3>${wood.length ? `<ul class="bad">${wood.map(t => `<li>${e(t)}</li>`).join('')}</ul>` : `<p>No grab bar is drawn that still waits for its wood.</p>`}<p>Before the board goes on, put wood where a bar or a seat may come later too.</p></div></div>
${table('not')}${table('open')}${table('fits')}
<h3>Not in any drawing: read it on the product’s sheet, or try it</h3><ul style="list-style: none; padding-left: 0">${a.asks.map(x => `<li>☐ ${e(x.text)} <span class="soft">${x.section}</span></li>`).join('')}</ul>
<p class="soft">${e(ACCESS_SOURCE.name)}, <a href="${ACCESS_SOURCE.url}">${ACCESS_SOURCE.url}</a>, ${ACCESS_SOURCE.read}</p></section>`;
}
/** The sheet by itself. */
export const accessHtml = (job: Job, day: string): string => page(`${job.name}: accessible bathroom`, `<h1>${e(job.name)}</h1><p>${job.client ? `For ${e(job.client)}. ` : ''}Accessible bathroom, ${e(day)}.</p>${accessSection(job).replace('<section', '<section style="break-before:auto"')}`);
