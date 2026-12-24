// Under the buying list: which leveling clips are used and from what tile on; clips, wedges and spacers are then counted from the drawing.
import { useMemo, useState } from 'react';
import type { Job } from '../core/job.ts';
import { putSpacing, spacingLines, spacingOf, spacingRules, startSpacing, withoutSpacing, type Leveler } from '../core/spacing.ts';
import { useCatalog } from './catalog.ts';
import { Choice, LengthInput, Row } from './fields.tsx';

const SYSTEMS: [Leveler, string][] = [['none', 'No clips, spacers only'], ['lash', 'QEP LASH'], ['rls', 'Raimondi R.L.S.']];

export function SpacingPart({ job, onEdit }: { job: Job; onEdit: (patch: Partial<Job>) => void }) {
  const { catalog, problem } = useCatalog(), on = spacingOf(job) !== null, [wish, setWish] = useState(() => startSpacing(job)), now = on ? startSpacing(job) : wish;
  const lines = useMemo(() => spacingLines(job, now), [job.surfaces, job.materials, job.layers, job.rules, job.units, now.system, now.from]);
  if (!lines.length) return null;
  const put = (next: typeof now) => { setWish(next); if (on && catalog) onEdit({ parts: putSpacing(job, catalog, next).parts }); };
  return <section className="spacing" aria-label="Spacers and leveling clips">
    <h3>Spacers and leveling clips</h3>
    <div className="spacing-set">
      <Row label="Leveling clips"><Choice label="Leveling clips" value={now.system} options={SYSTEMS} onChange={system => put({ ...now, system })} /></Row>
      {now.system !== 'none' && <Row label="For tile from"><LengthInput label="Clips for tile from this length" units={job.units} value={now.from} onChange={from => { if (from >= 0) put({ ...now, from }); }} /></Row>}
      {on ? <button onClick={() => onEdit({ parts: withoutSpacing(job).parts })}>Take them off the list</button> : <button disabled={!catalog} onClick={() => onEdit({ parts: putSpacing(job, catalog!, now).parts })}>Put them on the list</button>}
    </div>
    {problem && <p className="problem">{problem}</p>}
    <ul>{lines.map(l => <li key={l}>{l}</li>)}</ul>
    <p className="hint">{spacingRules(now.system).join(' ')}</p>
  </section>;
}
