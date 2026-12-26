// Under Setting, for floors: the doorways, what floor lies past each, and the threshold or transition strip that goes there.
import { useMemo } from 'react';
import { signedArea } from '../core/geometry.ts';
import { joinRooms, runThrough } from '../core/through.ts';
import { doorProblems, doorsOf, isOpen, needOf, newDoorway, NEXT_WORDS, nextWords, offersFor, putDoor, setTransition, setTransitions, tileThere, type DoorIn } from '../core/doorways.ts';
import type { Doorway, Job, Surface } from '../core/job.ts';
import { sidesOf } from '../core/sides.ts';
import { formatLength, tidy } from '../core/units.ts';
import { useCatalog } from './catalog.ts';
import { Choice, LengthInput, TextInput } from './fields.tsx';
import { ProductArt } from './ProductArt.tsx';
import './doorways.css';

/** A doorway on a drawing of its floor: the wall is open there. Green where a strip goes, red dashes while that is open. */
export function DoorMark({ x: { side, door: d }, px, title }: { x: DoorIn; px: number; title: string }) {
  const u = [(side.b[0] - side.a[0]) / side.length, (side.b[1] - side.a[1]) / side.length], [i, j] = side.inward, at = (along: number, off: number) => `${side.a[0] + u[0] * along + i * off * px} ${-(side.a[1] + u[1] * along + j * off * px)}`, to = Math.min(side.length, d.from + d.width);
  return <g className="doorway" data-door={d.id} data-open={!d.profile && needOf(d) !== 'none' || undefined}><title>{title}</title>
    <path className="gap" strokeWidth={5 * px} d={`M${at(d.from, 0)}L${at(to, 0)}`} />{(d.profile || needOf(d) !== 'none') && <path className="strip-in" strokeWidth={3 * px} strokeDasharray={d.profile ? undefined : `${8 * px} ${5 * px}`} d={`M${at(d.from, 0)}L${at(to, 0)}`} />}<path className="jamb" strokeWidth={2 * px} d={[d.from, to].map(v => `M${at(v, -7)}L${at(v, 5)}`).join('')} /></g>;
}

export function DoorwaysPart({ job, surface: s, onEdit }: { job: Job; surface: Surface; onEdit: (patch: Partial<Job>) => void }) {
  const { catalog, problem } = useCatalog(), doors = doorsOf(s), sides = sidesOf(s).filter(x => !x.opening), units = job.units, tile = tileThere(job, s), wrong = useMemo(() => doorProblems(job, s), [job, s]);
  if (s.type !== 'floor') return null;
  const swap = (next: Surface, base = job): Job => ({ ...base, surfaces: base.surfaces.map(x => x.id === s.id ? next : x) }), done = (next: Job) => onEdit({ surfaces: next.surfaces, materials: next.materials, layers: next.layers });
  /** Another floor past the door, or another height, asks for its transition anew; until then the usual one is taken. */
  const change = (x: DoorIn, patch: Partial<Doorway>, side = x.side.side) => {
    const asks = 'next' in patch || 'lower' in patch, door = { ...x.door, ...asks ? { profile: null, plain: false } : {}, ...patch }, own = swap(putDoor(s, x, { side, door })), joined = patch.next === 'tile' ? joinRooms(own, s.id, door.id).job : own, tile = joined.layers.find(l => l.type === 'field' && l.surface === s.id);
    // Tile that goes on is one floor: the doorway of the next room says so too, the floor under the wall is filled, and its rows follow.
    const next = patch.next === 'tile' && tile ? runThrough(joined, tile.id) : joined;
    done(asks && catalog ? setTransition(next, catalog, s.id, door.id).job : next);
  };
  const add = () => { const free = [...sides].sort((a, b) => (doors.some(d => d.side.side === a.side) ? 1 : 0) - (doors.some(d => d.side.side === b.side) ? 1 : 0) || a.side - b.side)[0]; done(swap(putDoor(s, null, { side: free.side, door: newDoorway(s, free, units) }))); };
  // From inside the room, a side of an outline that runs anticlockwise goes from right to left.
  const flip = signedArea(s.outline) > 0, fromLeft = ({ side, door: d }: DoorIn) => flip ? side.length - d.from - d.width : d.from, open = doors.some(({ door: d }) => !d.profile && !['none', 'sill', null].includes(needOf(d)));
  return <section className="doorways" aria-label="Doorways">
    <h3>Doorways</h3>
    <p className="hint">{doors.length ? 'Where this floor meets the next one. The strip that covers the edge of the tile comes onto the buying list, and its length onto the installer’s sheet.' : 'Give every door of this floor and what lies past it. Then the threshold or transition strip is on the buying list, and not forgotten until the last day.'}</p>
    {wrong.map(t => <p key={t} className="problem">{t}</p>)}
    {doors.map(x => { const { side, door: d } = x, n = needOf(d), offers = catalog ? offersFor(job, catalog, s, d) : [], m = job.materials.find(y => y.id === d.profile), now = m && offers.find(o => o.product.id === m.product && (o.item.sku ?? '') === (m.sku ?? '')), key = (o: typeof offers[number]) => `${o.product.id}|${o.finish}`, product = now?.product ?? catalog?.products.find(p => p.id === m?.product);
      const strips = job.materials.filter(y => y.type === 'strip' && (!offers.some(o => o.product.id === y.product && (o.item.sku ?? '') === (y.sku ?? ''))) && (y === m || !y.product));
      return <article key={d.id}><div className="door">
        <label>Name<TextInput label={`Name of ${d.name}`} value={d.name} onChange={name => change(x, { name })} /></label>
        <label>In<Choice label={`Side of ${d.name}`} value={String(side.side)} options={sides.map(y => [String(y.side), `${y.name}, ${formatLength(y.length, units)}`] as const)} onChange={v => { const to = sides[Number(v)], width = Math.min(d.width, to.length); change(x, { width, from: Math.max(0, tidy((to.length - width) / 2)) }, to.side); }} /></label>
        <label title="Seen from inside the room">From its left end<LengthInput label={`${d.name}, from the left end`} units={units} min={0} max={Math.max(0, side.length - d.width) + 0.01} value={tidy(fromLeft(x))} onChange={v => change(x, { from: Math.max(0, tidy(flip ? side.length - v - d.width : v)) })} /></label>
        <label>Width<LengthInput label={`Width of ${d.name}`} units={units} min={50} max={side.length} value={d.width} onChange={width => change(x, { width, from: Math.max(0, tidy(Math.min(d.from + (d.width - width) / 2, side.length - width))) })} /></label>
        <label title="The 3D picture shows it so">It is<Choice label={`Kind of ${d.name}`} value={isOpen(d) ? 'open' : 'door'} options={[['door', 'A door'], ['open', 'An opening, no door']]} onChange={v => change(x, { open: v === 'open' })} /></label>
        <label>Past the door<Choice label={`Floor past ${d.name}`} value={d.next} options={(Object.keys(NEXT_WORDS) as Doorway['next'][]).map(k => [k, NEXT_WORDS[k][0].toUpperCase() + NEXT_WORDS[k].slice(1)] as const)} onChange={next => change(x, next === 'outside' ? { next, lower: null } : { next })} /></label>
        {d.next !== 'unknown' && d.next !== 'outside' && <><label>That floor is<Choice label={`Height of the floor past ${d.name}`} value={d.lower === null ? d.next === 'tile' ? 'level' : '' : Math.abs(d.lower) < 0.05 ? 'level' : d.lower > 0 ? 'lower' : 'higher'} options={[...d.lower === null && d.next !== 'tile' ? [['', 'Not said yet'] as const] : [], ['level', 'Level with the tile'], ['lower', 'Lower than the tile'], ['higher', 'Higher than the tile']]}
            onChange={v => { if (v) change(x, { lower: v === 'level' ? 0 : (Math.abs(d.lower ?? 0) || (units === 'in' ? 6.35 : 6)) * (v === 'higher' ? -1 : 1) }); }} /></label>
          {d.lower !== null && Math.abs(d.lower) >= 0.05 && <label>By<LengthInput label={`How much the floor past ${d.name} differs`} units={units} min={0} max={500} value={Math.abs(d.lower)} onChange={v => change(x, { lower: tidy(v * Math.sign(d.lower!)) })} /></label>}</>}
        <button aria-label={`Remove ${d.name}`} onClick={() => done(swap(putDoor(s, x, null)))}>×</button></div>
        {n !== null && (n !== 'none' || d.plain) && <div className="goes">{product ? <ProductArt p={product} items={now ? [now.item] : product.items.slice(0, 1)} /> : <svg aria-hidden="true" />}
          <Choice label={`Transition in ${d.name}`} value={d.plain ? 'plain' : m ? now ? key(now) : m.id : ''} options={[...m || d.plain ? [] : [['', 'Not chosen'] as const], ...offers.map(o => [key(o), `${o.product.name.split(', ')[0]}, ${o.finish}, ${formatLength(d.width, units)} long (${o.item.sku})`] as const), ...strips.map(y => [y.id, y.name] as const), ['plain', n === 'sill' || d.next === 'outside' ? 'None needed: the door’s own sill' : 'None needed']]}
            onChange={v => { if (v === 'plain') { change(x, { profile: null, plain: true }); return; } const o = offers.find(y => key(y) === v); if (o) done(setTransition(swap(putDoor(s, x, { side: side.side, door: { ...d, plain: false } })), catalog!, s.id, d.id, { product: o.product.id, finish: o.finish }).job); else if (v) change(x, { profile: v, plain: false }); }} />
          <small>{product ? product.about : d.plain && d.next === 'outside' ? 'The tile stops at the sill of the outside door.' : n === 'sill' ? 'An outside door has its own sill or threshold. No strip for indoors goes here.' : d.plain ? 'You decided that nothing goes here.' : !tile ? 'Lay the tile first: its thickness decides the height of the strip.' : n === 'up' ? 'No profile of the catalog goes up from tile.' : `For tile that meets ${nextWords(d, units)}.`}</small></div>}
        {n === 'none' && !d.plain && <p className="hint">The tile goes on through this door, so no strip is needed.</p>}
      </article>; })}
    <div className="actions"><button onClick={add}>Add a doorway</button>{open && <button className="main" disabled={!catalog || !tile} onClick={() => done(setTransitions(job, catalog!).job)}>Choose the usual strip where none is chosen</button>}</div>
    {problem && <p className="problem">{problem}</p>}
  </section>;
}
