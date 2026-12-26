// Large porcelain panels on paper: every whole panel with what is cut from it, the order of setting with weights and hands, the tools, and what makers ask for.
import type { Point, Poly } from '../core/geometry.ts';
import type { Job } from '../core/job.ts';
import { PANEL_RULES, PANEL_SOURCES, PANEL_TOOLS, panelPlans, panelWeight, peopleFor, planLine, pounds, settingOrder, slants, veinNotes, type Hole, type PanelPiece, type PanelPlan, type WholePanel } from '../core/panels.ts';
import { formatCut, formatLength } from '../core/units.ts';
import { escape as e, fixed as n, path } from '../make/cutfile.ts';
import { scaleFrom, scaleNote } from '../make/scale.ts';
import { spread } from './sheet.ts';

const all = (p: Poly) => [p.outer, ...p.holes].map(r => path(r)).join(''), say = (mm: number, job: Job) => formatCut(mm, job.units, false);
export const panelScale = (plan: PanelPlan, job: Job): number => scaleFrom(Math.max(plan.size[0] / 52, plan.size[1] / 100), job.units);
/** One whole panel seen from its face. Below and at the left: where pieces end. Above and at the right: cut-outs. All from its lower left corner. */
export function panelSvg(job: Job, plan: PanelPlan, panel: WholePanel, zoom = 1): string {
  const [W, H] = plan.size, k = panelScale(plan, job), z = k * zoom, left = 15 * z, right = 15 * z, below = 8 * z, above = 8 * z, id = `off-${plan.material.id.replace(/[^\w-]/g, '')}-${panel.number}`, out: string[] = [];
  const text = (x: number, y: number, size: number, words: string, more = '') => `<text x="${n(x)}" y="${n(-y)}" font-size="${n(size * z)}" ${more}>${e(words)}</text>`, line = (a: Point, b: Point) => `<path fill="none" stroke="#1d2224" stroke-width="${n(0.18 * k)}" d="${path([a, b], false)}"/>`;
  out.push(`<defs><pattern id="${id}" width="${n(2.2 * k)}" height="${n(2.2 * k)}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="${n(0.3 * k)}" height="${n(2.2 * k)}" fill="#a9b1b2"/></pattern></defs>`, `<rect x="0" y="${n(-H)}" width="${n(W)}" height="${n(H)}" fill="url(#${id})" stroke="#1d2224" stroke-width="${n(0.3 * k)}"/>`);
  for (const p of panel.pieces) {
    out.push(`<path data-piece="${p.label}" fill="#dfe9ea" fill-rule="evenodd" stroke="#1d2224" stroke-width="${n(0.45 * k)}" d="${all(p.shape)}"/>`);
    for (const h of p.holes) if (h.kind !== 'hole') for (const [x, y] of corners(p, h)) out.push(`<circle cx="${n(x)}" cy="${n(-y)}" r="${n(0.8 * k)}" fill="#b9501c"/>`);
    const w = p.box.x1 - p.box.x0, h = p.box.y1 - p.box.y0, slim = w < 24 * z && h > w, x = (p.box.x0 + p.box.x1) / 2, y = clearOf(p, slim ? 3 * z : Math.min(w / 2, 14 * z), slim ? 12 * z : 7 * z);
    const tight = slim ? w < 11 * z || h < 30 * z : w < 24 * z || h < 12 * z, words: [number, string, string][] = tight ? [[Math.min(3.4, Math.min(w, h) / z * 0.8), p.label, 'font-weight="700"']] : [[3.6, p.label, 'font-weight="700"'], [2.5, p.surface.name, ''], [2.5, `${say(w, job)} × ${say(h, job)}`, '']];
    out.push(`<g transform="translate(${n(x)} ${n(-y)})${slim ? ' rotate(-90)' : ''}">${words.map(([size, t, more], i) => text(0, tight ? -size * 0.35 * z : (3.4 - i * 3.6) * z, size, t, `text-anchor="middle" ${more}`)).join('')}</g>`);
  }
  const uniq = (list: number[], full: number) => [...new Set(list.map(v => Math.round(v * 10) / 10))].filter(v => v > 1 && v < full - 1).sort((a, b) => a - b);
  const xs = uniq(panel.pieces.flatMap(p => [p.box.x0, p.box.x1]), W), ys = uniq(panel.pieces.flatMap(p => [p.box.y0, p.box.y1]), H), hx = uniq(panel.pieces.flatMap(p => p.holes.flatMap(h => [h.box.x0, h.box.x1])), W), hy = uniq(panel.pieces.flatMap(p => p.holes.flatMap(h => [h.box.y0, h.box.y1])), H);
  const flat = (list: number[], y: number, dir: 1 | -1) => { const at = spread(list, 11 * z, W + right * 0.6); list.forEach((v, i) => out.push(line([v, y], [at[i], y + dir * 3.2 * z]), text(at[i], y + dir * (dir > 0 ? 4 : 6.2) * z, 2.5, say(v, job), 'text-anchor="middle"'))); };
  const tall = (list: number[], x: number, dir: 1 | -1) => { const at = spread(list, 3.4 * z, H); list.forEach((v, i) => out.push(line([x, v], [x + dir * 2.4 * z, at[i]]), text(x + dir * 3 * z, at[i] - 0.9 * z, 2.5, say(v, job), dir < 0 ? 'text-anchor="end"' : ''))); };
  flat(xs, 0, -1); flat(hx, H, 1); tall(ys, 0, -1); tall(hy, W, 1);
  const vw = W + left + right, vh = H + below + above;
  return `<svg data-panel="${panel.number}" viewBox="${n(-left)} ${n(-H - above)} ${n(vw)} ${n(vh)}" style="width:${n(vw / k)}mm;height:auto" font-family="Arial,sans-serif" fill="#1d2224">${out.join('')}</svg>`;
}
/** How high the words of a piece stand, `wide` and `high` to each side of their middle: at its middle, or as near to that as they clear the cut-outs. */
function clearOf(p: PanelPiece, wide: number, high: number): number {
  const x = (p.box.x0 + p.box.x1) / 2, mid = (p.box.y0 + p.box.y1) / 2, inWay = p.holes.filter(h => h.box.x0 < x + wide && h.box.x1 > x - wide), fits = (y: number) => y - high >= p.box.y0 && y + high <= p.box.y1 && inWay.every(h => y + high <= h.box.y0 || y - high >= h.box.y1);
  return [mid, ...inWay.flatMap(h => [h.box.y0 - high, h.box.y1 + high])].filter(fits).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid))[0] ?? mid;
}
/** The inside corners of a cut-out or notch: where the drill goes first. */
function corners(p: PanelPiece, h: Hole): Point[] {
  const { x0, y0, x1, y1 } = h.box, b = p.box, edge = 4; // mm: a corner on the edge of the piece is no inside corner
  return ([[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as Point[]).filter(([x, y]) => x > b.x0 + edge && x < b.x1 - edge && y > b.y0 + edge && y < b.y1 - edge);
}
export const holeWords = (h: Hole, job: Job): string => `${h.opening?.name ?? 'Corner'}: ${h.kind === 'hole' ? `round hole, ${say(h.box.x1 - h.box.x0, job)} across` : `${h.kind === 'notch' ? 'notch' : 'cut-out'}, ${say(h.box.x1 - h.box.x0, job)} × ${say(h.box.y1 - h.box.y0, job)}`}`;

/** A side on the slant, by the two points it runs between. */
const slantWords = ([a, b]: [Point, Point], job: Job): string => `Slanted side: from ${say(a[0], job)} across, ${say(a[1], job)} up, to ${say(b[0], job)} across, ${say(b[1], job)} up`;
/** The section for the installer's package; empty when no panel is laid. */
export function panelSection(job: Job, plans = panelPlans(job)): string {
  if (!plans.length) return '';
  const u = job.units, one = (plan: PanelPlan): string => {
    const m = plan.material, full = plan.size[0] * plan.size[1], hands = peopleFor(m), holes = plan.panels.flatMap(p => p.pieces).some(p => p.holes.some(h => h.corners));
    return `<h3>${e(m.name)}, ${formatLength(m.thickness, u)} thick</h3><p><b>${e(planLine(job, plan))}</b> One whole panel weighs about ${pounds(panelWeight(m, full), u)}: at least ${hands} people to lift it, with a frame and suction cups.</p>${veinNotes(plan).map(t => `<p class="bad">${e(t)}</p>`).join('')}${plan.kept ? '<p>Every piece is cut from the place in the panel that is drawn, or the veins do not meet.</p>' : ''}
<p class="soft">Seen from the face. Sizes are in ${u === 'in' ? 'inches' : 'millimetres'}, from the lower left corner of the whole panel: below and at the left where pieces end, above and at the right the cut-outs. Hatched is left over. ${scaleNote(panelScale(plan, job), u)}</p>
<div style="display:flex;flex-wrap:wrap;gap:3mm 5mm;align-items:flex-start">${plan.panels.map(p => `<div style="break-inside:avoid"><b>Panel ${p.number}${p.face ? `, face ${p.face}` : ''}</b><br>${panelSvg(job, plan, p)}</div>`).join('')}</div>${holes ? '<p class="bad">Red dots: drill here first, 3/16 in or more, then cut from hole to hole. Cut-outs are drawn as the tile ends: hold the real niche, valve or box against them before cutting.</p>' : ''}
<table style="break-inside:avoid"><tr><th class="n">Set</th><th>Piece</th><th>Surface</th><th class="n">Size, ${u}</th><th class="n">Weight, about</th><th>Cut-outs and slants, from the lower left corner of the panel</th><th>Dry fit</th><th>Set</th></tr>${settingOrder(job, plan).map((p, i) => `<tr><td class="n">${i + 1}</td><td><b>${p.label}</b></td><td>${e(p.surface.name)}</td><td class="n">${say(p.box.x1 - p.box.x0, job)} × ${say(p.box.y1 - p.box.y0, job)}</td><td class="n">${pounds(p.kg, u)}</td><td>${[...p.holes.map(h => holeWords(h, job)), ...slants(p).map(x => slantWords(x, job))].map(e).join('<br>')}</td><td>☐</td><td>☐</td></tr>`).join('')}</table>`;
  };
  return `<section data-panels=""><h2>Large panels</h2><p class="bad">Measure every wall when it is ready for tile, and check that it is flat, before a panel is cut. A panel that is cut wrong is lost.</p>${plans.map(one).join('')}
<div style="break-inside:avoid"><h3>What to bring</h3><ul class="flow">${PANEL_TOOLS.map(t => `<li>☐ ${e(t)}</li>`).join('')}</ul></div>
<h3>What makers ask for</h3><p class="soft">Read in guides of several makers. The instructions that come with this panel and this mortar go first.</p><table>${PANEL_RULES.map(r => `<tr><th>${e(r.what)}</th><td>${e(r.says)}</td><td class="soft">${e(PANEL_SOURCES[r.from].name)}</td></tr>`).join('')}</table></section>`;
}
