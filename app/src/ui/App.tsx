import { useState } from 'react';
import { newId, readJob } from '../core/job.ts';
import { newJob } from '../core/starter.ts';
import type { Units } from '../core/units.ts';
import backsplash from '../../samples/kitchen-backsplash.json?raw';
import entryway from '../../samples/entryway.json?raw';
import mural from '../../samples/mural-wall.json?raw';
import mosaic from '../../samples/mosaic-panel.json?raw';
import shower from '../../samples/walk-in-shower.json?raw';
import { Editor } from './Editor.tsx';
import { openJob, type Opened } from './files.ts';

export function App() {
  const [open, setOpen] = useState<Opened | null>(null);
  return open ? <Editor opened={open} onClose={() => setOpen(null)} /> : <Start onOpen={setOpen} />;
}

function Start({ onOpen }: { onOpen: (o: Opened) => void }) {
  const [name, setName] = useState(''), [units, setUnits] = useState<Units>('in'), [error, setError] = useState('');
  const open = async () => {
    try { const o = await openJob(); if (o) onOpen(o); } catch (e) { setError(`That file could not be opened. ${(e as Error).message}`); }
  };
  return <main className="start">
    <h1>Tile</h1>
    {error && <p className="problem" role="alert">{error}</p>}
    <form onSubmit={e => { e.preventDefault(); if (name.trim()) onOpen({ job: newJob(newId(name, []), name.trim(), units), file: null, saved: false }); }}>
      <input aria-label="Job name" placeholder="New job name" value={name} onChange={e => setName(e.target.value)} autoFocus />
      <select aria-label="Units" value={units} onChange={e => setUnits(e.target.value as Units)}>
        <option value="in">inches</option><option value="mm">millimetres</option>
      </select>
      <button className="main" disabled={!name.trim()}>Create job</button>
    </form>
    <p className="choices">
      <button onClick={open}>Open a job file</button>
      <button onClick={() => onOpen({ job: readJob(backsplash), file: null, saved: false })}>Open the kitchen backsplash sample</button>
      <button onClick={() => onOpen({ job: readJob(shower), file: null, saved: false })}>Open the walk-in shower sample</button>
      <button onClick={() => onOpen({ job: readJob(entryway), file: null, saved: false })}>Open the entryway floor sample</button>
      <button onClick={() => onOpen({ job: readJob(mural), file: null, saved: false })}>Open the mural wall sample</button>
      <button onClick={() => onOpen({ job: readJob(mosaic), file: null, saved: false })}>Open the mosaic panel sample</button>
    </p>
  </main>;
}
