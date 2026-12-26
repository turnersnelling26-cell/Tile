// What was drawn after the build-up was worked out and is therefore not on the buying list yet, and what is still on it though it was taken out, with one
// button that brings both up to date.
import { useEffect, useState } from 'react';
import { behindWords, type OutOfDate } from '../core/assembly.ts';
import type { Job } from '../core/job.ts';
import { useCatalog } from './catalog.ts';
import { lateBeside } from './cutting.ts';

/** Looked at when the drawing has been still for a moment, because working out a whole build-up takes a while. */
export function useBehind(job: Job): OutOfDate | null {
  const { catalog } = useCatalog(), [found, setFound] = useState<{ job: Job; behind: OutOfDate | null } | null>(null);
  useEffect(() => {
    if (!catalog || !job.build) { setFound(null); return; }
    let here = true; const wait = setTimeout(() => void lateBeside(job, catalog).then(behind => { if (here) setFound({ job, behind }); }), 500);
    return () => { here = false; clearTimeout(wait); };
  }, [catalog, job.build, job.surfaces, job.layers, job.materials, job.parts, job.rules, job.heat]);
  // Never the result for a job that has changed since.
  return found && (['build', 'surfaces', 'layers', 'materials', 'parts'] as const).every(k => found.job[k] === job[k]) ? found.behind : null;
}

export function BehindPart({ job, onEdit, line = false }: { job: Job; onEdit: (patch: Partial<Job>, done: string) => void; /** One line under the drawing. */ line?: boolean }) {
  const now = useBehind(job); if (!now) return null;
  const parts = now.lines.filter(l => l.part), plain = parts.length === now.lines.length;
  return <div className={line ? 'way-line late' : 'late from-lists'} role="status">
    <span>{now.lines.length > 0 && <><b>Drawn after the build-up, so not counted yet:</b> {behindWords(now)}. </>}{now.extra.length > 0 && <><b>Still counted, though no longer in the drawing:</b> {now.extra.map(x => `${x.name} (${x.count})`).join('; ')}.</>}</span>
    <button className="main" onClick={() => onEdit(now.job, 'The build-up is up to date. Undo takes it back.')}>Bring it up to date</button>
    {plain && parts.length > 0 && <button title="Leaves these out of the build-up for good. Tick them there to have them again" onClick={() => onEdit({ build: { ...job.build!, skip: [...new Set([...job.build!.skip, ...parts.map(l => l.role)])] } }, 'Left out of the build-up.')}>Leave out</button>}
  </div>;
}
