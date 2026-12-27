// The floor under the tile, on paper and on the screen: heights seen from above with what is poured, what was found, and the order of work.
import { scaleFrom, scaleNote } from '../make/scale.ts';
import { bounds } from '../core/geometry.ts';
import type { Job, Surface } from '../core/job.ts';
import { heightAt, JOIST_WORDS, loadWords, LEVELERS, layerWords, prepLine, prepSources, prepSteps, prepSums, riseOf, WOOD_WORDS, type PrepSum } from '../core/prep.ts';
import { formatArea, formatCut, formatLength } from '../core/units.ts';
import { liveParts } from '../core/amounts.ts';
import { plural } from '../core/words.ts';
import { escape as e, fixed as n, path } from '../make/cutfile.ts';

const LOW = [46, 105, 140], HIGH = [243, 229, 206];
/** From sand at the highest mark to blue at the lowest. */
const tone = (t: number) => `rgb(${LOW.map((v, i) => Math.round(HIGH[i] + (v - HIGH[i]) * t)).join(' ')})`;

const prepScale = (s: Surface, job: Job): number => { const b = bounds([s.outline]); return scaleFrom(Math.max((b.x1 - b.x0) / 185, (b.y1 - b.y0) / 135, 6), job.units); };
/** The floor from above: how low every part lies under the highest mark, or how deep the leveler gets there. */
export function prepSvg(job: Job, x: PrepSum, zoom = 1): string {
  const { surface: s, grid: g, pour, worst } = x, b = bounds([s.outline]), w = b.x1 - b.x0, h = b.y1 - b.y0, k = prepScale(s, job), z = k * zoom, left = 16 * z, below = 11 * z, spare = 7 * z, out: string[] = [];
  const text = (px: number, py: number, size: number, words: string, more = '') => `<text x="${n(px)}" y="${n(-py)}" font-size="${n(size * z)}" ${more}>${e(words)}</text>`, line = (a: readonly number[], c: readonly number[], more = `stroke="#1d2224" stroke-width="${n(0.25 * z)}"`) => `<path fill="none" ${more} d="M${n(a[0])} ${n(-a[1])}L${n(c[0])} ${n(-c[1])}"/>`;
  const known = g.at.flat().filter(v => v !== null), top = Math.max(0, ...known), range = Math.max(top, 1), clip = `prep-${s.id}`, holes = s.openings.map(o => path(o.outline)).join('');
  out.push(`<defs><clipPath id="${clip}"><path clip-rule="evenodd" d="${path(s.outline)}${holes}"/></clipPath></defs><path fill="#eceeea" d="${path(s.outline)}"/>`);
  // Small patches in the color of their height, as the leveler is counted: straight from mark to mark.
  if (known.length > 2) { const at = heightAt(g), N = 64, d = Math.max(w, h) / N; for (let x0 = b.x0; x0 < b.x1 - 0.01; x0 += d) for (let y0 = b.y0; y0 < b.y1 - 0.01; y0 += d) out.push(`<rect clip-path="url(#${clip})" x="${n(x0)}" y="${n(-(y0 + d))}" width="${n(d * 1.04)}" height="${n(d * 1.04)}" fill="${tone(Math.min(1, Math.max(0, (top - at(Math.min(b.x1, x0 + d / 2), Math.min(b.y1, y0 + d / 2))) / range)))}"/>`); }
  out.push(`<path data-floor="" fill="none" stroke="#1d2224" stroke-width="${n(0.6 * z)}" d="${path(s.outline)}${holes}"/>`);
  if (worst && Math.abs(worst.off) > worst.limit + 0.01) out.push(`<g data-worst="">${line(worst.a, worst.b, `stroke="#c8401b" stroke-width="${n(0.7 * z)}" stroke-dasharray="${n(2.4 * z)} ${n(1.2 * z)}"`)}<circle cx="${n(worst.at[0])}" cy="${n(-worst.at[1])}" r="${n(3.6 * z)}" fill="none" stroke="#c8401b" stroke-width="${n(0.7 * z)}"/></g>`);
  const room = Math.min(...g.xs.slice(1).map((v, i) => v - g.xs[i])) / z, size = Math.min(3, room / 4.2), halo = `stroke="#fff" stroke-width="${n(0.7 * z)}" stroke-linejoin="round" paint-order="stroke" fill="#1d2224" text-anchor="middle"`;
  g.ys.forEach((y, r) => g.xs.forEach((px, c) => { if (!g.there[r][c]) return; const v = g.at[r][c];
    out.push(`<circle data-mark="${v === null ? 'open' : 'read'}" cx="${n(px)}" cy="${n(-y)}" r="${n(0.7 * z)}" fill="${v === null ? '#fff' : '#1d2224'}" stroke="#1d2224" stroke-width="${n(0.25 * z)}"/>`);
    if (v !== null) { const deep = pour ? pour.top - v : top - v, last = r === g.ys.length - 1, side = c === 0 ? 'start' : c === g.xs.length - 1 ? 'end' : 'middle'; out.push(text(px + (c === 0 ? 1 : c === g.xs.length - 1 ? -1 : 0) * z, y + (last ? -4.2 : 1.8) * z, size, deep < 0.4 ? '0' : formatCut(deep, job.units, false), halo.replace('"middle"', `"${side}"`))); } }));
  out.push(line([b.x0, b.y0 - 4 * z], [b.x1, b.y0 - 4 * z]), line([b.x0, b.y0 - 5 * z], [b.x0, b.y0 - 3 * z]), line([b.x1, b.y0 - 5 * z], [b.x1, b.y0 - 3 * z]), text((b.x0 + b.x1) / 2, b.y0 - 8.4 * z, 3, formatCut(w, job.units), 'text-anchor="middle"'));
  out.push(line([b.x0 - 4 * z, b.y0], [b.x0 - 4 * z, b.y1]), line([b.x0 - 5 * z, b.y0], [b.x0 - 3 * z, b.y0]), line([b.x0 - 5 * z, b.y1], [b.x0 - 3 * z, b.y1]), text(b.x0 - 5.4 * z, (b.y0 + b.y1) / 2, 3, formatCut(h, job.units), 'text-anchor="end" dominant-baseline="central"'));
  const W = w + left + spare, H = h + below + spare;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="surface" data-prep="${e(s.id)}" role="img" aria-label="Heights of ${e(s.name)}" width="${n(W / k)}mm" height="${n(H / k)}mm" viewBox="${n(b.x0 - left)} ${n(-b.y1 - spare)} ${n(W)} ${n(H)}" font-family="Arial, Helvetica, sans-serif">${out.join('')}</svg>`;
}
/** What the numbers in the drawing are. */
export const prepKey = (x: PrepSum): string => x.pour ? 'The number at each mark is how deep the self-leveler gets there; sand is the highest, blue the lowest.' : x.read ? 'The number at each mark is how far it lies under the highest one, 0; the bluer, the lower.' : 'No heights yet.';

export function prepFacts(job: Job, x: PrepSum): [string, string][] {
  const rise = riseOf(job, x.surface), u = job.units, p = x.prep, near = (mm: number) => formatCut(mm, u), rule = p.pour ? LEVELERS[p.pour.product] : null, parts = liveParts(job).filter(q => q.counts?.floor === x.surface.id);
  return [
    ...p.base === 'wood' ? [['Joists', p.joists.span === null ? `Not measured yet. Size, spacing and free span are to be taken below the floor; until then ${JOIST_WORDS[p.joists.size]}, ${formatLength(p.joists.spacing, u)} apart is only what the form starts with.` : `${JOIST_WORDS[p.joists.size]}, ${WOOD_WORDS[p.joists.wood].toLowerCase().replace('douglas', 'Douglas').replace('southern', 'Southern').replace('not known', 'wood not known')}, ${formatLength(p.joists.spacing, u)} apart${p.joists.span ? `, free over ${formatLength(p.joists.span, u)}` : ''}${p.joists.doubled ? ', doubled' : ''}`]] as [string, string][] : [['Floor under the tile', 'Concrete slab']] as [string, string][],
    ...rise ? [['New floor over the bare one', `${near(rise.over)}${rise.raised ? ' where it is highest' : ''}: ${layerWords(job, rise.layers)}`]] as [string, string][] : [],
    ...x.joists ? [['They bend', `L/${Math.floor(x.joists.ratio)}, and L/${x.joists.need} is asked; stiff enough up to ${near(x.joists.reach)}`]] as [string, string][] : [],
    ['Weight', `${loadWords(x.added, u, true)} of new work${p.base === 'wood' ? `, ${loadWords(x.load, u)} in all with ${loadWords(p.dead, u)} of floor and framing and ${loadWords(p.live, u)} of people and furniture` : ''}`],
    ...x.read ? [['Heights', `${x.read} of ${plural(x.marks, 'mark')} read, ${near(x.fall)} between highest and lowest`]] as [string, string][] : [],
    ...x.pour ? [['Self-leveler', `${near(x.pour.mean)} on average, ${near(p.pour!.least)} to ${near(x.pour.deepest)} deep, over ${formatArea(x.pour.area, u)}`], ['On the list', parts.map(q => `${plural(q.count, q.unit)} of ${q.name}`).join('; ')]] as [string, string][] : [],
    ...rule ? [['Its sheet', rule.url]] as [string, string][] : [],
  ];
}
const MARK = { ok: '✓', fix: '✗', ask: '?' } as const;
/** The pages of the installer's package. */
export function prepSection(job: Job): string {
  return prepSums(job).map(x => `<section data-prep-sheet="${e(x.surface.id)}"><h2>The floor under the tile, ${e(x.surface.name)}</h2><p><b>${e(prepLine(x))}.</b></p>
<figure>${prepSvg(job, x)}</figure>${scaleNote(prepScale(x.surface, job), job.units)}<p class="soft">${prepKey(x)}${x.worst && Math.abs(x.worst.off) > x.worst.limit ? ' The dashed line is where the floor is worst against its limit.' : ''}</p>
<table>${prepFacts(job, x).map(([a, b]) => `<tr><th>${e(a)}</th><td>${e(b)}</td></tr>`).join('')}</table>
<h3>What was found</h3><table>${x.checks.map(c => `<tr><td>${MARK[c.state]}</td><th>${e(c.title)}</th><td>${e(c.says)}</td></tr>`).join('')}</table>
<h3>In this order</h3><ol>${prepSteps(job, x).map(t => `<li>☐ ${e(t)}</li>`).join('')}</ol>
<p>Checked with a straightedge after: <span class="write"></span></p><p class="soft">This is what makers’ sheets and the table of the code say, worked out from what was entered. It is not an approval of the floor: someone qualified decides about its structure.</p>${prepSources([x]).map(t => `<p class="soft">${e(t)}</p>`).join('')}</section>`).join('\n');
}
