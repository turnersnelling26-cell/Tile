// The page for a floor that falls to a drain: heights from above to set the screeds by, what is made and the order of work.
import { bounds } from '../core/geometry.ts';
import type { Job } from '../core/job.ts';
import { drainMarks, floorBeds, floorDrains, slopeOf, type FloorDrain } from '../core/floorDrain.ts';
import { liveParts } from '../core/amounts.ts';
import { formatCut } from '../core/units.ts';
import { plural } from '../core/words.ts';
import { scaleFrom, scaleNote } from '../make/scale.ts';
import { escape as e, fixed as n, path } from '../make/cutfile.ts';

const scaleOf = (d: FloorDrain, job: Job): number => { const b = bounds([d.surface.outline]); return scaleFrom(Math.max((b.x1 - b.x0) / 175, (b.y1 - b.y0) / 125, 6), job.units); };
/** The floor from above. At each mark: how far the finished floor lies under the level line at its edge. */
export function floorDrainSvg(job: Job, d: FloorDrain): string {
  const { surface: s, at } = d, b = bounds([s.outline]), k = scaleOf(d, job), m = slopeOf(d, d.falls!), len = (v: number) => formatCut(v, job.units, false), pad = 12 * k, out: string[] = [];
  out.push(`<path fill="#f3e5ce" stroke="#1d2224" stroke-width="${n(0.6 * k)}" d="${path(s.outline)}"/>`);
  if (d.falls!.reach !== null) out.push(`<circle data-reach="" cx="${n(at[0])}" cy="${n(-at[1])}" r="${n(d.falls!.reach)}" fill="#b9d3df" stroke="#2e698c" stroke-width="${n(0.4 * k)}" stroke-dasharray="${n(2 * k)} ${n(k)}"/>`, `<path fill="#fff" fill-rule="evenodd" d="M${n(b.x0 - 1e5)} ${n(-b.y0 + 1e5)}H${n(b.x1 + 1e5)}V${n(-b.y1 - 1e5)}H${n(b.x0 - 1e5)}Z${path(s.outline)}"/><path fill="none" stroke="#1d2224" stroke-width="${n(0.6 * k)}" d="${path(s.outline)}"/>`);
  else for (const p of s.outline) out.push(`<path fill="none" stroke="#2e698c" stroke-width="${n(0.3 * k)}" stroke-dasharray="${n(2 * k)} ${n(k)}" d="M${n(at[0])} ${n(-at[1])}L${n(p[0])} ${n(-p[1])}"/>`);
  out.push(`<path data-floor-drain="${e(d.drain.id)}" fill="#1d4e6b" d="${path(d.drain.outline)}"/>`);
  for (const { at: [x, y], up } of drainMarks(d)) { const side = x <= b.x0 + 1 ? 'start' : x >= b.x1 - 1 ? 'end' : 'middle', drain = Math.hypot(x - at[0], y - at[1]) < 1, down = m.drop - up;
    out.push(`<circle data-mark="${n(down)}" cx="${n(x)}" cy="${n(-y)}" r="${n(0.7 * k)}" fill="#1d2224"/><text x="${n(x + (side === 'start' ? 1.2 : side === 'end' ? -1.2 : 0) * k)}" y="${n(-(y + (y >= b.y1 - 1 ? -4.4 : drain ? 5 : 1.8) * k))}" font-size="${n(3 * k)}" text-anchor="${side}" stroke="#fff" stroke-width="${n(0.7 * k)}" stroke-linejoin="round" paint-order="stroke" fill="#1d2224">${down < 0.4 ? '0' : e(len(down))}</text>`); }
  out.push(`<text x="${n((b.x0 + b.x1) / 2)}" y="${n(-(b.y0 - 6 * k))}" font-size="${n(3 * k)}" text-anchor="middle">${e(formatCut(b.x1 - b.x0, job.units))}</text><text x="${n(b.x0 - 2 * k)}" y="${n(-(b.y0 + b.y1) / 2)}" font-size="${n(3 * k)}" text-anchor="middle" transform="rotate(-90 ${n(b.x0 - 2 * k)} ${n(-(b.y0 + b.y1) / 2)})">${e(formatCut(b.y1 - b.y0, job.units))}</text>`);
  const W = b.x1 - b.x0 + 2 * pad, H = b.y1 - b.y0 + 2 * pad;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="surface" data-floor-falls="${e(s.id)}" role="img" aria-label="Fall of ${e(s.name)}" width="${n(W / k)}mm" height="${n(H / k)}mm" viewBox="${n(b.x0 - pad)} ${n(-b.y1 - pad)} ${n(W)} ${n(H)}" font-family="Arial, Helvetica, sans-serif">${out.join('')}</svg>`;
}
export function floorDrainFacts(job: Job, d: FloorDrain): [string, string][] {
  const f = d.falls!, m = slopeOf(d, f), len = (v: number) => formatCut(v, job.units), b = bounds([d.surface.outline]), bed = floorBeds(job).find(x => x.surface === d.surface), parts = liveParts(job).filter(p => /^floor-(drain|grate|bed)$/.test(p.role ?? '') && p.count > 0);
  return [
    ['Middle of the drain', `${len(d.at[0] - b.x0)} from the left and ${len(d.at[1] - b.y0)} from the front`],
    ['Lowest place', `${len(m.drop)} under the level edge`],
    ['Fall', f.reach === null ? `From the walls, ${m.least.toFixed(1)}% on the longest line and ${m.most.toFixed(1)}% on the shortest` : `${m.least.toFixed(1)}%, starting ${len(f.reach)} from the drain; level beyond`],
    ['Made by', f.made === 'bed' && bed ? `A mortar bed over the whole floor, ${len(bed.low)} thick at the drain and ${len(bed.high)} at the edge` : f.made === 'slab' ? 'The slab, which has this fall already: check it before setting' : 'Not said yet'],
    ...parts.length ? [['On the list', parts.map(p => `${plural(p.count, p.unit)} of ${p.name}`).join('; ')]] as [string, string][] : [],
  ];
}
export function floorDrainSteps(d: FloorDrain): string[] {
  const bed = d.falls!.made === 'bed';
  return ['Snap one level line round the room, and take all heights from it.', 'Set the drain with the plumber: its grate lies level with the finished tile.',
    bed ? 'Set screeds at the walls and at the drain, and fill between them.' : 'Check the heights in the drawing with a straightedge from the wall to the drain.', 'Pour a little water: it runs to the drain and leaves no puddle.', 'Set the tile from the drain outward, and press each one into the slope.'];
}
/** The pages of the installer's package. */
export const floorDrainSection = (job: Job): string => floorDrains(job).filter(d => d.falls).map(d => `<section data-floor-drain-sheet="${e(d.surface.id)}"><h2>The fall to the drain, ${e(d.surface.name)}</h2>
<figure>${floorDrainSvg(job, d)}</figure>${scaleNote(scaleOf(d, job), job.units)}<p class="soft">The number at each mark is how far the finished floor lies under its level edge, 0.</p>
<table>${floorDrainFacts(job, d).map(([a, b]) => `<tr><th>${e(a)}</th><td>${e(b)}</td></tr>`).join('')}</table>
<h3>In this order</h3><ol>${floorDrainSteps(d).map(t => `<li>☐ ${e(t)}</li>`).join('')}</ol><p class="soft">How much a floor has to fall is for the plan, the plumber or the inspector. This page draws what was entered.</p></section>`).join('\n');
