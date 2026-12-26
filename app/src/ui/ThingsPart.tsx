import { countShelves } from '../core/shelves.ts';
import { useState } from 'react';
import { newId, type Job, type Surface, type Thing } from '../core/job.ts';
import { baseboards, cutHole, holeFor, holeState, KINDS, MOVED_IN, newThing, PIPES, PRESETS, turned, type Preset } from '../core/things.ts';
import { outdoors } from '../view/shell.ts';
import { keptFurniture } from '../view/stage.ts';
import { Choice, LengthInput, NumberInput, Row, TextInput } from './fields.tsx';

const FINISHES = [['gloss', 'Gloss'], ['satin', 'Satin'], ['matte', 'Matte'], ['textured', 'Textured']] as const;

/** What a sink or a fitting needs in the surface it is on. The only part of a thing that changes the tile, and only when asked. */
function Hole({ job, t, onEdit }: { job: Job; t: Thing; onEdit: (patch: Partial<Job>) => void }) {
  const want = holeFor(job, t), state = holeState(job, t), sink = t.kind === 'sink';
  if (!want) return state === 'none' ? <p className="hint">It stands at no surface of the job, so no hole can be cut for it.</p> : <p className="caution">Its hole is still where it stood before.</p>;
  return <>
    <button disabled={state === 'here'} onClick={() => onEdit({ surfaces: cutHole(job, t) })}>{state === 'elsewhere' ? 'Move its hole here' : `Cut its hole in ${want.surface.name}`}</button>
    <p className={state === 'elsewhere' ? 'caution' : 'hint'}>{state === 'here' ? `Its hole is an opening of ${want.surface.name}, called “${want.surface.openings.find(o => o.id === want.opening.id)!.name}”. Change its size under Drawing. Removing this leaves the hole.`
      : state === 'elsewhere' ? 'It was moved, and its hole was not.' : `This changes the ${sink || PIPES[t.kind]?.out !== undefined ? want.surface.type === 'floor' ? 'floor' : 'counter' : 'tile'}. The starting size is ours: go by the maker’s sheet.`}</p>
  </>;
}

/** Cabinets, a hood, a door and the like, to make the room around the tile readable. */
export default function ThingsPart({ job, surface, chosen, onChoose, onFixtures, furnished, onEdit }: {
  job: Job; surface?: Surface; /** The one that is open and can be dragged: '' for none, and null while this part is closed. */ chosen: string | null; onChoose: (id: string | null) => void; /** Opens the choice of real fixtures. */ onFixtures: () => void; /** The room is furnished by itself. */ furnished: boolean; onEdit: (patch: Partial<Job>) => void;
}) {
  const [preset, setPreset] = useState<Preset>('wall-cabinets'), open = chosen ?? '', setOpen = onChoose;
  const { units, things } = job, put = (t: Thing, patch: Partial<Thing>) => onEdit({ things: things.map(x => x === t ? { ...t, ...patch } : x) });
  const boards = preset === 'baseboard' ? baseboards(job).filter(b => !things.some(t => t.name === b.name && t.at.x === b.at.x && t.at.y === b.at.y)) : [];
  const add = (t: Thing) => { onEdit({ things: [...things, t] }); setOpen(t.id); };
  return <details onToggle={e => { if (e.target === e.currentTarget) onChoose((e.target as HTMLDetailsElement).open ? open : null); }}><summary>In the room</summary>
    <p className="hint">Cabinets, a tub, a faucet: only for the 3D view and pictures. They are on no list unless a real product was chosen for them, and tile is cut only for the holes you ask for. Click one in the 3D view to choose it, then drag it: along the wall if it hangs there, over the floor otherwise. What tile has to go round is an opening of the surface.</p>
    <button onClick={onFixtures}>Choose real fixtures</button>
    {furnished && <p className="hint">The room is furnished by itself, clear of your tile. To move or change a piece: <button onClick={() => onEdit(keptFurniture(job))}>Put the furniture on this list</button></p>}
    {!furnished && outdoors(job) && !things.some(t => t.kind === 'patio-table' || t.kind === 'planter') && <button onClick={() => onEdit(keptFurniture(job))}>Put a table, chairs and pots out here</button>}
    {things.map(t => <details key={t.id} open={open === t.id} onToggle={e => { const on = (e.target as HTMLDetailsElement).open; if (on) setOpen(t.id); else if (open === t.id) setOpen(''); }}><summary>{t.name}</summary>{open === t.id && <>
      <Row label="Name"><TextInput label="Name in the room" value={t.name} onChange={name => put(t, { name })} /></Row>
      <Row label="Kind"><Choice label="Kind of thing" value={t.kind} options={Object.entries(KINDS) as [Thing['kind'], string][]} onChange={kind => put(t, { kind })} /></Row>
      {['Width', 'Depth', 'Height'].map((words, i) => <Row key={words} label={words}><LengthInput label={`Thing ${words.toLowerCase()}`} units={units} min={1} value={t.size[i]} onChange={v => put(t, { size: t.size.map((n, k) => k === i ? v : n) as Thing['size'] })} /></Row>)}
      {(['x', 'y', 'z'] as const).map(k => <Row key={k} label={{ x: 'Along', y: 'Back', z: 'Up' }[k]}><LengthInput label={`Thing ${k}`} units={units} max={1e6} value={t.at[k]} onChange={v => put(t, { at: { ...t.at, [k]: v } })} /></Row>)}
      <Row label="Turned"><NumberInput label="Thing turned" unit="°" value={t.turnDeg} onChange={turnDeg => put(t, { turnDeg })} /></Row>
      <Row label="Color"><input type="color" aria-label="Thing color" value={t.color} onChange={e => put(t, { color: e.target.value })} /></Row>
      <Row label="Finish"><Choice label="Thing finish" value={t.finish} options={FINISHES} onChange={finish => put(t, { finish })} /></Row>
      <button onClick={() => put(t, turned(t, 90))}>Turn a quarter</button>
      {MOVED_IN.has(t.kind) && <p className="hint">It is moved in on the finished floor: the tile runs on under it and is counted.</p>}
      {(t.kind === 'sink' || PIPES[t.kind]) && <Hole job={job} t={t} onEdit={onEdit} />}
      {job.parts.some(p => p.id === t.part) && <p className="hint">It is {job.parts.find(p => p.id === t.part)!.name}{job.parts.find(p => p.id === t.part)!.sku && `, item ${job.parts.find(p => p.id === t.part)!.sku}`}, on the buying list.</p>}
      <button onClick={() => { const more = { ...t, id: newId(t.id.replace(/-\d+$/, ''), things.map(x => x.id)) }, { parts } = countShelves({ ...job, things: [...things, more] }); onEdit({ things: [...things, more], ...parts !== job.parts ? { parts } : {} }); setOpen(more.id); }}>Copy</button> <button className="remove" onClick={() => { const { parts } = countShelves({ ...job, things: things.filter(x => x !== t) }); onEdit({ things: things.filter(x => x !== t), ...parts !== job.parts ? { parts } : {} }); }}>Remove it</button>
      <p className="hint">The place is that of its lower left corner at the back, seen from its front.</p>
    </>}</details>)}
    <Row label="Add"><Choice label="What to add" value={preset} options={Object.entries(PRESETS).map(([k, p]) => [k as Preset, p.words] as const)} onChange={setPreset} /></Row>
    <button onClick={() => add(newThing(job, preset, surface))}>{surface ? `Add at ${surface.name}` : 'Add to the room'}</button>
    {preset === 'baseboard' && <button disabled={!boards.length} onClick={() => onEdit({ things: [...things, ...boards] })}>Add along every dry wall</button>}
  </details>;
}
