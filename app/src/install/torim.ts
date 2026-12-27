// Runs the wall tile over a tub down to the rim of the tub that was chosen, or back up to it. The walls are drawn before the tub is known, from a usual height.
import { bounds, type Point } from '../core/geometry.ts';
import { workGroups } from '../core/amounts.ts';
import { tileOver, tubGap } from '../core/fixtures.ts';
import type { Job, Layer, Surface } from '../core/job.ts';
import { toRoom } from '../core/surface.ts';
import { formatLength, tidy } from '../core/units.ts';
import { fromFoot } from '../core/refoot.ts';
import { follow } from './refit.ts';

/** mm: corners this near the foot of the tile belong to it. */
const NEAR = 2;

/** How far the tile is above the rim of the tub that stands there (below it: less than 0); null without a tub, or where they meet. `high`: how high a tub is that was chosen and is not drawn (mm). */
export function overRim(job: Job, high: number | null = null): { foot: number; rim: number } | null {
  const tub = job.things.find(t => t.kind === 'tub'), foot = tub || high ? tileOver(job) : null; if (foot === null) return null;
  const rim = tidy(tub ? tub.at.z + tub.size[2] : high!);
  return tubGap(rim, foot) ? { foot, rim } : null;
}
/** The job with the foot of the tile at the rim. Rows, niches and pipes stay where they are; only the lowest cuts change. */
export function tileToRim(job: Job, high: number | null = null): Job {
  const at = overRim(job, high); if (!at) return job;
  const { foot, rim } = at, layers = new Map<string, Layer>(), walls = new Set((workGroups(job).groups.get('wet-walls') ?? []).filter(s => s.type === 'wall' && Math.abs(s.place.tiltDeg - 90) < 10).map(s => s.id));
  const surfaces = job.surfaces.map((s): Surface => {
    if (!walls.has(s.id)) return s;
    const low = s.outline.map(p => Math.abs(toRoom(s, p)[2] - foot) < NEAR), per = toRoom(s, [0, 1])[2] - toRoom(s, [0, 0])[2]; if (!low.some(Boolean)) return s;
    const outline = s.outline.map((p, i): Point => low[i] ? [p[0], tidy(p[1] + (rim - foot) / per)] : p), left = bounds([outline]);
    const hit = s.openings.find(o => o.type !== 'door' && o.outline.some(p => toRoom(s, p)[2] < rim - NEAR)); if (rim > foot && hit) throw new Error(`${hit.name} on ${s.name} is lower than the rim of the tub, ${formatLength(rim, job.units)} above the floor. Move it first.`);
    if (left.y1 - left.y0 < 100) throw new Error(`The tub is as high as the tile on ${s.name}.`);
    for (const l of job.layers) if (l.surface === s.id && 'region' in l && l.region) layers.set(l.id, { ...l, region: follow(l.region, s.outline, outline) } as Layer);
    return { ...s, outline };
  });
  return { ...job, surfaces, layers: job.layers.map(l => layers.get(l.id) ?? l) };
}
/** The same, and the walls whose foot moved are measured from it, on screen and for a program alike. */
export const toRim = (job: Job, high: number | null = null): Job => { const next = tileToRim(job, high); return fromFoot(next, next.surfaces.filter((s, i) => s !== job.surfaces[i]).map(s => s.id)); };
