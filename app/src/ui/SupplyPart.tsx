// Orders to suppliers under the buying list: tick what goes to one supplier, send the sheet yourself, and check in what comes, with its shade lot.
import { useEffect, useMemo, useState } from 'react';
import type { Job, SupplyOrder } from '../core/job.ts';
import { byPiece, checkIn, hereOf, isLate, many, needsOf, once, pieceOf, SHELVES, stateOf, supplyOf, supplyText, waitingOf, wantsLot, withoutSupply, withSupply, writeSupply, type Shelf } from '../core/supply.ts';
import type { JobTakeoff } from '../core/takeoff.ts';
import { plural } from '../core/words.ts';
import { supplyHtml } from '../install/supplySheet.ts';
import { Choice, DayInput, NumberInput, Row, TextInput, Words } from './fields.tsx';
import { atHome, listJobs } from './home.ts';
import { Icon } from './icons.tsx';
import { ReturnLine, ReturnPart } from './ReturnPart.tsx';
import { PaperActions } from './PdfButtons.tsx';
import { today } from './today.ts';
import './supply.css';

const STATE = { written: 'Not sent yet', sent: 'On its way', part: 'Partly here', came: 'All here' } as const;

export function SupplyPart({ job, list, onEdit }: { job: Job; list: Pick<JobTakeoff, 'items' | 'parts'>; onEdit: (patch: Partial<Job>) => void }) {
  const needs = useMemo(() => needsOf(job, list), [list]), { open, says } = useMemo(() => supplyOf(job, needs), [needs, job.supply]), orders = job.supply ?? [], [shown, setShown] = useState<string | null>(null), on = orders.find(o => o.id === shown), able = open.filter(n => !n.loose);
  return <section className="supply" id="supplier-orders" aria-label="Orders to suppliers">
    <h2>Orders to suppliers</h2>
    <p className="hint">{!orders.length ? 'Tick what goes to one supplier and write the order. You send it; the app sends nothing. When it comes, check it in here with the shade lot from the boxes.' : able.length ? `${plural(able.length, 'line')} of the list ${able.length === 1 ? 'is' : 'are'} not ordered yet.` : 'Everything on the list is ordered.'}</p>
    {says.length > 0 && <ul className="says">{says.map(s => <li key={s} className="caution">{s}</li>)}</ul>}
    {orders.length > 0 && <div className="supply-orders">{orders.map(o => { const state = stateOf(o), late = isLate(o, today()); return <button key={o.id} aria-pressed={o === on} onClick={() => setShown(o === on ? null : o.id)}><span className={`stamp ${late ? 'late' : state}`}>{late ? 'Late' : STATE[state]}</span><b>{o.to}</b><small>Order {o.number}, {plural(o.lines.length, 'line')}{o.need ? `, needed by ${o.need}` : ''}</small></button>; })}</div>}
    <ReturnLine job={job} list={list} needs={needs} />
    {on && <OneOrder key={on.id} job={job} order={on} list={list} needs={needs} onEdit={onEdit} onRemove={() => { if (confirm(`Remove order ${on.number} to ${on.to}?`)) { setShown(null); onEdit({ supply: withoutSupply(job, on.id) }); } }} />}
    {open.length > 0 && <NewOrder key={orders.length} job={job} needs={needs} open={open} onWrite={o => { onEdit({ supply: withSupply(job, o) }); setShown(o.id); }} />}
  </section>;
}

/** How it stands, over the long list, with the way down to it. */
export function SupplyLine({ job, list }: { job: Job; list: Pick<JobTakeoff, 'items' | 'parts'> }) {
  const { open, due, says } = useMemo(() => supplyOf(job, needsOf(job, list)), [list, job.supply]), orders = job.supply ?? [], late = orders.filter(o => isLate(o, today())), able = open.filter(n => !n.loose).length;
  return <p className="to-orders"><span>{!orders.length ? 'Nothing is ordered yet.' : [able ? `${plural(able, 'line')} not ordered yet` : 'All ordered', due.length ? `${plural(due.length, 'line')} still to come` : 'nothing on its way'].join(', ') + '.'}{late.length > 0 && <b className="problem"> Late: {late.map(o => o.to).join(', ')}.</b>}{says.length > 0 && <b className="caution"> {plural(says.length, 'thing')} to look at.</b>}</span>
    <button onClick={() => document.getElementById('supplier-orders')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>{orders.length ? 'Orders and deliveries' : 'Order from suppliers'}</button></p>;
}

function OneOrder({ job, order: o, list, needs, onEdit, onRemove }: { job: Job; order: SupplyOrder; list: Pick<JobTakeoff, 'items' | 'parts'>; needs: ReturnType<typeof needsOf>; onEdit: (patch: Partial<Job>) => void; onRemove: () => void }) {
  const put = (patch: Partial<SupplyOrder>) => onEdit({ supply: withSupply(job, { ...o, ...patch }) }), [now, setNow] = useState<Record<string, number>>({}), [lots, setLots] = useState<Record<string, string>>({}), [copied, setCopied] = useState(''), waiting = o.lines.filter(l => hereOf(o, l) < l.count), some = o.lines.some(l => now[l.key]), [broken, setBroken] = useState<Record<string, number>>({}), [swap, setSwap] = useState(false), [problem, setProblem] = useState(''), breaks = (l: SupplyOrder['lines'][number]) => byPiece(job, l) || wantsLot(l, job), hurt = waiting.some(l => now[l.key] && broken[l.key]);
  const take = () => { setProblem(''); try { const { supply, site } = checkIn(job, o.id, o.lines.filter(l => now[l.key]).map(l => ({ key: l.key, count: now[l.key], lot: lots[l.key], broken: broken[l.key] })), today(), swap); onEdit({ supply, site }); setNow({}); setLots({}); setBroken({}); } catch (e) { setProblem((e as Error).message); } };
  return <div className="one-order" role="group" aria-label={`Order ${o.number}`}>
    <div className="actions"><PaperActions job={job} html={() => supplyHtml(job, o)} what="order" file={`order-${o.number}`} /><button onClick={() => navigator.clipboard.writeText(supplyText(job, o)).then(() => setCopied('Copied. Paste it into a mail or message.'), () => setCopied('This browser does not let the app copy. Save the PDF instead.'))}>Copy as text</button>
      {o.sent ? <button onClick={() => put({ sent: null })}>Sent {o.sent}: take back</button> : <button onClick={() => put({ sent: today() })}>I sent it</button>}</div>
    {copied && <p className="hint" role="status">{copied}</p>}
    <div className="facts"><Row label="Supplier"><TextInput label="Supplier" value={o.to} onChange={to => put({ to })} /></Row><Row label="Needed by"><DayInput label="Needed by" value={o.need ?? ''} onChange={need => put({ need })} /></Row>
      <label className="long">Deliver to<Words label="Deliver to" rows={2} value={o.ship} placeholder="Address of the site, or picked up by you" onChange={ship => put({ ship })} /></label><label className="long">Note<Words label="Note on the order" rows={2} value={o.note} placeholder="Call before delivery, for example" onChange={note => put({ note })} /></label></div>
    <table><thead><tr><th>What</th><th>Ordered</th><th>Here</th>{waiting.length > 0 && <><th>Came now</th><th>Shade lot on the box</th><th>Broken in it</th></>}</tr></thead><tbody>{o.lines.map(l => { const came = hereOf(o, l), left = l.count - came, had = [...new Set(l.came.map(c => c.lot).filter(Boolean))]; return <tr key={l.key} className={left <= 0 ? 'here' : ''}>
      <td><b>{l.name}</b><small>{[l.maker, l.sku && `item ${l.sku}`].filter(Boolean).join(', ')}</small></td><td>{l.count} {l.count === 1 ? l.unit : many(l.unit)}</td><td>{came ? <>{came}{left <= 0 && <Icon name="good" />}</> : ''}{waitingOf(o, l.key) > 0 && <small>{plural(waitingOf(o, l.key), pieceOf(job, l.key))} of it to be replaced</small>}{had.length > 0 && <small>lot {had.join(', ')}</small>}</td>
      {waiting.length > 0 && (left > 0 ? <><td className="have"><NumberInput label={`Came now: ${l.name}`} min={0} max={1e6} value={now[l.key] ?? 0} onChange={n => setNow(x => ({ ...x, [l.key]: n }))} /></td><td>{wantsLot(l, job) ? <input aria-label={`Lot: ${l.name}`} value={lots[l.key] ?? ''} placeholder="shade, caliber" onChange={e => setLots(x => ({ ...x, [l.key]: e.target.value }))} /> : null}</td><td className="broken">{breaks(l) && now[l.key] ? <><NumberInput label={`Broken: ${l.name}`} min={0} max={1e6} value={broken[l.key] ?? 0} onChange={n => setBroken(x => ({ ...x, [l.key]: n }))} /><small>{byPiece(job, l) ? plural(2, pieceOf(job, l.key)).slice(2) : many(l.unit)}</small></> : null}</td></> : <td colSpan={3} />)}</tr>; })}</tbody></table>
    {hurt && <div className="facts"><Row label="For broken"><Choice label="What you get for the broken ones" value={swap ? 'swap' : 'credit'} options={[['credit', 'A credit'], ['swap', 'New ones in their place']]} onChange={v => setSwap(v === 'swap')} /></Row></div>}{problem && <p className="problem" role="alert">{problem}</p>}
    <div className="actions">{waiting.length > 0 && <><button onClick={() => setNow(Object.fromEntries(waiting.map(l => [l.key, l.count - hereOf(o, l)])))}>All of it came</button><button className="main" disabled={!some} onClick={take}>Check it in</button></>}
      {!o.lines.some(l => l.came.length) ? <button onClick={onRemove}>Remove this order</button> : !o.back?.length && <button onClick={() => { if (confirm('Undo everything that was checked in on this order?')) put({ lines: o.lines.map(l => ({ ...l, came: [] })) }); }}>Undo the check-in</button>}</div>
    <ReturnPart job={job} order={o} list={list} needs={needs} onEdit={onEdit} />
  </div>;
}

function NewOrder({ job, needs, open, onWrite }: { job: Job; needs: ReturnType<typeof needsOf>; open: ReturnType<typeof supplyOf>['open']; onWrite: (o: SupplyOrder) => void }) {
  const [to, setTo] = useState(''), [need, setNeed] = useState(job.plan?.start ?? ''), [ticked, setTicked] = useState<string[]>([]), [problem, setProblem] = useState(''), shelves = (Object.keys(SHELVES) as Shelf[]).filter(s => open.some(n => n.shelf === s));
  const [others, setOthers] = useState<string[]>([]); // whom the other jobs in the folder ordered from; without a folder, or when it does not answer, none are offered
  useEffect(() => { let on = true; void atHome().then(yes => yes ? listJobs() : []).then(jobs => { if (on) setOthers(jobs.flatMap(j => j.suppliers)); }, () => {}); return () => { on = false; }; }, []);
  const flip = (keys: string[], yes: boolean) => setTicked(t => yes ? [...new Set([...t, ...keys])] : t.filter(k => !keys.includes(k)));
  return <details className="new-order" open={!job.supply?.length}><summary>Write an order</summary>
    {shelves.map(s => { const here = open.filter(n => n.shelf === s), keys = here.filter(n => !n.loose).map(n => n.key), all = keys.length > 0 && keys.every(k => ticked.includes(k)); return <fieldset key={s}><legend><label className="tick"><input type="checkbox" checked={all} disabled={!keys.length} onChange={e => flip(keys, e.target.checked)} /> <b>{SHELVES[s]}</b></label></legend>
      {here.map(n => <label key={n.key} className="tick line"><input type="checkbox" checked={ticked.includes(n.key)} disabled={!!n.loose} onChange={e => flip([n.key], e.target.checked)} /><span><b>{n.name}</b><small>{[n.maker, n.sku && `item ${n.sku}`].filter(Boolean).join(', ')}{n.loose && <em className="caution"> {n.loose}</em>}</small></span>{!n.loose && <span className="count">{n.missing} {n.missing === 1 ? n.unit : many(n.unit)}{n.ordered > 0 && <small>{n.ordered} ordered</small>}</span>}</label>)}</fieldset>; })}
    <div className="facts"><Row label="Supplier"><input aria-label="Order from" list="suppliers" value={to} placeholder="Tile showroom, for example" onChange={e => setTo(e.target.value)} /></Row><datalist id="suppliers">{once([...(job.supply ?? []).map(o => o.to), ...others, ...open.map(n => n.maker)]).map(m => <option key={m} value={m} />)}</datalist>
      <Row label="Needed by"><DayInput label="Order needed by" value={need} onChange={setNeed} /></Row></div>
    <button className="main" disabled={!ticked.length || !to.trim()} onClick={() => { try { onWrite(writeSupply(job, { to, on: today(), take: needs.filter(n => ticked.includes(n.key)).map(n => ({ key: n.key })), need: need || null }, needs)); } catch (e) { setProblem((e as Error).message); } }}>Write the order{ticked.length ? `, ${plural(ticked.length, 'line')}` : ''}</button>
    {problem && <p className="problem" role="alert">{problem}</p>}
  </details>;
}
