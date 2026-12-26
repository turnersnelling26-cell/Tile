// One line under the drawing when a niche could end at the joints of the tile, with one button that does it for every niche of the job.
import { useEffect, useState } from 'react';
import { aroundWords, wholeAround, type Around } from '../core/around.ts';
import type { Job } from '../core/job.ts';

const key = (job: Job) => `tile-niches-${job.id}`, sign = (list: Around[]) => list.map(n => `${n.wall}/${n.id} ${[n.from, n.to].map(b => [b.x0, b.y0, b.x1, b.y1].map(Math.round)).join()}`).join(';');
const refused = (job: Job): string => { try { return localStorage.getItem(key(job)) ?? ''; } catch { return ''; } };

export function AroundLine({ job, onEdit }: { job: Job; onEdit: (patch: Partial<Job>, done: string) => void }) {
  const [found, setFound] = useState<{ of: Job; now: ReturnType<typeof wholeAround> } | null>(null), [away, setAway] = useState(() => refused(job));
  // Looked at when the drawing has been still for a moment.
  useEffect(() => { const wait = setTimeout(() => setFound({ of: job, now: wholeAround(job) }), 400); return () => clearTimeout(wait); }, [job.surfaces, job.layers, job.materials]);
  if (!found?.now || (['surfaces', 'layers', 'materials'] as const).some(k => found.of[k] !== job[k])) return null;
  const { job: next, niches } = found.now, mark = sign(niches); if (away === mark) return null;
  const built = niches.some(n => !n.ready);
  return <div className="way-line" role="status"><span><b>Tile is cut at the {niches.length > 1 ? 'niches' : 'niche'}.</b> It need not be. {niches.map(n => aroundWords(n, job.units)).join('; ')}.</span>
    <button className="main" onClick={() => onEdit({ surfaces: next.surfaces, layers: next.layers }, `${built ? 'Sized' : 'Moved'} to the joints. Check that the framing allows it.`)}>{built ? 'Size to the joints' : 'Move to the joints'}</button>
    <button className="bare" aria-label="Leave the niches as they are" title="Leave them as they are" onClick={() => { setAway(mark); try { localStorage.setItem(key(job), mark); } catch { /* only for now */ } }}>×</button></div>;
}
