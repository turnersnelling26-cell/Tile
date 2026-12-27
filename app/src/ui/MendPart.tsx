import { useMemo, useState } from 'react';
import type { Job } from '../core/job.ts';
import { mended, mends, type MendKind } from '../core/mend.ts';
import { FREE_WALL } from '../core/stand.ts';
import { formatLength } from '../core/units.ts';
import { LengthInput, Row } from './fields.tsx';

/** What the app draws better now than when the job was made, each with its own button. Not there for a job that is up to date. */
export function MendPart({ job, onEdit }: { job: Job; onEdit: (change: Partial<Job>) => void }) {
  const list = useMemo(() => mends(job), [job]), [thick, setThick] = useState(FREE_WALL), [said, setSaid] = useState<string[]>([]);
  if (!list.length && !said.length) return null;
  const put = (kind: MendKind) => { const r = mended(job, [kind], thick); setSaid(r.notes); onEdit({ surfaces: r.job.surfaces, layers: r.job.layers, materials: r.job.materials }); };
  return <section className="mends" aria-label="Drawn better now">
    {list.length > 0 && <h2>{list.every(m => m.kind === 'art') ? 'No longer fits' : list.every(m => m.kind === 'art' || m.kind === 'pieces') ? 'Does not fit' : 'Drawn better now than when this job was made'}</h2>}
    {list.map(m => <div className="lead" key={m.kind}><div><p>{m.why}</p>{m.kind === 'side-walls' && <Row label="Wall with its boards"><LengthInput label="Thickness of the wall with its boards" units={job.units} min={1} max={600} value={thick} onChange={setThick} /></Row>}</div><button onClick={() => put(m.kind)}>{m.does}</button></div>)}
    {list.length > 0 && <p className="hint">Each changes cuts, so look at the drawing afterwards. Nothing is changed by itself.{list.some(m => m.kind === 'side-walls') ? ` ${formatLength(FREE_WALL, job.units)} is a wall of 2 x 4 studs with 1/2 in board on both sides, our own starting value.` : ''}</p>}
    {said.map(t => <p key={t} role="status">{t}</p>)}
  </section>;
}
