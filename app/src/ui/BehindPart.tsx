// What was drawn after the build-up was worked out and is therefore not on the buying list yet, with one button that brings it up to date.
import { useEffect, useState } from 'react';
import { behind, behindWords, type Behind } from '../core/assembly.ts';
import type { Job } from '../core/job.ts';
import { useCatalog } from './catalog.ts';

/** Looked at when the drawing has been still for a moment, because working out a whole build-up takes a while. */
function useBehind(job: Job): Behind | null {
  const { catalog } = useCatalog(), [found, setFound] = useState<{ job: Job; behind: Behind | null } | null>(null);
  useEffect(() => {
    if (!catalog || !job.build) { setFound(null); return; }
    const wait = setTimeout(() => { let now: Behind | null = null; try { now = behind(job, catalog); } catch { /* the lists say what cannot be laid out */ } setFound({ job, behind: now }); }, 500);
    return () => clearTimeout(wait);
  }, [catalog, job.build, job.surfaces, job.layers, job.materials, job.parts, job.rules, job.heat]);
  // Never the result for a job that has changed since.
  return found && (['build', 'surfaces', 'layers', 'materials', 'parts'] as const).every(k => found.job[k] === job[k]) ? found.behind : null;
}

export function BehindPart({ job, onEdit, line = false }: { job: Job; onEdit: (patch: Partial<Job>, done: string) => void; /** One line under the drawing. */ line?: boolean }) {
  const now = useBehind(job); if (!now) return null;
  const parts = now.lines.filter(l => l.part), plain = parts.length === now.lines.length;
  return <div className={line ? 'way-line late' : 'late from-lists'} role="status">
    <span><b>Drawn after the build-up, so not counted yet:</b> {behindWords(now)}.</span>
    <button className="main" onClick={() => onEdit(now.job, 'The build-up is up to date. Undo takes it back.')}>Bring it up to date</button>
    {plain && <button title="Leaves these out of the build-up for good. Tick them there to have them again" onClick={() => onEdit({ build: { ...job.build!, skip: [...new Set([...job.build!.skip, ...parts.map(l => l.role)])] } }, 'Left out of the build-up.')}>Leave out</button>}
  </div>;
}
