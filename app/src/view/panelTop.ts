// Ends the tile of walls in large panels where one panel ends, and plans their seams anew. The ceiling of the pictures stays where it was, or it would come down with the tile.
import { bounds } from '../core/geometry.ts';
import type { Job } from '../core/job.ts';
import { endAtPanel, withPanels, type PanelWish } from '../core/panels.ts';
import { tidy } from '../core/units.ts';
import { lookOf } from './shell.ts';

export function onePanelHigh(job: Job, ids: string[], wish: PanelWish = {}): { job: Job; said: string[]; problem: string | null } {
  const ended = endAtPanel(job, ids, wish.stand); if (ended.problem) return { job, said: [], problem: ended.problem };
  const tops = job.surfaces.filter(s => s.place.tiltDeg > 45 && job.layers.some(l => ids.includes(l.id) && l.surface === s.id)).map(s => s.place.z + bounds([s.outline]).y1), lower = ended.down > 25 && !lookOf(job).ceiling;
  const made = withPanels(lower ? { ...ended.job, room: { ...lookOf(job), ceiling: Math.max(2100, tidy(Math.max(...tops))) } } : ended.job, ids, { ...wish, seams: wish.seams ?? 'fewest', stand: wish.stand ?? 'upright' });
  return { job: made.job, said: [...ended.said, ...made.said], problem: null };
}
