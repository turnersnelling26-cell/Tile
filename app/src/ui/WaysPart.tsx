// "My usual": how the contractor builds, kept once and put into any job with one click. On Setting as cards; over the drawing as one line, once tile is laid.
import { useMemo, useState } from 'react';
import type { Job } from '../core/job.ts';
import { learn } from '../core/price.ts';
import { ALL_PARTS, applyWay, keepWay, kindOf, learnWay, wayFor, wayLines, WAY_KINDS, WAY_PARTS, type Applied, type Way, type WayKind, type WayPart } from '../core/ways.ts';
import { loadCatalog, useCatalog } from './catalog.ts';
import { TextInput } from './fields.tsx';
import { Icon } from './icons.tsx';
import { changeWays, usual, useWays } from './usual.ts';

/** What came of using a way, to be read after the job has changed. */
export type Used = { way: string } & Pick<Applied, 'said' | 'open'>;
const KINDS = Object.entries(WAY_KINDS) as [WayKind, string][];
const SYSTEM_COLOR = { schluter: '#e07a35', laticrete: '#6d7553', custom: '#b4463c', mapei: '#3c6f9f' };

/** A corner of the wall cut back: framing, board and membrane in the color of the system, mortar, tile. */
const Badge = ({ way }: { way: Way }) => <svg className="badge" viewBox="0 0 48 40" aria-hidden="true">
  <rect width="48" height="40" rx="4" fill="#d3b283" /><path d="M5 0v40M16 0v40" stroke="#a9854f" strokeWidth="3" /><path d="M13 0h35v40H8z" fill="#c9c6be" />
  <path d="M22 0h26v40H17z" fill={way.build ? SYSTEM_COLOR[way.build.system] : '#b9b6ae'} /><path d="M31 0h17v40H26z" fill="#85847f" /><path d="M37 1h11v12H35.500zM35 15h13v12H33.500zM33 29h15v11H31.700z" fill="#f4f1ea" /></svg>;

/** Puts a way into the job, with the catalog and the rates it needs. Fails in words. */
export async function runWay(job: Job, w: Way, parts?: readonly WayPart[]): Promise<{ job: Job; used: Used }> {
  const [catalog, rates] = await Promise.all([loadCatalog(), usual.read()]), made = applyWay(job, catalog, w, parts, rates);
  return { job: made.job, used: { way: w.name, said: made.said, open: made.open } };
}

/** One line over the drawing of a job that has tile and nothing behind it yet. */
export function WayLine({ job, onUse, onLook }: { job: Job; onUse: (w: Way) => void; onLook: () => void }) {
  const { list } = useWays(), [away, setAway] = useState(false), laid = !job.build && job.layers.some(l => l.type === 'field'), way = useMemo(() => laid && list?.length ? wayFor(job, list) : null, [laid, list, job.surfaces, job.layers]);
  if (!way || away) return null;
  return <div className="way-line" role="status"><Badge way={way} /><span>Do the rest your usual way: <b>{way.name}</b></span><button className="main" onClick={() => onUse(way)}>Use it</button><button onClick={onLook}>Look at it first</button><button className="bare" aria-label="Not now" title="Not now" onClick={() => setAway(true)}>×</button></div>;
}

export function WaysPart({ job, used, onUse }: { job: Job; used: Used | null; onUse: (w: Way, parts?: readonly WayPart[]) => void }) {
  const { catalog } = useCatalog(), { list, problem } = useWays(), fits = useMemo(() => list?.length ? wayFor(job, list) : null, [list, job.surfaces, job.layers]);
  const [open, setOpen] = useState<string | null>(null), [parts, setParts] = useState<readonly WayPart[]>(ALL_PARTS), [keeping, setKeeping] = useState<Pick<Way, 'name' | 'note' | 'for'> & { rates: boolean } | null>(null), [said, setSaid] = useState('');
  const shown = list?.find(w => w.id === open) ?? null, something = !!job.build || job.layers.some(l => l.type === 'field' && l.trim);
  const change = (how: (now: Way[]) => Way[], words: string) => changeWays(how).then(() => setSaid(words), e => setSaid(`Not kept. ${(e as Error).message}`));
  const start = () => { const kind = kindOf(job); setSaid(''); setKeeping({ name: '', note: '', for: kind ? [kind] : [], rates: false }); };
  const keep = async (as: NonNullable<typeof keeping>) => {
    if (!catalog || !as.name.trim()) return;
    const { rates, ...rest } = as, w = learnWay(job, catalog, { id: 'way', ...rest, name: as.name.trim() });
    await change(now => keepWay(now, w), `${w.name} is kept. The next job can start with it.`); setKeeping(null);
    if (rates) await usual.change(was => learn(was, job.offer)).catch(e => setSaid(`The rates were not kept. ${(e as Error).message}`));
  };
  if (problem) return <p className="problem" role="alert">{problem}</p>;
  if (!list || !list.length && !something) return null;
  const replaces = keeping && list.some(w => w.name.trim().toLowerCase() === keeping.name.trim().toLowerCase());
  return <section className="ways" aria-label="My usual">
    <div className="ways-head"><h2>My usual</h2>{!keeping && something && <button disabled={!catalog} onClick={start}>Keep how this job is built</button>}<span role="status">{said}</span></div>
    {!list.length && !keeping && <p className="hint">Is this how you like to build? Keep it once, and the next job gets the same system, boards, trowels, grout, trim and spacers with one click, in its own sizes and colors.</p>}
    {used && <div className="way-used" role="status"><b>{used.way} is in this job.</b> Undo takes it back.<ul>{used.said.map(x => <li key={x}><Icon name="good" />{x}</li>)}{used.open.map(x => <li key={x} className="caution"><Icon name="warn" />{x}</li>)}</ul></div>}
    {list.length > 0 && <ul className="way-cards">{list.map(w => { const lines = wayLines(w, catalog, job.units), at = (n: string) => lines.find(l => l.name === n)?.text; return <li key={w.id}><button className="card" aria-expanded={w === shown} onClick={() => { setOpen(w === shown ? null : w.id); setParts(ALL_PARTS); }}><Badge way={w} />
      <span><b>{w.name}</b><small>{[at('System'), at('Board'), w.build?.grout && at('Grout')?.replace(', in the nearest color', '')].filter(Boolean).join(' · ') || at('Trim') || at('Waste')}</small><small>{w === fits ? 'Goes with this job' : w.for.length ? `For ${w.for.map(k => WAY_KINDS[k].toLowerCase()).join(', ')}` : 'For any job'}</small></span></button></li>; })}</ul>}
    {shown && <div className="way-open" role="group" aria-label={shown.name}>
      {shown.note && <p>{shown.note}</p>}
      {(Object.keys(WAY_PARTS) as WayPart[]).map(p => { const lines = wayLines(shown, catalog, job.units).filter(l => l.part === p); if (!lines.length && p !== 'rates') return null;
        return <div key={p} className="way-part"><label className="tick"><input type="checkbox" checked={parts.includes(p)} onChange={e => setParts(e.target.checked ? [...parts, p] : parts.filter(x => x !== p))} /> {WAY_PARTS[p]}</label>
          <dl>{p === 'rates' ? <div><dt>Estimate</dt><dd>The work in the drawing, at the rates you kept</dd></div> : lines.map(l => <div key={l.name}><dt>{l.name}</dt><dd>{l.text}</dd></div>)}</dl></div>; })}
      <p className="row-of"><button className="main" disabled={!parts.length} onClick={() => { onUse(shown, parts); setOpen(null); setSaid(''); }}>Use it in this job</button>
        {something && <button disabled={!catalog} onClick={() => { if (confirm(`Replace what is kept as ${shown.name} with how this job is built?`)) void change(now => now.map(w => w.id === shown.id ? learnWay(job, catalog!, shown) : w), `${shown.name} is now as this job is built.`); }}>Update it from this job</button>}
        {list[0] !== shown && <button title="Where two go with the same kind of job, the first is offered" onClick={() => void change(now => [...now.filter(w => w.id === shown.id), ...now.filter(w => w.id !== shown.id)], `${shown.name} is offered first.`)}>Offer it first</button>}
        <button className="remove" onClick={() => { if (confirm(`Remove ${shown.name}? Jobs built with it stay as they are.`)) { void change(now => now.filter(w => w.id !== shown.id), `${shown.name} is removed.`); setOpen(null); } }}>Remove</button></p>
      {job.build && <p className="hint">What was said about this job’s walls, floor and studs stays.</p>}
    </div>}
    {keeping && <div className="way-open" role="group" aria-label="Keep how this job is built">
      <label className="row"><span>Name</span><input aria-label="Name of this way" autoFocus value={keeping.name} placeholder="Standard shower, Premium, My floors" onChange={e => setKeeping({ ...keeping, name: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') void keep(keeping); }} /></label>
      <label className="row"><span>Note</span><TextInput label="Note to this way" optional value={keeping.note} onChange={note => setKeeping({ ...keeping, note })} /></label>
      <fieldset><legend>Offer it first for</legend>{KINDS.map(([k, words]) => <label key={k} className="tick"><input type="checkbox" checked={keeping.for.includes(k)} onChange={e => setKeeping({ ...keeping, for: e.target.checked ? [...keeping.for, k] : keeping.for.filter(x => x !== k) })} /> {words}</label>)}</fieldset>
      {catalog && <dl className="learns">{wayLines(learnWay(job, catalog, { id: 'way', name: '-', note: '', for: [] }), catalog, job.units).map(l => <div key={l.name}><dt>{l.name}</dt><dd>{l.text}</dd></div>)}</dl>}
      {job.offer.labor.some(l => l.rate !== null) && <label className="tick"><input type="checkbox" checked={keeping.rates} onChange={e => setKeeping({ ...keeping, rates: e.target.checked })} /> Also keep the rates and conditions of this estimate, for every way</label>}
      <p className="row-of"><button className="main" disabled={!keeping.name.trim()} onClick={() => void keep(keeping)}>{replaces ? 'Replace the one with this name' : 'Keep it'}</button><button onClick={() => setKeeping(null)}>Cancel</button></p>
      <p className="hint">Colors, sizes and amounts are not kept: they are chosen again for each job.</p>
    </div>}
  </section>;
}
