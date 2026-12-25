import { useMemo, useState } from 'react';
import type { Catalog } from '../core/products.ts';
import { isWall } from '../core/courses.ts';
import { readInside } from '../core/fitted.ts';
import type { Job, Surface } from '../core/job.ts';
import { addReadySeat, addSeat, nookAt, READY_SEATS, readSeat, resizeSeat, seatChoices, seatFix, setSeat, takeSeat, usualSeat, SEAT_WORDS, type SeatChoice, type End, type SeatKind, type SeatSize } from '../core/seats.ts';
import { addShelf, designOf, shelfChoices, shelvesIn, takeShelf, usualUp, type ShelfChoice } from '../core/shelves.ts';
import { meetings } from '../core/sides.ts';
import { formatLength } from '../core/units.ts';
import { useCatalog } from './catalog.ts';
import { Choice, LengthInput, Row } from './fields.tsx';

type What = SeatKind | 'shelf';
const WHAT: [What, string][] = [['seat', 'Corner seat'], ['footrest', 'Footrest'], ['shelf', 'Shelf']];
type Edit = (next: Job, done: string, open?: string) => void;

/** A corner seat, footrest or metal shelf for the wall that is open; on a seat itself, its size. */
export function CornerPart({ job, surface, onEdit, onFail }: { job: Job; surface: Surface; onEdit: Edit; onFail: (why: string) => void }) {
  const all = useMemo(() => meetings(job), [job.surfaces]), is = useMemo(() => surface.type === 'other' ? readSeat(job, surface.id, all) : null, [all, surface]), { catalog } = useCatalog();
  const attempt = (what: () => void) => { try { what(); } catch (e) { onFail((e as Error).message); } };
  if (is) {
    const set = (size: Partial<SeatSize>) => attempt(() => { const next = resizeSeat(job, surface.id, size); onEdit(next.job, `${is.name} has its new size. Its tile was laid again.`, next.job.surfaces.some(s => s.id === surface.id) ? surface.id : next.made[0]); });
    const choices = catalog && is.kind === 'seat' ? seatChoices(catalog) : [], now = choices.find(x => is.ready && keyOf(x) === `${is.ready.product}/${is.ready.item}`) ?? null;
    const turn = (x: SeatChoice | null) => attempt(() => { const next = setSeat(job, catalog!, surface.id, x); onEdit(next.job, x ? `${is.name} is ready-made now, and on the buying list.` : `${is.name} is built on site now. ${next.notes.at(-1)}`, next.job.surfaces.some(s => s.id === surface.id) ? surface.id : next.made[0]); });
    return <><h2>{is.name}</h2>{choices.length > 0 && <MadeBy job={job} choices={choices} value={now} onChange={turn} />}
      {!now || now.up === null ? <SizeFields job={job} size={is.size} fixed={!!now} onChange={set} /> : null}
      <button className="remove" onClick={() => attempt(() => onEdit(takeSeat(job, surface.id), `${is.name} taken out. The walls${is.size.thick ? '' : ' and the floor'} are whole again.`, is.nook.right.id))}>Remove it</button></>;
  }
  const ends = isWall(surface) && surface.type !== 'other' ? (['left', 'right'] as const).filter(end => nookAt(job, surface, end, all)).map(end => ({ end })) : [];
  return ends.length ? <Adding key={surface.id} {...{ job, surface, ends, catalog, attempt, onEdit }} /> : null;
}

const keyOf = (x: SeatChoice) => `${x.ready.product}/${x.ready.item}`;
/** Built on site, or one of the ready-made ones, with what its maker asks. */
function MadeBy({ job, choices, value, onChange }: { job: Job; choices: SeatChoice[]; value: SeatChoice | null; onChange: (x: SeatChoice | null) => void }) {
  const f = (n: number) => formatLength(n, job.units, false), rule = value && READY_SEATS[value.p.id];
  return <><Row label="Made"><Choice label="How the seat is made" value={value ? keyOf(value) : ''} options={[['', 'Built on site'], ...choices.map((x): [string, string] => [keyOf(x), `${x.p.maker}, ${f(x.leg)} x ${f(x.leg)} ${job.units}, ${x.up === null ? 'hangs' : 'stands'}`])]} onChange={k => onChange(choices.find(x => keyOf(x) === k) ?? null)} /></Row>
    {value && rule && <p className="hint">{value.i.sku ? `Item ${value.i.sku}. ` : ''}{value.up === null ? `${f(value.thick)} ${job.units} thick.` : `${f(value.up)} ${job.units} high.`} {seatFix(value.p.id, value.up === null)} {rule.note}</p>}</>;
}

/** `fixed`: a ready-made one that hangs, of which only the height is free. */
function SizeFields({ job, size, fixed = false, onChange }: { job: Job; size: SeatSize; fixed?: boolean; onChange: (patch: Partial<SeatSize>) => void }) {
  const high = <Row label="Above the floor"><LengthInput label="Seat above the floor" units={job.units} min={100} max={1200} value={size.up} onChange={up => onChange({ up })} /></Row>;
  if (fixed) return high;
  return <><Row label="Along each wall"><LengthInput label="Along each wall" units={job.units} min={100} max={1500} value={size.leg} onChange={leg => onChange({ leg })} /></Row>
    {high}
    <Row label="Held by"><Choice label="Held by" value={size.thick ? 'walls' : 'floor'} options={[['floor', 'The floor'], ['walls', 'The walls']]} onChange={v => onChange({ thick: v === 'floor' ? 0 : usualSeat('footrest', job.units).thick })} /></Row>
    {size.thick > 0 && <Row label="Front height"><LengthInput label="Seat front height" units={job.units} min={20} max={600} value={size.thick} onChange={thick => onChange({ thick })} /></Row>}</>;
}

function Adding({ job, surface, ends, catalog, attempt, onEdit }: { job: Job; surface: Surface; ends: { end: End }[]; catalog: Catalog | null; attempt: (what: () => void) => void; onEdit: Edit }) {
  const [what, setWhat] = useState<What | null>(null), [where, setWhere] = useState<string>(ends[0].end), [size, setSize] = useState<SeatSize>(usualSeat('seat', job.units)), [up, setUp] = useState(usualUp(job)), [bought, setBought] = useState<SeatChoice | null>(null);
  const niches = surface.openings.filter(o => { if (o.type !== 'niche') return false; const x = readInside(job, surface, o); return x && x !== 'other'; }), places: [string, string][] = [...ends.map((e): [string, string] => [e.end, e.end === 'left' ? 'Left corner' : 'Right corner']), ...what === 'shelf' ? niches.map((o): [string, string] => [o.id, `In ${o.name}`]) : []];
  const at = places.some(([k]) => k === where) ? where : places[0][0], inNiche = at !== 'left' && at !== 'right';
  // The shelf last used in this job is the likely one: metal of one shower goes together.
  const all = useMemo(() => catalog ? shelfChoices(catalog, inNiche ? 'niche' : 'corner') : [], [catalog, inNiche]), had = shelvesIn(job).map(t => job.parts.find(p => p.id === t.part)?.sku).at(-1)?.split(' ');
  const [form, setForm] = useState(''), [design, setDesign] = useState(''), [finish, setFinish] = useState('');
  const some = (list: string[], own: string, usual?: string) => list.includes(own) ? own : usual && list.includes(usual) ? usual : list[0] ?? '', few = (list: string[]) => [...new Set(list)], forms = few(all.map(x => x.p.id)), f = some(forms, form), rest = all.filter(x => x.p.id === f), like = had && all.find(x => x.i.sku!.split(' ').slice(1).join() === had.slice(1).join());
  const designs = few(rest.map(x => designOf(x.i).design)), d = some(designs, design, like && designOf(like.i).design), finishes = few(rest.map(x => designOf(x.i).finish)), m = some(finishes, finish, like && designOf(like.i).finish), one = rest.find(x => designOf(x.i).design === d && designOf(x.i).finish === m);
  const own = shelvesIn(job).filter(t => t.name.endsWith(`, ${surface.name}`)), pick = (k: What) => { setWhat(what === k ? null : k); setBought(null); if (k !== 'shelf') setSize(usualSeat(k, job.units)); };
  const put = () => attempt(() => {
    if (what === 'shelf') { if (!one) return; const { job: next, notes } = addShelf(job, catalog!, { surface: surface.id, at: inNiche ? { opening: at } : at as End, up: inNiche ? undefined : up }, one); onEdit(next, `${one.p.name}, item ${one.i.sku}, is in and on the buying list. ${notes.join(' ')}`); }
    else if (what) { const { job: next, made, notes } = bought && what === 'seat' ? addReadySeat(job, catalog!, surface.id, at as End, bought, size.up) : addSeat(job, surface.id, at as End, what, size); onEdit(next, `${SEAT_WORDS[what]} added${bought ? ', and on the buying list' : ''}. ${notes.at(-1)}`, made[0]); }
    setWhat(null);
  });
  return <div className="corner-part"><h2>Seat, footrest, shelf</h2>
    {own.map(t => <p key={t.id} className="shelf-line"><i style={{ background: t.color }} /><span>{t.name.split(',')[0]}, item {job.parts.find(p => p.id === t.part)?.sku ?? 'not on the list'}</span><button className="bare" aria-label={`Remove ${t.name}`} title="Take it out" onClick={() => onEdit(takeShelf(job, t.id), 'The shelf is taken out, and off the buying list.')}>×</button></p>)}
    <div className="corner-what" role="group" aria-label="Seat, footrest or shelf">{WHAT.map(([k, words]) => <button key={k} aria-pressed={what === k} onClick={() => pick(k)}><CornerIcon what={k} />{words}</button>)}</div>
    {what && <><Row label="Where"><Choice label="Which corner" value={at} options={places} onChange={setWhere} /></Row>
      {what !== 'shelf' ? <>{what === 'seat' && catalog && <MadeBy job={job} choices={seatChoices(catalog)} value={bought} onChange={setBought} />}
        {(!bought || bought.up === null) && <SizeFields job={job} size={size} fixed={!!bought} onChange={p => setSize({ ...size, ...p })} />}</> : <>
        {!inNiche && <Row label="Above the foot"><LengthInput label="Shelf above the foot of the wall" units={job.units} min={0} value={up} onChange={setUp} /></Row>}
        {forms.length > 1 && <Row label="Shape"><Choice label="Shelf shape" value={f} options={forms.map(id => [id, shapeWords(all.find(x => x.p.id === id)!)] as const)} onChange={setForm} /></Row>}
        <Row label="Pattern"><Choice label="Shelf pattern" value={d} options={designs.map(x => [x, x] as const)} onChange={setDesign} /></Row>
        <div className="metal-row" role="group" aria-label="Shelf finish">{rest.filter(x => designOf(x.i).design === d).map(x => { const n = designOf(x.i).finish; return <button key={n} aria-label={n} title={`${n}, item ${x.i.sku}`} aria-pressed={n === m} onClick={() => setFinish(n)} style={{ background: x.i.color! }} />; })}</div>
        <p className="hint">{one ? `Schluter ${one.p.name}, ${d}, ${m}, item ${one.i.sku}. It goes into the joint nearest to that height and is set with the tile.` : 'The catalog is being read.'} It is drawn as a plain plate, without the maker’s pattern.</p></>}
      <button className="main" disabled={what === 'shelf' && !one} onClick={put}>{what === 'shelf' ? 'Add the shelf' : `Add the ${SEAT_WORDS[what].toLowerCase()}`}</button></>}
  </div>;
}
const shapeWords = ({ p, i }: ShelfChoice) => { const word = p.name.split(', ')[1]; return `${word[0].toUpperCase()}${word.slice(1)}, ${i.size![0]}`; };
const CornerIcon = ({ what }: { what: What }) => <svg viewBox="0 0 48 40" aria-hidden="true"><path className="wall" d="M24 2v20M24 22 4 34M24 22l20 12" />
  <path className="body" d={what === 'seat' ? 'M24 14 9 23l15 5 15-5zM9 23v11l15 5 15-5V23' : what === 'footrest' ? 'M24 19l-9 5.5 9 3 9-3zM15 24.5v3l9 3 9-3v-3' : 'M24 8l-12 7 12 4 12-4z'} /></svg>;
