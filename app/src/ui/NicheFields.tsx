import { useMemo, useState } from 'react';
import type { Recess } from '../core/build.ts';
import { framing } from '../core/fitted.ts';
import type { Job, Opening } from '../core/job.ts';
import { asReady, flangeSize, READY_NICHES, readyChoices, type ReadyChoice } from '../core/niches.ts';
import { itemName, type Catalog } from '../core/products.ts';
import { formatLength, inches } from '../core/units.ts';
import { SYSTEM_NAMES } from '../core/words.ts';
import { useCatalog } from './catalog.ts';
import { Choice, LengthInput, Row } from './fields.tsx';

const WALLS = [['back', 'Back wall'], ['left', 'Left wall'], ['right', 'Right wall']] as const;
type InWall = Recess & { wall: 'back' | 'left' | 'right' };

/** The niches of a shower or tub that is being entered: built on site in any size, or bought ready-made. */
export function NicheFields({ job, niches, onChange }: { job: Job; niches: InWall[]; onChange: (niches: InWall[]) => void }) {
  const { units } = job, u = (inch: number, mm: number) => units === 'in' ? inches(inch) : mm;
  return <>{niches.map((n, i) => { const set = (next: InWall) => onChange(niches.map((x, k) => k === i ? next : x)), name = `Niche ${i + 1}`;
    return <details key={i} open><summary>{name}</summary>
      <Row label="In the"><Choice label={`${name} wall`} value={n.wall} options={WALLS} onChange={wall => set({ ...n, wall })} /></Row>
      {([['across', 'From left'], ['up', 'Up'], ...n.ready ? [] : [['width', 'Width'], ['height', 'Height'], ['depth', 'Depth']] as const] as const).map(([k, words]) => <Row key={k} label={words}><LengthInput label={`${name} ${k}`} units={units} min={1} value={n[k]} onChange={v => set({ ...n, [k]: v })} /></Row>)}
      {n.ready && <p className="hint">{formatLength(n.width, units)} wide, {formatLength(n.height, units)} high and {formatLength(n.depth, units)} deep, as it is sold.</p>}
      <ReadyMade job={job} ready={n.ready} onReady={to => { const { ready: _, ...plain } = n; set(to ? asReady(n, to) : plain); }} />
      {framing(job, n).map(t => <p key={t} className="hint">{t}</p>)}
      <button className="remove" onClick={() => onChange(niches.filter((_, k) => k !== i))}>Remove niche</button>
    </details>; })}
    <button onClick={() => onChange([...niches, { wall: 'back', across: u(24, 575), up: u(44, 1100), width: u(12, 350), height: u(12, 300), depth: u(3.5, 90) }])}>Add niche</button></>;
}

/** Niches to buy instead of build, as small pictures in true proportion. The one picked gives the opening its size. */
export function ReadyMade({ job, ready: at, onReady }: { job: Job; /** The one it is now. */ ready: Opening['ready']; onReady: (to: ReadyChoice | null, c: Catalog) => void }) {
  const { catalog } = useCatalog(), [open, setOpen] = useState(false), own = job.build && SYSTEM_NAMES[job.build.system];
  // The maker of the chosen system comes first: its warranty asks for its own parts.
  const all = useMemo(() => catalog ? [...Map.groupBy(readyChoices(catalog), x => x.p.maker)].sort(([a], [b]) => Number(b === own) - Number(a === own)) : [], [catalog, own]);
  if (!catalog) return null;
  const f = (n: number) => formatLength(n, job.units, false), now = at && all.flatMap(([, list]) => list).find(x => x.ready.product === at!.product && x.ready.item === at!.item), rule = at && READY_NICHES[at.product], tallest = (list: ReadyChoice[]) => Math.max(...list.map(x => x.ready.size[1]));
  return <div className="ready-made">
    {at && <><p className="hint good-line">Ready-made: {now ? `${now.p.maker} ${itemName(now.p, now.i)}` : at.product}, item {at.item}. Its inside takes no board and no membrane.</p>
      <p className="hint">The hole in the board is {flangeSize(at).map(f).join(' x ')} {job.units}. {rule?.note}{now?.shelf ? ' A shelf comes with it; it is not drawn.' : ''}</p>
      {rule && <p className="hint">{rule.fix} <small>{rule.source}</small></p>}</>}
    <div className="actions"><button aria-expanded={open} onClick={() => setOpen(!open)}>{at ? 'Another ready-made one' : 'Use a ready-made niche'}</button>{at && <button onClick={() => onReady(null, catalog)}>Build it on site</button>}</div>
    {open && all.map(([maker, list]) => <div key={maker} role="group" aria-label={`Ready-made niches of ${maker}`}><h4>{maker}{maker === own && <small> your system</small>}</h4><div className="ready-list">{list.map(x => <button key={x.i.sku} aria-pressed={x === now} title={`${itemName(x.p, x.i)}, item ${x.i.sku}`} onClick={() => { onReady(x, catalog); setOpen(false); }}>
      <svg viewBox={`-60 ${-tallest(list) - 60} 440 ${tallest(list) + 120}`} aria-hidden="true"><rect className="flange" x={(320 - x.ready.size[0]) / 2 - x.ready.flange[0]} y={-x.ready.size[1] - x.ready.flange[1]} width={flangeSize(x.ready)[0]} height={flangeSize(x.ready)[1]} /><rect x={(320 - x.ready.size[0]) / 2} y={-x.ready.size[1]} width={x.ready.size[0]} height={x.ready.size[1]} /></svg>
      <b>{f(x.ready.size[0])} x {f(x.ready.size[1])}</b><small>{x.shelf ? 'with shelf' : 'no shelf'}</small></button>)}</div></div>)}
    {open && <p className="hint">Width x height of the opening, all 3 1/2 in deep. The niche takes the size; its lower edge and middle stay.</p>}
  </div>;
}
