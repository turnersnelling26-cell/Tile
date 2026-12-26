// Whether the drawing and the 3D view show the painted tile of a job as it came out of the user's kiln, and not as it was drawn. Only a way of looking, for this window and until it is turned off:
// the job, its files and its papers never have these colors.
import type { Job } from '../core/job.ts';
import { firedJob } from '../core/fired.ts';
import type { MyKiln } from '../core/myKiln.ts';

let on: { job: string; my: MyKiln } | null = null, turn = 0, made = new WeakMap<Job, Job>();
const heard = new Set<() => void>();
/** Begins with the tests of this kiln, or goes back to the colors as drawn. */
export function showFired(next: { job: string; my: MyKiln } | null): void {
  if (next === on || next && on && next.job === on.job && next.my.tests === on.my.tests) return;
  on = next; turn++; made = new WeakMap(); for (const f of [...heard]) f();
}
export const hearFired = (f: () => void): (() => void) => { heard.add(f); return () => { heard.delete(f); }; };
/** Changes whenever other colors are to be shown; 0 is as drawn. */
export const firedTurn = (job: string): number => on?.job === job ? turn : 0;
/** The job to draw: itself, or the copy in fired colors. */
export function asFired(job: Job): Job {
  if (on?.job !== job.id) return job; const had = made.get(job); if (had) return had;
  const next = firedJob(job, on.my); made.set(job, next); return next;
}
