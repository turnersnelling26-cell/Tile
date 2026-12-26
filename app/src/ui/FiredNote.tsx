// "Show it as it came out of my kiln": the switch beside the kiln, and the line that says so over every drawing and 3D view while it is on.
import { useEffect, useSyncExternalStore } from 'react';
import type { Job } from '../core/job.ts';
import { firedWords } from '../core/fired.ts';
import { firedTurn, hearFired, showFired } from '../view/fired.ts';
import { useKiln } from './KilnPart.tsx';

/** 0 while the job is shown as drawn; else another number each time its fired colors change. */
export const useFired = (job: Job): number => useSyncExternalStore(hearFired, () => firedTurn(job.id));
/** Over the drawing and the 3D view. Nothing while the job is shown as drawn. */
export function FiredNote({ job }: { job: Job }) {
  const on = useFired(job) > 0; return on ? <Note job={job} /> : null;
}
function Note({ job }: { job: Job }) {
  const { my } = useKiln();
  useEffect(() => { if (my) showFired({ job: job.id, my }); }, [my, job.id]); // a test typed meanwhile shows at once
  useEffect(() => () => showFired(null), [job.id]); // a job is always opened as drawn
  return <p className="fired-note" role="status"><span><b>Shown as fired, not as drawn.</b> {my && firedWords(job, my)} 3D pictures you take now have these colors too.</span><button onClick={() => showFired(null)}>Show it as drawn</button></p>;
}
