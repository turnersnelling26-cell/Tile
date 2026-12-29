// Copies of the jobs in a second place: one quiet line on the start page that says when the last was made, and behind it where they go and how to get a job back.
import { useEffect, useState } from 'react';
import { plural } from '../core/words.ts';
import { bringBack, copyNow, copyState, copyTo, hear, listCopies, WEB, type CopyListed, type CopyState } from './home.ts';
import { Icon } from './icons.tsx';

const when = (at: string) => { const d = new Date(at), today = d.toDateString() === new Date().toDateString(), time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); return today ? `today, ${time}` : `${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' } })}, ${time}`; };
const SHARED: Record<string, string> = { materials: 'material library', ratings: 'ratings', usual: 'rates', ways: 'usual ways', brands: 'price lists', favorites: 'favorite designs', kiln: 'kiln', learning: 'choice of what is learned from', gallery: 'choice for the gallery' };

/** `any`: whether there are jobs to lose. */
export function CopiesPart({ any, own }: { any: boolean; /** Whether the user may choose the place and bring things back. */ own: boolean }) {
  const [state, setState] = useState<CopyState | null>(null), [open, setOpen] = useState(false), [path, setPath] = useState(''), [list, setList] = useState<CopyListed[] | null>(null), [shown, setShown] = useState(''), [said, setSaid] = useState<string[]>([]), [error, setError] = useState('');
  const look = () => void copyState().then(setState, () => {}), fail = (e: unknown) => setError((e as Error).message);
  useEffect(() => { look(); return hear(t => { if (t.type === 'copies' || t.type === 'back') look(); }); }, []);
  // Asked again after each copy, and when another place is chosen.
  useEffect(() => { if (open && state && !state.busy) { if (state.to === null) setList([]); else void listCopies().then(setList, () => setList(null)); } }, [open, state?.to, state?.last, state?.busy, state?.problem]);
  if (!state || !any && state.to === null && !open) return null;
  const choose = (to: string | null) => { setError(''); setSaid([]); copyTo(to).then(s => { setState(s); setPath(''); }, fail); };
  const back = (c: CopyListed, jobs: string[] | null) => { setError(''); setSaid([]); bringBack(c.copy, jobs).then(r => setSaid([...r.jobs.length ? [`Brought back: ${r.jobs.map(j => j.name).join(', ')}.`] : [], ...r.shared.length ? [`Also your ${r.shared.map(n => SHARED[n]).join(', ')}.`] : [], ...r.left.map(x => /[.]$/.test(x) ? x : `${x}.`)]), fail); };
  /** On a server the place is set there, and the host keeps copies of the whole machine besides. */
  const quiet = WEB && !state.problem && state.to !== null;
  return <section aria-label="Copies" className="copies">
    <p className={!quiet && (state.problem || state.to === null || state.beside) ? 'line caution' : 'line'}><Icon name={!quiet && (state.problem || state.to === null || state.beside) ? 'warn' : 'good'} />
      <span>{state.problem ? `${state.last ? `No new copy since ${when(state.last)}. ` : 'No copy yet. '}${state.problem}` : state.to === null ? 'Your jobs are only on this one disk.' : state.busy ? 'Making a copy.' : quiet ? state.last ? `Last copy on the server ${when(state.last)}.` : 'No copy yet.' : state.beside ? `${state.last ? `Last copy ${when(state.last)}, but` : 'Copies are made by themselves, but'} on the same disk as the jobs.` : state.last ? `Last copy ${when(state.last)}, to ${state.to}` : 'No copy yet.'}</span>
      {own && <button aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Close' : !WEB && (state.to === null || state.beside) ? 'Keep copies somewhere else' : 'Copies'}</button>}</p>
    {open && own && <div className="copies-open">
      {!WEB ? <><h3>Where they go</h3>
      {state.to === null ? <p>Choose another disk or a synced folder. Ceramic Studio then copies all jobs there by itself, at most once an hour and only after a change. It keeps two weeks of days and one copy of each month before that.</p>
        : <p><b>{state.to}</b> <button disabled={state.busy} onClick={() => { setError(''); copyNow().then(setState, fail); }}>{state.busy ? 'Copying' : 'Copy now'}</button> <button className="bare" onClick={() => choose(null)}>Stop copying</button></p>}
      {state.beside && <p>Ceramic Studio chose this place by itself. Choose another disk or a synced folder below, and the copies go there from then on.</p>}
      {state.sameDisk && <p className="caution">This is on the same disk as the jobs. It helps when a job is spoiled or deleted, not when the disk fails.</p>}
      <div className="places">{state.places.filter(p => p.path !== state.to).map(p => <button key={p.path} onClick={() => choose(p.path)}><b>{p.path}</b><small>{p.words}</small></button>)}</div>
      <form onSubmit={e => { e.preventDefault(); if (path.trim()) choose(path); }}><input aria-label="Folder for copies" value={path} placeholder={'Or the path of a folder, such as D:\\Backup'} onChange={e => setPath(e.target.value)} /><button disabled={!path.trim()}>Use this folder</button></form></> : <p>Copies are made by themselves after a change, at most once an hour, on the same server as the jobs. They help when a job is spoiled or deleted. For the server itself, its host keeps copies where that is turned on. <button disabled={state.busy} onClick={() => { setError(''); copyNow().then(setState, fail); }}>{state.busy ? 'Copying' : 'Copy now'}</button></p>}
      {error && <p className="problem" role="alert">{error}</p>}
      {said.length > 0 && <ul className="said" role="status">{said.map(x => <li key={x}>{x}</li>)}</ul>}
      {!!list?.length && <><h3>Bring something back</h3><p className="hint">Nothing here is written over: a job that is still here gets the old one beside it, named with its day.</p>
        <ul className="days">{list.map(c => <li key={c.copy}><button className="bare" aria-expanded={shown === c.copy} onClick={() => setShown(shown === c.copy ? '' : c.copy)}><Icon name={shown === c.copy ? 'up' : 'down'} /><b>{when(c.at).replace(/^t/, "T")}</b> <small>{plural(c.jobs.length, 'job')}{c.here ? '' : `, from the PC ${c.pc}`}</small></button>
          {shown === c.copy && <ul>{c.jobs.map(j => <li key={j.id}><span>{j.name}{j.client && <small> {j.client}</small>}</span><button aria-label={`Bring back ${j.name}`} onClick={() => back(c, [j.id])}>Bring back</button></li>)}
            <li><span>Everything{c.shared.length > 0 && <small> with your {c.shared.map(n => SHARED[n]).join(', ')}, where there are none here</small>}</span><button onClick={() => back(c, null)}>Bring all back</button></li></ul>}</li>)}</ul></>}
      <p className="hint">In the copy each job is an ordinary job file. The finished books and the client’s answers go along. Not copied: videos of scans, the earlier versions of a job, and who may sign in. To move one job to another PC, open it and use Save a copy: the file has its pictures in it.</p>
    </div>}
  </section>;
}
