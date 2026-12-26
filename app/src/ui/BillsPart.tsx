import { useEffect, useMemo, useState } from 'react';
import { usual } from './usual.ts';
import { listJobs } from './home.ts';
import { account, BILL_KINDS, billState, depositOf, openOn, paidOn, unbilledOrders, withBill, withoutBill, writeBill, type BillKind } from '../core/bills.ts';
import { newId, type Bill, type Job } from '../core/job.ts';
import { money, plural } from '../core/words.ts';
import { Choice, DayInput, NumberInput, Row, TextInput, Words } from './fields.tsx';
import { dayOf, today } from './today.ts';

const inDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return dayOf(d); };

/** What is billed of the agreed total, and what was paid. */
export function BillsPart({ job, shown, onShow, onEdit }: { job: Job; shown: string | null; onShow: (id: string | null) => void; onEdit: (patch: Partial<Job>) => void }) {
  const bills = (job.bills ?? []).toSorted((a, b) => a.number - b.number), a = useMemo(() => account(job), [job.approvals, job.orders, job.bills]), cash = (n: number) => n < 0 ? `−${money(-n, job.currency)}` : money(n, job.currency), put = (b: Bill) => onEdit({ bills: withBill(job, b) });
  const loose = useMemo(() => unbilledOrders(job), [job.approvals, job.orders, job.bills]), open = bills.find(b => b.id === shown);
  if (a.agreed === null && !bills.length) return null;
  return <><h2>Invoices</h2>
    <div className="orders" role="group" aria-label="Invoices">
      {bills.map(b => { const state = billState(b, today()); return <div key={b.id} className={b === open ? 'order-line on' : 'order-line'}><button className="bare" aria-pressed={b === open} onClick={() => onShow(b === open ? null : b.id)}><span>{b.text}</span><small className={state === 'late' ? 'problem' : ''}>{b.name}, {state === 'paid' ? b.amount < 0 ? 'credit' : 'paid' : `${cash(openOn(b))} open${b.due ? `, ${state === 'late' ? 'was due' : 'due'} ${b.due}` : ''}`}</small></button><b>{cash(b.amount)}</b></div>; })}
      {a.agreed !== null && <div className="order-line sum"><span>{!a.left ? 'All is billed' : a.left < 0 ? 'Billed above the agreed total' : 'Still to be billed'}</span><b>{cash(Math.abs(a.left ?? 0))}</b></div>}
      {bills.length > 0 && <div className="order-line sum"><span>Billed and not paid</span><b>{cash(a.open)}</b></div>}
    </div>
    {open && <OpenBill key={open.id} bill={open} currency={job.currency} onPut={put} onRemove={() => { if (confirm(`Remove invoice ${open.name}?`)) { onShow(null); onEdit({ bills: withoutBill(job, open.id) }); } }} />}
    <NewBill key={bills.length} job={job} deposit={!bills.length ? depositOf(job) : 0} change={loose.length > 0} agreed={a.agreed !== null} left={!!a.left} onAdd={b => { put(b); onShow(b.id); }} />
  </>;
}

function OpenBill({ bill: b, currency, onPut, onRemove }: { bill: Bill; currency: string; onPut: (b: Bill) => void; onRemove: () => void }) {
  const [on, setOn] = useState(today), [amount, setAmount] = useState(() => Math.max(0, openOn(b))), [how, setHow] = useState(''), set = (patch: Partial<Bill>) => onPut({ ...b, ...patch }), rest = openOn(b), [kept, setKept] = useState<string | null>(null), [failed, setFailed] = useState('');
  useEffect(() => { let on = true; const look = () => void usual.read().then(u => { if (on) setKept(u.payTo ?? ''); }, () => {}); look(); const stop = usual.hear(look); return () => { on = false; stop(); }; }, []);
  return <div className="approval" role="group" aria-label={`Invoice ${b.name}`}>
    <Row label="Number"><TextInput label="Invoice number" value={b.name} onChange={name => set({ name })} /></Row>
    <Row label="Due"><DayInput label="Invoice due" value={b.due ?? ''} onChange={due => set({ due })} /></Row>
    <label className="long">What it is for<Words label="What it is for" rows={2} value={b.text} onChange={text => set({ text: text.trim() || b.text })} /></label>
    <label className="long">How to pay<Words label="How to pay" rows={2} value={b.note} placeholder="Check to, bank details, card fee" onChange={note => set({ note })} /></label>
    {kept !== null && b.note.trim() && (kept === b.note.trim() ? <p className="hint">The first invoice of every new job says the same.</p> : <p><button onClick={() => void usual.change(was => ({ ...was, payTo: b.note.trim() })).then(u => { setKept(u.payTo ?? ''); setFailed(''); }, e => setFailed(`Not kept. ${(e as Error).message}`))}>Say this on every job’s invoices</button></p>)}{failed && <p className="problem" role="alert">{failed}</p>}
    {b.paid.map(p => <div key={p.id} className="order-line"><span>Paid {p.on}{p.how && <small>{p.how}</small>}</span><b>{money(p.amount, currency)}</b><button className="bare" aria-label={`Remove the payment of ${p.on}`} onClick={() => set({ paid: b.paid.filter(x => x !== p) })}>×</button></div>)}
    {rest >= 0.005 ? <><h3>They paid</h3>
      <Row label="Day"><DayInput label="Paid on" value={on} onChange={setOn} /></Row>
      <Row label="Amount"><NumberInput label="Amount paid" min={0} max={1e8} value={amount} onChange={setAmount} /></Row>
      <Row label="How"><input aria-label="How it was paid" placeholder="check 1042, for example" value={how} onChange={e => setHow(e.target.value)} /></Row>
      <button className="main" disabled={!amount || !on} onClick={() => { const now = { ...b, paid: [...b.paid, { id: newId('paid', b.paid.map(p => p.id)), on, amount, how: how.trim() }] }; onPut(now); setAmount(Math.max(0, openOn(now))); setHow(''); }}>Record the payment</button></>
      : paidOn(b) > b.amount && b.amount > 0 && <p className="caution">{money(paidOn(b) - b.amount, currency)} more was paid than billed.</p>}
    {!b.paid.length && <p><button onClick={onRemove}>Remove this invoice</button></p>}
  </div>;
}

function NewBill({ job, deposit, change, agreed, left, onAdd }: { job: Job; /** Percent agreed. */ deposit: number; change: boolean; agreed: boolean; left: boolean; onAdd: (b: Bill) => void }) {
  const loose = unbilledOrders(job), first: BillKind = deposit ? 'deposit' : change ? 'change' : !agreed ? 'other' : !job.bills?.length ? 'deposit' : 'progress';
  const [kind, setKind] = useState<BillKind>(first), [by, setBy] = useState<'percent' | 'amount'>(agreed ? 'percent' : 'amount'), [much, setMuch] = useState(deposit || 30), [order, setOrder] = useState(loose[0]?.id ?? ''), [text, setText] = useState(''), [due, setDue] = useState(14), [problem, setProblem] = useState('');
  const kinds = (Object.keys(BILL_KINDS) as BillKind[]).filter(k => (k !== 'change' || change) && (k !== 'final' || agreed && left) && (agreed || k === 'other')), free = kind !== 'final' && kind !== 'change';
  return <details open={!job.bills?.length && deposit > 0}><summary>Write an invoice</summary>
    <Row label="For"><Choice label="Invoice for" value={kind} options={kinds.map(k => [k, BILL_KINDS[k]] as const)} onChange={setKind} /></Row>
    {kind === 'change' && loose.length > 1 && <Row label="Which"><Choice label="Which change order" value={order} options={loose.map(o => [o.id, `${o.number}. ${o.title || money(o.amount, job.currency)}`] as const)} onChange={setOrder} /></Row>}
    {free && <Row label="How much"><span className="much"><NumberInput label="How much to bill" min={-1e8} max={1e8} value={much} onChange={setMuch} /><Choice label="Billed as" value={by} options={agreed ? [['percent', '% of the total'], ['amount', job.currency]] : [['amount', job.currency]]} onChange={setBy} /></span></Row>}
    {kind !== 'change' && <Row label="Words"><input aria-label="Words of the invoice" placeholder={kind === 'progress' ? 'Shower tiled, for example' : BILL_KINDS[kind]} value={text} onChange={e => setText(e.target.value)} /></Row>}
    <Row label="Due in, days"><NumberInput label="Due in, days" min={0} max={365} value={due} onChange={setDue} /></Row>
    <button className="main" onClick={async () => { setProblem(''); const taken = await listJobs().then(all => all.filter(j => j.id !== job.id).flatMap(j => j.invoices), () => [] /* opened without the jobs folder */); const { payTo } = await usual.read().catch(() => ({ payTo: undefined })); try { onAdd(writeBill(job, { taken, payTo, kind, on: today(), due: inDays(due), text, ...kind === 'change' ? { order } : {}, ...free ? { [by]: much } : {} })); } catch (e) { setProblem((e as Error).message); } }}>Write it</button>
    {problem && <p className="problem" role="alert">{problem}</p>}
    <p className="hint">{plural(job.bills?.length ?? 0, 'invoice')} so far. The final bill takes what is left. The tax is split evenly over them: ask your accountant whether that is right where you work.</p>
  </details>;
}
