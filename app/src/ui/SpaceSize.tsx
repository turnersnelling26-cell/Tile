// The width, depth and height of the whole space that the chosen surface belongs to. Another number moves one side, and everything in the space goes along.
import { useMemo, useState } from 'react';
import type { Job, Surface } from '../core/job.ts';
import { resizeSpace, spaceAt, type NewSize } from '../install/resize.ts';
import { spaceOf } from '../install/tape.ts';
import { LengthInput, Row } from './fields.tsx';

export function SpaceSize({ job, surface, onEdit }: { job: Job; surface: Surface; onEdit: (patch: Partial<Job>, words: string) => void }) {
  const [wrong, setWrong] = useState(''), s = useMemo(() => spaceAt(job, surface.id), [job, surface.id]);
  // A space from a video has its own fields, which also keep what was checked by tape.
  if (typeof s === 'string' || !s.can.length || job.scans?.some(x => x.surfaces.includes(surface.id))) return null;
  const put = (want: NewSize) => {
    try { const { job: next, notes, changed } = resizeSpace(job, surface.id, want); setWrong(''); if (changed.length) onEdit({ ...spaceOf(next), materials: next.materials, ...next.composed !== job.composed ? { composed: next.composed } : {} }, [`${s.name} has its new size.`, ...notes, 'Look at the cuts at the edges.'].join(' ')); }
    catch (e) { setWrong((e as Error).message); }
  };
  const field = (words: string, value: number, want: (mm: number) => NewSize) => <Row key={words} label={words}><LengthInput key={`${value} ${wrong}`} label={`${s.name}: ${words.toLowerCase()}`} units={job.units} min={0} value={value} onChange={v => { if (Math.abs(v - value) > 0.05) put(want(v)); else setWrong(''); }} /></Row>;
  return <section aria-label={`Size of ${s.name}`}><h2>Size of {s.name}</h2>
    {s.can.includes('width') && field(s.splash ? 'Width along the counter' : 'Width', s.width, width => ({ width }))}
    {s.can.includes('depth') && field(s.curb ? 'Depth inside' : 'Depth', s.depth, depth => ({ depth }))}
    {s.can.includes('depth') && s.curb > 0 && field('Depth with curb', s.depth + s.curb, depthWithCurb => ({ depthWithCurb }))}
    {s.can.includes('height') && field(s.splash ? 'Height over the counter' : 'Height', s.height, height => ({ height }))}
    {wrong ? <p className="problem" role="alert">{wrong}</p> : <p className="hint">{s.splash ? `The ${s.splash.moves} end and the top move. Range, hood, cabinets and outlets go along.` : 'The right side, the front and the top move. Everything in it goes along.'}</p>}
  </section>;
}
