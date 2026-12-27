// Fixtures and glass: pick a metal, see every place the space has with a real product in it, swap by picture, and put it all into the job at once.
import { useMemo, useState } from 'react';
import { calledFor, chooseFixtures, FAMILIES, FAMILY_COLORS, familyOf, finishesOf, finishIn, fixtureProblems, keyOf, schedule, SLOTS, startWish, type Family, type FixtureLine, type FixturePlan, type SlotId, type Wish } from '../core/fixtures.ts';
import type { Job } from '../core/job.ts';
import { pipesToTile, pipeWords } from '../core/pipes.ts';
import { overRim, toRim as rimmed } from '../install/torim.ts';
import { formatLength } from '../core/units.ts';
import type { Catalog } from '../core/products.ts';
import { workGroups } from '../core/amounts.ts';
import { plural } from '../core/words.ts';
import { standAtWall } from '../view/stage.ts';
import { useCatalog } from './catalog.ts';
import { Choice, Row, TextInput } from './fields.tsx';
import { GlassPart } from './GlassPart.tsx';
import { ProductArt } from './ProductArt.tsx';
import { TapePart } from './TapePart.tsx';

const GROUPS = ['Shower', 'Bath', 'Kitchen'] as const;

/** Every other product for a place as a picture, and the finishes of the one that is chosen. */
function Swap({ l, catalog, finish, onPick }: { l: FixtureLine; catalog: Catalog; finish: Family; onPick: (product: string, item: string) => void }) {
  const ids = [...new Set([...l.product ? [l.product.id] : [], ...l.others.map(o => o.product)])], products = ids.map(id => catalog.products.find(p => p.id === id)!);
  return <div className="swaps">
    {l.product && l.product.items.length > 1 && <div className="metals small" role="group" aria-label={`Finish: ${l.does}`}>{l.product.items.map(i => <button key={keyOf(i)} aria-pressed={i === l.item} onClick={() => onPick(l.product!.id, keyOf(i))}><i style={{ background: i.color ?? FAMILY_COLORS[familyOf(i.name) ?? 'white'] }} />{i.name}</button>)}</div>}
    {products.length > 1 && <div className="tray">{products.map(p => { const i = p === l.product ? l.item! : p.items.find(i => finishIn(i, finish)) ?? p.items[0]; return <button key={p.id} aria-pressed={p === l.product} onClick={() => onPick(p.id, keyOf(i))}><ProductArt p={p} items={[i]} /><span><small>{p.maker}</small><b>{p.name}</b><small className={!SLOTS_OWN(l.slot) && !finishIn(i, finish) ? 'caution' : ''}>{SLOTS_OWN(l.slot) ? i.name : finishIn(i, finish) ?? finishesOf(i.name)[0]}</small></span></button>; })}</div>}
  </div>;
}
const SLOTS_OWN = (id: SlotId) => 'own' in SLOTS[id];

export function FixturesView({ job, onEdit, onClose }: { job: Job; onEdit: (patch: Partial<Job>) => void; onClose: () => void }) {
  const { catalog, problem } = useCatalog(), [wish, setWish] = useState(() => startWish(job)), [open, setOpen] = useState<SlotId | ''>(''), [toRim, setToRim] = useState(false), [toTile, setToTile] = useState(false), set = (patch: Partial<Wish>) => setWish({ ...wish, ...patch });
  const made = useMemo((): FixturePlan | string | null => { if (!catalog) return null; try { return chooseFixtures(job, catalog, wish, standAtWall); } catch (e) { return (e as Error).message; } }, [catalog, job, wish]);
  // What can be put right in the drawing once the fixtures are known, each only when ticked.
  const over = made && typeof made !== 'string' ? overRim(made.job) : null;
  const done = useMemo((): { job: Job; piped: ReturnType<typeof pipesToTile>; problem: string } | null => {
    if (!made || typeof made === 'string') return null;
    let next = made.job, problem = ''; if (toRim) try { next = rimmed(next); } catch (e) { problem = (e as Error).message; }
    const piped = pipesToTile(next); return { job: toTile && piped ? piped.job : next, piped, problem };
  }, [made, toRim, toTile]);
  const walls = useMemo(() => (workGroups(job).groups.get('wet-walls') ?? []).filter(s => s.type === 'wall'), [job]), called = useMemo(() => calledFor(job), [job]);
  if (problem) return <p className="problem empty" role="alert">The catalog could not be read. {problem}</p>;
  if (!made || !done || !catalog) return <p className="empty">Loading the catalog</p>;
  if (typeof made === 'string') return <p className="problem empty" role="alert">The fixtures could not be chosen. {made} <button onClick={() => setWish(startWish({ ...job, parts: job.parts.filter(p => !p.fixture) }))}>Start again</button></p>;
  const { lines, warnings, more } = made, makers = [...new Set(catalog.products.filter(p => p.kind === 'valve-trim' || p.kind === 'shower-set' || p.kind === 'faucet').map(p => p.maker))].sort(), taken = lines.filter(l => l.part), missing = lines.filter(l => !l.product && !l.skipped && !l.inBox), rows = new Map(schedule(done.job).map(r => [r.part.id, r])), has = job.parts.some(p => p.fixture);
  const box = (l: FixtureLine) => l.product?.kind === 'shower-set' ? lines.filter(x => x.inBox === l.product!.name).map(x => SLOTS[x.slot].does.toLowerCase()) : [];
  /** Once the tile runs to the rim, what was said about it no longer holds. */
  const checkOf = (l: FixtureLine) => l.rim && toRim && !overRim(done.job) ? l.check.replace(l.rim, '').trim() : l.check;
  /** Another finish, maker or style starts from the app's own choices again. */
  const anew = (patch: Partial<Wish>) => set({ ...patch, picks: [] });
  const pick = (slot: SlotId, product: string, item: string) => set({ picks: [...wish.picks.filter(x => x.slot !== slot && !(slot === 'valve' && x.slot === 'rough-valve' || slot === 'diverter' && x.slot === 'diverter-valve')), { slot, product, item }] });
  return <div className="build fixtures">
    <section aria-label="What you want">
      <button className="bare" onClick={onClose}>← Materials</button>
      <h2>Which metal</h2>
      <div className="metals" role="group" aria-label="Metal">{(Object.keys(FAMILIES) as Family[]).filter(f => f !== 'white').map(f => <button key={f} aria-pressed={wish.finish === f} onClick={() => anew({ finish: f })}><i style={{ background: FAMILY_COLORS[f] }} />{FAMILIES[f]}</button>)}</div>
      <h2>Whose, and what style</h2>
      <Row label="Maker"><Choice label="Maker of the fixtures" value={wish.maker} options={[['', 'Any'], ...makers.map(m => [m, m] as const)]} onChange={maker => anew({ maker })} /></Row>
      <Row label="Style"><TextInput label="Style of the fixtures" optional placeholder="traditional, modern, rain" value={wish.like} onChange={like => anew({ like })} /></Row>
      {walls.length > 0 && called.includes('valve') && <><h2>On the wall</h2>
        <Row label="Valve on"><Choice label="Wall for the valve" value={wish.wall} options={[['', 'Where it suits'], ...walls.map(s => [s.id, s.name] as const)]} onChange={wall => set({ wall })} /></Row>
        <label className="tick"><input type="checkbox" checked={wish.holes} onChange={e => set({ holes: e.target.checked })} /> Cut their holes in the tile</label></>}
      {more.length > 0 && <><h2>Add</h2><div className="adds">{more.map(s => <button key={s} onClick={() => set({ add: [...wish.add, s] })}>+ {SLOTS[s].does}</button>)}</div></>}
      <p className="hint">Heights are starting points of our own. Drag a fitting in the 3D view, then come back here to move its hole along. The plumber and the local code decide what may be used.</p>
      <div className="put"><button className="main" disabled={!taken.length} onClick={() => { onEdit(done.job); onClose(); }}>{has ? 'Change the fixtures' : 'Put them all into the job'}</button><small>{plural(taken.length, 'product')}{missing.length ? `, ${missing.length} still to find` : ''}. Undo takes it back.</small></div>
    </section>
    <section aria-label="Fixtures">
      <TapePart job={job} onEdit={onEdit} />
      {!lines.length && <p className="empty">Nothing here calls for fixtures yet. Build a shower or tub surround, put a sink or toilet in the room under 3D view, or add a place on the left.</p>}
      {[...warnings, ...fixtureProblems(done.job).map(x => x.text), ...done.problem ? [done.problem] : []].map(x => <p key={x} className="caution">{x}</p>)}
      {made.notes.map(x => <p key={x} className="hint">{x}</p>)}
      {over && <label className="tick suit"><input type="checkbox" checked={toRim} onChange={e => setToRim(e.target.checked)} /> <span>Run the tile {over.rim < over.foot ? 'down' : 'up'} to the rim of this tub, {formatLength(over.rim, job.units)} above the floor<small>Rows, niche and pipes stay where they are; the lowest cuts change.</small></span></label>}
      {done.piped && <label className="tick suit"><input type="checkbox" checked={toTile} onChange={e => setToTile(e.target.checked)} /> <span>Move the pipes to suit the tile: {plural(done.piped.was, 'narrow piece')} beside their holes {done.piped.was === 1 ? 'becomes' : 'become'} {done.piped.now || 'none'}<small>{pipeWords(job, done.piped.moved)}. Only when they are not in the wall yet.</small></span></label>}
      {GROUPS.map(g => { const own = lines.filter(l => SLOTS[l.slot].group === g && !l.inBox); return own.length > 0 && <div key={g} className="roles"><h3>{g}</h3>{own.map(l => { const r = rows.get(l.part); return <div key={l.slot} className={l.skipped ? 'fixture off' : 'fixture'} data-slot={l.slot}>
        {l.product ? <ProductArt p={l.product} items={[l.item!]} /> : <span className="drawn none" />}
        <div className="what"><small>{l.does}</small>{l.product ? <><b>{l.product.maker} {l.product.name}</b><span>{l.finish}{l.item!.sku && <small> Item {l.item!.sku}</small>}</span>{box(l).length > 0 && <small>In the box: {box(l).join(', ')}</small>}</> : <b className="caution">Nothing found</b>}</div>
        <div className="why">{!l.skipped && <>{l.why && <small>{l.why}</small>}{r?.where && <small>{r.where}</small>}{(r?.hole || r?.depth) && <small>{[r.hole && `Hole ${r.hole}.`, r.depth && `Depth from the finished tile: ${r.depth}.`].filter(Boolean).join(' ')}</small>}{r?.notes && <small>{r.notes}</small>}{checkOf(l) && <small className="caution">{checkOf(l)}</small>}</>}</div>
        <div className="do">{!l.skipped && (l.others.length > 0 || (l.product?.items.length ?? 0) > 1) && <button aria-expanded={open === l.slot} onClick={() => setOpen(open === l.slot ? '' : l.slot)}>{open === l.slot ? 'Close' : 'Swap'}</button>}
          <button className="bare" onClick={() => { const gone = l.skipped ? wish.without.filter(x => x !== l.slot) : [...wish.without, l.slot]; setOpen(''); called.includes(l.slot) ? set({ without: gone }) : set({ add: wish.add.filter(x => x !== l.slot), picks: wish.picks.filter(x => x.slot !== l.slot) }); }}>{l.skipped ? 'Use it' : 'Leave out'}</button></div>
        {open === l.slot && !l.skipped && <Swap l={l} catalog={catalog} finish={wish.finish} onPick={(p, i) => pick(l.slot, p, i)} />}
      </div>; })}</div>; })}
      {lines.length > 0 && <p className="hint">Each product, number and size was read on its maker’s or a seller’s page, which stands with it on the buying list. Pictures are our own drawings, not the products’. Supply lines, stops, drains and fastenings are not on this list unless it says so.</p>}
      <GlassPart job={job} onEdit={onEdit} />
    </section>
  </div>;
}
