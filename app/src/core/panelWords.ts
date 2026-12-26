// The plan of the large panels in words, for a program and for the screen.
import { bounds } from './geometry.ts';
import type { FieldLayer, Job } from './job.ts';
import { layoutSurface } from './layout.ts';
import { panelPlans, panelWeight, peopleFor, planLine, pounds, settingOrder, slants, VEIN_NOTES, VEIN_WAYS, veinsOf, type Hole, type PanelPiece } from './panels.ts';
import { formatLength, type Units } from './units.ts';
import { plural } from './words.ts';

/** Where the pieces of a layer meet, from the left end and the foot of its tile. */
export function seamsOn(job: Job, l: FieldLayer): string {
  const own = layoutSurface(job, l.surface).layers.find(x => x.layer.id === l.id)?.pieces ?? []; if (!own.length) return 'nothing laid';
  const all = bounds(own.map(p => p.shape.outer)), ends = (k: 'x0' | 'y0', from: number) => [...new Set(own.map(p => Math.round(bounds([p.whole])[k] - from)))].filter(v => v > 1 && v < (k === 'x0' ? all.x1 - all.x0 : all.y1 - all.y0) - 1).sort((a, b) => a - b), [x, y] = [ends('x0', all.x0), ends('y0', all.y0)], list = (v: number[]) => v.map(n => formatLength(n, job.units)).join(', ');
  return [x.length ? `${plural(x.length, 'upright seam')}, ${list(x)} from the left` : 'no upright seam', ...y.length ? [`${plural(y.length, 'level seam')}, ${list(y)} from the bottom`] : []].join('; ');
}
const cut = (h: Hole, p: PanelPiece, u: Units): string => { const len = (n: number) => formatLength(n, u); return `${h.opening?.name ?? 'a corner'} ${h.kind === 'hole' ? `(round, ${len(h.box.x1 - h.box.x0)})` : `(${h.kind}, ${len(h.box.x1 - h.box.x0)} x ${len(h.box.y1 - h.box.y0)}, ${plural(h.corners, 'corner')} to drill first)`}, ${len(h.box.x0 - p.box.x0)} from its left and ${len(h.box.y0 - p.box.y0)} from its foot`; };
export function panelSaid(job: Job): string[] {
  const u = job.units, len = (n: number) => formatLength(n, u);
  return panelPlans(job).flatMap(plan => {
    const m = plan.material, layers = job.layers.filter((l): l is FieldLayer => l.type === 'field' && l.material === m.id);
    return [`${m.name} (${m.id}): ${planLine(job, plan)}`, `One whole panel weighs about ${pounds(panelWeight(m, plan.size[0] * plan.size[1]), u)}: at least ${peopleFor(m)} people, with a frame and suction cups.`, ...plan.ways.map(w => VEIN_NOTES[w]).filter(Boolean),
      'Seams:', ...layers.map(l => `- ${l.surface}: ${seamsOn(job, l)}${l.panels ? `; veins: ${VEIN_WAYS[veinsOf(l)].toLowerCase()}` : ''}`),
      'Whole panels and what is cut from each, seen from the face with the panel on end:', ...plan.panels.map(p => `- Panel ${p.number}${p.face ? `, face ${p.face}` : ''}, ${Math.round(p.used * 100)}% used: ${p.pieces.map(x => `${x.label} for ${x.surface.id}, ${len(x.box.x1 - x.box.x0)} x ${len(x.box.y1 - x.box.y0)}, ${pounds(x.kg, u)}${x.holes.length ? `, with ${x.holes.map(h => cut(h, x, u)).join('; ')}` : ''}${slants(x).length ? ', one side on the slant' : ''}`).join(' | ')}`),
      `Set in this order: ${settingOrder(job, plan).map(p => p.label).join(', ')}.`];
  });
}
