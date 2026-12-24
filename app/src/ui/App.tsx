import { useEffect, useState } from 'react';
import { newId, readJob } from '../core/job.ts';
import { newJob } from '../core/starter.ts';
import type { Units } from '../core/units.ts';
import backsplash from '../../samples/kitchen-backsplash.json?raw';
import entryway from '../../samples/entryway.json?raw';
import mural from '../../samples/mural-wall.json?raw';
import mosaic from '../../samples/mosaic-panel.json?raw';
import shower from '../../samples/walk-in-shower.json?raw';
import { Editor } from './Editor.tsx';
import { dropDraft, leftDrafts, type Draft } from './drafts.ts';
import { download, openJob, type Opened } from './files.ts';
import { RatingView } from './RatingView.tsx';

export function App() {
  const [open, setOpen] = useState<Opened | null>(null), [rating, setRating] = useState<Units | null>(null);
  if (rating) return <RatingView units={rating} onClose={() => setRating(null)} />;
  return open ? <Editor opened={open} onClose={() => setOpen(null)} /> : <Start onOpen={setOpen} onRate={setRating} />;
}

function Start({ onOpen, onRate }: { onOpen: (o: Opened) => void; onRate: (units: Units) => void }) {
  const [name, setName] = useState(''), [units, setUnits] = useState<Units>('in'), [error, setError] = useState('');
  const [drafts, setDrafts] = useState<Draft[]>([]), look = () => leftDrafts().then(setDrafts, () => setDrafts([]));
  useEffect(() => { look(); }, []);
  const resume = (d: Draft) => {
    try { onOpen({ job: readJob(d.text), file: d.file, saved: false, draft: d.key }); } catch (e) { setError(`That work could not be opened, and was left as it is. ${(e as Error).message}`); }
  };
  const open = async () => {
    try { const o = await openJob(); if (o) onOpen(o); } catch (e) { setError(`That file could not be opened. ${(e as Error).message}`); }
  };
  return <main className="start">
    <h1>Tile</h1>
    {error && <p className="problem" role="alert">{error}</p>}
    {drafts.length > 0 && <section aria-label="Work that was not saved"><h2>Not saved the last time</h2>
      <ul>{drafts.map(d => <li key={d.key} className="draft"><span>{d.name}<small>changed {new Date(d.at).toLocaleString()}</small></span>
        <button className="main" onClick={() => resume(d)}>Continue</button><button onClick={() => download(d.text, 'unsaved-job.json')}>Save a copy</button>
        <button onClick={() => { if (confirm(`Remove the unsaved work on ${d.name}?`)) dropDraft(d.key).then(look, look); }}>Remove</button></li>)}</ul></section>}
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
      <button onClick={() => onRate(units)}>Rate the designs</button>
    </p>
  </main>;
}
