// Price lists and showroom lists the user brings: choose a file, see how it was read, put right what was misunderstood, and keep it. Its products then stand in the
// catalog beside the others, and its prices go into jobs by themselves.
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { BODIES, FIELD_NAMES, FIELDS, freeId, guessLayout, guessUsual, keep, oldList, PER_NAMES, PERS, priceMoves, putList, readList, type Body, type Field, type Kept, type Layout, type Per, type Row as Read, type Table, type Told, type Usual } from '../core/brand.ts';
import type { Kind } from '../core/catalog.ts';
import { difference } from '../core/news.ts';
import { KIND_NAMES, SHELVES, type Catalog } from '../core/products.ts';
import { plural } from '../core/words.ts';
import { changeLists, lists, plainCatalog } from './catalog.ts';
import { Choice, Row, TextInput } from './fields.tsx';
import { readListFile, WEB } from './home.ts';
import { today } from './today.ts';

const TYPES = '.pdf,.xlsx,.xlsm,.csv,.tsv,.txt', day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { dateStyle: 'medium' }), PAGE = 60;
const SHOWN = [['all', 'All rows'], ['new', 'New'], ['known', 'Known already'], ['ask', 'To look at'], ['out', 'Left out']] as const;
type Open = { file: string; tables: Table[]; at: number; layout: Layout; usual: Usual; maker: string; dated: string; /** The list it takes the place of; empty for one of its own. */ instead: string };

export function useLists(): { kept: Kept[] | null; problem: string } {
  const [kept, setKept] = useState<Kept[] | null>(null), [problem, setProblem] = useState('');
  useEffect(() => { let on = true; const read = () => void lists.read().then(l => { if (on) { setKept(l); setProblem(''); } }, e => { if (on) setProblem((e as Error).message); }); read(); const stop = lists.hear(read); return () => { on = false; stop(); }; }, []);
  return { kept, problem };
}

export function ListsPart({ makers, onClose, onShow }: { /** Names the catalog knows. */ makers: string[]; onClose: () => void; /** Shows the products of a maker. */ onShow: (maker: string) => void }) {
  const { kept: read, problem: unread } = useLists(), [mine, setMine] = useState<Kept[] | null>(null), kept = mine ?? read ?? [], [open, setOpen] = useState<Open | null>(null), [busy, setBusy] = useState(''), [problem, setProblem] = useState(''), [said, setSaid] = useState(''), input = useRef<HTMLInputElement>(null), renew = useRef<Kept | null>(null);
  useEffect(() => setMine(null), [read]);
  const bring = async (file: File | undefined, of: Kept | null) => {
    if (!file) return; setProblem(''); setSaid(''); setBusy(`Reading ${file.name}`);
    try {
      const [tables, kept] = await Promise.all([readListFile(file), lists.read()]), at = tables.reduce((b, t, n) => t.rows.length > tables[b].rows.length ? n : b, 0), layout = guessLayout(tables[at], kept), like = of ?? kept.find(k => k.columns.length === layout.columns.length && k.heads.join('|') === layout.heads.join('|')) ?? null;
      setOpen({ file: file.name, tables, at, layout, usual: like?.usual ?? guessUsual(tables[at], layout), maker: like?.maker ?? makers.find(m => `${file.name} ${tables[0].rows.slice(0, 6).map(r => r.cells.join(' ')).join(' ')}`.toLowerCase().includes(m.toLowerCase())) ?? '', dated: '', instead: like?.id ?? '' });
    } catch (e) { setProblem((e as Error).message); }
    setBusy('');
  };
  const pick = (of: Kept | null) => { renew.current = of; input.current?.click(); };
  const choose = <input ref={input} type="file" accept={TYPES} aria-label="Price list" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; void bring(f, renew.current); }} />;
  if (open) return <Check open={open} kept={kept} makers={makers} onChange={patch => setOpen({ ...open, ...patch })} onCancel={() => setOpen(null)} onKeep={async one => { setMine(await changeLists(all => putList(all, one))); setOpen(null); setSaid(`Kept. ${one.maker} is in the catalog with ${plural(one.catalog?.products.reduce((n, p) => n + p.items.length, 0) ?? 0, 'new item')}, and ${plural(one.own.filter(o => o.price).length, 'price')} of yours.`); }} />;
  return <section aria-label="Your price lists" className="keeping lists">
    <button className="bare back" onClick={onClose}>← Products</button>
    <h2>Your price lists</h2>
    <p>Bring a price list from a showroom, a dealer or a maker, and its products stand in the catalog with your prices. When the catalog has an item already, it gets your price and what a box holds. <b>{WEB ? 'It is shared with your colleagues here, and nobody else.' : 'Everything stays on this PC.'}</b></p>
    <div className="drop-list" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); void bring(e.dataTransfer.files[0], null); }}>
      <button className="main" disabled={!!busy} onClick={() => pick(null)}>{busy || 'Choose a price list'}</button>{choose}
      <span>or drop it here. PDF, Excel (.xlsx) or CSV. You see how it was read before anything is kept.</span>
    </div>
    {(problem || unread) && <p className="problem" role="alert">{problem || `Your price lists could not be read. ${unread}`}</p>}
    {said && <p role="status" className="kept-now">{said}</p>}
    {kept.length > 0 && <h3>Kept</h3>}
    {kept.map(l => { const items = l.catalog?.products.reduce((n, p) => n + p.items.length, 0) ?? 0, prices = l.own.filter(o => o.price).length; return <article key={l.id} aria-label={`${l.maker}, ${l.file}`}>
      <h4>{l.maker} <small>{l.file}</small></h4>
      <p>{[items && plural(items, 'item'), prices && plural(prices, 'price'), l.dated && `dated ${l.dated}`, `read ${day(l.read)}`].filter(Boolean).join(', ')}</p>
      {oldList(l, today()) && <p className="caution">More than a year old. Ask for the current list: the app cannot renew this one by itself.</p>}
      <div className="actions"><button onClick={() => onShow(l.maker)}>Show its products</button><button onClick={() => pick(l)}>Bring a newer list</button><button className="bare remove" onClick={() => void changeLists(all => all.filter(x => x.id !== l.id)).then(next => { setMine(next); setSaid(`${l.maker}, ${l.file}, was taken out. Jobs keep the products and prices they have.`); }, (e: Error) => setProblem(e.message))}>Remove</button></div>
    </article>; })}
    <p className="hint">Jobs never change by themselves. When a list has a price a job lacks, or another one, the buying list says so and offers it.</p>
  </section>;
}

function Check({ open, kept, makers, onChange, onCancel, onKeep }: { open: Open; kept: Kept[]; makers: string[]; onChange: (patch: Partial<Open>) => void; onCancel: () => void; onKeep: (one: Kept) => Promise<void> }) {
  const [catalog, setCatalog] = useState<Catalog | null>(null), [problem, setProblem] = useState(''), [show, setShow] = useState<typeof SHOWN[number][0]>('all'), [most, setMost] = useState(PAGE), [saving, setSaving] = useState(false);
  useEffect(() => { let on = true; void plainCatalog().then(c => { if (on) setCatalog(c); }, e => { if (on) setProblem((e as Error).message); }); return () => { on = false; }; }, []);
  const { layout, usual } = open, table = open.tables[open.at], maker = open.maker.trim(), old = kept.find(k => k.id === open.instead) ?? null, same = kept.filter(k => k.maker.toLowerCase() === maker.toLowerCase());
  const told: Told = useMemo(() => ({ id: open.instead || freeId(kept, maker || 'list'), maker: maker || 'Your list', file: open.file, dated: open.dated.trim(), read: today() }), [open.instead, kept, maker, open.file, open.dated]);
  const asked = useDeferredValue(useMemo(() => ({ table, layout, usual, told }), [table, layout, usual, told]));
  const made = useMemo(() => { if (!catalog) return null; try { return { read: readList(asked.table, asked.layout, asked.usual, asked.told, catalog), wrong: '' }; } catch (e) { return { read: null, wrong: (e as Error).message }; } }, [catalog, asked]), read = made?.read ?? null;
  const by = useMemo(() => new Map(read?.rows.map(r => [r.row, r]) ?? []), [read]), count = (k: string) => read?.rows.filter(r => k === 'all' || (k === 'ask' ? r.state !== 'out' && r.why : r.state === k)).length ?? 0;
  const rows = useMemo(() => table.rows.map((r, n) => ({ ...r, n })).filter(r => r.n >= layout.first).filter(r => { const x = by.get(r.n); return show === 'all' || (x && (show === 'ask' ? x.state !== 'out' && x.why : x.state === show)); }), [table, layout.first, by, show]);
  const bodies = read?.rows.some(r => r.state === 'out' && /what it is made of/i.test(r.why)) ?? false, uses = count('new') + count('known'), moves = old && read ? priceMoves(old, { own: read.own }) : null, change = old?.catalog && read?.file ? difference(old.catalog, read.file) : null;
  const column = (c: number, f: Field | '') => onChange({ layout: { ...layout, columns: layout.columns.map((x, n) => n === c ? f : x === f ? '' : x) } }), set = (patch: Partial<Usual>) => onChange({ usual: { ...usual, ...patch } });
  const cell = (row: number, c: number, text: string) => onChange({ tables: open.tables.map(t => t !== table ? t : { ...t, rows: t.rows.map((r, n) => n !== row ? r : { ...r, cells: Array.from({ length: Math.max(r.cells.length, c + 1) }, (_, k) => k === c ? text : r.cells[k] ?? '') }) }) });
  const save = () => { if (!read) return; setSaving(true); onKeep(keep(read, layout, usual, told)).catch((e: Error) => { setProblem(e.message); setSaving(false); }); };
  return <section aria-label="Check the price list" className="lists list-check">
    <div className="top"><div><button className="bare back" onClick={onCancel}>← Your price lists</button><h2>{open.file}</h2></div>
      <div className="actions">{!maker && <span className="caution">Say whose products these are.</span>}<button className="main" disabled={!uses || !maker || saving} onClick={save}>{uses ? `Keep ${plural(uses, 'item')}` : 'Nothing to keep yet'}</button></div></div>
    {(problem || made?.wrong) && <p className="problem" role="alert">{problem || made?.wrong}</p>}
    <div className="list-told">
      <Row label="Maker"><input type="text" aria-label="Maker" list="known-makers" placeholder="Whose products" value={open.maker} onChange={e => { const m = e.target.value, k = kept.filter(x => x.maker.toLowerCase() === m.trim().toLowerCase()); onChange({ maker: m, instead: k.some(x => x.id === open.instead) ? open.instead : '' }); }} /><datalist id="known-makers">{makers.map(m => <option key={m} value={m} />)}</datalist></Row>
      <Row label="Date on the list"><TextInput label="Date on the list" optional placeholder="not entered" value={open.dated} onChange={dated => onChange({ dated })} /></Row>
      {same.length > 0 && <Row label="In place of"><Choice label="In place of" value={open.instead} options={[['', 'Nothing: keep it beside'], ...same.map(k => [k.id, `${k.file}, read ${day(k.read)}`] as const)]} onChange={instead => onChange({ instead })} /></Row>}
      {open.tables.length > 1 && <Row label="Which part"><Choice label="Which part" value={String(open.at)} options={open.tables.map((t, n) => [String(n), `${t.name || `Part ${n + 1}`} (${plural(t.rows.length, 'row')})`] as const)} onChange={v => { const layout = guessLayout(open.tables[+v], kept); onChange({ at: +v, layout, usual: guessUsual(open.tables[+v], layout) }); setMost(PAGE); }} /></Row>}
    </div>
    <fieldset className="list-told"><legend>Where a row does not say it</legend>
      <Row label="It is"><Choice label="It is" value={usual.kind} options={SHELVES.filter(s => s.id !== 'fixtures').flatMap(s => s.kinds).map(k => [k, KIND_NAMES[k]] as const)} onChange={(kind: Kind) => set({ kind })} /></Row>
      <Row label="Made of"><span className={bodies ? 'asks' : ''}><Choice label="Made of" value={usual.body} options={[['', 'Not said'], ...BODIES.map(b => [b, b[0].toUpperCase() + b.slice(1)] as const)]} onChange={(body: Body) => set({ body })} /></span></Row>
      <Row label="Price is per"><Choice label="Price is per" value={usual.per} options={[['', 'Not said'], ...PERS.map(p => [p, PER_NAMES[p]] as const)]} onChange={(per: Per | '') => set({ per })} /></Row>
      <Row label="Sizes are in"><Choice label="Sizes are in" value={usual.unit} options={[['in', 'inches'], ['cm', 'centimetres'], ['mm', 'millimetres']]} onChange={(unit: Usual['unit']) => set({ unit })} /></Row>
    </fieldset>
    {read && <>{read.warnings.map(w => <p key={w} className="caution">{w}</p>)}
      {old && (change || moves) && <p className="kept-now">Since the list of {day(old.read)}: {[change && `${change.fresh.length} new, ${change.gone.length} gone`, moves && (moves.up + moves.down ? `${moves.up} prices up, ${moves.down} down, ${moves.middle > 0 ? '+' : ''}${moves.middle}% in the middle` : 'no price moved')].filter(Boolean).join('; ')}.</p>}
      <div className="tabs" role="group" aria-label="Rows to show">{SHOWN.filter(([k]) => k === 'all' || count(k)).map(([k, w]) => <button key={k} aria-pressed={show === k} onClick={() => { setShow(k); setMost(PAGE); }}>{w} <small>{count(k)}</small></button>)}</div></>}
    <div className="read-list"><table aria-label="What was read">
      <thead><tr><th>Read as</th>{layout.columns.map((f, c) => <th key={c}><Choice label={`Column ${layout.heads[c] || c + 1}`} value={f} options={[['', 'Not used'], ...FIELDS.map(x => [x, FIELD_NAMES[x]] as const)]} onChange={(x: Field | '') => column(c, x)} /><small>{layout.heads[c] || ' '}</small></th>)}</tr></thead>
      <tbody>{rows.slice(0, most).map(r => <tr key={r.n} className={`is-${by.get(r.n)?.state ?? "none"}`}><td><State r={by.get(r.n)} at={r.at} /></td>{read && !by.has(r.n) ? <td colSpan={layout.columns.length} className="between">{r.cells.filter(Boolean).join('  ')}</td> : layout.columns.map((f, c) => <td key={c} className={f ? '' : 'unused'}><input type="text" aria-label={`${layout.heads[c] || `Column ${c + 1}`}, ${r.at}`} value={r.cells[c] ?? ''} size={Math.max(4, Math.min(34, (r.cells[c] ?? '').length))} onChange={e => cell(r.n, c, e.target.value)} /></td>)}</tr>)}</tbody>
    </table></div>
    {rows.length > most && <button onClick={() => setMost(most + PAGE * 4)}>Show more ({rows.length - most})</button>}
    <p className="hint">Above each column is what it was taken for: change it there. A cell can be corrected here; the file stays as it is. What the list does not say, such as whether a tile suits a shower floor, stays “not stated”.</p>
  </section>;
}
const WORDS = { new: 'New', known: 'Has it', out: 'Left out' } as const;
function State({ r, at }: { r: Read | undefined; at: string }) {
  if (!r) return <small>{at}</small>;
  return <><b>{WORDS[r.state]}</b> {r.state !== 'out' && <span>{r.name}{r.price && <em> {r.price.amount.toFixed(2)} per {r.price.per === 'pack' ? 'pack' : PER_NAMES[r.price.per]}</em>}</span>}{r.why && <small className="caution">{r.why}</small>}</>;
}
