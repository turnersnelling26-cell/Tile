// What the program has learned from customers: one quiet line on the start page, and behind it every answer it uses, a switch, and a way to leave a job out.
import { useEffect, useState } from 'react';
import { ALL_LEARNING, mayTell, OWNER_TASTE, readLearning, tastesOf, TASTE_KINDS, writeLearning, type Learning, type Taste } from '../core/taste.ts';
import { plural } from '../core/words.ts';
import { readJob } from '../core/job.ts';
import { readKept, type Listed, WEB } from './home.ts';
import { Icon } from './icons.tsx';
import { shared } from './shared.ts';

const kept = shared<Learning>('learning', 'tile-learning', () => ALL_LEARNING, readLearning, writeLearning, here => here);
const WORDS = { approved: 'Approved', love: 'Loved', maybe: 'Maybe', no: 'Not for them' } as const;
type Told = { id: string; name: string; tastes: Taste[] };

export function TastePart({ jobs }: { jobs: Listed[] }) {
  const [learn, setLearn] = useState<Learning>(ALL_LEARNING), [open, setOpen] = useState(false), [told, setTold] = useState<Told[] | null>(null), [error, setError] = useState('');
  const fail = (e: unknown) => setError((e as Error).message), change = (how: (now: Learning) => Learning) => { setError(''); setLearn(how); void kept.change(how).then(setLearn, e => { fail(e); void kept.read().then(setLearn, () => {}); }); };
  useEffect(() => { const read = () => void kept.read().then(setLearn, fail); read(); return kept.hear(read); }, []);
  useEffect(() => {
    if (!open) return; let on = true;
    void (async () => {
      const found: Told[] = [];
      for (const j of jobs) try { const { text } = await readKept(j.id); if (mayTell(text)) { const tastes = tastesOf(readJob(text)); if (tastes.length) found.push({ id: j.id, name: j.name, tastes }); } } catch { /* one that cannot be read says nothing */ }
      if (on) setTold(found);
    })();
    return () => { on = false; };
  }, [open, jobs]);
  if (!jobs.length && !open) return null;
  const used = told?.filter(t => learn.on && !learn.forgotten.includes(t.id)) ?? [], out = (id: string, leave: boolean) => change(l => ({ ...l, forgotten: leave ? [...l.forgotten, id] : l.forgotten.filter(x => x !== id) }));
  return <section aria-label="What customers liked" className="copies taste">
    <p className="line"><Icon name={learn.on ? 'good' : 'ideas'} /><span>{learn.on ? 'New designs begin with what customers loved, refused and approved before.' : 'New designs do not look at what customers said before.'}</span>
      <button aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Close' : 'What it learned'}</button></p>
    {open && <div className="copies-open">
      <label className="tick"><input type="checkbox" checked={learn.on} onChange={e => change(l => ({ ...l, on: e.target.checked }))} />Learn from what my customers say</label>
      <p>The assistant reads these before it designs. {WEB ? 'They stay with your company,' : 'They stay on this PC,'} in the jobs themselves. The name in the job is not passed on, and phone numbers and mail addresses in a note are taken out. It is a memory, not training: the AI model itself does not change.</p>
      {error && <p className="problem" role="alert">{error}</p>}
      <h3>Your customers</h3>
      {told === null ? <p className="hint">Reading the jobs.</p> : !told.length ? <p>Nobody has answered yet. Open a job with several designs, press <b>Show the customer</b>, and let them say love, maybe or no.</p>
        : <><p className="hint">{plural(used.reduce((n, t) => n + t.tastes.length, 0), 'answer')} from {plural(used.length, 'job')} in use.{used.length < 5 ? ' That is little to go by: they are hints, and each new customer’s own words come first.' : ''}</p>
          <ul className="told">{told.map(t => { const left = learn.forgotten.includes(t.id); return <li key={t.id} className={left ? 'left' : ''}><div><b>{t.name}</b><button aria-label={left ? `Use the answers of ${t.name} again` : `Leave out the answers of ${t.name}`} onClick={() => out(t.id, !left)}>{left ? 'Use again' : 'Leave out'}</button></div>
            {!left && <ul>{t.tastes.map(x => <li key={x.id}><b>{WORDS[x.answer!]}</b><span>{x.look}<small>{TASTE_KINDS[x.kind]}{x.note ? `; ${x.note}` : ''}</small>{x.step && <small>Made from one they {x.step.was === 'no' ? 'refused' : x.step.was === 'maybe' ? 'might take' : 'loved'}, with {x.step.changed}</small>}</span></li>)}</ul>}</li>; })}</ul></>}
      <p className="hint">It also knows {plural(OWNER_TASTE.length, 'design')} that a tile seller graded in December 2026.</p>
    </div>}
  </section>;
}
