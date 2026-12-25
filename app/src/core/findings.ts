// Everything there is to settle on one surface, worst first. The screen, and whoever drives the app through MCP, read the same list.
import { materialWarnings, narrowPieces, openProblems } from './checks.ts';
import { crossesItself } from './geometry.ts';
import { cutFrom, isDrawing, type Job, type Material, type Surface } from './job.ts';
import { layoutSurface, type SurfaceLayout } from './layout.ts';
import { prepProblems } from './prep.ts';
import { heatPlans, heatProblems } from './heat.ts';
import { looseSizes, onBoard, SIZE_WORDS } from './taped.ts';
import { stairProblems } from './stairs.ts';
import { outdated, surfaceMark } from './marks.ts';

/** Lays a surface out, or says why that cannot be done. Both are empty when its own outline is wrong, which `openProblems` reports. */
export function tryLayout(job: Job, surface: Surface): { layout: SurfaceLayout | null; error: string } {
  if ([surface, ...surface.openings].some(o => crossesItself(o.outline))) return { layout: null, error: '' };
  const crossed = job.layers.find(l => l.surface === surface.id && !isDrawing(l) && l.region && crossesItself(l.region));
  if (crossed) return { layout: null, error: `${crossed.name}: the outline of its area crosses itself.` };
  try { return { layout: layoutSurface(job, surface.id), error: '' }; } catch (e) { return { layout: null, error: (e as Error).message }; }
}

/** The tile, grout and sets on a surface. */
export const laidOn = (job: Job, surfaceId: string): Material[] =>
  job.materials.filter(m => job.layers.some(l => l.surface === surfaceId && (cutFrom(l).includes(m.id) || l.grout === m.id || l.type === 'field' && l.soldAs === m.id)));

export type Findings = { /** To put right. */ wrong: string[]; /** Not known yet. */ unsure: string[] };
export function findings(job: Job, surface: Surface, { layout, error } = tryLayout(job, surface), narrow = layout ? narrowPieces(job, layout) : []): Findings {
  const suits = materialWarnings(job, surface.id), unchecked = laidOn(job, surface.id).filter(m => !m.verified);
  const warm = heatPlans(job).find(p => p.surface === surface), cold = warm ? heatProblems(job, warm) : [];
  const stale = layout && job.approvals.length ? outdated(job, surface.id, surfaceMark(job, surface, layout)) : [];
  const loose = looseSizes(job).filter(l => l.scan.surfaces.includes(surface.id));
  return {
    wrong: [...error ? [error] : [], ...openProblems(job, surface, layout, narrow), ...suits.filter(x => x.unsuitable).map(x => x.text), ...cold, ...prepProblems(job, surface.id), ...stairProblems(job, surface), ...stale.map(a => `Changed since ${a.by} approved it on ${a.on}. See Client.`)],
    unsure: [...loose.length ? [`${loose.every(onBoard) ? 'Sizes are worked out for the new board' : 'Sizes are from a video'}. Not checked by tape: ${loose.map(l => SIZE_WORDS[l.size].toLowerCase()).join(', ')} of ${loose[0].scan.name}.`] : [], ...suits.filter(x => !x.unsuitable).map(x => x.text), ...unchecked.length ? [`Not checked against the real product: ${unchecked.map(m => m.name).join(', ')}.`] : []],
  };
}
