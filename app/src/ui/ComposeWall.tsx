// One picture over whole walls, made by hand: tones of the laid tile and a ready composition, both chosen by picture, with a few sliders. It writes the same recipe as an AI does through MCP (core/readyCompositions.ts), and
// opens one that an AI wrote. Until Keep everything is only tried on.
import { useEffect, useMemo, useRef, useState } from 'react';
import { covers, WAYS } from '../core/compose.ts';
import type { FieldLayer, Job, Material } from '../core/job.ts';
import { sameFace } from '../core/mix.ts';
import { asMaterial, materialType, tileSeries, useProduct, type Catalog } from '../core/products.ts';
import type { Item as Sold, Product } from '../core/catalog.ts';
import { byLight, firstTones, laidOf, READY, retoned, sizeOf, startValues, UNIT, tonesOf, wallsToCompose, whichReady, type Laid, type Ready, type Values } from '../core/readyCompositions.ts';
import { colorGap, lab } from '../core/wear.ts';
import { svgUrl } from '../core/prints.ts';
import { useCatalog } from './catalog.ts';
import { Icon } from './icons.tsx';
import { Look } from './LookPick.tsx';
import type { Answer, Ask, Item } from './ComposeWallWorker.ts';
import './ComposeWall.css';

/** A color that is in the job, or one of the catalog that is taken into it when it is used. */
type Tone = { key: string; m: Material; from: { p: Product; i: Sold } | null };
const MOST = 6, LEAST = 3, /** ms a slider rests before the wall follows. */ REST = 90, OWN = 'own';
const keyOf = (m: Material) => m.product ? `${m.product}/${m.sku ?? ''}/${m.name}` : m.id, /** The color alone; what all of them are, such as matte, is left out. */ short = (m: Material) => m.product ? (m.name.split(', ').at(-2) ?? m.name).replace(new RegExp(`^${m.finish}\\s+(?=\\S)`, 'i'), '') : m.name;
/** Every other color of the laid tile: same series, face and finish. Tile with a pattern on it is no tone. */
function colorsOf(catalog: Catalog, job: Job, own: Material): Tone[] {
  const p0 = catalog.products.find(p => p.id === own.product), series = p0 && tileSeries(p0), fits = (m: Material) => sameFace(m, own) && !m.motif;
  const mine = job.materials.filter(m => m === own ? fits(m) : fits(m) && m.finish === own.finish && m.veins.amount > 0 === own.veins.amount > 0 && (m.product ? !p0 || catalog.products.some(p => p.id === m.product && tileSeries(p) === series) : !p0)).map((m): Tone => ({ key: keyOf(m), m, from: null })), had = new Set(mine.map(t => t.key));
  const shelf = !p0 ? [] : catalog.products.filter(p => p.maker === p0.maker && p.kind !== 'tile-trim' && tileSeries(p) === series).flatMap(p => p.items.flatMap((i): Tone[] => { if (!i.color || !materialType(p, i)) return []; const m = asMaterial(catalog, p, i, `tone-${p.id}-${i.sku ?? i.name}`), key = keyOf(m); if (!fits(m) || m.finish !== own.finish || had.has(key)) return []; had.add(key); return [{ key, m, from: { p, i } }]; }));
  return byLight([...mine, ...shelf].map(t => ({ ...t, color: t.m.color }))).map(({ color: _, ...t }) => t);
}

/** One of the small pictures. A choice among figures has a picture for each, because a word does not show them. */
type Card = { key: string; r: Ready; name: string; says: string; fixed: Values };
const cardsOf = (r: Ready, l: Laid): Card[] => { const s = r.sliders(l).find(s => s.steps); return s ? s.steps!.map((w, i) => ({ key: `${r.id}/${i}`, r, name: w[0].toUpperCase() + w.slice(1).replace('-', ' '), says: WAYS[w]?.says ?? '', fixed: { [s.id]: i } })) : [{ key: r.id, r, name: r.name, says: r.says, fixed: {} }]; };
/** Without the word they all begin with, such as Shower. */
const shortNames = (names: string[]) => { const [first] = names[0].split(' '); return names.length > 1 && names.every(n => n.startsWith(`${first} `)) ? names.map(n => n.slice(first.length + 1).replace(/^./, c => c.toUpperCase())) : names; };

type Props = { job: Job; layer: FieldLayer; /** The job with what is tried on, or null for the job as it is. */ onTry: (job: Job | null) => void; onKeep: (job: Job, words: string) => void; onClose: () => void; /** Opens the pictures of tile, for one that comes in more colors. */ onTile: () => void };
export function ComposeWall(props: Props) {
  const { catalog, problem } = useCatalog();
  return catalog ? <Composer {...props} catalog={catalog} /> : <section className="picks compose-wall" aria-label="Compose"><p className="empty">{problem ? `The catalog could not be read. ${problem}` : 'Loading the catalog'}</p></section>;
}

function Composer({ job: start, layer, catalog, onTry, onKeep, onClose, onTile }: Props & { catalog: Catalog }) {
  const { job, row, fresh, on } = useMemo(() => wallsToCompose(start, layer), [start, layer]);
  const own = job.materials.find(m => m.id === layer.material)!, laid = useMemo(() => laidOf(job, layer), [job, layer]), name = (id: string) => job.surfaces.find(s => s.id === id)?.name ?? id;
  const pool = useMemo(() => colorsOf(catalog, job, own), [catalog, job.materials, own]), list = useMemo(() => READY.filter(r => r.suits(laid)).sort((a, b) => b.suits(laid) - a.suits(laid)).flatMap(r => cardsOf(r, laid)), [laid]);
  // What lies here now: a composition with sliders is taken up where it was left; any other is somebody's own picture.
  const [began] = useState(() => {
    const kept = job.composed?.findLast(r => covers(r).includes(layer.surface)) ?? null, was = kept && whichReady(job, layer, kept), ids = kept ? tonesOf(kept) : [], known = ids.map(id => { const m = job.materials.find(m => m.id === id); return m && { key: keyOf(m), m, from: null }; }).filter(t => !!t) as Tone[];
    const starting = pool.find(t => t.m === own), first = () => starting ? firstTones({ ...starting, color: own.color }, pool.filter(t => t !== starting).map(t => ({ ...t, color: t.m.color }))).map(({ color: _, ...t }): Tone => t) : pool.slice(0, 4);
    /** What tile with a pattern can thin out into: the plain one nearest to a color of its pattern, a light one rather than a dark one. */
    const plainFor = (had: Tone[]) => had.length ? had : pool.toSorted((a, b) => ground(a) - ground(b)).slice(0, 1), ground = (t: Tone) => Math.min(...(own.motif?.colors ?? [own.color]).map(c => colorGap(c, t.m.color))) - lab(t.m.color)[0] / 10;
    return { kept, own: kept && !was ? kept : null, ownTones: known, was, tones: was && known.length && !laid.faced ? known : laid.faced ? plainFor(known.slice(1)) : first(), walls: was ? kept!.surfaces : on };
  });
  const [tones, setTones] = useState(began.tones), [ownTones, setOwnTones] = useState(began.ownTones), [walls, setWalls] = useState(began.walls), [chosen, setChosen] = useState<string>(began.own ? OWN : (list.find(c => c.r.id === began.was?.ready && Object.entries(c.fixed).every(([k, v]) => began.was!.values[k] === v)) ?? list.find(c => c.r.id === 'figures' || began.tones.length > 1))?.key ?? '');
  const [values, setValues] = useState<Record<string, Values>>(() => Object.fromEntries(READY.map(r => [r.id, r.id === began.was?.ready ? began.was.values : startValues(r, laid)]))), [open, setOpen] = useState<number | 'add' | null>(null), [touched, setTouched] = useState(!began.kept);
  const mine = chosen === OWN, shown = mine ? ownTones : tones, painted = mine ? ownTones.length > 0 : !laid.faced || tones.length > 0, some = !mine && !laid.faced, usable = list.filter(c => c.r.id === 'figures' || tones.length > 1);
  const act = <T,>(f: (v: T) => void) => (v: T) => { setTouched(true); f(v); };

  // The job with all tones in it. Those of the catalog get their place among its materials here, so what is tried on is what is kept.
  const ready = useMemo(() => { let next = job; const id = (t: Tone) => { if (!t.from) return t.m.id; const made = useProduct(next, catalog, t.from.p, t.from.i); next = made.job; return made.id; }, all = tones.map(id), ids = !laid.faced ? all : all.length ? [own.id, ...all] : [], swapped = ownTones.map(id); return { job: next, ids, own: swapped }; }, [job, catalog, tones, ownTones]);
  const worker = useRef<Worker | null>(null), sent = useRef<Job | null>(null), n = useRef(0), want = useRef(new Map<string, number>()), latest = useRef({ chosen, ready }); latest.current = { chosen, ready };
  const [made, setMade] = useState<Record<string, { url?: string; answer: Answer; of: Job }>>({});
  useEffect(() => {
    const w = new Worker(new URL('./ComposeWallWorker.ts', import.meta.url), { type: 'module' }); worker.current = w; sent.current = null;
    w.onmessage = (e: MessageEvent<Answer>) => { const a = e.data, of = sent.current!; if (want.current.get(a.key) === a.n) setMade(m => ({ ...m, [a.key]: { url: 'svg' in a ? svgUrl(a.svg) : undefined, answer: a, of } })); };
    return () => w.terminate();
  }, []);
  const itemFor = (key: string): Item => key === OWN ? { key, recipe: retoned(began.own!, id => { const i = began.ownTones.findIndex(t => t.m.id === id); return i < 0 ? id : ready.own[i]; }) } : (({ r, fixed }) => ({ key, ready: r.id, values: { ...values[r.id], ...fixed } }))(list.find(c => c.key === key)!);
  const ask = (keys: string[]) => { const m: Ask = { n: ++n.current, ...sent.current === ready.job ? {} : { job: { ...ready.job, history: [] } }, layer: layer.id, walls, tones: ready.ids, items: keys.map(itemFor) }; sent.current = ready.job; for (const k of keys) want.current.set(k, m.n); worker.current!.postMessage(m); };
  // New tones or walls change every picture, the chosen one first.
  useEffect(() => { ask([...new Set([chosen, ...began.own ? [OWN] : [], ...usable.map(c => c.key)])].filter(k => k === OWN || usable.some(c => c.key === k))); }, [ready, walls]);
  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } if (chosen === OWN) return; const t = setTimeout(() => ask([chosen]), REST); return () => clearTimeout(t); }, [values]);
  const now = made[chosen], fits = now && now.of === ready.job && !('failed' in now.answer) ? now.answer : null;
  const result = useMemo((): Job | null => { if (!fits) return null; const by = new Map(fits.layers.map(l => [l.id, l])), told = JSON.stringify([fits.layers, fits.composed]);
    // A tone that was only looked at does not stay in the job.
    return { ...ready.job, materials: ready.job.materials.filter(m => job.materials.includes(m) || told.includes(JSON.stringify(m.id)) || m.type !== own.type), layers: ready.job.layers.map(l => by.get(l.id) ?? l).filter(l => !fresh.includes(l.surface) || walls.includes(l.surface)), composed: fits.composed };
  }, [fits]);
  useEffect(() => { if (result && touched) onTry(result); }, [result, touched]);
  useEffect(() => { const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) { e.stopPropagation(); if (open !== null) setOpen(null); else onClose(); } }; addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true); });

  // Tones.
  const light = (t: Tone) => lab(t.m.color)[0], up = shown.length < 2 || light(shown[0]) <= light(shown.at(-1)!);
  const inOrder = (l: Tone[]) => { const s = l.toSorted((a, b) => light(a) - light(b)); return up ? s : s.reverse(); };
  const put = act((t: Tone) => { if (mine) setOwnTones(l => l.map((x, i) => i === open ? t : x)); else setTones(l => inOrder(open === 'add' ? [...l, t] : l.map((x, i) => i === open ? t : x))); setOpen(null); });
  const drop = act((i: number) => { setTones(l => l.filter((_, k) => k !== i)); setOpen(null); }), turnRound = () => { setTouched(true);  (mine ? setOwnTones : setTones)(l => l.toReversed()); setOpen(null); };
  const least = Math.min(LEAST, pool.length), card = list.find(c => c.key === chosen), r = card?.r, set = act((v: Values) => setValues(all => ({ ...all, [r!.id]: { ...all[r!.id], ...v } })));
  const wall = act((id: string) => setWalls(w => { const next = row.filter(x => x === id ? !w.includes(x) : w.includes(x)); return next.length ? next : w; }));
  const what = job.surfaces.find(s => s.id === layer.surface)!.type === 'floor' ? 'floor' : 'wall', all = shown.filter((_, i) => i !== open).map(t => t.key), free = pool.filter(t => !all.includes(t.key));
  // Our own measure: a passage needs about 8 rows to be read as one (docs/DESIGNING.md).
  const size = sizeOf(job, walls, UNIT, layer), coarse = size.h / size.tile < 8;
  const label = (t: Tone, i: number) => `${short(t.m)}, tone ${i + 1} of ${shown.length}`;

  // What opened it may be hidden now (phone), so the keyboard goes on from here.
  const box = useRef<HTMLElement>(null); useEffect(() => { box.current?.focus({ preventScroll: true }); }, []);
  return <section ref={box} tabIndex={-1} className="picks compose-wall" aria-label={`Compose this ${what}`}>
    <div className="picks-bar">
      <h2>{mine ? 'Change the picture' : row.length > 1 ? 'One picture over' : `Compose this ${what}`}</h2>
      {row.length > 1 && !mine && <div className="compose-walls" role="group" aria-label="Walls in the picture">{row.map((id, i) => <button key={id} aria-pressed={walls.includes(id)} title={walls.includes(id) ? fresh.includes(id) ? 'Leave this wall bare' : 'Leave this wall as it is' : fresh.includes(id) ? 'Lay the tile on this wall too, and let the picture run on over it' : 'Let the picture run on over this wall'} onClick={() => wall(id)}>{walls.includes(id) && <Icon name="good" />}{shortNames(row.map(name))[i]}</button>)}</div>}
      <span className="gap" /><span className="compose-end"><button onClick={onClose}>Cancel</button><button className="main" disabled={!result || !touched} onClick={() => onKeep(result!, `${mine ? 'The picture' : card!.name} is laid over ${(mine ? began.own!.surfaces : walls).map(name).join(', ')}.`)}>Keep</button></span></div>
    {now && 'failed' in now.answer && <p className="problem" role="alert">{now.answer.failed}</p>}
    <div className="compose-body">
      {painted && <div className="compose-tones">
        <div role="group" aria-label={!some && !mine ? 'The plain tile it can thin out into' : up ? 'Tones, from dark to light' : 'Tones, from light to dark'}>{!some && !mine && <span className="hint">Can thin out into</span>}{shown.map((t, i) => <button key={t.key} className="tone" aria-expanded={open === i} aria-label={label(t, i)} title={`${short(t.m)}. Press to change it`} onClick={() => setOpen(open === i ? null : i)}><Look m={t.m} /><span>{short(t.m)}</span></button>)}
          {some && shown.length < MOST && free.length > 0 && <button className="tone add" aria-expanded={open === 'add'} onClick={() => setOpen(open === 'add' ? null : 'add')}><i><Icon name="plus" /></i><span>Add a tone</span></button>}
          {shown.length > 1 && <button className="tone add" title="Light and dark change places" onClick={turnRound}><i aria-hidden="true">⇄</i><span>Turn round</span></button>}</div>
        {open !== null && <div className="look-list"><h3>{open === 'add' ? 'Add a tone' : `In place of ${short(shown[open].m)}`}{typeof open === 'number' && some && <button disabled={shown.length <= least} title={shown.length <= least ? `A picture needs ${least} tones` : undefined} onClick={() => drop(open)}>Take it out</button>}</h3>
          <ul aria-label="Colors of this tile">{free.map(t => <li key={t.key}><button aria-pressed={typeof open === 'number' && shown[open].key === t.key} title={`${t.m.maker} ${t.m.name}`} onClick={() => put(t)}><Look m={t.m} /><span>{short(t.m)}</span></button></li>)}</ul></div>}
        {pool.length < 2 && some && <div className="compose-none"><p>{own.product ? 'The catalog has this tile in one color only' : 'This tile is not one of the catalog, and the job has it in one color only'}. A picture is made of several colors of one tile, so lay one that comes in more.</p><button className="main" onClick={onTile}>Choose tile</button></div>}</div>}
      <div className="compose-choice">
        <ul className="compose-pictures" aria-label="Compositions" data-tall={walls.length < 2 && what === 'floor' ? '' : undefined}>{[...began.own ? [{ key: OWN, name: 'Its own picture', says: 'As it was composed for this job.' }] : [], ...usable].map(x => <li key={x.key}><button aria-pressed={chosen === x.key} title={x.says} onClick={() => { if (x.key !== chosen) { setTouched(x.key !== OWN || ownTones !== began.ownTones); setOpen(null); setChosen(x.key); if (x.key === OWN && ownTones === began.ownTones) onTry(null); } }}>
          <span className="compose-face">{made[x.key]?.url && <img src={made[x.key].url} alt="" />}</span><b>{x.name}</b></button></li>)}</ul>
        {mine ? <div className="compose-sliders"><p>This picture was composed for this job with rules of its own, so it has no sliders. Its tiles can be changed above. Another composition takes its place.</p></div>
          : r && usable.includes(card!) && <div className="compose-sliders" key={r.id}><p>{r.says}{coarse && r.id !== 'figures' && ' This tile is large for a picture: smaller tile shows it better.'}</p>
            {r.sliders(laid).filter(s => s.id !== 'thin' || laid.faced && tones.length).map(s => s.dice ? <button key={s.id} onClick={() => set({ [s.id]: values[r.id][s.id] % s.max + 1 })}>{s.name}</button>
              : s.steps ? null
              : <label key={s.id}><span>{s.name}{s.ends && <small>{s.ends[0]} to {s.ends[1]}</small>}</span><input type="range" aria-label={s.name} min={s.min} max={s.max} step={s.step} value={values[r.id][s.id]} onChange={e => set({ [s.id]: Number(e.target.value) })} /></label>)}</div>}
      </div>
    </div>
  </section>;
}
