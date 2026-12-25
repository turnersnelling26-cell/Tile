import { canRunOn, balanceOf, cutAt, repeatOf, roomBox, startFor, startForCut, startBeside, toMeet, ENDS, type Axis, type Balance, type End } from '../core/place.ts';
import type { Point, Poly } from '../core/geometry.ts';
import type { FieldLayer, Job } from '../core/job.ts';
import { largerCut } from '../core/largest.ts';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { closedUp } from '../core/movement.ts';
import { findSurface } from '../core/surface.ts';
import { formatLength, roundCut } from '../core/units.ts';
import { LengthInput } from './fields.tsx';
import { Icon, type IconName } from './icons.tsx';

const SIDES: Record<End, string> = { left: 'Left of', right: 'Right of', bottom: 'Below', top: 'Above' };
const AXES = ['Side to side', 'Up and down'], NAMES: Record<End, string> = { left: 'Left', right: 'Right', bottom: 'Bottom', top: 'Top' };
const HOW: [Balance, IconName, [string, string]][] = [['first', 'first', ['Full tile at the left', 'Full tile at the bottom']], ['tile', 'tile', ['Tile in the middle', 'Tile in the middle']], ['joint', 'joint', ['Joint in the middle', 'Joint in the middle']], ['last', 'last', ['Full tile at the right', 'Full tile at the top']]];

/** Moves the tile of a layer: balanced starts, the cut wanted at an edge, or the start with the largest cuts. `now` is the layer as it is being dragged. */
export function PlaceBar({ job, layers, now, room, onChoose, onMove, onRunOn, onMeet, onLargest }: { job: Job; layers: FieldLayer[]; now: FieldLayer; room: Poly[]; onChoose: (id: string) => void; onMove: (origin: Point) => void; onRunOn: () => void; /** Moves an opening to the nearest joint instead of the tile. */ onMeet: (opening: string, axis: Axis) => void; /** The start with the largest cuts, here or on every surface. */ onLargest: (everywhere: boolean) => void }) {
  const r = repeatOf(job, now), saved = layers.find(l => l.id === now.id)!, follows = useMemo(() => { try { return canRunOn(job, saved); } catch { return false; } }, [job, saved]);
  // Looked for once the tile rests, so that nothing waits for it.
  const [larger, setLarger] = useState<{ of: FieldLayer; was: number; now: number } | null>(null);
  useEffect(() => { const wait = setTimeout(() => { try { const found = largerCut(job, saved.id); setLarger(found && { of: saved, ...found }); } catch { setLarger(null); } }, 400); return () => clearTimeout(wait); }, [job, saved]);
  const gain = larger?.of === saved && now === saved ? larger : null, len = (n: number) => n < 1 ? 'next to nothing' : formatLength(Math.round(n / 1.5875) * 1.5875, job.units);
  const meet = toMeet(findSurface(job, now.surface), now, room), all = roomBox(room), box = all && closedUp(job, saved, all);
  return <div className="placing" role="toolbar" aria-label="Move the tile">
    {layers.length > 1 && <select aria-label="Tile to move" value={now.id} onChange={e => onChoose(e.target.value)}>{layers.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select>}
    {r && box ? ENDS.map((ends, i) => r.even[i as Axis] && <Fragment key={i}><div className="way" role="group" aria-label={AXES[i]}>
      <label>{NAMES[ends[0]]} cut<LengthInput label={`${NAMES[ends[0]]} cut`} units={job.units} min={0} value={roundCut(cutAt(r, box, ends[0]), job.units)} onChange={n => onMove(startForCut(now, r, box, ends[0], n))} /></label>
      <span className={`steps${i ? ' up' : ''}`}>{HOW.map(([how, icon, words]) => <button key={how} className="bare" title={words[i]} aria-label={`${AXES[i]}: ${words[i].toLowerCase()}`} aria-pressed={balanceOf(r, box, i as Axis).includes(how)} onClick={() => onMove(startFor(now, r, box, i as Axis, how))}><Icon name={icon} /></button>)}</span>
      <label>{NAMES[ends[1]]} cut<LengthInput label={`${NAMES[ends[1]]} cut`} units={job.units} min={0} value={roundCut(cutAt(r, box, ends[1]), job.units)} onChange={n => onMove(startForCut(now, r, box, ends[1], n))} /></label></div>{!i && follows && <button onClick={onRunOn} title="The next wall begins with the rest of the tile that is cut at the end of this one"><Icon name="round" />Run on round the corners</button>}</Fragment>)
      : <span className="hint">Drag the tile, or use the arrow keys. {now.pattern.type === 'pebble' ? 'Pebbles have no start that is better than another.' : 'The sizes along the edges are how far its cuts reach in.'}</span>}
    {r && meet.length > 0 && <select aria-label="Whole tile beside" title="Puts a joint along one side of an opening: moves the tile, or a niche" value="" onChange={e => { const [id, side] = e.target.value.split('/'); if (side === '0' || side === '1') onMeet(id, side === '1' ? 1 : 0); else onMove(startBeside(now, r, meet.find(m => m.opening.id === id)!, side as End)); }}>
      <option value="" disabled>Whole tile beside</option>{meet.map(({ opening: o }) => <optgroup key={o.id} label={o.name}>{ENDS.flatMap((ends, i) => r.even[i as Axis] ? ends : []).map(side => <option key={side} value={`${o.id}/${side}`}>{SIDES[side]} {o.name}</option>)}
        {o.type === 'niche' && ([1, 0] as const).filter(i => r.even[i]).map(i => <option key={i} value={`${o.id}/${i}`}>Move {o.name} {i ? 'up or down' : 'sideways'} to a joint</option>)}</optgroup>)}</select>}
    {now.pattern.type !== 'pebble' && <span className="largest"><button onClick={() => onLargest(false)} title={r ? 'Looks at every start and takes the one whose smallest cut is largest, at every wall, the ceiling, bench and niche. Rows stay level round the corners' : 'Looks at every start and takes the one with the fewest small pieces, at every wall, bench and niche. The walls round the corner stay level with it'}>Largest cuts</button><button onClick={() => onLargest(true)} title="The same for every surface of the job at once">Everywhere</button></span>}
    {gain && <span className="hint larger" role="status">Smallest cut {len(gain.was)}, and {len(gain.now)} can be had</span>}
  </div>;
}
