// Six designs for a customer, without an AI: where, how large, their own words and tile they remember. What was understood stands beside it while they talk; then the designs are laid and shown to them.
import { useEffect, useRef, useState } from 'react';
import type { Job } from '../core/job.ts';
import { calledPick } from '../core/picks.ts';
import type { Spot } from '../core/saidSizes.ts';
import type { Units } from '../core/units.ts';
import showerPicture from '../assets/samples/herringbone-shower.webp';
import tubPicture from '../assets/samples/white-star-tub.webp';
import backsplashPicture from '../assets/samples/green-kitchen.webp';
import type { Understood as Right } from '../core/saidGiven.ts';
import { useCatalog } from './catalog.ts';
import { loadLibrary } from './libraryStore.ts';
import { SpaceNow } from './SessionSpace.tsx';
import { tileKey, type Answer, type Ask, type Brief, type Understood } from './SessionWorker.ts';
import './session.css';

const SPOTS: Record<Spot, { name: string; the: string; /** The usual ones are chosen by a picture, the others by their name below. */ picture?: string; sizes: string; /** Shows that the space itself may be told of here too. */ words: string }> = {
  shower: { name: 'Shower', the: 'the shower', picture: showerPicture, sizes: '5 by 3 feet, 8 foot ceiling', words: 'Green and brass, nothing gray. With a niche and a bench on the left.' },
  tub: { name: 'Tub', the: 'the tub', picture: tubPicture, sizes: 'A normal tub, tile up to 8 feet', words: 'Quiet and handmade, in blue. A niche for the shampoo.' },
  backsplash: { name: 'Backsplash', the: 'the backsplash', picture: backsplashPicture, sizes: '10 feet of counter, 18 inches high', words: 'Green tile. White oak cabinets, a cream counter and a 36 inch range.' },
  floor: { name: 'Floor', the: 'the floor', sizes: '9 by 6 feet', words: 'Small old-fashioned pattern, warm white and black. Nothing gray.' },
  entry: { name: 'Entry', the: 'the entry', sizes: '8 by 6 feet', words: 'Terracotta, something that hides the dirt.' },
  patio: { name: 'Patio', the: 'the patio', sizes: '16 by 12 feet', words: 'Warm stone, large and calm.' },
  fireplace: { name: 'Fireplace', the: 'the fireplace', sizes: '6 feet wide, 5 feet high', words: 'Deep green and glossy, with a wood mantel.' },
  steps: { name: 'Steps', the: 'the steps', sizes: '4 steps, 5 feet wide', words: 'Sand color, to go with a brick house.' },
};
type Fields = { spot: Spot; sizes: string; words: string; picks: string; chosen: Record<string, string>; /** Sizes and parts put right by hand. */ right: Right };
const EMPTY: Fields = { spot: 'shower', sizes: '', words: '', picks: '', chosen: {}, right: {} };
/** Stays while the app is open, so that a form closed by mistake is not lost. */
let kept = EMPTY;
const cap = (s: string) => s && s[0].toUpperCase() + s.slice(1), bare = (s: string) => s.split(/ \(|:/)[0];
const list = (all: string[]) => all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`;

type Laying = { since: number; first: Extract<Answer, { first: unknown }>['first'] | null; done: Extract<Answer, { done: unknown }> | null };
export function SessionForm({ units, name, onDone, onClose }: { units: Units; /** Names the job by its place. */ name: (title: string) => string; onDone: (job: Job) => void; onClose: () => void }) {
  const [f, setF] = useState(kept), [got, setGot] = useState<Understood | null>(null), [failed, setFailed] = useState(''), [laying, setLaying] = useState<Laying | null>(null), { catalog, problem } = useCatalog();
  const worker = useRef<Worker | null>(null), asked = useRef(0), box = useRef<HTMLDivElement>(null), done = useRef(onDone); done.current = onDone;
  const put = (patch: Partial<Fields>) => { setFailed(''); setF(kept = { ...f, ...patch }); }, spot = SPOTS[f.spot], places = Object.entries(SPOTS) as [Spot, typeof SPOTS[Spot]][];
  /** What was put right belongs to the place it was put right for. */
  const move = (to: Spot) => { if (to !== f.spot) { setGot(null); put({ spot: to, right: {} }); } };
  const brief = (): Brief => ({ spot: f.spot, sizes: f.sizes, words: f.words, picks: f.picks.split('\n').map(p => p.trim()).filter(Boolean), chosen: f.chosen, understood: f.right, name: name(spot.name), ...units === 'mm' ? { units } : {} });
  /** Asks the worker, and starts it with the catalog where there is none. */
  const send = async (lay: boolean) => {
    const n = ++asked.current, start = !worker.current, mine = start ? (await loadLibrary()).materials : []; if (n !== asked.current || !catalog) return;
    if (!worker.current) {
      const w = worker.current = new Worker(new URL('./SessionWorker.ts', import.meta.url), { type: 'module' });
      w.onmessage = ({ data: a }: MessageEvent<Answer>) => {
        if (a.n !== asked.current) return;
        if ('understood' in a) { setFailed(''); setGot(a.understood); } else if ('first' in a) setLaying(l => l && { ...l, first: a.first });
        else if ('done' in a) { if (a.unusedPicks.length || a.count < 6) setLaying(l => l && { ...l, done: a }); else finish(a.done); } else { setFailed(a.failed); setLaying(null); }
      };
      w.onerror = e => { setFailed(e.message || 'The designs could not be worked out.'); setLaying(null); };
      w.postMessage({ n, lay, brief: brief(), catalog, mine } satisfies Ask); return;
    }
    worker.current.postMessage({ n, lay, brief: brief() } satisfies Ask);
  };
  const finish = (job: Job) => { kept = EMPTY; done.current(job); };
  const stop = () => { worker.current?.terminate(); worker.current = null; asked.current++; };
  useEffect(() => stop, []);
  useEffect(() => { if (!catalog || laying) return; const t = setTimeout(() => void send(false), got ? 300 : 0); return () => clearTimeout(t); }, [catalog, f, !laying]);
  const lay = () => { setFailed(''); setLaying({ since: Date.now(), first: null, done: null }); box.current?.scrollTo(0, 0); void send(true); };
  const back = () => { if (laying) { stop(); setLaying(null); } else onClose(); };
  useEffect(() => { const key = (e: KeyboardEvent) => { if (e.key === 'Escape') back(); }; addEventListener('keydown', key); return () => removeEventListener('keydown', key); });
  useEffect(() => { box.current?.focus(); const was = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = was; }; }, []);
  const open = got?.picks.filter(p => p.state === 'open' && p.tiles.length).length ?? 0;
  return <div className="session" role="dialog" aria-modal="true" aria-label="Six designs for a customer" tabIndex={-1} ref={box}>
    <header><h1>{laying ? `Six designs for ${spot.the}` : 'Six designs for a customer'}</h1><button onClick={back}>{laying ? laying.done ? 'Back to the wish' : 'Stop' : 'Close'}</button></header>
    {laying ? <Progress laying={laying} early={!!spot.picture} onSee={() => finish(laying.done!.done)} />
      : <form onSubmit={e => { e.preventDefault(); if (catalog) lay(); }}>
        <div className="asks">
          <fieldset><legend>Where?</legend><div className="where">{places.filter(([, s]) => s.picture).map(([k, s]) => <label key={k}><input type="radio" name="where" checked={f.spot === k} onChange={() => move(k)} /><img src={s.picture} alt="" /><span>{s.name}</span></label>)}</div>
            <div className="others">{places.filter(([, s]) => !s.picture).map(([k, s]) => <label className="elsewhere" key={k}><input type="radio" name="where" checked={f.spot === k} onChange={() => move(k)} /><span>{s.name}</span></label>)}</div></fieldset>
          <label>How large?<input value={f.sizes} maxLength={1000} placeholder={spot.sizes} onChange={e => put({ sizes: e.target.value })} /></label>
            <label>What do they want, in their own words?<textarea rows={3} maxLength={4000} value={f.words} placeholder={spot.words} onChange={e => put({ words: e.target.value })} /></label>
            <label>Tile they picked<small>One on each line, as they remember it. None is just as well.</small><textarea rows={3} value={f.picks} placeholder="white star and cross" onChange={e => put({ picks: e.target.value })} /></label>
        </div>
        <section className="heard" aria-label="What was understood">
            {problem || failed ? <p className="problem" role="alert">{problem || failed}</p> : null}
            {!got ? !problem && <p role="status">Opening the makers’ catalogs</p> : <><SpaceNow got={got} spot={f.spot} right={f.right} onPut={patch => put({ right: { ...f.right, ...patch } })} onReset={() => put({ right: {} })} /><Heard got={got} spot={spot.the} sized={!!f.sizes.trim()} onPick={(said, key) => put({ chosen: { ...f.chosen, [said]: key } })} chosen={f.chosen} /></>}
            <div className="go"><button className="main" disabled={!catalog || !!problem}>Lay six designs</button>{open > 0 && <button type="button" className="bare" onClick={() => box.current?.querySelector('.could')?.parentElement?.scrollIntoView({ block: 'nearest' })}>{open === 1 ? 'One tile is open and will not be used. Choose it' : `${open} tiles are open and will not be used. Choose them`}</button>}</div></section>
      </form>}
  </div>;
}

function Heard({ got, spot, sized, chosen, onPick }: { got: Understood; spot: string; sized: boolean; chosen: Record<string, string>; onPick: (said: string, key: string) => void }) {
  const { read, heard, assumed, unused, ask, spoken, picks, clash } = got;
  return <div className="told-of" aria-live="polite">
    {picks.length > 0 && <><h2>Tile they picked</h2><ul>{picks.map(p => <li key={p.id} data-state={p.state}>
      <b>{p.state === 'sure' ? calledPick(p) : `“${p.said}”`}</b><span className="state">{p.state === 'sure' ? 'Found' : p.state === 'missing' ? 'Not in the catalogs' : p.tiles.length ? 'Which one is it?' : 'Kept as a wish'}</span>
      {p.state === 'sure' ? p.goes && <small>{p.goes}</small> : p.state === 'open' && p.tiles.length > 0 ? <div className="could">{p.tiles.map(t => <button type="button" key={tileKey(t)} onClick={() => onPick(p.said, tileKey(t))}>{t.name}</button>)}</div> : p.note && <small>{p.note}</small>}
      {chosen[p.said] && p.state === 'sure' && <button type="button" className="bare" onClick={() => onPick(p.said, '')}>Another one</button>}</li>)}</ul></>}
    {(read.length > 0 || heard) && <><h2>We heard</h2>{read.length > 0 && <p>{cap(read.join(' '))}</p>}{heard && <p>{heard}</p>}</>}
    <h2>{read.length ? 'We assume' : 'The usual size, until you say'}</h2><p className="ours">{cap(assumed.join('; '))}.</p>
    {(sized || read.length > 0) && ask.length > 0 && <p className="caution">Worth asking: {ask.join('; ')}.</p>}{unused.length > 0 && <p className="caution">Not used for the size: {unused.join('; ')}.</p>}
    {clash.length > 0 && <p className="caution">{clash.map(c => `${c.split(/(?<=\.) (?:Let each|Side by side)/)[0]}`).join(' ')} They will lead designs of their own.</p>}
    {spoken.length > 0 && <><h2>To add afterwards</h2><p>{cap(list(spoken.map(bare)))}.</p></>}
    {got.elsewhere && <p className="caution">They speak of the {got.elsewhere} too. These six are for {spot} alone; add the rest to the drawing afterwards.</p>}
  </div>;
}

/** The first design as soon as it is laid, and one true line on what is still being done. */
function Progress({ laying: { since, first, done }, early, onSee }: { laying: Laying; /** The first one comes before the others. */ early: boolean; onSee: () => void }) {
  const [picture, setPicture] = useState(''), [now, setNow] = useState(since), seconds = Math.round((now - since) / 1000);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { if (!first) return; let on = true; void import('../view/quick.ts').then(q => q.quickPicture(first.job)).then(url => { if (on) setPicture(url); }, () => {}); return () => { on = false; }; }, [first]);
  return <div className="laying"><figure>{picture ? <img src={picture} alt={first!.name} /> : <span>{first ? 'Making a picture of the first one' : 'Looking through the makers’ catalogs'}</span>}</figure>
    <div>{first && <><h2>{first.name}</h2><p>{first.why}</p></>}
      {done ? <div className="ready" role="status"><b>{done.count === 6 ? 'All six are ready.' : `${done.count} are ready. The catalogs have no more that differ enough.`}</b>{done.unusedPicks.length > 0 && <p>None of them uses {list(done.unusedPicks.map(p => `“${p}”`))}. No design here suits it.</p>}<button className="main" onClick={onSee}>See the designs</button></div>
        : <p className="line" role="status"><i />{first ? 'The first is ready. Laying the other five' : early ? 'Laying the first design' : 'Laying the designs'}<span aria-hidden="true">{seconds} s</span></p>}</div></div>;
}
