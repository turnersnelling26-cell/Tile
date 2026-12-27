// Two people, or a person and an LLM, changed the same job at the same time. Puts both sets of changes together, item by item: each surface, layer or
// material that only one of them touched is taken from that one. Where both touched the same item, `mine` wins.
import { openChoice } from './choices.ts';
import { checkJob, type Job } from './job.ts';

type Item = { id: string };
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
const items = (v: unknown): v is Item[] => Array.isArray(v) && v.every(x => typeof x === 'object' && x !== null && 'id' in x);

/** Null when the two do not go together, such as tile laid by one on a surface the other took away. */
export function mergeJobs(base: Job, mine: Job, theirs: Job): Job | null {
  // One of the two opened another choice: the changes belong to the design they were made in, so all three are brought to the same one first.
  if (mine.openChoice !== theirs.openChoice) {
    const last = mine.openChoice !== base.openChoice ? mine.openChoice : theirs.openChoice, at = base.openChoice ?? (mine.choices ?? theirs.choices)!.find(c => c.design)!.id, to = (j: Job, id: string | undefined) => j.choices && id ? openChoice(j, id) : j;
    try { const both = merged(base, to(mine, at), to(theirs, at)); return both && (last && both.choices?.some(c => c.id === last) ? openChoice(both, last) : both); } catch { return null; }
  }
  return merged(base, mine, theirs);
}
function merged(base: Job, mine: Job, theirs: Job): Job | null {
  const out: Record<string, unknown> = { ...theirs };
  for (const key of new Set([...Object.keys(mine), ...Object.keys(base)]) as Set<keyof Job>) {
    const [b, m, t] = [base, mine, theirs].map(j => key === 'gone' ? j.gone ?? [] : j[key]); // both can take a first design away
    if (same(b, m)) continue;
    out[key] = same(b, t) || !items(b) || !items(m) || !items(t) ? m : lists(b, m, t);
  }
  try { return checkJob(out); } catch { return null; }
}
function lists(base: Item[], mine: Item[], theirs: Item[]): Item[] {
  const was = new Map(base.map(x => [x.id, x])), own = new Map(mine.map(x => [x.id, x])), kept = theirs.filter(t => own.has(t.id) || !was.has(t.id) || !same(was.get(t.id), t));
  // An item I took away stays when the other one changed it: work is not thrown away without being seen.
  const out = kept.map(t => { const m = own.get(t.id); return m && !same(m, was.get(t.id)) ? m : t; }), there = new Set(out.map(x => x.id));
  return [...out, ...mine.filter(m => !there.has(m.id) && (!was.has(m.id) || !same(m, was.get(m.id))))];
}
