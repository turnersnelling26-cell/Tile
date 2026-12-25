import { useMemo, useState } from 'react';
import { bounds, type Ring } from '../core/geometry.ts';
import { framing, readInside, toWhole, usualSize } from '../core/fitted.ts';
import type { FieldLayer, Job, Opening, Surface } from '../core/job.ts';
import { flangeSize, READY_NICHES, readyChoices, type ReadyChoice } from '../core/niches.ts';
import { itemName, type Catalog } from '../core/products.ts';
import { roundOf } from '../core/round.ts';
import { formatLength } from '../core/units.ts';
import { SYSTEM_NAMES } from '../core/words.ts';
import { useCatalog } from './catalog.ts';
import { BoxFields, Choice, LengthInput, RoundFields, Row, TextInput } from './fields.tsx';

const KINDS = [['outlet', 'Outlet or switch'], ['window', 'Window'], ['door', 'Door'], ['niche', 'Niche'], ['fixture', 'Fixture'], ['drain', 'Drain'], ['obstacle', 'Obstacle'], ['pipe', 'Pipe or valve, round']] as const;

/** The openings of a surface as a list; only the chosen one shows its fields. */
export function OpeningPart({ job, surface, field, picked, onPick, onChange, onKind, onWhole, onDepth, onInside, onReady, onRemove }: {
  job: Job; surface: Surface; /** The tile whose joints an opening can end at. */ field: FieldLayer | null; picked: string | null; onPick: (id: string | null) => void;
  onChange: (id: string, patch: Partial<Opening>) => void; onKind: (o: Opening, type: Opening['type']) => void; onWhole: (id: string) => void; onDepth: (id: string, depth: number) => void; onInside: (id: string) => void; /** Null: built on site. */ onReady: (id: string, to: ReadyChoice | null, c: Catalog) => void; onRemove: (o: Opening) => void;
}) {
  return <>{surface.openings.map(o => <details key={o.id} open={picked === o.id}><summary onClick={e => { e.preventDefault(); onPick(picked === o.id ? null : o.id); }}>{o.name}</summary>
    {picked === o.id && <One {...{ job, surface, field, o }} onChange={patch => onChange(o.id, patch)} onKind={type => onKind(o, type)} onWhole={() => onWhole(o.id)} onDepth={d => onDepth(o.id, d)} onInside={() => onInside(o.id)} onReady={(to, c) => onReady(o.id, to, c)} onRemove={() => onRemove(o)} />}
  </details>)}</>;
}

function One({ job, surface, field, o, onChange, onKind, onWhole, onDepth, onInside, onReady, onRemove }: { job: Job; surface: Surface; field: FieldLayer | null; o: Opening; onChange: (patch: Partial<Opening>) => void; onKind: (type: Opening['type']) => void; onWhole: () => void; onDepth: (depth: number) => void; onInside: () => void; onReady: (to: ReadyChoice | null, c: Catalog) => void; onRemove: () => void }) {
  const { units } = job, round = roundOf(o), b = bounds([o.outline]), inside = useMemo(() => round ? null : readInside(job, surface, o), [job.surfaces, surface, o]);
  const whole = useMemo(() => { try { return field && !round && o.type !== 'outlet' ? toWhole(job, field, o.id) : null; } catch { return null; } }, [job, field, o]);
  const there = whole && Math.max(...(['x0', 'y0', 'x1', 'y1'] as const).map(k => Math.abs(whole.box[k] - b[k]))) < 0.1, ways = whole && (whole.across && whole.up ? 'all round' : whole.across ? 'at its left and right' : 'above and below');
  const about = o.type === 'niche' || inside ? framing(job, { width: b.x1 - b.x0, depth: inside && inside !== 'other' ? inside.depth : usualSize('niche', units).depth }) : [];
  return <>
    <Row label="Name"><TextInput label="Opening name" value={o.name} onChange={name => onChange({ name })} /></Row>
    <Row label="Kind"><Choice label="Opening kind" value={o.type} options={KINDS} onChange={onKind} /></Row>
    {round ? <RoundFields round={round} units={units} onChange={(outline: Ring) => onChange({ outline })} /> : <BoxFields ring={o.outline} units={units} name="Opening" onChange={outline => onChange({ outline })} />}
    {inside && inside !== 'other' && <Row label="Depth"><LengthInput label="Opening depth" units={units} min={10} max={1000} value={inside.depth} onChange={onDepth} /></Row>}
    {whole && !o.ready && (there ? <p className="hint good-line">Whole tile {ways}.</p> : <button onClick={onWhole} title="Takes the nearest size whose sides lie at joints. The inside follows, the tile stays">Size it for whole tile {ways}</button>)}
    {inside === null && o.type === 'niche' && <><p className="hint">Only a hole so far, without back, sill, top and sides.</p><button onClick={onInside}>Build its inside</button></>}
    {o.type === 'niche' && !round && inside !== 'other' && <ReadyMade job={job} o={o} onReady={onReady} />}
    {inside === 'other' && <p className="hint">Its inside was drawn or measured by hand. It moves along, but another size has to be entered there too.</p>}
    {o.type === 'outlet' && <p className="hint">The size of the box in the wall, not of its cover plate: the plate has to hide the cut.</p>}
    {about.map(t => <p key={t} className="hint">{t}</p>)}
    <button className="remove" onClick={onRemove}>Remove opening</button>
  </>;
}

/** Niches to buy instead of build, as small pictures in true proportion. The one picked gives the opening its size. */
function ReadyMade({ job, o, onReady }: { job: Job; o: Opening; onReady: (to: ReadyChoice | null, c: Catalog) => void }) {
  const { catalog } = useCatalog(), [open, setOpen] = useState(false), own = job.build && SYSTEM_NAMES[job.build.system];
  // The maker of the chosen system comes first: its warranty asks for its own parts.
  const all = useMemo(() => catalog ? [...Map.groupBy(readyChoices(catalog), x => x.p.maker)].sort(([a], [b]) => Number(b === own) - Number(a === own)) : [], [catalog, own]);
  if (!catalog) return null;
  const f = (n: number) => formatLength(n, job.units, false), now = o.ready && all.flatMap(([, list]) => list).find(x => x.ready.product === o.ready!.product && x.ready.item === o.ready!.item), rule = o.ready && READY_NICHES[o.ready.product], tallest = (list: ReadyChoice[]) => Math.max(...list.map(x => x.ready.size[1]));
  return <div className="ready-made">
    {o.ready && <><p className="hint good-line">Ready-made: {now ? `${now.p.maker} ${itemName(now.p, now.i)}` : o.ready.product}, item {o.ready.item}. Its inside takes no board and no membrane.</p>
      <p className="hint">The hole in the board is {flangeSize(o.ready).map(f).join(' x ')} {job.units}. {rule?.note}{now?.shelf ? ' A shelf comes with it; it is not drawn.' : ''}</p>
      {rule && <p className="hint">{rule.fix} <small>{rule.source}</small></p>}</>}
    <div className="actions"><button aria-expanded={open} onClick={() => setOpen(!open)}>{o.ready ? 'Another ready-made one' : 'Use a ready-made niche'}</button>{o.ready && <button onClick={() => onReady(null, catalog)}>Build it on site</button>}</div>
    {open && all.map(([maker, list]) => <div key={maker} role="group" aria-label={`Ready-made niches of ${maker}`}><h4>{maker}{maker === own && <small> your system</small>}</h4><div className="ready-list">{list.map(x => <button key={x.i.sku} aria-pressed={x === now} title={`${itemName(x.p, x.i)}, item ${x.i.sku}`} onClick={() => { onReady(x, catalog); setOpen(false); }}>
      <svg viewBox={`-60 ${-tallest(list) - 60} 440 ${tallest(list) + 120}`} aria-hidden="true"><rect className="flange" x={(320 - x.ready.size[0]) / 2 - x.ready.flange[0]} y={-x.ready.size[1] - x.ready.flange[1]} width={flangeSize(x.ready)[0]} height={flangeSize(x.ready)[1]} /><rect x={(320 - x.ready.size[0]) / 2} y={-x.ready.size[1]} width={x.ready.size[0]} height={x.ready.size[1]} /></svg>
      <b>{f(x.ready.size[0])} x {f(x.ready.size[1])}</b><small>{x.shelf ? 'with shelf' : 'no shelf'}</small></button>)}</div></div>)}
    {open && <p className="hint">Width x height of the opening, all 3 1/2 in deep. The niche takes the size; its lower edge and middle stay.</p>}
  </div>;
}
