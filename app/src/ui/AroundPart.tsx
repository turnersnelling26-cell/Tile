// One line under the drawing when a niche could end at the joints of the tile, with one button that does it for every niche of the job, and another that moves the tile along where only that brings all four sides to a joint.
import { useEffect, useState } from 'react';
import { aroundWords, wholeAround, type Around } from '../core/around.ts';
import { movedAround, togetherWords, type Moved } from '../core/aroundTile.ts';
import type { Job } from '../core/job.ts';

const key = (job: Job) => `tile-niches-${job.id}`, sign = (list: Around[], also: Moved | null) => [...list.map(n => `${n.wall}/${n.id} ${[n.from, n.to].map(b => [b.x0, b.y0, b.x1, b.y1].map(Math.round)).join()}`), ...also ? also.tile.map(t => `${t.layer} ${Math.round(t.by)}`) : []].join(';');
const refused = (job: Job): string => { try { return localStorage.getItem(key(job)) ?? ''; } catch { return ''; } };

export function AroundLine({ job, onEdit }: { job: Job; onEdit: (patch: Partial<Job>, done: string) => void }) {
  const [found, setFound] = useState<{ of: Job; now: ReturnType<typeof wholeAround>; also: Moved | null } | null>(null), [away, setAway] = useState(() => refused(job)), [open, setOpen] = useState(false);
  // Looked at when the drawing has been still for a moment, and the second way in a turn of its own.
  useEffect(() => {
    let next = 0; const wait = setTimeout(() => { const now = wholeAround(job); setFound({ of: job, now, also: null }); next = window.setTimeout(() => { const also = movedAround(job); if (also) setFound({ of: job, now, also }); }, 30); }, 400);
    return () => { clearTimeout(wait); clearTimeout(next); };
  }, [job.surfaces, job.layers, job.materials]);
  if (!found?.now && !found?.also || (['surfaces', 'layers', 'materials'] as const).some(k => found.of[k] !== job[k])) return null;
  const niches = found.now?.niches ?? [], also = found.also, mark = sign(niches, also); if (away === mark) return null;
  const built = niches.some(n => !n.ready), all = [...niches, ...also?.niches ?? []], many = new Set(all.map(n => `${n.wall}/${n.id}`)).size > 1, walls = [...new Set(all.map(n => n.wall))], where = walls.length === 1 ? job.surfaces.find(s => s.id === walls[0])?.name : null, take = (next: Job, done: string) => onEdit({ surfaces: next.surfaces, layers: next.layers }, `${done} Check that the framing allows it.`);
  return <div className="way-line around-line" role="status">
    <p><b>Tile is cut at the {many ? 'niches' : 'niche'}{where && ` in ${where}`}.</b> It need not be. <button className="link" aria-expanded={open} onClick={() => setOpen(!open)}>What moves</button></p>
    {found.now && <button className={also ? undefined : 'main'} onClick={() => take(found.now!.job, `${built ? 'Sized' : 'Moved'} to the joints.`)}>{built ? 'Size to the joints' : 'Move to the joints'}</button>}
    {also && <button className="main" onClick={() => take(also.job, 'Tile and niche moved to meet at the joints.')}>Move tile and niche</button>}
    <button className="bare" aria-label="Leave the niches as they are" title="Leave them as they are" onClick={() => { setAway(mark); try { localStorage.setItem(key(job), mark); } catch { /* only for now */ } }}>×</button>
    {open && <ul>{found.now && <li>{also && <b>{built ? 'Size to the joints: ' : 'Move to the joints: '}</b>}{niches.map(n => aroundWords(n, job.units)).join('; ')}.</li>}
      {also && <li><b>Move tile and niche: </b>{also.tile.map(t => togetherWords(t, job.units)).join('; ')}. {also.niches.map(n => aroundWords(n, job.units)).join('; ')}.</li>}</ul>}</div>;
}
