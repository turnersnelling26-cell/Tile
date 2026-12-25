// Whole designs to start from: the app lays four of them in this space, from real products, and shows them in 3D side by side.
import { useEffect, useMemo, useRef, useState } from 'react';
import { openName } from '../core/choices.ts';
import type { FieldLayer, Job } from '../core/job.ts';
import { LIKENESS } from '../core/looks.ts';
import { cutWords, FEELS, ideaLines, PLACES, placesOf, takeIdea, TONES, type Feel, type Idea, type Place, type Tone } from '../core/suggest.ts';
import { money, perWords } from '../core/words.ts';
import { useCatalog } from './catalog.ts';
import { Icon } from './icons.tsx';
import { LaidPicture } from './LaidPicture.tsx';
import { loadLibrary } from './libraryStore.ts';
import { useShots } from './shots.ts';
import type { Answer, Ask } from './suggestWorker.ts';

const COUNT = 4;
/** The ideas for a wish, one after the other as they are ready. They are worked out from the job as it was when the page was opened. */
function useIdeas(job: Job, wish: Ask['wish']): { ideas: Idea[]; busy: boolean; problem: string } {
  const { catalog, problem } = useCatalog(), worker = useRef<{ w: Worker; has: unknown } | null>(null), asked = useRef(0), [state, setState] = useState<{ ideas: Idea[]; busy: boolean; failed: string }>({ ideas: [], busy: true, failed: '' });
  useEffect(() => () => { worker.current?.w.terminate(); worker.current = null; }, []);
  useEffect(() => {
    if (!catalog) return;
    const n = ++asked.current; setState({ ideas: [], busy: true, failed: '' });
    void loadLibrary().then(({ materials: mine }) => {
      if (n !== asked.current) return;
      // A question that is no longer wanted is not waited for.
      worker.current?.w.terminate();
      const w = new Worker(new URL('./suggestWorker.ts', import.meta.url), { type: 'module' }); worker.current = { w, has: catalog };
      w.onmessage = (e: MessageEvent<Answer>) => { const a = e.data; if (a.n !== asked.current) return; setState(s => 'idea' in a ? { ...s, ideas: [...s.ideas, a.idea] } : 'failed' in a ? { ...s, busy: false, failed: a.failed } : { ...s, busy: false }); };
      w.onerror = e => { if (n === asked.current) setState(s => ({ ...s, busy: false, failed: e.message || 'The designs could not be worked out.' })); };
      w.postMessage({ catalog, mine, job, wish, n } satisfies Ask);
    }, e => setState({ ideas: [], busy: false, failed: (e as Error).message }));
  }, [catalog, job, JSON.stringify(wish)]);
  return { ideas: state.ideas, busy: state.busy && !problem, problem: problem || state.failed };
}

export function SuggestView({ job, onEdit, onWork, onCompare }: { job: Job; onEdit: (next: Job, words: string) => void; /** To the room, with the design that was taken. */ onWork: () => void; onCompare: () => void }) {
  const [base] = useState(job), { places, drawn } = useMemo(() => placesOf(base), [base]), there = Object.keys(PLACES).filter(p => places[p as Place]) as Place[];
  const [tone, setTone] = useState<Tone | undefined>(), [feel, setFeel] = useState<Feel | undefined>(), [keep, setKeep] = useState<Place[]>([]), [turn, setTurn] = useState(0), [added, setAdded] = useState<Record<string, string>>({});
  const { ideas, busy, problem } = useIdeas(base, { tone, feel, keep, turn }), shots = useShots(ideas), bare = !job.layers.length, open = openName(job);
  const ask = (how: () => void) => { how(); setTurn(0); setAdded({}); };
  const take = (idea: Idea, beside: boolean) => {
    const next = takeIdea(job, idea, beside);
    if (!beside) { onEdit(next, `${idea.name} is laid. Undo brings back what was there.`); onWork(); return; }
    const { letter } = openName(next)!; onEdit(next, `${idea.name} is design ${letter} now, beside what you had.`); setAdded(a => ({ ...a, [idea.id]: letter }));
  };
  return <div className="choices-page ideas">
    <div className="top"><h1>Suggested designs</h1><div className="actions">{Object.keys(added).length > 0 && <button className="main" onClick={onCompare}><Icon name="choices" />Compare the designs</button>}<button onClick={onCompare}>Back</button></div></div>
    <p>Real tile that goes together, laid and set out in your space. Every tile has its item number, and its maker or seller says it suits the place. What goes with what is our own judgment.</p>
    <div className="asking">
      <div role="group" aria-label="Color"><small>Color</small><div className="swatches">{(Object.keys(TONES) as Tone[]).map(t => <button key={t} aria-label={TONES[t][0]} title={TONES[t][0]} aria-pressed={tone === t} onClick={() => ask(() => setTone(tone === t ? undefined : t))}><i style={{ background: TONES[t][1] }} /></button>)}</div></div>
      <div role="group" aria-label="Feeling"><small>Feeling</small><div className="tabs">{(Object.keys(FEELS) as Feel[]).map(f => <button key={f} aria-pressed={feel === f} onClick={() => ask(() => setFeel(feel === f ? undefined : f))}>{FEELS[f]}</button>)}</div></div>
      {there.length > 1 && <div role="group" aria-label="What gets new tile"><small>New tile on</small><div className="ticks">{there.map(p => <label key={p} className="tick"><input type="checkbox" checked={!keep.includes(p)} disabled={!keep.includes(p) && keep.length === there.length - 1} onChange={e => ask(() => setKeep(e.target.checked ? keep.filter(k => k !== p) : [...keep, p]))} /> {PLACES[p]}</label>)}</div></div>}
      <button className="more" disabled={busy || !ideas.length} onClick={() => { setTurn(turn + 1); setAdded({}); }}><Icon name="redo" />Show others</button>
    </div>
    {drawn.length > 0 && <p className="hint">{drawn.slice(0, 3).join(', ')}{drawn.length > 3 ? ` and ${drawn.length - 3} more` : ''}: {drawn.length === 1 ? 'has' : 'have'} a border, inlay or mosaic of {drawn.length === 1 ? 'its' : 'their'} own and stay{drawn.length === 1 ? 's' : ''} as laid.</p>}
    {problem && <p className="problem" role="alert">{problem}</p>}{shots.failed && <p className="caution">No pictures from the 3D view: {shots.failed}</p>}
    {!busy && !ideas.length && !problem && <p className="empty">{!there.length ? 'There is nothing here to lay tile on yet. Add a shower or another space first.' : 'The catalog has no tile near that color for these places. Try another color, or let fewer places change.'}</p>}
    <div className="ideas-list" aria-busy={busy}>
      {ideas.map(idea => <Card key={`${turn}/${idea.id}`} idea={idea} picture={shots.of[idea.id]} added={added[idea.id]} currency={job.currency}>
        {added[idea.id] ? <button disabled><Icon name="good" />Design {added[idea.id]}</button> : <button className="main" onClick={() => take(idea, !bare)}>{bare ? 'Use this design' : 'Add as a design'}</button>}
        {!bare && !added[idea.id] && <button title="Lays it in the place of what is there now. Undo brings that back" onClick={() => take(idea, false)}>Replace {open ? `design ${open.letter}` : 'what is laid'}</button>}{bare && <button onClick={() => take(idea, true)}>Keep to compare</button>}
      </Card>)}
      {busy && Array.from({ length: Math.max(0, COUNT - ideas.length) }, (_, i) => <article key={`wait ${i}`} className="waiting"><div className="scene"><span>{i ? '' : 'Laying tile'}</span></div></article>)}
    </div>
    {ideas.length > 0 && <p className="hint">{LIKENESS} After you choose, the system behind the tile, trim and fixtures are up to you.</p>}
  </div>;
}

function Card({ idea, picture, added, currency, children }: { idea: Idea; picture?: string; added?: string; currency: string; children: React.ReactNode }) {
  const lines = useMemo(() => ideaLines(idea), [idea]);
  return <article aria-label={idea.name} className={added ? 'open' : ''}>
    <div className="scene">{picture ? <img src={picture} alt={`${idea.name}, in 3D`} /> : <span>Making a picture</span>}</div>
    <h2>{idea.name}</h2><p>{idea.why}</p>
    <ul>{idea.chosen.map((x, i) => <li key={x.layer}><LaidPicture job={idea.job} layer={idea.job.layers.find(l => l.id === x.layer) as FieldLayer} />
      <span><small>{lines[i].place}</small><b>{lines[i].tile}</b><small>{lines[i].how}; grout {lines[i].grout}{x.tile.price ? `; ${money(x.tile.price.amount, currency)} per ${perWords(x.tile)}` : ''}</small></span></li>)}</ul>
    {idea.notes.map(n => <p key={n} className="caution">{n}</p>)}
    <p className="hint">{cutWords(idea)}</p>
    <div className="actions">{children}</div>
  </article>;
}
