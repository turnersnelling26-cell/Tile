// Recording an approval, and what changed since.
import { checkJob, newId, readJob, siteWithout, type Approval, type Job } from './job.ts';
import { ownLines } from './choices.ts';
import { describeChanges, designOnly } from './changes.ts';
import { jobMarks } from './marks.ts';

/** Records that someone agreed to these surfaces as they are now. Throws when one of them cannot be laid out. */
export function approve(job: Job, what: Pick<Approval, 'by' | 'role' | 'on' | 'note' | 'total'> & { surfaces: string[] }): Approval {
  const marks = jobMarks(job), { surfaces, ...rest } = what;
  return {
    id: newId(`${what.role} ${what.on}`, job.approvals.map(a => a.id)), ...rest,
    surfaces: surfaces.map(id => {
      const name = job.surfaces.find(s => s.id === id)!.name, mark = marks.get(id);
      if (!mark) throw new Error(`${name} has nothing on it that can be laid out, so it cannot be approved yet.`);
      return { surface: id, name, mark };
    }),
    job: JSON.stringify(checkJob(designOnly(job))),
  };
}
/** The job as it was approved. */
export const approvedJob = (a: Pick<Approval, 'job'>): Job => readJob(a.job);
/** Puts the design and prices that were approved back into the job. Its name, client, notes, views, light, things in the room, pictures, approvals and site record stay as
 *  they are now; what was recorded for a surface that did not exist then is kept for the whole job. */
export function backTo(job: Job, a: Pick<Approval, 'job'>): Partial<Job> {
  const { surfaces, layers, materials, stock, onHand, parts, build, heat, prep, tearout, scans, rules, clay, currency, offer } = approvedJob(a), site = siteWithout(job.site, job.surfaces.filter(s => !surfaces.some(x => x.id === s.id)));
  // A lot number may belong to a material that was added later.
  const later = job.materials.filter(m => !materials.some(x => x.id === m.id) && site.lots.some(l => l.material === m.id));
  // What only this choice costs is kept with the choice, and was written into the approved offer.
  const own = ownLines(job).map(l => l.id);
  return { surfaces, layers, materials: [...materials, ...later], stock, onHand, parts, build, heat, prep, tearout, scans, rules, clay, currency, offer: { ...offer, lines: offer.lines.filter(l => !own.includes(l.id)) }, site };
}
/** Everything about the design and its price that differs from what was approved. Saved views, light and the things in the room are not part of either. */
export function changesSince(job: Job, a: Pick<Approval, 'job'>): string[] {
  const { views, lighting, things } = job;
  return describeChanges(designOnly({ ...approvedJob(a), views, lighting, things }), designOnly(job));
}

/** The most entries kept. The oldest go first. */
const MOST = 1000;
/** The history with an entry for this save, or as it was when nothing changed. `before` is null the first time a job is saved. */
export function recordSave(history: Job['history'], before: Job | null, after: Job, at: string): Job['history'] {
  const changes = before ? describeChanges(before, after) : ['First saved.'];
  return changes.length ? [...history, { at, changes }].slice(-MOST) : history;
}
