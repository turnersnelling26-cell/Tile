// The designs of a job as a customer looks at them, on a large screen, a tablet or a phone: pictures first, one large or some side by side, what they say of each, and the wish for another round. Nothing here shows a price or a note of the contractor.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { designs, type Design } from '../core/choices.ts';
import type { Job } from '../core/job.ts';
import { sceneMark } from '../core/marks.ts';
import { withNext } from '../core/nextRound.ts';
import { ABOUT, ANSWERS, openAsk, withAnswer, withAsk, withoutAsk, withSaid, type Said } from '../core/said.ts';
import { plural } from '../core/words.ts';
import { useCatalog } from './catalog.ts';
import { Words } from './fields.tsx';
import { loadLibrary } from './libraryStore.ts';
import type { Answer, Ask } from './NextRoundWorker.ts';
import './round.css';
import { useShots } from './shots.ts';
import { today } from './today.ts';

const WIDE = '(min-width: 1200px)';
/** Three pictures beside one another need a wide screen; on a small one two are as many as can be judged. */
const useMost = () => useSyncExternalStore(f => { const m = matchMedia(WIDE); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, () => matchMedia(WIDE).matches ? 3 : 2);
const names = (list: string[]) => list.length < 3 ? list.join(' and ') : `${list.slice(0, 2).join(', ')} and ${list.length - 2} more`;
const Heart = () => <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 16.6S3 12.4 3 7.6A3.7 3.7 0 0 1 10 5.9a3.7 3.7 0 0 1 7 1.7c0 4.8-7 9-7 9Z" /></svg>;

/** What there is to look at. A design of a new round that still looks like the one it was copied from is being worked on, and comes when it has changed. */
function shown(job: Job): Design[] {
  const all = designs(job).filter(d => d.job.layers.length), first = (d: Design) => d.from && all.find(x => x.letter === d.from!.letter);
  return all.filter(d => { const from = first(d); return !from || sceneMark(from.job) !== sceneMark(d.job); });
}

export function RoundView({ job, onEdit, onClose }: { job: Job; onEdit: (next: Job, words: string) => void; onClose: () => void }) {
  // The newest round first: that is what they came to see.
  const list = useMemo(() => shown(job).toSorted((a, b) => b.round - a.round), [job.choices, job.openChoice, job.layers, job.materials, job.pictures]), shots = useShots(list), most = useMost();
  const [at, setAt] = useState<string | null>(null), [beside, setBeside] = useState<string[]>([]), [both, setBoth] = useState(false), [asking, setAsking] = useState(false), [wish, setWish] = useState(''), box = useRef<HTMLDivElement>(null);
  const saidOf = (id: string) => job.choices?.find(c => c.id === id)?.said, one = list.find(d => d.id === at), i = one ? list.indexOf(one) : -1, step = (n: number) => setAt(list[(i + n + list.length) % list.length].id);
  const chosen = beside.flatMap(id => list.find(d => d.id === id) ?? []).slice(0, most), pair = both ? chosen : [];
  const newest = list[0]?.round ?? 1, rounds = [...new Set(list.map(d => d.round))], latest = list.filter(d => d.round === newest), asks = (job.choices ?? []).flatMap(c => c.asked ?? []), next = asks.length + 1, ask = next > newest ? asks.at(-1) : null, askedFor = (round: number) => asks[round - 2]?.words;
  const loved = list.filter(d => saidOf(d.id)?.answer === 'love'), liked = loved.length ? loved : list.filter(d => saidOf(d.id)?.answer === 'maybe'), heard = latest.filter(d => saidOf(d.id)).length, ready = heard > 0 && (liked.length > 0 || heard === latest.length);
  // The next round without waiting for the AI: worked out beside the screen from what was said, and laid into the job as it is by then.
  const { catalog } = useCatalog(), [laying, setLaying] = useState<Worker | null>(null), [trouble, setTrouble] = useState(''), now = useRef({ job, onEdit }); now.current = { job, onEdit };
  useEffect(() => () => laying?.terminate(), [laying]);
  const lay = async () => {
    if (!catalog || laying) return; setTrouble(''); const w = new Worker(new URL('./NextRoundWorker.ts', import.meta.url), { type: 'module' }), was = openAsk(job)?.words, count = job.choices?.length; setLaying(w);
    w.onmessage = ({ data: a }: MessageEvent<Answer>) => {
      setLaying(null); const { job: at, onEdit: put } = now.current;
      if ('failed' in a) setTrouble(a.failed); else if (!a.made.length) setTrouble(a.notes[0] ?? 'Nothing in the catalog is near this and differs enough.');
      // Taken back, or made by the AI meanwhile.
      else if (openAsk(at)?.words === was && at.choices?.length === count) put(withNext(at, a.made, today()), `${plural(a.made.length, 'design')} laid for the next round.`);
    };
    w.onerror = e => { setLaying(null); setTrouble(e.message || 'The designs could not be worked out.'); };
    const { materials: mine } = await loadLibrary(); w.postMessage({ job, catalog, mine } satisfies Ask);
  };
  const back = () => { if (one) setAt(null); else if (both) setBoth(false); else onClose(); };
  useEffect(() => { box.current?.focus(); }, []);
  useEffect(() => { box.current?.scrollTo(0, 0); }, [both, !!one]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (/^(TEXTAREA|INPUT)$/.test((e.target as HTMLElement).tagName)) return; if (e.key === 'Escape') { e.stopPropagation(); back(); } else if (one && e.key === 'ArrowRight') step(1); else if (one && e.key === 'ArrowLeft') step(-1); };
    addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true);
  });
  const answers = (id: string, name: string) => <div className="answers" role="group" aria-label={`What you say of ${name}`}>{(Object.keys(ANSWERS) as Said['answer'][]).map(a => <button key={a} className={a} aria-pressed={saidOf(id)?.answer === a} onClick={() => onEdit(withAnswer(job, id, a, today()), '')}>{a === 'love' && <Heart />}{ANSWERS[a]}</button>)}</div>;
  const picture = (id: string) => shots.of[id] ? <img src={shots.of[id]} alt="" /> : <span className="making">Making a picture</span>;
  const more = (id: string, letter: string) => { const s = saidOf(id); return s && <div className="more"><p>{s.answer === 'love' ? 'What do you like most?' : s.answer === 'no' ? 'What puts you off?' : 'What is it about?'}</p>
    <div className="about">{(Object.keys(ABOUT) as Said['about']).map(x => <button key={x} aria-pressed={s.about.includes(x)} onClick={() => onEdit(withSaid(job, id, { about: s.about.includes(x) ? s.about.filter(y => y !== x) : [...s.about, x] }), '')}>{ABOUT[x]}</button>)}</div>
    <Words label={`In your own words, ${letter}`} value={s.note} placeholder="In your own words" onChange={note => onEdit(withSaid(job, id, { note }), '')} /></div>; };
  const came = (d: Design) => d.from && <p className="came">From {d.from.letter}, {d.from.name}</p>;
  /** All designs small, under one that is large or some side by side: to go to another, or to put it beside the first. */
  const strip = (on: string[], pick: (id: string) => void, does: (name: string) => string) => <div className="strip" role="group" aria-label="All designs">{list.map(d => <button key={d.id} aria-pressed={on.includes(d.id)} aria-label={does(d.name)} title={d.name} className={saidOf(d.id)?.answer ?? ''} onClick={() => pick(d.id)}>{picture(d.id)}{saidOf(d.id)?.answer === 'love' && <Heart />}</button>)}</div>;
  // A new one takes the last place, so that the first stays to be compared with.
  const swap = (id: string) => setBeside(chosen.some(d => d.id === id) ? chosen.length > 2 ? chosen.filter(d => d.id !== id).map(d => d.id) : beside : [...chosen.slice(0, most - 1).map(d => d.id), id]);
  const card = (d: Design) => { const s = saidOf(d.id); return <article key={d.id} aria-label={d.name} className={s?.answer ?? ''}>
    <button className="view" aria-label={`See ${d.name} large`} onClick={() => setAt(d.id)}>{picture(d.id)}</button>
    {!both && list.length > 2 && <label className="tick"><input type="checkbox" checked={chosen.some(x => x.id === d.id)} disabled={chosen.length >= most && !chosen.some(x => x.id === d.id)} onChange={e => setBeside(e.target.checked ? [...chosen.map(x => x.id), d.id] : beside.filter(x => x !== d.id))} aria-label={`Compare ${d.name}`} />Compare</label>}
    <div className="named"><span>{d.letter}</span><h2>{d.name}</h2></div>{came(d)}
    {d.note && <p>{d.note}</p>}{s && (s.about.length > 0 || s.note) && <p className="yours">{s.about.map(x => ABOUT[x]).join(', ')}{s.note && <q>{s.note}</q>}</p>}{answers(d.id, d.name)}</article>; };
  const columns = (n: number) => n === 2 || n === 4 ? 'grid two' : n === 3 ? 'grid three' : 'grid';
  const send = () => { onEdit(withAsk(job, wish, today()), `The customer asked for round ${next + 1}.`); setAsking(false); setWish(''); };
  const after = one || both ? null : ask ? <div className="after asked" role="status"><p><b>Round {next} is {openAsk(job) ? 'asked for' : 'being made'}.</b> {ask.words && <q>{ask.words}</q>} <span>{trouble || (laying ? 'Four designs are being laid. It takes a few seconds.' : openAsk(job) ? 'The AI makes it, or the app lays it now from what you said.' : 'The new designs will show here.')}</span></p>{openAsk(job) && <button className="main" disabled={!catalog || !!laying} onClick={() => void lay()}>{laying ? 'Laying' : 'Lay it now'}</button>}{openAsk(job) && !laying && <button onClick={() => { setWish(ask.words); onEdit(withoutAsk(job), 'The wish for another round is taken back.'); }}>Take it back</button>}</div>
    : asking ? <form className="after" onSubmit={e => { e.preventDefault(); send(); }} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setAsking(false); } }}><label>What should be different?<input autoFocus value={wish} maxLength={300} placeholder="If you like: darker, calmer, smaller tile" onChange={e => setWish(e.target.value)} /></label><button type="button" onClick={() => setAsking(false)}>Not now</button><button className="main">Ask for round {next + 1}</button></form>
    : ready || chosen.length > 1 ? <div className="after"><p>{!ready ? 'Ready to compare' : loved.length ? <>You love <b>{names(loved.map(d => d.name))}</b></> : liked.length ? <>Maybe <b>{names(liked.map(d => d.name))}</b></> : 'None of these yet'}</p>
      {chosen.length > 1 && <button onClick={() => setBoth(true)}>See {chosen.length} side by side</button>}{ready && <button className="main" onClick={() => setAsking(true)}>{liked.length ? 'More like these' : 'Show us others'}</button>}</div> : null;
  return <div className="round" role="dialog" aria-modal="true" aria-label="Designs for you" tabIndex={-1} ref={box}>
    <header><h1>{one ? <><span>{one.letter}</span>{one.name}</> : both ? 'Side by side' : newest > 1 ? `Round ${newest}` : `${list.length} designs for you`}</h1>
      {!one && !both && <p role="status">{newest > 1 && `${plural(latest.length, 'new design')}. `}{heard ? `You have said something about ${heard} of ${latest.length}` : 'Touch one to see it large'}</p>}
      <button onClick={back}>{one || both ? 'All designs' : 'Close'}</button></header>
    {shots.failed && <p className="caution">No pictures from the 3D view: {shots.failed}</p>}
    {one ? <div className="large"><div><figure>{picture(one.id)}<button className="turn back" aria-label="The design before" onClick={() => step(-1)}>‹</button><button className="turn next" aria-label="The next design" onClick={() => step(1)}>›</button></figure>{strip([one.id], setAt, n => `Go to ${n}`)}</div>
        <section>{came(one)}{one.note && <p className="idea">{one.note}</p>}{answers(one.id, one.name)}{more(one.id, one.letter)}</section></div>
      : both ? <><div className={`grid pair of-${pair.length}`} style={{ '--n': pair.length } as React.CSSProperties}>{pair.map(card)}</div>{list.length > pair.length && <div className="which"><p>{most > 2 ? 'Choose up to three to look at together' : 'Choose two to look at together'}</p>{strip(pair.map(d => d.id), swap, n => `Put ${n} beside`)}</div>}</>
      : rounds.map(r => { const of = list.filter(d => d.round === r), words = askedFor(r); return <section key={r} aria-label={`Round ${r}`} className={r < newest ? 'past' : ''}>{r < newest && <h2 className="nth">Round {r}</h2>}{words && <p className="wish">You asked for <q>{words}</q></p>}<div className={columns(of.length)}>{of.map(card)}</div></section>; })}
    {after}
  </div>;
}
