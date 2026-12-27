// The designs of a job as a customer looks at them, on a large screen, a tablet or a phone: pictures first, one large or some side by side, and what they say of each. Nothing here shows a price or a note of the contractor.
import { useEffect, useMemo, useRef, useState } from 'react';
import { designs } from '../core/choices.ts';
import type { Job } from '../core/job.ts';
import { ABOUT, ANSWERS, withAnswer, withSaid, type Said } from '../core/said.ts';
import { Words } from './fields.tsx';
import './round.css';
import { useShots } from './shots.ts';
import { today } from './today.ts';

export function RoundView({ job, onEdit, onClose }: { job: Job; onEdit: (next: Job, words: string) => void; onClose: () => void }) {
  const list = useMemo(() => designs(job).filter(d => d.job.layers.length), [job.choices, job.openChoice, job.layers, job.materials, job.pictures]), shots = useShots(list);
  const [at, setAt] = useState<string | null>(null), [beside, setBeside] = useState<string[]>([]), [both, setBoth] = useState(false), box = useRef<HTMLDivElement>(null);
  const saidOf = (id: string) => job.choices!.find(c => c.id === id)?.said, one = list.find(d => d.id === at), i = one ? list.indexOf(one) : -1, step = (n: number) => setAt(list[(i + n + list.length) % list.length].id), pair = both ? list.filter(d => beside.includes(d.id)) : [];
  const back = () => { if (one) setAt(null); else if (both) setBoth(false); else onClose(); };
  useEffect(() => { box.current?.focus(); }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (/^(TEXTAREA|INPUT)$/.test((e.target as HTMLElement).tagName)) return; if (e.key === 'Escape') { e.stopPropagation(); back(); } else if (one && e.key === 'ArrowRight') step(1); else if (one && e.key === 'ArrowLeft') step(-1); };
    addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true);
  });
  const answers = (id: string, name: string) => <div className="answers" role="group" aria-label={`What you say of ${name}`}>{(Object.keys(ANSWERS) as Said['answer'][]).map(a => <button key={a} className={a} aria-pressed={saidOf(id)?.answer === a} onClick={() => onEdit(withAnswer(job, id, a, today()), '')}>{ANSWERS[a]}</button>)}</div>;
  const picture = (id: string) => shots.of[id] ? <img src={shots.of[id]} alt="" /> : <span className="making">Making a picture</span>;
  const more = (id: string, letter: string) => { const s = saidOf(id); return s && <div className="more"><p>{s.answer === 'love' ? 'What do you like most?' : s.answer === 'no' ? 'What puts you off?' : 'What is it about?'}</p>
    <div className="about">{(Object.keys(ABOUT) as Said['about']).map(x => <button key={x} aria-pressed={s.about.includes(x)} onClick={() => onEdit(withSaid(job, id, { about: s.about.includes(x) ? s.about.filter(y => y !== x) : [...s.about, x] }), '')}>{ABOUT[x]}</button>)}</div>
    <Words label={`In your own words, ${letter}`} value={s.note} placeholder="In your own words" onChange={note => onEdit(withSaid(job, id, { note }), '')} /></div>; };
  const heard = list.filter(d => saidOf(d.id)).length;
  return <div className="round" role="dialog" aria-modal="true" aria-label="Designs for you" tabIndex={-1} ref={box}>
    <header><h1>{one ? one.name : both ? 'Side by side' : `${list.length} designs for you`}</h1>
      {!one && !both && <p role="status">{heard ? `You have said something about ${heard} of ${list.length}` : 'Touch one to see it large'}</p>}
      {!one && !both && beside.length > 1 && <button className="main" onClick={() => setBoth(true)}>See {beside.length} side by side</button>}
      <button onClick={back}>{one || both ? 'All designs' : 'Close'}</button></header>
    {shots.failed && <p className="caution">No pictures from the 3D view: {shots.failed}</p>}
    {one ? <div className="large"><figure>{picture(one.id)}<button className="turn back" aria-label="The design before" onClick={() => step(-1)}>‹</button><button className="turn next" aria-label="The next design" onClick={() => step(1)}>›</button></figure>
        <section>{one.note && <p className="idea">{one.note}</p>}{answers(one.id, one.name)}{more(one.id, one.letter)}</section></div>
      : <div className={both ? 'grid pair' : 'grid'} style={{ '--n': pair.length } as React.CSSProperties}>{(both ? pair : list).map(d => <article key={d.id} aria-label={d.name} className={saidOf(d.id)?.answer ?? ''}>
        <button className="view" aria-label={`See ${d.name} large`} onClick={() => setAt(d.id)}>{picture(d.id)}</button>
        <div className="named"><h2>{d.name}</h2>{!both && list.length > 2 && <label className="tick"><input type="checkbox" checked={beside.includes(d.id)} disabled={beside.length > 2 && !beside.includes(d.id)} onChange={e => setBeside(e.target.checked ? [...beside, d.id] : beside.filter(x => x !== d.id))} aria-label={`Compare ${d.name}`} />Compare</label>}</div>
        {d.note && <p>{d.note}</p>}{answers(d.id, d.name)}</article>)}</div>}
  </div>;
}
