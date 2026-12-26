// Whole designs to start from: the app lays four of them in this space, from real products, and shows them in 3D side by side.
import { useEffect, useMemo, useRef, useState } from 'react';
import { openName } from '../core/choices.ts';
import type { FieldLayer, Job } from '../core/job.ts';
import { LIKENESS } from '../core/looks.ts';
import { cutWords, FEELS, fewWords, ideaLines, nearPicture, PLACES, placesOf, takeIdea, TONES, type Feel, type Idea, type Like, type Near, type Place, type Tone } from '../core/suggest.ts';
import { money, perWords } from '../core/words.ts';
import { shortName } from '../core/wear.ts';
import type { Role } from '../core/pictureColors.ts';
import { useCatalog } from './catalog.ts';
import { Icon } from './icons.tsx';
import { LaidPicture } from './LaidPicture.tsx';
import { loadLibrary } from './libraryStore.ts';
import { PictureLike, pictureOf } from './PictureLike.tsx';
import { useShots } from './shots.ts';
import type { Answer, Ask, Cost } from './suggestWorker.ts';
import './suggest.css';

const COUNT = 4;
type Wish = Extract<Ask, { wish: unknown }>['wish'];
/** A place of a design whose other tiles are shown. */
type Swap = { id: string; at: number; near: Near[] | null; /** Being laid. */ laying: string | null; cannot: string };
type State = { ideas: Idea[]; costs: Record<string, Cost>; busy: boolean; failed: string; swap: Swap | null };
const EMPTY: State = { ideas: [], costs: {}, busy: true, failed: '', swap: null };
/** The ideas for a wish, one after the other as they are ready. They are worked out from the job as it was when the page was opened. */
function useIdeas(job: Job, wish: Wish, /** Not yet: the colors are still being read. */ hold = false) {
  const { catalog, problem } = useCatalog(), worker = useRef<Worker | null>(null), asked = useRef(0), [state, setState] = useState<State>(EMPTY);
  useEffect(() => () => { worker.current?.terminate(); worker.current = null; }, []);
  useEffect(() => {
    if (!catalog || hold) return;
    const n = ++asked.current; setState(EMPTY);
    void loadLibrary().then(({ materials: mine }) => {
      if (n !== asked.current) return;
      // A question that is no longer wanted is not waited for.
      worker.current?.terminate();
      const w = new Worker(new URL('./suggestWorker.ts', import.meta.url), { type: 'module' }); worker.current = w;
      w.onmessage = (e: MessageEvent<Answer>) => { const a = e.data; if (a.n !== asked.current) return; setState((s): State => {
        if ('idea' in a) return { ...s, ideas: [...s.ideas, a.idea], costs: { ...s.costs, [a.idea.id]: a.cost } };
        if ('laid' in a) return { ...s, ideas: s.ideas.map(i => i.id === a.laid.id ? a.laid : i), costs: { ...s.costs, [a.laid.id]: a.cost }, swap: s.swap?.id === a.laid.id ? { ...s.swap, laying: null, cannot: '' } : s.swap };
        if ('near' in a) return s.swap?.id === a.id && s.swap.at === a.at && !s.swap.near ? { ...s, swap: { ...s.swap, near: a.near } } : s;
        if ('cannot' in a) return s.swap?.id === a.id ? { ...s, swap: { ...s.swap, laying: null, near: s.swap.near ?? [], cannot: a.cannot } } : s;
        return 'failed' in a ? { ...s, busy: false, failed: a.failed } : { ...s, busy: false };
      }); };
      w.onerror = e => { if (n === asked.current) setState(s => ({ ...s, busy: false, failed: e.message || 'The designs could not be worked out.' })); };
      w.postMessage({ catalog, mine, job, wish, n } satisfies Ask);
    }, e => setState({ ...EMPTY, busy: false, failed: (e as Error).message }));
  }, [catalog, job, JSON.stringify(wish), hold]);
  const send = (a: Ask) => worker.current?.postMessage(a), n = () => asked.current;
  return { ...state, busy: state.busy && !problem, problem: problem || state.failed,
    /** Opens the tiles that could stand in this place, or closes them. */
    open: (idea: Idea, at: number) => { if (state.swap?.id === idea.id && state.swap.at === at) { setState(s => ({ ...s, swap: null })); return; } setState(s => ({ ...s, swap: { id: idea.id, at, near: null, laying: null, cannot: '' } })); send({ n: n(), near: { job, idea, at } }); },
    lay: (idea: Idea, at: number, pick: string) => { setState(s => s.swap ? { ...s, swap: { ...s.swap, laying: pick, cannot: '' } } : s); send({ n: n(), lay: { job, idea, at, pick } }); } };
}

export function SuggestView({ job, onEdit, onWork, onCompare }: { job: Job; onEdit: (next: Job, words: string) => void; /** To the room, with the design that was taken. */ onWork: () => void; onCompare: () => void }) {
  const [base] = useState(job), { places, drawn, setting } = useMemo(() => placesOf(base), [base]), there = Object.keys(PLACES).filter(p => places[p as Place]) as Place[];
  const [tone, setTone] = useState<Tone | undefined>(), [picture, setPicture] = useState<{ n: number; is: Awaited<ReturnType<typeof pictureOf>> } | null>(null), [like, setLike] = useState<Like | undefined>(), [unread, setUnread] = useState(''), [dropping, setDropping] = useState(false), chooser = useRef<HTMLInputElement>(null), [feel, setFeel] = useState<Feel | undefined>(), [keep, setKeep] = useState<Place[]>([]), [turn, setTurn] = useState(0), [added, setAdded] = useState<Record<string, string>>({});
  const { ideas, costs, busy, problem, swap, open: openSwap, lay } = useIdeas(base, { tone, like, feel, keep, turn }, !!picture && !like), unpriced = ideas.length > 0 && ideas.every(i => costs[i.id]?.amount === null), shots = useShots(ideas), bare = !job.layers.length, open = openName(job);
  const ask = (how: () => void) => { how(); setTurn(0); setAdded({}); };
  // A picture is chosen, dropped on the page, or pasted, as from a web page or a message of the client.
  const bring = async (file: File | null | undefined) => { if (!file) return; setUnread(''); try { const is = await pictureOf(file); setLike(undefined); setPicture(p => ({ n: (p?.n ?? 0) + 1, is })); ask(() => setTone(undefined)); } catch (e) { setUnread((e as Error).message); } };
  useEffect(() => { const paste = (e: ClipboardEvent) => { const f = [...e.clipboardData?.files ?? []].find(f => f.type.startsWith('image/')); if (f) { e.preventDefault(); void bring(f); } }; window.addEventListener('paste', paste); return () => window.removeEventListener('paste', paste); }, []);
  const roles = useMemo(() => { const named = (ps: Place[]) => ps.filter(p => there.includes(p) && !keep.includes(p)), upright = named(['wet', 'walls', 'riser', 'face']), down = named(['floor', 'tread', 'hearth']), word = (ps: Place[]) => ps.length > 1 || ps[0] === 'wet' || ps[0] === 'walls' ? 'Walls' : PLACES[ps[0]]; return [...upright.length ? [['wall', word(upright)]] : [], ...named(['pan']).length ? [['pan', PLACES.pan]] : [], ...down.length ? [['floor', down.includes('floor') ? 'Floor' : PLACES[down[0]]]] : []] as [Role, string][]; }, [there.join(), keep.join()]);
  const take = (idea: Idea, beside: boolean) => {
    const next = takeIdea(job, idea, beside);
    if (!beside) { onEdit(next, `${idea.name} is laid. Undo brings back what was there.`); onWork(); return; }
    const { letter } = openName(next)!; onEdit(next, `${idea.name} is design ${letter} now, beside what you had.`); setAdded(a => ({ ...a, [idea.id]: letter }));
  };
  return <div className={dropping ? 'choices-page ideas dropping' : 'choices-page ideas'} onDragOver={e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDropping(true); } }} onDragLeave={e => { if (e.currentTarget === e.target) setDropping(false); }} onDrop={e => { e.preventDefault(); setDropping(false); void bring(e.dataTransfer.files[0]); }}>
    <input ref={chooser} type="file" accept="image/*" aria-label="Picture the client likes" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; void bring(f); }} />
    <div className="top"><h1>Suggested designs</h1><div className="actions">{Object.keys(added).length > 0 && <button className="main" onClick={onCompare}><Icon name="choices" />Compare the designs</button>}<button onClick={onCompare}>Back</button></div></div>
    <p>Real tile that goes together, laid and set out in your space. Every tile has its item number, and its maker or seller says it suits the place. What goes with what is our own judgment.</p>
    <div className="asking">
      <div role="group" aria-label="Color"><small>Color</small><div className="swatches">{(Object.keys(TONES) as Tone[]).map(t => <button key={t} aria-label={TONES[t][0]} title={TONES[t][0]} aria-pressed={tone === t} onClick={() => ask(() => { setPicture(null); setLike(undefined); setTone(tone === t ? undefined : t); })}><i style={{ background: TONES[t][1] }} /></button>)}</div></div>
      <div role="group" aria-label="Picture"><small>A picture they like</small><button aria-pressed={!!picture} title="Choose it, drop it on this page, or paste it" onClick={() => chooser.current?.click()}><Icon name="client" />{picture ? 'Another picture' : 'Match a picture'}</button></div>
      <div role="group" aria-label="Feeling"><small>Feeling</small><div className="tabs">{(Object.keys(FEELS) as Feel[]).map(f => <button key={f} aria-pressed={feel === f} onClick={() => ask(() => setFeel(feel === f ? undefined : f))}>{FEELS[f]}</button>)}</div></div>
      {there.length > 1 && <div role="group" aria-label="What gets new tile"><small>New tile on</small><div className="ticks">{there.map(p => <label key={p} className="tick"><input type="checkbox" checked={!keep.includes(p)} disabled={!keep.includes(p) && keep.length === there.length - 1} onChange={e => ask(() => setKeep(e.target.checked ? keep.filter(k => k !== p) : [...keep, p]))} /> {PLACES[p]}</label>)}</div></div>}
      <button className="more" disabled={busy || !ideas.length} onClick={() => { setTurn(turn + 1); setAdded({}); }}><Icon name="redo" />Show others</button>
    </div>
    {unread && <p className="problem" role="alert">{unread}</p>}
    {picture && roles.length > 0 && <PictureLike key={picture.n} picture={picture.is} roles={roles} onLike={l => { setLike(l); setTurn(0); setAdded({}); }} onOther={() => chooser.current?.click()} onClose={() => ask(() => { setPicture(null); setLike(undefined); })} />}
    {drawn.length > 0 && <p className="hint">{drawn.slice(0, 3).join(', ')}{drawn.length > 3 ? ` and ${drawn.length - 3} more` : ''}: {drawn.length === 1 ? 'has' : 'have'} a border, inlay or mosaic of {drawn.length === 1 ? 'its' : 'their'} own and stay{drawn.length === 1 ? 's' : ''} as laid.</p>}
    {problem && <p className="problem" role="alert">{problem}</p>}{shots.failed && <p className="caution">No pictures from the 3D view: {shots.failed}</p>}
    {!busy && !ideas.length && !problem && <p className="empty">{!there.length ? 'There is nothing here to lay tile on yet. Add a shower or another space first.' : 'The catalog has no tile near that color for these places. Try another color, or let fewer places change.'}</p>}
    <div className="ideas-list" aria-busy={busy}>
      {ideas.map(idea => <Card key={`${turn}/${idea.id}`} idea={idea} like={like} picture={shots.of[idea.id]} added={added[idea.id]} currency={job.currency} cost={unpriced ? null : costs[idea.id] ?? null} swap={swap?.id === idea.id ? swap : null} onOpen={added[idea.id] ? undefined : at => openSwap(idea, at)} onLay={(at, pick) => lay(idea, at, pick)}>
        {added[idea.id] ? <button disabled><Icon name="good" />Design {added[idea.id]}</button> : <button className="main" onClick={() => take(idea, !bare)}>{bare ? 'Use this design' : 'Add as a design'}</button>}
        {!bare && !added[idea.id] && <button title="Lays it in the place of what is there now. Undo brings that back" onClick={() => take(idea, false)}>Replace {open ? `design ${open.letter}` : 'what is laid'}</button>}{bare && <button onClick={() => take(idea, true)}>Keep to compare</button>}
      </Card>)}
      {busy && Array.from({ length: Math.max(0, COUNT - ideas.length) }, (_, i) => <article key={`wait ${i}`} className="waiting"><div className="scene"><span>{i ? '' : 'Laying tile'}</span></div></article>)}
    </div>
    {!busy && ideas.length > 0 && ideas.length < COUNT && <p className="few">{fewWords(setting, ideas.length)}</p>}
    {ideas.length > 0 && <p className="hint">{unpriced ? 'No price yet for any of this tile: type it in under Materials, or read in your price list, and each design shows what its tile costs. ' : ''}{LIKENESS} After you choose, the system behind the tile, trim and fixtures are up to you.</p>}
  </div>;
}

const costWords = ({ amount, without }: Cost, currency: string): React.ReactNode => amount === null ? 'No price yet for this tile' : <><b>{money(Math.round(amount * 100) / 100, currency)}</b> for the tile with waste{without.length ? `, without ${without.join(' and ')}: no price yet` : ''}</>;

function Card({ idea, like, picture, added, currency, cost, swap, onOpen, onLay, children }: { idea: Idea; like?: Like; picture?: string; added?: string; currency: string; /** Null when no design has a price. */ cost: Cost | null; swap: Swap | null; onOpen?: (at: number) => void; onLay: (at: number, pick: string) => void; children: React.ReactNode }) {
  // What was suggested stays there to go back to, and the last picture until the next one is made.
  const lines = useMemo(() => ideaLines(idea), [idea]), [first] = useState(idea.chosen), last = useRef(picture), shown = picture ?? last.current;
  useEffect(() => { if (picture) last.current = picture; }, [picture]);
  return <article aria-label={idea.name} className={added ? 'open' : ''}>
    <div className={swap?.laying || shown && !picture ? 'scene laying' : 'scene'}>{shown ? <img src={shown} alt={`${idea.name}, in 3D`} /> : <span>Making a picture</span>}</div>
    <h2>{idea.name}</h2>{cost && <p className="tile-cost">{costWords(cost, currency)}</p>}<p>{idea.why}</p>
    <ul>{idea.chosen.map((x, i) => { const open = swap?.at === i, near = nearPicture(like, x, idea), layer = idea.job.layers.find(l => l.id === x.layer) as FieldLayer; return <li key={x.place} className={open ? 'swapping' : ''}><LaidPicture job={idea.job} layer={layer} />
      <span><small>{lines[i].place}</small><b>{lines[i].tile}</b><small>{lines[i].how}; grout {lines[i].grout}{x.tile.price ? `; ${money(x.tile.price.amount, currency)} per ${perWords(x.tile)}` : ''}</small>{near && <small className="like-line"><i style={{ background: near.color }} />{near.words}</small>}</span>
      {onOpen && <button className="other-tile" aria-expanded={open} aria-label={`Another tile: ${lines[i].place}`} onClick={() => onOpen(i)}>{open ? 'Close' : 'Change'}</button>}
      {open && <Others idea={idea} at={i} first={first[i]} layer={layer} swap={swap!} onLay={pick => onLay(i, pick)} />}</li>; })}</ul>
    {idea.notes.map(n => <p key={n} className="caution">{n}</p>)}
    <p className="hint">{cutWords(idea)}</p>
    <div className="actions">{children}</div>
  </article>;
}

/** Tiles that could stand in this place, each drawn in the pattern of the design. */
function Others({ idea, at, first, layer, swap, onLay }: { idea: Idea; at: number; first: Idea['chosen'][number]; layer: FieldLayer; swap: Swap; onLay: (pick: string) => void }) {
  const x = idea.chosen[at], looks = useMemo(() => { const near = swap.near?.filter(o => o.pick !== first.pick) ?? []; return !swap.near ? [] : [{ pick: first.pick, tile: first.tile, why: 'As suggested' }, ...x.pick === first.pick || near.some(o => o.pick === x.pick) ? [] : [{ pick: x.pick, tile: x.tile, why: 'Laid now' }], ...near].map(o => ({ ...o, job: { ...idea.job, materials: [...idea.job.materials.filter(m => m.id !== o.tile.id), o.tile] }, layer: { ...layer, id: o.pick, material: o.tile.id, mix: null, joint: o.tile.sheet?.joint ?? layer.joint } as FieldLayer })); }, [swap.near]); // drawn once, so the list stays still while one is laid
  return <div className="others" role="group" aria-label="Tile that could go here">
    {!swap.near && <p className="hint">Looking for tile that goes here</p>}
    {swap.near && !swap.near.length && !swap.cannot && <p className="hint">The catalog has no other tile near this one that suits the place.</p>}
    {looks.length > 1 && looks.map(o => <button key={o.pick} aria-pressed={o.pick === x.pick} disabled={swap.laying !== null} onClick={() => o.pick !== x.pick && onLay(o.pick)}><LaidPicture job={o.job} layer={o.layer} /><small>{swap.laying === o.pick ? 'Laying it' : o.why}</small><b>{o.tile.maker} {shortName(o.tile)}</b></button>)}
    {swap.cannot && <p className="problem" role="alert">{swap.cannot}</p>}
  </div>;
}
