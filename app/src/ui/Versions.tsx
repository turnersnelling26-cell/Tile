import { useEffect, useRef, useState } from 'react';
import { readJob, type Job } from '../core/job.ts';
import { versionsOf, versionText, type Version } from './home.ts';
import { Icon } from './icons.tsx';

const when = (at: string) => new Date(at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** Earlier versions of the job, kept as it was changed. Picking one is a change like any other, so it can be undone. */
export function Versions({ id, rev, onPick }: { id: string; rev: string; onPick: (old: Job, words: string) => void }) {
  const [open, setOpen] = useState(false), [list, setList] = useState<Version[] | null>(null), [problem, setProblem] = useState(''), box = useRef<HTMLSpanElement>(null);
  useEffect(() => { if (open) versionsOf(id).then(setList, e => setProblem((e as Error).message)); }, [open, id, rev]);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false); };
    addEventListener('pointerdown', away); addEventListener('keydown', away);
    return () => { removeEventListener('pointerdown', away); removeEventListener('keydown', away); };
  }, [open]);
  const pick = async (v: Version) => {
    try { onPick(readJob(await versionText(id, v.version)), `Back to how it was on ${when(v.at)}. Undo returns to the newer one.`); setOpen(false); }
    catch (e) { setProblem((e as Error).message); }
  };
  return <span className="versions" ref={box}>
    <button className="bare" aria-label="Earlier versions" title="Earlier versions" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="history" /></button>
    {open && <div role="dialog" aria-label="Earlier versions"><h2>Earlier versions</h2>
      {problem ? <p className="problem">{problem}</p> : !list ? <p>Looking</p> : !list.length ? <p>None yet. One is kept every ten minutes while you work, and before each change the assistant makes.</p>
        : <ul>{list.map(v => <li key={v.version}><button onClick={() => pick(v)}><b>{when(v.at)}</b><small>{v.by === 'mcp' ? 'before the assistant changed it' : 'before you changed it'}</small></button></li>)}</ul>}</div>}
  </span>;
}
