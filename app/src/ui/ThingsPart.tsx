import { useState } from 'react';
import { newId, type Job, type Surface, type Thing } from '../core/job.ts';
import { KINDS, newThing, PRESETS, type Preset } from '../core/things.ts';
import { Choice, LengthInput, NumberInput, Row, TextInput } from './fields.tsx';

const FINISHES = [['gloss', 'Gloss'], ['satin', 'Satin'], ['matte', 'Matte'], ['textured', 'Textured']] as const;

/** Cabinets, a hood, a door and the like, to make the room around the tile readable. */
export default function ThingsPart({ job, surface, onEdit }: { job: Job; surface?: Surface; onEdit: (patch: Partial<Job>) => void }) {
  const [preset, setPreset] = useState<Preset>('wall-cabinets'), [open, setOpen] = useState('');
  const { units, things } = job, put = (t: Thing, patch: Partial<Thing>) => onEdit({ things: things.map(x => x === t ? { ...t, ...patch } : x) });
  const add = (t: Thing) => { onEdit({ things: [...things, t] }); setOpen(t.id); };
  return <details><summary>In the room</summary>
    <p className="hint">Cabinets, a hood, a door: only for the 3D view and pictures. No tile is cut round them, and they are on no list. What tile has to go round is an opening of the surface.</p>
    {things.map(t => <details key={t.id} open={open === t.id} onToggle={e => { const on = (e.target as HTMLDetailsElement).open; setOpen(was => on ? t.id : was === t.id ? '' : was); }}><summary>{t.name}</summary>{open === t.id && <>
      <Row label="Name"><TextInput label="Name in the room" value={t.name} onChange={name => put(t, { name })} /></Row>
      <Row label="Kind"><Choice label="Kind of thing" value={t.kind} options={Object.entries(KINDS) as [Thing['kind'], string][]} onChange={kind => put(t, { kind })} /></Row>
      {['Width', 'Depth', 'Height'].map((words, i) => <Row key={words} label={words}><LengthInput label={`Thing ${words.toLowerCase()}`} units={units} min={1} value={t.size[i]} onChange={v => put(t, { size: t.size.map((n, k) => k === i ? v : n) as Thing['size'] })} /></Row>)}
      {(['x', 'y', 'z'] as const).map(k => <Row key={k} label={{ x: 'Along', y: 'Back', z: 'Up' }[k]}><LengthInput label={`Thing ${k}`} units={units} max={1e6} value={t.at[k]} onChange={v => put(t, { at: { ...t.at, [k]: v } })} /></Row>)}
      <Row label="Turned"><NumberInput label="Thing turned" unit="°" value={t.turnDeg} onChange={turnDeg => put(t, { turnDeg })} /></Row>
      <Row label="Color"><input type="color" aria-label="Thing color" value={t.color} onChange={e => put(t, { color: e.target.value })} /></Row>
      <Row label="Finish"><Choice label="Thing finish" value={t.finish} options={FINISHES} onChange={finish => put(t, { finish })} /></Row>
      <button onClick={() => add({ ...t, id: newId(t.id.replace(/-\d+$/, ''), things.map(x => x.id)) })}>Copy</button> <button className="remove" onClick={() => onEdit({ things: things.filter(x => x !== t) })}>Remove it</button>
      <p className="hint">The place is that of its lower left corner at the back, seen from its front.</p>
    </>}</details>)}
    <Row label="Add"><Choice label="What to add" value={preset} options={Object.entries(PRESETS).map(([k, p]) => [k as Preset, p.words] as const)} onChange={setPreset} /></Row>
    <button onClick={() => add(newThing(job, preset, surface))}>{surface ? `Add at ${surface.name}` : 'Add to the room'}</button>
  </details>;
}
