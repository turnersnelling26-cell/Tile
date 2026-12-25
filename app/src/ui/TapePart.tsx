// Sizes that are only from a video, held up wherever something is cut or ordered, with the field for the tape right there.
import { useState } from 'react';
import type { Job } from '../core/job.ts';
import type { BoxSize } from '../core/scanned.ts';
import { looseSizes, SIZE_WORDS, SIZES } from '../core/taped.ts';
import { formatCut, formatLength } from '../core/units.ts';
import { tape } from '../install/tape.ts';
import { MaybeLengthInput } from './fields.tsx';

/** `always`: also when everything was checked, to look at it or to correct it once more. */
export function TapePart({ job, onEdit, always = false }: { job: Job; onEdit: (patch: Partial<Job>) => void; always?: boolean }) {
  const [wrong, setWrong] = useState(''), loose = looseSizes(job), scans = (job.scans ?? []).filter(s => always ? s.surfaces.some(id => job.surfaces.some(x => x.id === id)) : loose.some(l => l.scan === s));
  if (!scans.length) return null;
  const put = (id: string, size: BoxSize, mm: number | null) => { if (mm === null) return; try { const { surfaces, things, layers, scans } = tape(job, id, size, mm); setWrong(''); onEdit({ surfaces, things, layers, scans }); } catch (e) { setWrong((e as Error).message); } };
  return <section className="tape" aria-label="Check by tape">
    <div><h2>{loose.length ? 'Check by tape before you cut or order' : 'Sizes of the scan, checked by tape'}</h2><p>{loose.length ? `${loose.length === 1 ? 'This size is' : 'These sizes are'} only from the scan of the room. Type what the tape says, where the room is narrowest: walls, floor and cuts follow.` : 'The drawing has the sizes you measured.'}</p>{wrong && <p className="problem" role="alert">{wrong}</p>}</div>
    {scans.map(s => <div key={s.id} className="tapes">{scans.length > 1 && <b>{s.name}</b>}{SIZES.filter(k => always || !s.taped.includes(k)).map(k => { const done = s.taped.includes(k); return <label key={`${k} ${s[k]}`} className={done ? 'done' : ''}><span>{SIZE_WORDS[k]}</span>
      <MaybeLengthInput label={`${s.name}, ${k} by tape`} units={job.units} value={done ? s[k] : null} onChange={v => put(s.id, k, v)} />
      <small>{done ? 'By tape' : `Scan: ${formatLength(s[k], job.units)}, may be ${formatCut(s[k] * s.about, job.units)} off`}</small></label>; })}</div>)}
  </section>;
}
