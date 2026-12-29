// Keeps an open job in the jobs folder: saves a moment after each change, and takes over what others change in it meanwhile, such as an LLM through MCP.
import { useEffect, useRef, useState } from 'react';
import { recordSave } from '../core/approve.ts';
import { describeChanges } from '../core/changes.ts';
import { readJob, writeJob, type Job } from '../core/job.ts';
import { bothChanged, mergeJobs } from '../core/merge.ts';
import { hear, HomeError, keepAgain, keepNew, readKept, whoWords, type Kept } from './home.ts';
import type { Opened } from './files.ts';

type Asked = {
  opened: Opened; job: Job; /** The job as it is in the folder. */ saved: Job | null; history: Job['history']; /** Something is to be saved. */ waiting: boolean;
  onSaved: (job: Job, history: Job['history']) => void;
  /** Somebody else changed it: `next` is what to show, with this window's own unsaved changes in it, and `theirs` what is in the folder. */
  /** `mine`: takes an earlier state of this window over to theirs, so that Undo takes back only what was done here; null when it was the assistant, whose work Undo takes back too. */
  onTaken: (next: Job, theirs: Job, words: string, mine: ((earlier: Job) => Job | null) | null) => void;
};
const SOON = 500, AGAIN = 3000;

export function useKeeping(asked: Asked): { kept: Kept | null; problem: string; /** Saves at once; false when that failed. */ now: () => Promise<boolean>; /** Of the job in the folder, also right after it was first saved. */ id: () => string | null } {
  const home = asked.opened.kept !== undefined;
  const [kept, setKept] = useState(asked.opened.kept ?? null), [problem, setProblem] = useState(''), [tries, setTries] = useState(0);
  const last = useRef(asked), at = useRef(kept), line = useRef<Promise<unknown>>(Promise.resolve()), alive = useRef(true);
  last.current = asked;
  // All changes since the job was opened make one entry in its history, which grows. So it is worked out from how the job was then each time.
  /** Something another person changed is written over by what is to be saved, so how it was is kept as an earlier version. */
  const over = useRef(false);
  const base = useRef<{ job: Job | null; history: Job['history'] }>({ job: asked.opened.saved ? asked.opened.job : asked.saved, history: (asked.opened.was ?? asked.opened.job).history });
  const to = (k: Kept) => { at.current = k; setKept(k); };
  /** One thing at a time: a save that is on its way must arrive before the next one is worked out. */
  const inLine = <T,>(work: () => Promise<T>): Promise<T> => { const mine = line.current.then(work, work); line.current = mine.catch(() => {}); return mine; };

  /** Reads what is in the folder and puts it together with what is not saved here. */
  const take = async () => {
    const { kept: k, text, by, who } = await readKept(at.current!.id);
    if (k.rev === at.current!.rev) return;
    const theirs = readJob(text), { job, saved, waiting } = last.current, before = saved ?? job;
    const own = waiting && saved ? mergeJobs(saved, job, theirs) : waiting ? null : theirs, words = describeChanges(before, theirs), person = !by.startsWith('mcp'), both = own && waiting && saved ? bothChanged(saved, job, theirs) : [];
    if (both.length) over.current = true;
    to(k); base.current = { job: theirs, history: theirs.history };
    const next = own ?? theirs, what = `Changed by ${whoWords(by, who)}${words.length ? `: ${words[0]}${words.length > 1 ? `, and ${words.length - 1} more` : ''}` : ''}.${both.length ? ` You both changed ${both.slice(0, 2).join(' and ')}${both.length > 2 ? ` and ${both.length - 2} more` : ''}: yours is in the job, theirs under Earlier versions.` : person && own ? '' : ' Undo brings back what was here.'}`;
    last.current = { ...last.current, job: next, saved: theirs, history: theirs.history, waiting: next !== theirs };
    last.current.onTaken(next, theirs, own ? what : `${what} It did not go together with your last change, which was left out.`, person && own ? earlier => mergeJobs(before, earlier, theirs) : null);
  };
  const save = async (): Promise<boolean> => {
    for (let i = 0; i < 4; i++) {
      const { job, waiting } = last.current;
      if (!waiting && at.current) return true;
      const { job: was, history } = base.current, next = recordSave(history, was, job, new Date().toISOString());
      try {
        const id = at.current?.id ?? job.id, text = writeJob({ ...job, id, history: next }), first = !at.current;
        to(first ? await keepNew(text) : await keepAgain(at.current!, text, over.current)); over.current = false;
        if (first) { base.current = { job, history: next }; if (alive.current) remember(at.current!.id); }
        setProblem('');
        last.current = { ...last.current, saved: job, history: next, waiting: last.current.job !== job };
        last.current.onSaved(job, next);
        return last.current.job === job || save();
      } catch (e) {
        const status = e instanceof HomeError ? e.status : -1;
        if (status === 409) { await take(); continue; }
        if (status === 404) { at.current = null; continue; } // taken off the list elsewhere; the work here is kept as a new one
        setProblem(`Not saved. ${(e as Error).message} Your changes are kept in this browser.`);
        return false;
      }
    }
    return false;
  };
  useEffect(() => {
    if (!home || !asked.waiting) return;
    const wait = setTimeout(() => void inLine(save).then(ok => { if (!ok && alive.current) setTimeout(() => alive.current && setTries(n => n + 1), AGAIN); }), tries ? 0 : SOON);
    return () => clearTimeout(wait);
  }, [asked.job, asked.saved, tries]);
  useEffect(() => {
    if (!home) return;
    alive.current = true;
    const heard = hear(t => {
      if (!at.current) return;
      if (t.type === 'back' || t.type === 'job' && t.id === at.current.id && t.rev !== at.current.rev) void inLine(() => take()).catch(() => {});
      if (t.type === 'newer') setProblem('Ceramic Studio was updated. Reload the page to use the new version; your work is saved.');
    });
    const hidden = () => { if (document.visibilityState === 'hidden' && last.current.waiting) void inLine(save); };
    document.addEventListener('visibilitychange', hidden);
    return () => { alive.current = false; heard(); document.removeEventListener('visibilitychange', hidden); };
  }, []);
  return { kept, problem, now: () => inLine(save), id: () => at.current?.id ?? null };
}
/** The address of the job, so that reloading the page opens it again. */
function remember(id: string) { window.history.replaceState(null, '', `#job=${id}`); }
