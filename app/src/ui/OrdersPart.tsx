import { useMemo, useState } from 'react';
import { backTo } from '../core/approve.ts';
import { newId, type Job, type Order } from '../core/job.ts';
import { agreedOf, dayWordsOf, draft, isBehind, signed, withExtras, withOrder, withoutOrder, writeOrder, type Asked, type Draft } from '../core/orders.ts';
import { money, plural } from '../core/words.ts';
import { DayInput, NumberInput, Row, TextInput, Words } from './fields.tsx';
import { today } from './today.ts';

/** What changed after the client agreed, written down with its price, and their yes or no to it. */
export function OrdersPart({ job, shown, onShow, onEdit }: { job: Job; shown: string | null; onShow: (id: string | null) => void; onEdit: (patch: Partial<Job>) => void }) {
  const agreed = useMemo(() => agreedOf(job), [job.approvals, job.orders]), open = agreed?.waiting ?? null, [problem, setProblem] = useState('');
  // Everything a price or a day comes from. Titles and notes of an order are not in it, so typing them stays quick.
  const from = [job.surfaces, job.materials, job.layers, job.stock, job.onHand, job.parts, job.build, job.heat, job.tearout, job.rules, job.offer, job.plan, job.site, job.choices, job.openChoice, job.approvals, agreed?.last.id, open?.hold, open?.extras];
  const { now, broken } = useMemo((): { now: Draft | null; broken: string } => { try { return { now: draft(job, open?.hold ?? true, open?.extras ?? []), broken: '' }; } catch (e) { return { now: null, broken: (e as Error).message }; } }, from);
  const behind = useMemo(() => !!open && !!now && isBehind(open, now), [now, open?.job, open?.amount]);
  const put = (o: Order) => onEdit({ orders: withOrder(job, o) }), attempt = (work: () => void) => { setProblem(''); try { work(); } catch (e) { setProblem((e as Error).message); } };
  const write = (asked: Omit<Asked, 'on'> = {}) => attempt(() => { const o = writeOrder(job, { on: today(), ...asked }); put(o); onShow(o.id); });
  if (!agreed) return <><h2>Change orders</h2><p className="hint">Once the client’s approval is recorded above, a later change is written here with its price, to be signed before the work goes on.</p></>;
  const cash = (n: number) => money(n, job.currency), plus = (n: number) => signed(n, job.currency), others = (job.orders ?? []).filter(o => !agreed.orders.includes(o)), lastYes = agreed.orders.filter(o => o.state === 'agreed').at(-1);
  const line = (o: Order) => <div key={o.id} className={shown === o.id ? 'order-line on' : 'order-line'}><button className="bare" aria-pressed={shown === o.id} onClick={() => onShow(shown === o.id ? null : o.id)}><span>{o.number}. {o.title || 'Change order'}</span><small>{o.state === 'waiting' ? 'waiting for an answer' : `${o.state}${o.settled ? ` by ${o.settled.by}, ${o.settled.on}` : ''}`}</small></button><b className={o.state === 'agreed' ? '' : 'off'}>{plus(o.amount)}</b>
    {o === lastYes && !open && <button className="bare" title="Entered by mistake: it waits for an answer again" onClick={() => put({ ...o, state: 'waiting', settled: null })}>Reopen</button>}</div>;
  return <><h2>Change orders</h2>
    <div className="orders" role="group" aria-label="Change orders">
      {agreed.total !== null && agreed.orders.some(o => o !== open) && <div className="order-line"><span>Agreed on {agreed.contract.on}</span><b>{cash(agreed.contract.total!)}</b></div>}
      {agreed.orders.filter(o => o !== open).map(line)}
      {agreed.total !== null && <div className="order-line sum"><span>Agreed with the client</span><b>{cash(agreed.total)}</b></div>}
    </div>
    {agreed.total === null && <p className="hint">The approval holds no price, so change orders tell only the difference.</p>}
    {broken && <p className="problem">What changed cannot be worked out yet. {broken}</p>}
    {!open && now && (now.nothing ? <p className="hint">Nothing differs from what was agreed.</p> : <div className="approval" role="group" aria-label="Changed since">
      <b>Changed since: {plus(now.cost.amount)}</b><ul className="changes">{now.changes.map((c, i) => <li key={i}>{c}</li>)}</ul>
      <Notes draft={now} hold />
      <button className="main" onClick={() => write()}>Write change order {Math.max(0, ...(job.orders ?? []).map(o => o.number)) + 1}</button> <button title="The design and prices as they were agreed. The site record stays, and Undo takes it back." onClick={() => onEdit(backTo(job, agreed.last))}>Go back to what was agreed</button></div>)}
    {open && <OpenOrder key={open.id} job={job} order={open} draft={now} behind={behind} shown={shown === open.id} onShow={() => onShow(open.id)} onPut={put} onWrite={write} onRemove={() => { if (confirm(`Take change order ${open.number} back? The drawing stays as it is.`)) { onShow(null); onEdit({ orders: withoutOrder(job, open.id) }); } }} />}
    {problem && <p className="problem" role="alert">{problem}</p>}
    {others.length > 0 && <details><summary>{plural(others.length, 'change order')} on an earlier approval</summary>{others.map(line)}</details>}
  </>;
}

/** What to think of before the price goes out. */
function Notes({ draft: d, hold }: { draft: Draft; hold: boolean }) {
  return <>{d.cost.missing.length > 0 && <p className="caution">Not in this price, because no price is entered: {d.cost.missing.join(', ')}.</p>}
    {d.hints.map(h => <p key={h} className="caution">{h}</p>)}
    {hold && d.held.length > 0 && <details><summary>Counted at the agreed prices: {plural(d.held.length, 'price')} changed since</summary><ul className="changes">{d.held.map(h => <li key={h}>{h}</li>)}</ul></details>}
    {d.days.days === null ? <p className="hint">Days: not known. {d.days.why}</p> : d.days.days !== 0 && <p>{dayWordsOf(d.days.days)}</p>}</>;
}

function OpenOrder({ job, order: o, draft: d, behind, shown, onShow, onPut, onWrite, onRemove }: { job: Job; order: Order; draft: Draft | null; behind: boolean; shown: boolean; onShow: () => void; onPut: (o: Order) => void; onWrite: (a: Omit<Asked, 'on'>) => void; onRemove: () => void }) {
  const [by, setBy] = useState(job.client || job.approvals.find(a => a.id === o.contract)?.by || ''), [on, setOn] = useState(today), set = (patch: Partial<Order>) => onPut({ ...o, ...patch }), extras = (list: Order['extras']) => onPut(withExtras(job, o, list));
  const settle = (state: 'agreed' | 'declined') => onPut({ ...o, state, settled: { by: by.trim(), on } });
  return <div className="approval" role="group" aria-label={`Change order ${o.number}`}><b>Change order {o.number}: {signed(o.amount, job.currency)}</b> <small>written {o.on}, waiting for an answer</small>
    {behind && <p className="problem">The drawing or its prices changed after this was written. <button onClick={() => onWrite({})}>Write it again</button></p>}
    {d && !behind && <Notes draft={d} hold={o.hold} />}
    <Row label="Title"><TextInput optional label="Title of the change" placeholder="Niche in the back wall" value={o.title} onChange={title => set({ title })} /></Row>
    <label className="long">Why, or who asked<Words label="Why, or who asked" rows={2} value={o.reason} onChange={reason => set({ reason })} /></label>
    <label className="long">What changes, a line for each<Words label="What changes" rows={Math.min(8, o.changes.length + 1)} value={o.changes.join('\n')} onChange={text => set({ changes: text.split('\n').map(x => x.trim()).filter(Boolean) })} /></label>
    {o.lines.map(l => <div key={l.text} className="order-line"><span>{l.text}{l.detail && <small>{l.detail}</small>}</span><b>{signed(l.amount, job.currency)}</b></div>)}
    {o.extras.map(x => <div key={x.id} className="order-line own"><TextInput label="Added to the change" value={x.text} onChange={text => extras(o.extras.map(y => y === x ? { ...y, text } : y))} /><NumberInput label={`Amount for ${x.text}`} min={-1e8} max={1e8} value={x.amount} onChange={amount => extras(o.extras.map(y => y === x ? { ...y, amount } : y))} /><button className="bare" aria-label={`Remove ${x.text}`} onClick={() => extras(o.extras.filter(y => y !== x))}>×</button></div>)}
    {o.tax !== 0 && <div className="order-line"><span>Tax</span><b>{signed(o.tax, job.currency)}</b></div>}
    <button onClick={() => extras([...o.extras, { id: newId('extra', o.extras.map(x => x.id)), text: 'Extra work', amount: 0 }])}>Add an amount</button>
    <label className="tick" title="Off: the change is priced at what you enter today, for the whole job"><input type="checkbox" checked={o.hold} onChange={e => onWrite({ hold: e.target.checked, ...behind ? {} : { changes: o.changes, days: o.days } })} /> At the prices and rates that were agreed</label>
    <Row label="Days later"><input aria-label="Days later" inputMode="numeric" placeholder="not said" key={String(o.days)} defaultValue={o.days ?? ''} onBlur={e => { const t = e.target.value.trim().replace('−', '-'); if (!t) set({ days: null }); else if (/^-?\d{1,3}$/.test(t)) set({ days: Number(t) }); else e.target.value = String(o.days ?? ''); }} /></Row>
    <label className="long">Words under the price<Words label="Words under the price" rows={2} value={o.note} placeholder="When it is due, for example" onChange={note => set({ note })} /></label>
    <div className="actions">{!shown && <button className="main" onClick={onShow}>See the paper</button>} <button onClick={onRemove}>Take it back</button></div>
    <h3>Their answer</h3>
    <Row label="Who"><input aria-label="Answered by" value={by} onChange={e => setBy(e.target.value)} /></Row>
    <Row label="Day"><DayInput label="Answered on" value={on} onChange={setOn} /></Row>
    <button className={shown ? 'main' : ''} disabled={!by.trim() || behind} onClick={() => settle('agreed')}>They agreed</button> <button disabled={!by.trim()} onClick={() => settle('declined')}>They declined</button>
    <p className="hint">Your note of what was said. The signature is on the paper: keep it.</p>
  </div>;
}
