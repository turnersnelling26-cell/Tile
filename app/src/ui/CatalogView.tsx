// The shelves of real products: look, pick a size and finish, and put it into the job. What is shown is what the source says, with a link to it.
import { useMemo, useState } from 'react';
import { lengthMm, type Item, type Product } from '../core/catalog.ts';
import { isTile, type Job, type Material } from '../core/job.ts';
import { byColor, howNear } from '../core/nearColor.ts';
import { asMaterial, calledSize, coverageChoices, enoughFor, findProducts, KIND_NAMES, lengthWords, materialType, ownKey, SHELVES, sourcesOf, useProduct, type Catalog, type Found } from '../core/products.ts';
import { conflict } from '../core/library.ts';
import { formatLength, type Units } from '../core/units.ts';
import { oldList, PER_NAMES } from '../core/brand.ts';
import { money, plural } from '../core/words.ts';
import { useCatalog } from './catalog.ts';
import { ColorSwatches } from './ComposeColor.tsx';
import { GoesWith } from './GoesWith.tsx';
import { Choice, NumberInput, Row, TextInput } from './fields.tsx';
import { ListsPart, useLists } from './ListsPart.tsx';
import { LIKENESS, tileLookOf } from '../core/looks.ts';
import { ProductArt } from './ProductArt.tsx';
import { today } from './today.ts';
import { UpToDate, useKeeper, waiting } from './UpToDate.tsx';

/** Nobody asks of a trowel whether it suits wet areas. */
const HAND = ['spacer', 'leveling', 'trowel', 'blade', 'bit', 'tool'];
const SUITS = [['wet', 'Wet areas'], ['floors', 'Floors'], ['exterior', 'Outdoors']] as const, ANSWER = { yes: 'Yes', no: 'No', unknown: 'Not stated' } as const;
/** Cards shown before "Show more". */
const PAGE = 48;
/** Which shelf holds what a material could be replaced by. */
export const shelfFor = (m: Material): string => isTile(m) || m.type === 'set' ? 'tile' : m.type === 'strip' ? 'profiles' : m.type === 'waterproofing' ? 'waterproofing' : 'setting';

export function CatalogView({ job, onEdit, replace, onClose }: { job: Job; onEdit: (patch: Partial<Job>) => void; /** The stand-in a product is looked for. */ replace: Material | null; /** With the id of the material that was put in, if there is one. */ onClose: (chosen?: string) => void }) {
  const { catalog, problem } = useCatalog(), [text, setText] = useState(''), [shelf, setShelf] = useState(replace ? shelfFor(replace) : 'tile'), [maker, setMaker] = useState(''), [suits, setSuits] = useState<('wet' | 'floors' | 'exterior')[]>([]), [match, setMatch] = useState(''), [open, setOpen] = useState(''), [shown, setShown] = useState(PAGE), [wish, setColor] = useState(''), color = shelf === 'tile' ? wish : '', /** The tile whose company is shown, or was: its page opens again after it. */ [seen, setSeen] = useState<{ p: Product; i: Item } | null>(null), [round, setRound] = useState(false);
  const tiles = job.materials.filter(isTile), height = shelf === 'profiles' && tiles.find(m => m.id === match)?.thickness || undefined;
  const everywhere = useMemo(() => catalog ? findProducts(catalog, { text, maker, suits }) : [], [catalog, text, maker, suits]);
  const all = useMemo(() => catalog ? findProducts(catalog, { text, shelf, maker, suits, height }) : [], [catalog, text, shelf, maker, suits, height]);
  // By color: one card for each color of a tile, the nearest first, and no more of what is far off.
  const near = useMemo(() => color ? byColor(all, color, 3).filter((n, i) => i < 12 || n.gap < 20) : [], [all, color]), found: (Found & { near?: string })[] = color ? near.map(n => ({ product: n.product, items: n.items, near: `${n.items[0].name.split(',')[0]}, ${howNear(n.gap)}` })) : all, keyOf = (f: Found) => color ? `${f.product.id}/${f.items[0].name}` : f.product.id;
  const makers = useMemo(() => [...new Set((catalog?.products ?? []).filter(p => SHELVES.find(s => s.id === shelf)!.kinds.includes(p.kind)).map(p => p.maker))].sort(), [catalog, shelf]);
  const used = new Set([...job.materials, ...job.parts].map(x => x.product).filter(Boolean)), chosen: Found | null = seen ? { product: seen.p, items: seen.p.items } : found.find(f => keyOf(f) === open) ?? null;
  const keeper = useKeeper(), [keeping, setKeeping] = useState(false), [listing, setListing] = useState(false), { kept } = useLists(), stale = kept?.filter(l => oldList(l, today())).length ?? 0;
  const show = (key: string) => { setSeen(null); setOpen(key); };
  if (problem) return <p className="problem empty" role="alert">The catalog could not be read. {problem}</p>;
  if (!catalog) return <p className="empty">Loading the catalog</p>;
  const go = (id: string) => { setKeeping(false); setListing(false); setShelf(id); setMaker(''); setShown(PAGE); show(''); setRound(false); };
  return <div className="catalog">
    <nav aria-label="Shelves">
      <button className="bare back" onClick={() => onClose()}>← Materials in this job</button>
      {SHELVES.map(s => { const n = everywhere.filter(f => s.kinds.includes(f.product.kind)).length; return <button key={s.id} aria-pressed={shelf === s.id && !listing && !keeping} className={n ? 'bare' : 'bare empty-shelf'} title={n ? undefined : 'Nothing here fits the search. Open it without the search.'} onClick={() => { if (!n) { setText(''); setSuits([]); } go(s.id); }}>{s.name}<small>{n}</small></button>; })}
      <h3>Only what suits</h3>
      {SUITS.map(([k, words]) => <label key={k} className="tick"><input type="checkbox" checked={suits.includes(k)} onChange={e => setSuits(e.target.checked ? [...suits, k] : suits.filter(x => x !== k))} /> {words}</label>)}
      <p className="hint">Leaves out what a source does not state.</p>
      {keeper && <button className="bare" aria-pressed={listing} onClick={() => { setKeeping(false); setListing(!listing); }}>Your price lists<small>{stale ? `${stale} old` : kept?.length || ''}</small></button>}
      {keeper && <button className="bare" aria-pressed={keeping} onClick={() => { setListing(false); setKeeping(!keeping); }}>Up to date?{waiting(keeper) ? <small>{waiting(keeper)} changed</small> : <small>{keeper.makers.some(m => m.busy) || keeper.sheetsBusy ? 'checking' : ''}</small>}</button>}
    </nav>
    {listing ? <ListsPart makers={[...new Set(catalog.products.map(p => p.maker))].sort()} onClose={() => setListing(false)} onShow={m => { const p = catalog.products.find(p => p.maker === m), s = SHELVES.find(s => p && s.kinds.includes(p.kind)); setText(''); setSuits([]); go(s?.id ?? 'tile'); setMaker(m); }} /> : keeping && keeper ? <UpToDate state={keeper} onClose={() => setKeeping(false)} /> :
    round && seen ? <GoesWith catalog={catalog} job={job} {...seen} onEdit={onEdit} onOpen={(p, i) => setSeen({ p, i })} onClose={() => { setRound(false); requestAnimationFrame(() => document.querySelector<HTMLElement>('.to-goes')?.focus()); }} /> :
    <section aria-label="Products">
      <div className="find">
        <input type="search" aria-label="Search products" autoFocus placeholder="Search: white subway 3 x 6, jolly 3/8, an item number" value={text} onChange={e => { setText(e.target.value); setShown(PAGE); }} />
        <Choice label="Maker" value={maker} options={[['', 'Every maker'], ...makers.map(m => [m, m] as const)]} onChange={setMaker} />
        {shelf === 'profiles' && tiles.length > 0 && <Choice label="Height to match" value={match} options={[['', 'Any height'], ...tiles.map(m => [m.id, `For ${m.name} (${formatLength(m.thickness, job.units)})`] as const)]} onChange={setMatch} />}
      </div>
      {shelf === 'tile' && <div className="by-color" role="group" aria-label="By color">
        <span>By color</span><ColorSwatches color={color} onColor={c => { setColor(c); setShown(PAGE); show(''); }} />
        {color && <button className="bare" onClick={() => { setColor(''); show(''); }}>Every color</button>}
      </div>}
      {replace && <p className="hint">Choosing a real product for <b>{replace.name}</b>.</p>}
      {!found.length ? <p className="empty">Nothing here fits{text ? ` “${text}”` : ''}. {SHELVES.filter(s => s.id !== shelf && everywhere.some(f => s.kinds.includes(f.product.kind))).map(s => <button key={s.id} onClick={() => go(s.id)}>Look in {s.name}</button>)}</p>
        : <ul className="cards" aria-label="Results">{found.slice(0, shown).map(f => <Card key={keyOf(f)} f={f} near={f.near} units={job.units} used={used.has(f.product.id)} open={keyOf(f) === open} onOpen={() => show(keyOf(f))} />)}</ul>}
      {found.length > shown && <button onClick={() => setShown(shown + PAGE)}>Show more ({found.length - shown})</button>}
      <p className="hint">Real products, each as read on its maker’s or a seller’s page on the day given. A part of what is sold, without prices, except those of your own lists. Every tile is drawn as our own likeness, made from the words of its maker: judge color and pattern on a real sample.</p>
    </section>}
    {chosen && !round && !keeping && !listing && <Detail key={`${keyOf(chosen)}/${height ?? ''}`} f={chosen} first={seen?.i ?? null} onRound={i => { setSeen({ p: chosen.product, i }); setRound(true); }} job={job} catalog={catalog} replace={replace} onEdit={onEdit} onClose={onClose} onShut={() => show('')} />}
  </div>;
}

function Card({ f: { product: p, items }, near, units, used, open, onOpen }: { f: Found; /** Its color, and how near that is to the one asked for. */ near?: string; units: Units; used: boolean; open: boolean; onOpen: () => void }) {
  const colors = [...new Set(items.map(i => i.color).filter(Boolean))], sizes = new Set(items.map(i => i.size?.join(' x ') ?? ''));
  const size = p.kind === 'tile' || p.kind === 'mosaic' ? sizes.size > 1 ? plural(sizes.size, 'size') : calledSize(items[0]) ? calledSize(items[0])! : items[0].size ? sizeWords(items[0].size, units, p.shape === 'hexagon') : '' : '';
  return <li><button aria-pressed={open} onClick={onOpen}>
    <ProductArt p={p} items={items} />
    <span><small>{p.maker} · {KIND_NAMES[p.kind]}</small><b>{p.name}</b>{near && <small className="near"><i style={{ background: items[0].color! }} />{near}</small>}<small className="says">{p.about}</small><small>{[size, items.length > 1 ? plural(items.length, 'item') : items[0].sku ? `Item ${items[0].sku}` : 'Item number not found'].filter(Boolean).join(' · ')}</small>
      {colors.length > 1 && <span className="dots">{colors.slice(0, 9).map(c => <i key={c} style={{ background: c! }} />)}{colors.length > 9 && <small>+{colors.length - 9}</small>}</span>}</span>
    {used && <em className="used">In this job</em>}
  </button></li>;
}
/** The measured size in the user's own unit. */
const exactly = (size: [string, string | null], units: Units) => `${size.filter(s => s !== null).map(s => formatLength(lengthMm(s), units, false).replace('≈ ', '')).join(' × ')} ${units}`;
const sizeWords = ([long, wide]: [string, string | null], units: Units, across = false) => !wide || across && long === wide ? lengthWords(long, units) : `${lengthWords(long, units)} × ${lengthWords(wide, units)}`;

/** Profile heights are chosen by the inches the trade calls them, which lists print beside the exact millimetres: 10 mm is sold as 3/8 in. */
const heightWords = (i: Item, units: Units) => { const called = /, ([\d\s/-]+ in)\b/.exec(i.name)?.[1]; return called && units === 'in' ? `${called} (${i.thickness})` : i.thickness!; };

function Detail({ f: { product: p, items }, job, catalog, replace, onEdit, onClose, onShut, first, onRound }: { f: Found; /** The item to begin with. */ first: Item | null; /** Shows what goes with it. */ onRound: (i: Item) => void; onShut: () => void; job: Job; catalog: Catalog; replace: Material | null; onEdit: (patch: Partial<Job>) => void; onClose: (chosen?: string) => void }) {
  const units = job.units, profile = SHELVES[1].kinds.includes(p.kind) && p.kind !== 'profile-part', lone = new Set(items.map(i => i.size?.join())).size === items.length && !profile, key = (i: Item) => lone ? '' : profile ? i.thickness ?? '' : i.size?.filter(Boolean).join(' × ') ?? '', order = (i: Item) => profile && i.thickness ? lengthMm(i.thickness) : i.size ? lengthMm(i.size[0]) * lengthMm(i.size[1] ?? '1 mm') : 0;
  const sizes = [...new Map(items.toSorted((a, b) => order(a) - order(b)).map(i => [key(i), i])).entries()], [size, setSize] = useState(first && items.includes(first) ? key(first) : sizes[0][0]), here = items.filter(i => key(i) === size), [at, setAt] = useState(items.indexOf(first && items.includes(first) ? first : here[0])), item = items[at];
  const tile = SHELVES[0].kinds.includes(p.kind), look = useMemo(() => tileLookOf(p, item), [p, item]), type = materialType(p, item), lines = coverageChoices(p, item), several = type && type !== 'strip' && !isTileType(type) && lines.length > 1, [chosen, setHow] = useState(''), how = lines.some(c => c.how === chosen) ? chosen : '', [count, setCount] = useState(1), [note, setNote] = useState(''), [message, setMessage] = useState('');
  const swaps = useMemo(() => type ? job.materials.filter(m => { try { return (isTileType(m.type) ? isTileType(type) : m.type === type) && !conflict(job, asMaterial(catalog, p, item, m.id)); } catch { return false; } }) : [], [job.materials, job.layers, p, item, type]);
  const [instead, setInstead] = useState<string | null>(null), target = instead ?? (replace && swaps.includes(replace) ? replace.id : '');
  const areas: [string, string, string[]][] = [['wet', 'all wet surfaces', job.surfaces.filter(s => s.wet).map(s => s.id)], ['floor', 'all floors', job.surfaces.filter(s => s.type === 'floor').map(s => s.id)], ['wall', 'all walls', job.surfaces.filter(s => s.type === 'wall').map(s => s.id)], ...job.surfaces.map(s => [s.id, s.name, [s.id]] as [string, string, string[]])];
  const measured = !type && areas.some(a => a[2].length && enoughFor(job, p, item, a[2], how || undefined) !== null);
  const add = () => {
    try {
      const made = useProduct(job, catalog, p, item, { replace: type && target ? target : undefined, coverage: how || undefined, count, note: note || undefined });
      onEdit({ materials: made.job.materials, parts: made.job.parts });
      if (made.part) setMessage(`${plural(count, item.pack.kind)} in this job, on the buying list.`); else onClose(made.id);
    } catch (e) { setMessage((e as Error).message); }
  };
  const pick = (s: string) => { const next = items.filter(i => key(i) === s), same = next.find(i => i.color === item.color && i.name.split(',')[0] === item.name.split(',')[0]) ?? next[0]; setSize(s); setAt(items.indexOf(same)); setMessage(''); };
  return <aside aria-label="Product">
    <button className="shut" aria-label="Close" onClick={onShut}>×</button>
    <ProductArt p={p} items={[item]} />
    <small>{p.maker} · {KIND_NAMES[p.kind]}</small><h2>{p.name}</h2><p>{p.about}</p>
    {(p.kind === 'tile' || p.kind === 'mosaic') && item.color && <button className="to-goes" onClick={() => onRound(item)}>What goes with it</button>}
    {look && <><h3>How it is drawn</h3><ul className="looks">{look.from.map(f => <li key={f.words}><b>{f.words}</b> {f.gave}</li>)}</ul><p className="hint">{LIKENESS} After adding it you can change its color and pattern under Materials.</p></>}
    {sizes.length > 1 && <><h3>{profile ? 'Height' : 'Size'}</h3><div className="choices" role="group" aria-label={profile ? 'Height' : 'Size'}>{sizes.map(([s, i]) => <button key={s} aria-pressed={s === size} onClick={() => pick(s)}>{profile ? s ? heightWords(i, units) : 'Not stated' : i.size ? tile && calledSize(i) ? <span>{calledSize(i)}<small>{exactly(i.size, units)}</small></span> : sizeWords(i.size, units, p.shape === 'hexagon') : 'No size'}</button>)}</div></>}
    <h3>{here.length > 1 ? 'Choose one' : 'Item'}</h3>
    <ul className="items" aria-label="Items">{here.map(i => <li key={`${i.sku}/${i.name}`}><button className="bare" aria-pressed={i === item} onClick={() => { setAt(items.indexOf(i)); setMessage(''); }}>{i.color && <i style={{ background: i.color }} />}<span>{i.name}<small>{i.sku ? `Item ${i.sku}` : 'Item number not found'}</small></span></button></li>)}</ul>
    <div className="use">
      {several && <Row label="Counts for"><Choice label="Coverage for" value={how} options={[['', 'Choose the trowel or thickness'], ...lines.map(c => [c.how, `${c.how}: ${c.least === c.most ? c.least : `${c.least} to ${c.most}`}`] as const)]} onChange={setHow} /></Row>}
      {type && swaps.length > 0 && <Row label="In place of"><Choice label="In place of" value={target} options={[['', 'Nothing: add it beside the others'], ...swaps.map(m => [m.id, m.name] as const)]} onChange={setInstead} /></Row>}
      {!type && <><Row label="How many"><NumberInput label="How many" min={0} max={1e6} value={count} onChange={setCount} /></Row>
        {measured && <Row label="Enough for"><Choice label="Enough for" value="" options={[['', 'Work it out from a surface'], ...areas.filter(a => a[2].length).map(([id, words]) => [id, words] as const)]} onChange={id => { const a = areas.find(x => x[0] === id), n = a && enoughFor(job, p, item, a[2], how || undefined); if (a && n) { setCount(n); setNote(a[1][0].toUpperCase() + a[1].slice(1)); } }} /></Row>}
        <Row label="Where it goes"><TextInput label="Where it goes" optional placeholder="not entered" value={note} onChange={setNote} /></Row></>}
      <button className="main" onClick={add}>{type && target ? `Use it for ${job.materials.find(m => m.id === target)?.name}` : 'Add to this job'}</button>
      {message && <p role="status" className="hint">{message}</p>}
    </div>
    {p.goesWith.length > 0 && <><h3>{tile ? 'What its maker says goes with it' : 'What goes with it'}</h3><ul className="with">{p.goesWith.map((g, n) => <li key={n}><b>{g.must ? 'Needs ' : ''}{g.what}</b>{g.why && <small>{g.why}</small>}</li>)}</ul></>}
    <OwnPrice catalog={catalog} p={p} item={item} currency={job.currency} />
    <h3>What its source says</h3>
    <dl>{SUITS.filter(([k]) => !HAND.includes(p.kind) || p[k] !== 'unknown').map(([k, words]) => <div key={k}><dt>{words}</dt><dd className={p[k] === 'no' ? 'caution' : p[k] === 'unknown' ? 'blank' : ''}>{ANSWER[p[k]]}</dd></div>)}
      {p.showerFloor && <div><dt>Shower floors</dt><dd className={p.showerFloor === 'no' ? 'caution' : ''}>{ANSWER[p.showerFloor]}</dd></div>}
      {p.dcof !== null && <div><dt>Wet DCOF</dt><dd>{p.dcof}</dd></div>}{p.joint && <div><dt>Joints</dt><dd>{p.joint.join(' to ')}</dd></div>}
      {profile && item.size && <div><dt>Length of one</dt><dd>{lengthWords(item.size[0], units)}</dd></div>}
      {!profile && item.size && <div><dt>Size</dt><dd>{sizeWords(item.size, units, p.shape === 'hexagon')}</dd></div>}
      {item.thickness && <div><dt>{profile ? 'Height' : 'Thickness'}</dt><dd>{profile ? heightWords(item, units) : lengthWords(item.thickness, units)}</dd></div>}
      {packWords(item) && <div><dt>One {item.pack.kind}</dt><dd>{packWords(item)}</dd></div>}
      {p.facts.map((x, n) => <div key={n}><dt>{x.label}</dt><dd>{x.value}</dd></div>)}</dl>
    {p.coverage.length > 0 && <><h3>Coverage of one pack</h3><dl>{p.coverage.map(c => <div key={c.how}><dt>{c.how}</dt><dd>{c.least === c.most ? c.least : `${c.least} to ${c.most}`}</dd></div>)}</dl></>}
    <h3>Read on</h3>
    <ul className="with">{sourcesOf(catalog, p).map(({ source: s, pages }) => <li key={s.id}>{s.by === 'own' ? <b>{s.title}</b> : <a href={s.url} target="_blank" rel="noreferrer">{s.title}</a>}<small>{[s.by === 'own' ? 'Brought by you' : s.by === 'seller' ? 'On a seller’s site' : 'On the maker’s site', s.dated && `dated ${s.dated}`, pages.length > 0 && (s.by === 'own' ? pages.join(', ') : `page ${pages.join(', ')}`), `read ${s.read}`].filter(Boolean).join(', ')}</small></li>)}</ul>
  </aside>;
}
/** What the user's own list says it costs. */
function OwnPrice({ catalog, p, item, currency }: { catalog: Catalog; p: Found['product']; item: Item; currency: string }) {
  const own = catalog.own?.get(ownKey(p, item)); return own ? <p className="own-price"><b>{money(own.amount, currency)}</b> per {own.per === 'pack' ? item.pack.kind : PER_NAMES[own.per]}<small>Your price, from {own.from}</small></p> : null;
}
const isTileType = (t: Material['type']) => t === 'tile' || t === 'stone' || t === 'glass';
const packWords = ({ pack: k }: Item) => [k.pieces && k.pieces > 1 && plural(k.pieces, 'piece'), k.area, k.kg && `${k.kg} kg (${(k.kg / 0.45359237).toFixed(k.kg < 5 ? 1 : 0)} lb)`, k.litres && `${k.litres} litres`].filter(Boolean).join(', ');
