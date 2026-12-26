import { useMemo } from 'react';
import { bounds, type Ring } from '../core/geometry.ts';
import { framing, NEARBY, readInside, toWhole, usualSize } from '../core/fitted.ts';
import type { FieldLayer, Job, Opening, Surface } from '../core/job.ts';
import type { ReadyChoice } from '../core/niches.ts';
import type { Catalog } from '../core/products.ts';
import { roundOf } from '../core/round.ts';
import { BoxFields, Choice, LengthInput, RoundFields, Row, TextInput } from './fields.tsx';
import { ReadyMade } from './NicheFields.tsx';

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
  const whole = useMemo(() => { try { return field && !round && o.type !== 'outlet' ? toWhole(job, field, o.id, NEARBY) : null; } catch { return null; } }, [job, field, o]);
  const there = whole && Math.max(...(['x0', 'y0', 'x1', 'y1'] as const).map(k => Math.abs(whole.box[k] - b[k]))) < 0.1, ways = whole && (whole.across && whole.up ? whole.turns ? 'all round, taking turns with cuts where rows are offset' : 'all round' : whole.across ? 'at its left and right' : 'above and below');
  const about = o.type === 'niche' || inside ? framing(job, { width: b.x1 - b.x0, depth: inside && inside !== 'other' ? inside.depth : usualSize('niche', units).depth }) : [];
  return <>
    <Row label="Name"><TextInput label="Opening name" value={o.name} onChange={name => onChange({ name })} /></Row>
    <Row label="Kind"><Choice label="Opening kind" value={o.type} options={KINDS} onChange={onKind} /></Row>
    {round ? <RoundFields round={round} units={units} onChange={(outline: Ring) => onChange({ outline })} /> : <BoxFields ring={o.outline} units={units} name="Opening" onChange={outline => onChange({ outline })} />}
    {inside && inside !== 'other' && <Row label="Depth"><LengthInput label="Opening depth" units={units} min={10} max={1000} value={inside.depth} onChange={onDepth} /></Row>}
    {whole && !o.ready && (there ? <p className="hint good-line">Whole tile {ways}.</p> : <button onClick={onWhole} title="Takes the nearest size whose sides lie at joints. The inside follows, the tile stays">Size it for whole tile {ways}</button>)}
    {inside === null && o.type === 'niche' && <><p className="hint">Only a hole so far, without back, sill, top and sides.</p><button onClick={onInside}>Build its inside</button></>}
    {o.type === 'niche' && !round && inside !== 'other' && <ReadyMade job={job} ready={o.ready} onReady={onReady} />}
    {inside === 'other' && <p className="hint">Its inside was drawn or measured by hand. It moves along, but another size has to be entered there too.</p>}
    {o.type === 'outlet' && <p className="hint">The size of the box in the wall, not of its cover plate: the plate has to hide the cut.</p>}
    {about.map(t => <p key={t} className="hint">{t}</p>)}
    <button className="remove" onClick={onRemove}>Remove opening</button>
  </>;
}
