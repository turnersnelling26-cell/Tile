import { cutFrom, inlayOf, type Job, type Surface } from '../core/job.ts';
import { bounds } from '../core/geometry.ts';

/** The color of the main tile on a surface, or null when it is bare. */
export const mainColor = (job: Job, s: Surface): string | null => { const l = job.layers.find(l => l.surface === s.id); return l ? job.materials.find(m => m.id === (inlayOf(l)?.stones[0]?.material ?? cutFrom(l)[0]))?.color ?? null : null; };
/** The outline of a surface as a small picture: filled with its tile, or dashed while it is bare. */
export function Outline({ surface, color }: { surface: Surface; color: string | null }) {
  const b = bounds([surface.outline]), k = Math.min(28 / (b.x1 - b.x0), 20 / (b.y1 - b.y0));
  return <svg className={color ? 'outline-of' : 'outline-of bare-face'} viewBox="-16 -12 32 24" aria-hidden="true"><path fill={color ?? 'none'} d={'M' + surface.outline.map(([x, y]) => `${((x - (b.x0 + b.x1) / 2) * k).toFixed(2)} ${((b.y0 + b.y1) / 2 - y) * k}`).join('L') + 'Z'} /></svg>;
}
