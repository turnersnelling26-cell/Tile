// One picture over whole walls, made by hand: tones of the laid tile and a ready composition, both chosen by picture, with a few sliders. It writes the same recipe as an AI does through MCP (core/readyCompositions.ts), and
// opens one that an AI wrote. Until Keep everything is only tried on.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { covers, WAYS } from '../core/compose.ts';
import type { FieldLayer, Job, Material } from '../core/job.ts';
import { sameFace } from '../core/mix.ts';
import { asMaterial, materialType, tileSeries, useProduct, type Catalog } from '../core/products.ts';
import type { Item as Sold, Product } from '../core/catalog.ts';
import { byLight, cutsOf, firstTones, laidOf, layFamily, movedTo, READY, retoned, sizeOf, startValues, TILE_FAMILIES, UNIT, tonesOf, wallsToCompose, wallToStart, whichReady, type Cuts, type Family, type Laid, type Ready, type Values } from '../core/readyCompositions.ts';
import { formatCut } from '../core/units.ts';
import { colorGap, lab } from '../core/wear.ts';
import { svgUrl } from '../core/prints.ts';
import { useCatalog } from './catalog.ts';
import { Icon } from './icons.tsx';
import { Look } from './LookPick.tsx';
import type { Answer, Ask, Item } from './ComposeWallWorker.ts';
import { middleFor } from './ComposeByColor.ts';
import { NO_SEARCH, TileByColor, type Search } from './ComposeColor.tsx';
import { SecondTile, type SecondSet } from './ComposeSecond.tsx';
import './ComposeWall.css';

/** A color that is in the job, or one of the catalog that is taken into it when it is used. */
type Tone = { key: string; m: Material; from: { p: Product; i: Sold } | null };
const MOST = 6, LEAST = 3, /** ms a slider rests before the wall follows. */ REST = 90, OWN = 'own';
const keyOf = (m: Material) => m.product ? `${m.product}/${m.sku ?? ''}/${m.name}` : m.id, /** The color alone; what all of them are, such as matte, is left out. */ short = (m: Material) => m.product ? (m.name.split(', ').at(-2) ?? m.name).replace(new RegExp(`^${m.finish}\\s+(?=\\S)`, 'i'), '') : m.name;
/** Every other color of the laid tile: same series, face and finish. Tile with a pattern on it is no tone. */
function colorsOf(catalog: Catalog, job: Job, own: Material): Tone[] {
  const p0 = catalog.products.find(p => p.id === own.product), series = p0 && tileSeries(p0), fits = (m: Material) => sameFace(m, own) && !m.motif;
  const mine = job.materials.filter(m => m === own ? fits(m) : fits(m) && m.finish === own.finish && m.veins.amount > 0 === own.veins.amount > 0 && (m.product ? !p0 || catalog.products.some(p => p.id === m.product && tileSeries(p) === series) : !p0)).map((m): Tone => ({ key: keyOf(m), m, from: null })), had = new Set(mine.map(t => t.key));
  /** One color stands once, though the series may have it in two reliefs: that of the laid tile. */ const words = new Set(mine.map(t => short(t.m)));
  const shelf = !p0 ? [] : catalog.products.filter(p => p.maker === p0.maker && p.kind !== 'tile-trim' && tileSeries(p) === series).sort((a, b) => Number(b === p0) - Number(a === p0)).flatMap(p => p.items.flatMap((i): Tone[] => { if (!i.color || !materialType(p, i)) return []; const m = asMaterial(catalog, p, i, `tone-${p.id}-${i.sku ?? i.name}`), key = keyOf(m); if (!fits(m) || m.finish !== own.finish || had.has(key) || p !== p0 && words.has(short(m))) return []; had.add(key); words.add(short(m)); return [{ key, m, from: { p, i } }]; }));
  return byLight([...mine, ...shelf].map(t => ({ ...t, color: t.m.color }))).map(({ color: _, ...t }) => t);
}

/** One of the small pictures. A choice among figures has a picture for each, because a word does not show them. */
type Card = { key: string; r: Ready; name: string; says: string; fixed: Values };
const cardsOf = (r: Ready, l: Laid): Card[] => { const s = r.sliders(l).find(s => s.steps); return s ? s.steps!.map((w, i) => ({ key: `${r.id}/${i}`, r, name: w[0].toUpperCase() + w.slice(1).replace('-', ' '), says: WAYS[w]?.says ?? '', fixed: { [s.id]: i } })) : [{ key: r.id, r, name: r.name, says: r.says, fixed: {} }]; };
/** Without the word they all begin with, such as Shower. */
const shortNames = (names: string[]) => { const [first] = names[0].split(' '); return names.length > 1 && names.every(n => n.startsWith(`${first} `)) ? names.map(n => n.slice(first.length + 1).replace(/^./, c => c.toUpperCase())) : names; };

/** Its tones side by side, as they stand in the box. */
const Strip = ({ f }: { f: Family }) => <i className="family-strip" data-figure={f.ready === 'figures' ? '' : undefined} aria-hidden="true">{f.tones.map(([, c]) => <i key={c} style={{ background: c }} />)}</i>;
/** In place of the name of a ready color: begin with a color of one's own. */ const BY_COLOR = 'by-color';
/** Where nothing is tiled yet: one press on a color lays it on the walls and opens it composed. */
export function FirstWalls({ job, looked, onPick }: { job: Job; /** The surface that is open. */ looked: string | null; onPick: (wall: string, family: string) => void }) {
  const wall = wallToStart(job, looked); if (!wall) return null;
  return <section className="first-walls" aria-label="Compose the walls"><header><h2>Compose the walls</h2><p>Real tile in several tones. Press a color to see it in the room.</p></header>
    <ul>{TILE_FAMILIES.map(f => <li key={f.id}><button aria-label={`${f.name}, ${f.tile}`} onClick={() => onPick(wall, f.id)}><Strip f={f} /><b>{f.name}</b><small>{f.tile.replace(/^\w+ /, '')}</small></button></li>)}
      <li><button aria-label="By color, find tile by its color" onClick={() => onPick(wall, BY_COLOR)}><i className="family-strip any-strip" aria-hidden="true" /><b>By color</b><small>Pick any color, see the tile</small></button></li></ul></section>;
}

/** Every tile that lies on a wall now, dark to light, so that a picture made of several is not shown as one color. */
function colorsNow(job: Job, wall: string): string[] {
  const on = job.layers.filter((l): l is FieldLayer => l.type === 'field' && l.surface === wall && !l.region), kept = job.composed?.findLast(r => covers(r).includes(wall)), ids = new Set(kept ? tonesOf(kept) : []);
  if (!ids.size) for (const l of on) { ids.add(l.material); for (const s of l.swaps) ids.add(s.material); }
  return [...new Set(byLight(job.materials.filter(m => ids.has(m.id))).map(m => m.color))];
}

/** A picture that is kept already or was chosen by hand stays, with its sliders, when another tile is tried. */
type Carry = { card: Card | null; /** Something was changed by hand, so going back to the tile that is there does not undo it. */ hand: boolean; values: Record<string, Values> | null; walls: string[] | null; part: Part };
type Part = 'tile' | 'picture' | 'adjust' | 'walls';
const PARTS: [Part, string][] = [['tile', 'Tile'], ['picture', 'Picture'], ['adjust', 'Adjust'], ['walls', 'Walls']];
type Props = { job: Job; /** The tile that is there; null on a wall that is bare. */ layer: FieldLayer | null; wall: string; /** The tile to begin with, in place of what is there: the name of a ready color, or BY_COLOR. */ family: string | null; /** The job with what is tried on, or null for the job as it is. */ onTry: (job: Job | null) => void; onKeep: (job: Job, words: string) => void; onClose: () => void; /** Opens the pictures of tile, for one that comes in more colors. */ onTile: () => void };
export function ComposeWall(props: Props) {
  const { catalog, problem } = useCatalog(), { job, layer, wall } = props, [family, setFamily] = useState<Family | null>(props.family === BY_COLOR ? null : TILE_FAMILIES.find(f => f.id === props.family) ?? (layer ? null : TILE_FAMILIES[0])), carry = useRef<Carry>({ card: null, hand: false, values: null, walls: null, part: 'picture' });
  // Tile found by its color stays among the ready ones while others are tried.
  const [finding, setFinding] = useState(props.family === BY_COLOR), search = useRef<Search>(NO_SEARCH), [found, setFound] = useState<Family | null>(null), wet = !!job.surfaces.find(s => s.id === wall)?.wet, find = (f: Family) => { const c = carry.current; if (!c.card) c.values = { ...c.values, fade: { ...c.values?.fade, middle: middleFor(f) } }; setFound(f); setFamily(f); };
  const begun = useMemo(() => { const f = family; if (!f) return layer && { job, layer, tones: null, ready: null }; if (!catalog) return null; try { return { ...layFamily(job, catalog, f, wall), ready: f.ready }; } catch (e) { return (e as Error).message; } }, [job, layer, wall, family, !!catalog]);
  const color = catalog && finding && <TileByColor catalog={catalog} wet={wet} search={search} chosen={family} onPick={find} onDone={begun && typeof begun !== 'string' ? () => setFinding(false) : null} />;
  if (color && (!begun || typeof begun === 'string')) return <Bare onClose={props.onClose} problem={typeof begun === 'string' ? begun : null}>{color}</Bare>;
  if (!catalog || !begun || typeof begun === 'string') return <section className="picks compose-wall" aria-label="Compose"><p className="empty">{typeof begun === 'string' ? begun : problem ? `The catalog could not be read. ${problem}` : 'Loading the catalog'}</p></section>;
  return <Composer key={family?.id ?? ''} {...props} {...begun} was={job} family={family} found={found} catalog={catalog} carry={carry.current} onFamily={setFamily} finding={color || null} onFinding={setFinding} />;
}
/** The tray while there is no tile yet: only the colors. */
function Bare({ problem, onClose, children }: { problem: string | null; onClose: () => void; children: ReactNode }) {
  useEffect(() => { const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) { e.stopPropagation(); onClose(); } }; addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true); });
  return <section className="picks compose-wall" aria-label="Compose"><div className="picks-bar"><h2>Tile by color</h2><span className="gap" /><span className="compose-end"><button onClick={onClose}>Cancel</button></span></div>{problem && <p className="problem" role="alert">{problem}</p>}{children}</section>;
}

function Composer({ was: before, job: start, layer, tones: given, ready: begin, family, found, catalog, carry, finding, onFinding, onFamily, onTry, onKeep, onClose, onTile }: Omit<Props, 'layer' | 'family'> & { /** The tile that is tried on in place of what lies there. */ family: Family | null; /** The one that was found by its color. */ found: Family | null; /** The colors, while tile is looked for by them: they take the place of all below the bar. */ finding: ReactNode; onFinding: (on: boolean) => void; /** The job as it was before any of this. */ was: Job; layer: FieldLayer; /** Ids of the tones of the family. */ tones: string[] | null; /** The composition it is opened with. */ ready: string | null; catalog: Catalog; carry: Carry; onFamily: (f: Family | null) => void }) {
  const { job: laidOut, row, on } = useMemo(() => wallsToCompose(start, layer), [start, layer]);
  // Tile that is new here starts where it leaves the largest cuts. Tile that was there stays put until it is asked to move.
  const [to, setTo] = useState<Cuts['to']>(() => family ? cutsOf(laidOut, on)?.to ?? {} : {}), job = useMemo(() => movedTo(laidOut, to), [laidOut, to]);
  const own = job.materials.find(m => m.id === layer.material)!, laid = useMemo(() => laidOf(laidOut, layer), [laidOut, layer]), name = (id: string) => job.surfaces.find(s => s.id === id)?.name ?? id;
  const pool = useMemo(() => colorsOf(catalog, job, own), [catalog, job.materials, own]), list = useMemo(() => READY.filter(r => r.suits(laid)).sort((a, b) => b.suits(laid) - a.suits(laid)).flatMap(r => cardsOf(r, laid)), [laid]);
  // What lies here now: a composition with sliders is taken up where it was left; any other is somebody's own picture.
  const [began] = useState(() => {
    const kept = job.composed?.findLast(r => covers(r).includes(layer.surface)) ?? null, was = kept && whichReady(job, layer, kept), ids = kept ? tonesOf(kept) : [], known = ids.map(id => { const m = job.materials.find(m => m.id === id); return m && { key: keyOf(m), m, from: null }; }).filter(t => !!t) as Tone[];
    const starting = pool.find(t => t.m === own), first = () => starting ? firstTones({ ...starting, color: own.color }, pool.filter(t => t !== starting).map(t => ({ ...t, color: t.m.color }))).map(({ color: _, ...t }): Tone => t) : pool.slice(0, 4);
    /** What tile with a pattern can thin out into: the plain one nearest to a color of its pattern, a light one rather than a dark one. */
    const plainFor = (had: Tone[]) => had.length ? had : pool.toSorted((a, b) => ground(a) - ground(b)).slice(0, 1), ground = (t: Tone) => Math.min(...(own.motif?.colors ?? [own.color]).map(c => colorGap(c, t.m.color))) - lab(t.m.color)[0] / 10;
    return { kept, own: kept && !was ? kept : null, ownTones: known, was, tones: given && !laid.faced ? given.map(id => { const m = job.materials.find(m => m.id === id)!; return { key: keyOf(m), m, from: null }; }) : was && known.length && !laid.faced ? known : laid.faced ? plainFor(known.slice(1)) : first(), walls: (carry.walls ??= was ? kept!.surfaces : null)?.filter(id => row.includes(id)) ?? on };
  });
  const [tones, setTones] = useState(began.tones), [ownTones, setOwnTones] = useState(began.ownTones), [walls, setWalls] = useState(began.walls), /** The picture to hold on to, where this tile can make it. */ [held] = useState(() => { if (began.was) carry.card ??= list.find(c => c.r.id === began.was!.ready && Object.entries(c.fixed).every(([k, v]) => began.was!.values[k] === v)) ?? null; return { card: list.find(c => c.r === carry.card?.r && c.name === carry.card.name), of: carry.card }; });
  const [chosen, setChosen] = useState<string>(held.card?.key ?? (began.own ? OWN : (list.find(c => c.r.id === begin) ?? (list.find(c => c.r.id === began.was?.ready && Object.entries(c.fixed).every(([k, v]) => began.was!.values[k] === v)) ?? list.find(c => c.r.id === 'figures' || began.tones.length > 1)))?.key ?? ''));
  const [values, setValues] = useState<Record<string, Values>>(() => Object.fromEntries(READY.map(r => [r.id, { ...startValues(r, laid), ...r.id === began.was?.ready ? began.was.values : {}, ...r.id === 'figures' ? {} : carry.values?.[r.id] }]))), [open, setOpen] = useState<number | 'add' | null>(null), [touched, setTouched] = useState(!began.kept || !!given || carry.hand && chosen !== OWN), [part, setPart] = useState<Part>(carry.part);
  const mine = chosen === OWN, shown = mine ? ownTones : tones, painted = mine ? ownTones.length > 0 : !laid.faced || tones.length > 0, some = !mine && !laid.faced, usable = list.filter(c => c.r.id === 'figures' || tones.length > 1);
  carry.values = values; carry.part = part;
  const [at] = useState(chosen), lost = chosen !== at || !family ? null : held.of && !held.card ? laid.faced ? `${held.of.name} cannot be made with this tile: its pattern only makes turned figures.` : `${held.of.name} needs tile with a pattern on it.` : null;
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
  const result = useMemo((): Job | null => { if (!fits) return null; const by = new Map(fits.layers.map(l => [l.id, l])), told = JSON.stringify([fits.layers, fits.composed]), its = new Set(fits.layers.map(l => l.surface)), old = movedTo(before, to).layers;
    // A wall that is not in the picture is as it was, and a tone that was only looked at does not stay in the job.
    return { ...ready.job, materials: ready.job.materials.filter(m => before.materials.includes(m) || told.includes(JSON.stringify(m.id)) || m.type !== own.type), layers: [...old.filter(l => !its.has(l.surface)), ...ready.job.layers.filter(l => its.has(l.surface)).map(l => by.get(l.id) ?? l)], composed: fits.composed };
  }, [fits]);
  useEffect(() => { if (result && touched) onTry(result); }, [result, touched]);

  // The cuts, a moment after the wall has been shown.
  const [cuts, setCuts] = useState<{ of: Job; is: Cuts | null } | null>(null); useEffect(() => { const t = setTimeout(() => setCuts({ of: job, is: cutsOf(job, walls) }), 40); return () => clearTimeout(t); }, [job, walls]);
  const cut = cuts?.of === job ? cuts.is : null, inch = (mm: number) => formatCut(mm, job.units), gains = !!cut && cut.narrow && cut.now > cut.was + 3;

  // Tones.
  const light = (t: Tone) => lab(t.m.color)[0], up = shown.length < 2 || light(shown[0]) <= light(shown.at(-1)!);
  const inOrder = (l: Tone[]) => { const s = l.toSorted((a, b) => light(a) - light(b)); return up ? s : s.reverse(); };
  const put = act((t: Tone) => { if (mine) setOwnTones(l => l.map((x, i) => i === open ? t : x)); else setTones(l => inOrder(open === 'add' ? [...l, t] : l.map((x, i) => i === open ? t : x))); setOpen(null); });
  const drop = act((i: number) => { setTones(l => l.filter((_, k) => k !== i)); setOpen(null); }), turnRound = () => { setTouched(true);  (mine ? setOwnTones : setTones)(l => l.toReversed()); setOpen(null); };
  const least = Math.min(LEAST, pool.length), card = list.find(c => c.key === chosen), r = card?.r, set = act((v: Values) => { carry.hand = true; carry.card ??= card!; setValues(all => ({ ...all, [r!.id]: { ...all[r!.id], ...v } })); });
  const wall = act((id: string) => { const next = row.filter(x => x === id ? !walls.includes(x) : walls.includes(x)); if (next.length) { carry.walls = next; carry.hand = true; setWalls(next); } });
  const what = job.surfaces.find(s => s.id === layer.surface)!.type === 'floor' ? 'floor' : 'wall', all = shown.filter((_, i) => i !== open).map(t => t.key), free = pool.filter(t => !all.includes(t.key));
  // Our own measure: a passage needs about 8 rows to be read as one (docs/DESIGNING.md).
  const size = sizeOf(job, walls, UNIT, layer), coarse = size.h / size.tile < 8;
  const label = (t: Tone, i: number) => `${short(t.m)}, tone ${i + 1} of ${shown.length}`;

  const box = useRef<HTMLElement>(null);
  // On a phone the rows are pushed along: what is chosen comes into sight.
  useEffect(() => { for (const b of box.current?.querySelectorAll(':is(.families, .compose-pictures) button[aria-pressed=true]') ?? []) { const ul = b.closest('ul')!, r = b.getBoundingClientRect(), u = ul.getBoundingClientRect(); if (ul.scrollWidth > ul.clientWidth && (r.left < u.left || r.right > u.right)) ul.scrollLeft += r.left - u.left - (u.width - r.width) / 2; } }, [part, chosen, pool]);
  // A second tile comes last, over the picture as it is then. Without one the picture is as it was.
  const [second, setSecond] = useState<Job | null>(null), chosenLine = useRef<SecondSet>(null), [changed, setChanged] = useState<{ job: Job; words: string } | null>(null), over = mine ? began.own!.surfaces : walls, change = () => { setOpen(null); setSecond(touched && result ? result : before); }, leave = () => { setSecond(null); setChanged(null); onTry(touched ? result : null); };
  const into = second && <SecondTile catalog={catalog} job={second} layer={layer} walls={over} tones={shown.map(t => t.m.color)} set={chosenLine} onBack={leave} onJob={(job, words) => { setChanged(job && { job, words }); onTry(job ?? second); }} />, away = finding || into;
  const further = what !== 'floor' && (second || result || before.layers.includes(layer)) && <button className="compose-further" disabled={touched && !result} title="One tile changes into another along a line" onClick={change}><span>Add a second tile</span><Icon name="back" /></button>;
  useEffect(() => { const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) { e.stopPropagation(); if (finding) onFinding(false); else if (second) leave(); else if (open !== null) setOpen(null); else onClose(); } }; addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true); });
  // What opened it may be hidden now (phone), so the keyboard goes on from here.
  const looking = !!away; useEffect(() => { if (!looking) box.current?.focus({ preventScroll: true }); }, [looking]);
  const pick = (x: Card | { key: string }) => { if (x.key !== chosen) { setTouched(x.key !== OWN || ownTones !== began.ownTones); setOpen(null); setChosen(x.key); carry.card = 'r' in x ? x : null; carry.hand = 'r' in x; if (x.key === OWN && ownTones === began.ownTones) onTry(null); } };
  return <section ref={box} tabIndex={-1} className="picks compose-wall" aria-label={`Compose this ${what}`}>
    <div className="picks-bar">
      <h2>{finding ? 'Tile by color' : second ? 'One tile into another' : mine ? 'Change the picture' : row.length > 1 ? 'One picture over' : `Compose this ${what}`}</h2>
      <div className="compose-parts" role="tablist" aria-label="What to change">{PARTS.filter(([p]) => p !== 'walls' || row.length > 1 && !mine).map(([p, words]) => <button key={p} role="tab" aria-selected={part === p} onClick={() => setPart(p)}>{words}</button>)}</div>
      {row.length > 1 && !mine && !away && <div className="compose-walls" data-now={part === 'walls' ? '' : undefined} role="group" aria-label="Walls in the picture">{row.map((id, i) => { const bare = !before.layers.some(l => l.surface === id); return <button key={id} aria-pressed={walls.includes(id)} title={walls.includes(id) ? bare ? 'Leave this wall bare' : 'Leave this wall as it is' : bare ? 'Lay the tile on this wall too, and let the picture run on over it' : 'Let the picture run on over this wall'} onClick={() => wall(id)}>{walls.includes(id) && <Icon name="good" />}{shortNames(row.map(name))[i]}</button>; })}</div>}
      <span className="gap" />
      {cut && !second && <span className="compose-cuts" data-narrow={cut.narrow ? '' : undefined} role="status">{gains ? <><Icon name="warn" /><span>Cuts down to {inch(cut.was)}</span><button title="Moves the tile to where its narrowest cuts are as wide as they can be. The picture is worked out again on it." onClick={() => { setTouched(true); setTo(t => ({ ...t, ...cut.to })); }}>Move the tile: {inch(cut.now)}</button></>
        : cut.narrow ? <span title="No other start of this tile leaves wider ones">Smallest cut {inch(cut.was)}, the widest it can be here</span> : <><Icon name="good" /><span>No cut under {inch(cut.was)}</span></>}</span>}
      <span className="compose-end"><button onClick={onClose}>Cancel</button><button className="main" disabled={second ? !changed : !result || !touched} onClick={() => changed ? onKeep(changed.job, changed.words) : onKeep(result!, `${mine ? 'The picture' : card!.name} is laid over ${(mine ? began.own!.surfaces : walls).map(name).join(', ')}.`)}>Keep</button></span></div>
    {now && 'failed' in now.answer && <p className="problem" role="alert">{now.answer.failed}</p>}
    {lost && !away && <p className="compose-lost" role="status">{lost}</p>}
    {away || <div className="compose-body" data-part={part}>
      <div className="compose-tile">
        {what !== 'floor' && !mine && <><h3>Tile</h3><ul className="families" aria-label="Tile in several tones">{!!before.layers.some(l => l.type === 'field' && l.surface === layer.surface) && <li><button aria-pressed={!family} title="The tile that lies there now" onClick={() => { if (family) { onTry(null); onFamily(null); } }}><i className="family-strip" aria-hidden="true">{colorsNow(before, layer.surface).map(c => <i key={c} style={{ background: c }} />)}</i><b>Now</b></button></li>}
          <li><button aria-label="By color, find tile by its color" title="Find tile by its color" onClick={() => onFinding(true)}><i className="family-strip any-strip" aria-hidden="true" /><b>By color</b></button></li>
          {[...found ? [found] : [], ...TILE_FAMILIES].map(f => <li key={f.id}><button aria-pressed={family?.id === f.id} aria-label={`${f.name}, ${f.tile}`} title={f.tile} onClick={() => onFamily(f)}><Strip f={f} /><b>{f.name}</b></button></li>)}</ul></>}
      {painted && <div className="compose-tones">
        <h3>{!some && !mine ? 'Thins out into' : 'Tones'}{own.product && !mine && <small>{family?.tile ?? `${own.maker} ${tileSeries(catalog.products.find(p => p.id === own.product) ?? { name: own.name } as Product)}`}</small>}
          {some && shown.length < MOST && free.length > 0 && <button className="bare" aria-label="Add a tone" title="Add a tone" aria-expanded={open === 'add'} onClick={() => setOpen(open === 'add' ? null : 'add')}><Icon name="plus" /></button>}
          {shown.length > 1 && <button className="bare" aria-label="Turn round" title="Light and dark change places" onClick={turnRound}><span aria-hidden="true">⇄</span></button>}</h3>
        <div role="group" aria-label={!some && !mine ? 'The plain tile it can thin out into' : up ? 'Tones, from dark to light' : 'Tones, from light to dark'}>{shown.map((t, i) => <button key={t.key} className="tone" aria-expanded={open === i} aria-label={label(t, i)} title={`${short(t.m)}. Press to change it`} onClick={() => setOpen(open === i ? null : i)}><Look m={t.m} /><span>{short(t.m)}</span></button>)}</div>
        {open !== null && <div className="look-list"><h3><span>{open === 'add' ? 'Add a tone' : `In place of ${short(shown[open].m)}`}</span>{typeof open === 'number' && some && <button disabled={shown.length <= least} title={shown.length <= least ? `A picture needs ${least} tones` : undefined} onClick={() => drop(open)}>Take it out</button>}<button className="bare" aria-label="Close the colors" title="Close the colors" onClick={() => setOpen(null)}>×</button></h3>
          <ul aria-label="Colors of this tile">{free.map(t => <li key={t.key}><button aria-pressed={typeof open === 'number' && shown[open].key === t.key} title={`${t.m.maker} ${t.m.name}`} onClick={() => put(t)}><Look m={t.m} /><span>{short(t.m)}</span></button></li>)}</ul></div>}
        {pool.length < 2 && some && <div className="compose-none"><p>{own.product ? 'The catalog has this tile in one color only' : 'This tile is not one of the catalog, and the job has it in one color only'}. A picture is made of several colors of one tile, so lay one that comes in more.</p><button className="main" onClick={onTile}>Choose tile</button></div>}</div>}</div>
      <div className="compose-choice">
        <ul className="compose-pictures" aria-label="Compositions" data-tall={walls.length < 2 && what === 'floor' ? '' : undefined}>{[...began.own ? [{ key: OWN, name: 'Its own picture', says: 'As it was composed for this job.' }] : [], ...usable].map(x => <li key={x.key}><button aria-pressed={chosen === x.key} title={x.says} onClick={() => pick(x)}>
          <span className="compose-face">{made[x.key]?.url && <img src={made[x.key].url} alt="" />}</span><b>{x.name}</b></button></li>)}</ul>
        {mine ? <div className="compose-sliders"><p>This picture was composed for this job with rules of its own, so it has no sliders. Its tiles can be changed above. Another composition takes its place.</p>{further}</div>
          : r && usable.includes(card!) && <div className="compose-sliders" key={r.id}><p>{r.says}{coarse && r.id !== 'figures' && ' This tile is large for a picture: smaller tile shows it better.'}</p>
            {r.sliders(laid).filter(s => s.id !== 'thin' || laid.faced && tones.length).map(s => s.dice ? <button key={s.id} onClick={() => set({ [s.id]: values[r.id][s.id] % s.max + 1 })}>{s.name}</button>
              : s.steps ? null
              : <label key={s.id}><span>{s.name}{s.ends && <small>{s.ends[0]} to {s.ends[1]}</small>}</span><input type="range" aria-label={s.name} min={s.min} max={s.max} step={s.step} value={values[r.id][s.id]} onChange={e => set({ [s.id]: Number(e.target.value) })} /></label>)}{further}</div>}
      </div>
    </div>}
  </section>;
}
