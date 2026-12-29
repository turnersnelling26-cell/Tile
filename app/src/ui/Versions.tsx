import { useEffect, useRef, useState } from 'react';
import { changeWords } from '../core/changeWords.ts';
import { readJob, type Job } from '../core/job.ts';
import { versionsOf, versionText, type Version } from './home.ts';
import { Icon } from './icons.tsx';
import { useMe } from './me.ts';

const when = (at: string) => new Date(at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** Without sign-in nobody has a name, and it was “you”. */
const names = (who: string[], me: string) => who.length ? who.map(n => n === me ? 'you' : n).join(' and ') : me ? 'somebody' : 'you';

/** What was changed after a version, by job and version. The one after the newest changes with the job, so it is not kept. */
const told = new Map<string, string>();
/** Says what was changed after each version, the newest first and one at a time: each is read and compared with the one that came after it. */
function useWords(id: string, list: Version[] | null, job: Job): Record<string, string> {
  const [words, setWords] = useState<Record<string, string>>({}), now = useRef(job); now.current = job;
  useEffect(() => {
    if (!list) return;
    let on = true, newer: { version: string; job: Job } | null = null;
    void (async () => {
      const read = async (v: string) => newer?.version === v ? newer.job : readJob(await versionText(id, v));
      for (const [i, { version }] of list.entries()) {
        const key = `${id}/${version}`; let said = i ? told.get(key) : undefined;
        if (said === undefined) try { const next = i ? await read(list[i - 1].version) : now.current, old = await read(version); newer = { version, job: old }; said = changeWords(old, next) || 'No lasting change'; if (i) told.set(key, said); } catch { said = ''; } // it still has its time
        if (!on) return;
        setWords(w => ({ ...w, [version]: said! }));
      }
    })();
    return () => { on = false; };
  }, [id, list]);
  return words;
}

/** Earlier versions of the job, kept as it was changed. Picking one is a change like any other, so it can be undone. */
export function Versions({ id, rev, job, onPick }: { id: string; rev: string; /** As it is now. */ job: Job; onPick: (old: Job, words: string) => void }) {
  const [open, setOpen] = useState(false), [list, setList] = useState<Version[] | null>(null), [problem, setProblem] = useState(''), box = useRef<HTMLSpanElement>(null), words = useWords(id, open ? list : null, job), me = useMe().who?.name ?? '';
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
        : <><p className="hint">What was changed, and when. Choose one to put the job back to how it was before that.</p><ul>{list.map(v => <li key={v.version}><button onClick={() => pick(v)}><b>{words[v.version] || when(v.at)}</b><small>{words[v.version] ? `${when(v.at)}, ` : ''}{v.by === 'mcp' ? 'before the assistant changed it' : `before ${names(v.who, me)} changed it`}</small></button></li>)}</ul></>}</div>}
  </span>;
}
