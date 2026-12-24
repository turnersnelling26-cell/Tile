import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { newId, readJob } from '../core/job.ts';
import { newJob } from '../core/starter.ts';
import type { Units } from '../core/units.ts';
import backsplash from '../../samples/kitchen-backsplash.json?raw';
import entryway from '../../samples/entryway.json?raw';
import mural from '../../samples/mural-wall.json?raw';
import mosaic from '../../samples/mosaic-panel.json?raw';
import shower from '../../samples/walk-in-shower.json?raw';
import backsplashPicture from '../assets/samples/kitchen-backsplash.webp';
import entrywayPicture from '../assets/samples/entryway.webp';
import muralPicture from '../assets/samples/mural-wall.webp';
import mosaicPicture from '../assets/samples/mosaic-panel.webp';
import showerPicture from '../assets/samples/walk-in-shower.webp';
import { dropDraft, leftDrafts, type Draft } from './drafts.ts';
import { download, openJob, reopenJob, type Beginning, type Opened } from './files.ts';
import { Icon, Mark } from './icons.tsx';
import { forgetJob, recentJobs, type Recent } from './recents.ts';
import { SpaceArt, type SpaceKind } from './SpaceArt.tsx';
import { switchTheme } from './theme.ts';

/** What to start from: its drawing, its name, what comes next, and what the editor opens with. */
const SPACES: [art: SpaceKind, name: string, words: string, begin: Beginning][] = [
  ['shower', 'Shower', 'Pan, drain, bench, niches', 'shower'], ['backsplash', 'Backsplash', 'Counter, range, outlets', 'backsplash'],
  ['room', 'Entryway or room', 'Floor, with or without walls', 'room'], ['mural', 'Mural panel', 'Panel, column or island', 'block'],
  ['fireplace', 'Fireplace', 'Surround, hearth, mantel', 'fireplace'], ['tub', 'Tub surround', 'Three walls and a niche', 'tub'],
  ['steps', 'Steps', 'Treads, risers, landing', 'steps'], ['draw', 'Another shape', 'Draw its outline', 'draw'],
];
const SAMPLES = [
  { file: mural, picture: muralPicture, name: 'Mural wall', button: 'mural wall', words: 'Magnolia and moon in waterjet stone, framed by a border' },
  { file: shower, picture: showerPicture, name: 'Walk-in shower', button: 'walk-in shower', words: 'Sloped pan, linear drain, bench, niche' },
  { file: entryway, picture: entrywayPicture, name: 'Entryway floor', button: 'entryway floor', words: 'Octagons, vine border, medallion' },
  { file: backsplash, picture: backsplashPicture, name: 'Kitchen backsplash', button: 'kitchen backsplash', words: 'Brick bond, herringbone panel, outlets' },
  { file: mosaic, picture: mosaicPicture, name: 'Mosaic panel', button: 'mosaic panel', words: 'Cut stone chips in shaded colors' },
];
const day = (at: string) => new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export function Start({ onOpen, onRate }: { onOpen: (o: Opened) => void; onRate: (units: Units) => void }) {
  const [name, setName] = useState(''), [units, setUnits] = useState<Units>('in'), [error, setError] = useState('');
  const [drafts, setDrafts] = useState<Draft[]>([]), look = () => leftDrafts().then(setDrafts, () => setDrafts([]));
  const [recent, setRecent] = useState<Recent[]>([]), lookBack = () => recentJobs().then(setRecent, () => setRecent([]));
  useEffect(() => { look(); lookBack(); }, []);
  const begin = (title: string, how?: Beginning) => onOpen({ job: newJob(newId(title, []), title, units), file: null, saved: false, begin: how });
  const resume = (d: Draft) => {
    try { onOpen({ job: readJob(d.text), file: d.file, saved: false, draft: d.key }); } catch (e) { setError(`That work could not be opened, and was left as it is. ${(e as Error).message}`); }
  };
  const open = async () => {
    try { const o = await openJob(); if (o) onOpen(o); } catch (e) { setError(`That file could not be opened. ${(e as Error).message}`); }
  };
  const again = async (r: Recent) => {
    try { const o = await reopenJob(r.handle); if (o) onOpen(o); } catch (e) { setError((e as Error).name === 'NotFoundError' ? `${r.file} is not where it was. If you moved it, use “Open a job file”.` : `${r.file} could not be opened. ${(e as Error).message}`); }
  };
  return <main className="start">
    <header><Mark /><b>Tile</b><span>Tile and stonework studio</span>
      <button onClick={() => onRate(units)}>Rate the designs</button><button onClick={open}><Icon name="file" />Open a job file</button>
      <button className="bare theme" aria-label="Light or dark" title="Light or dark" onClick={switchTheme}><Icon name="light" /><Icon name="dark" /></button></header>
    {error && <p className="problem" role="alert">{error}</p>}
    {drafts.length > 0 && <section aria-label="Work that was not saved" className="unsaved"><h2>Not saved the last time</h2>
      <ul>{drafts.map(d => <li key={d.key} className="draft"><span>{d.name}<small>changed {new Date(d.at).toLocaleString()}</small></span>
        <button className="main" onClick={() => resume(d)}>Continue</button><button onClick={() => download(d.text, 'unsaved-job.json')}>Save a copy</button>
        <button onClick={() => { if (confirm(`Remove the unsaved work on ${d.name}?`)) dropDraft(d.key).then(look, look); }}>Remove</button></li>)}</ul></section>}
    <section aria-label="Start a job">
      <div className="heading"><h1>What are you tiling?</h1>
        <form onSubmit={e => { e.preventDefault(); if (name.trim()) begin(name.trim()); }}>
          <input aria-label="Job name" placeholder="Job name (optional)" value={name} onChange={e => setName(e.target.value)} />
          <select aria-label="Units" value={units} onChange={e => setUnits(e.target.value as Units)}><option value="in">inches</option><option value="mm">millimetres</option></select>
          {name.trim() && <button className="main">Create job</button>}
        </form></div>
      <div className="spaces">{SPACES.map(([art, title, words, how]) => <button key={art} className="card" onClick={() => begin(name.trim() || title, how)}><SpaceArt kind={art} /><b>{title}</b><small>{words}</small></button>)}</div>
    </section>
    {recent.length > 0 && <section aria-label="Recent jobs"><h2>Recent</h2>
      <ul className="recent">{recent.map(r => <li key={r.key}>
        <button className="card" onClick={() => again(r)}><Shown picture={r.picture} /><b>{r.name}</b><small>{r.file}, {day(r.at)}</small></button>
        <button className="bare forget" aria-label={`Take ${r.name} off this list`} title="Take off this list. The file stays." onClick={() => forgetJob(r.key).then(lookBack, lookBack)}>×</button></li>)}</ul></section>}
    <section aria-label="Samples"><h2>Finished samples to explore</h2>
      <div className="samples">{SAMPLES.map(s => <button key={s.name} className="card" aria-label={`Open the ${s.button} sample`} onClick={() => onOpen({ job: readJob(s.file), file: null, saved: false })}>
        <img src={s.picture} alt="" /><span><b>{s.name}</b><small>{s.words}</small></span></button>)}</div></section>
  </main>;
}

function Shown({ picture }: { picture: Blob | null }): ReactNode {
  const url = useMemo(() => picture && URL.createObjectURL(picture), [picture]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  return url ? <img src={url} alt="" /> : <span className="none"><Mark /></span>;
}
