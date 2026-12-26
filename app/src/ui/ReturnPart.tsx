// What goes back to a supplier, under its order: full boxes that were over, and wrong or broken goods. The sheet for the counter, and the credit when it comes.
import { useMemo, useState } from 'react';
import type { Job, SupplyOrder, SupplyReturn } from '../core/job.ts';
import { mayGoBack } from '../core/result.ts';
import { ableBack, creditsOf, many, replaced, WHY_BACK, withCredit, withoutBack, writeBack, type Need } from '../core/supply.ts';
import type { JobTakeoff } from '../core/takeoff.ts';
import { money } from '../core/words.ts';
import { returnHtml } from '../install/supplySheet.ts';
import { Choice, DayInput, MoneyInput, NumberInput, Row } from './fields.tsx';
import { PaperActions } from './PdfButtons.tsx';
import { today } from './today.ts';

type Edit = (patch: Partial<Job>) => void;
const packs = (n: number, unit: string) => `${n} ${n === 1 ? unit : many(unit)}`;

export function ReturnPart({ job, order: o, list, needs, onEdit }: { job: Job; order: SupplyOrder; list: Pick<JobTakeoff, 'items' | 'parts'>; needs: Need[]; onEdit: Edit }) {
  const may = useMemo(() => mayGoBack(job, list.items, needs), [job, list, needs]), here = may.lines.filter(x => x.order === o), able = o.lines.filter(l => ableBack(o, l) > 0), back = o.back ?? [];
  if (!able.length && !back.length) return null;
  return <section className="returns" aria-label={`Returns of order ${o.number}`}><h3>Back to the supplier</h3>
    {back.map(b => <OneReturn key={b.id} job={job} o={o} b={b} onEdit={onEdit} />)}
    {able.length > 0 && <NewReturn key={back.length} job={job} o={o} may={here} ask={may.ask.filter(a => able.some(l => a.startsWith(`${l.name}: `)))} onEdit={onEdit} />}</section>;
}

function OneReturn({ job, o, b, onEdit }: { job: Job; o: SupplyOrder; b: SupplyReturn; onEdit: Edit }) {
  const [amount, setAmount] = useState<number | null>(b.expect), [on, setOn] = useState(today), cash = (n: number) => money(n, job.currency), name = `Return ${b.number}`;
  return <div className="one-return" role="group" aria-label={name}>
    <p><span className={`stamp ${b.credit || replaced(o, b) ? 'came' : 'sent'}`}>{b.credit ? 'Credit is here' : replaced(o, b) ? 'Replaced' : b.swap ? 'Being replaced' : 'Credit awaited'}</span> <b>{name}</b> <small>{b.on}, {WHY_BACK[b.why].toLowerCase()}{b.credit ? `, ${cash(b.credit.amount)} credited ${b.credit.on}` : b.expect !== null ? `, ${cash(b.expect)} expected` : ''}</small></p>
    <ul>{b.lines.map(({ key, count }) => { const l = o.lines.find(l => l.key === key); return <li key={key}>{packs(count, l?.unit ?? 'pack')} {l?.name ?? key}</li>; })}</ul>{b.note && <p className="hint">{b.note}</p>}
    {!b.swap && !b.credit && <div className="credit"><label>Credit that came, with tax<MoneyInput label={`${name}: credit that came`} currency={job.currency} value={amount} onChange={setAmount} /></label><label>On<DayInput label={`${name}: day of the credit`} value={on} onChange={setOn} /></label><button disabled={amount === null} onClick={() => onEdit({ supply: withCredit(job, o.id, b.number, { on, amount: amount! }) })}>The credit came</button></div>}
    <div className="actions"><PaperActions job={job} html={() => returnHtml(job, o, b)} what="return sheet" file={`order-${o.number}-return-${b.number}`} />
      {b.credit && <button onClick={() => onEdit({ supply: withCredit(job, o.id, b.number, null) })}>It did not come after all</button>}<button onClick={() => { if (confirm(`Remove return ${b.number} of order ${o.number}?`)) onEdit({ supply: withoutBack(job, o.id, b.number) }); }}>Remove this return</button></div>
  </div>;
}

const SETTLE = { awaited: 'A credit, still awaited', came: 'A credit, here already', swap: 'New goods in their place' } as const;
function NewReturn({ job, o, may, ask, onEdit }: { job: Job; o: SupplyOrder; may: ReturnType<typeof mayGoBack>['lines']; ask: string[]; onEdit: Edit }) {
  const [counts, setCounts] = useState<Record<string, number>>({}), [why, setWhy] = useState<SupplyReturn['why']>('over'), [settle, setSettle] = useState<keyof typeof SETTLE>('awaited'), [amount, setAmount] = useState<number | null>(null), [on, setOn] = useState(today), [note, setNote] = useState(''), [problem, setProblem] = useState('');
  const able = o.lines.filter(l => ableBack(o, l) > 0), some = able.some(l => counts[l.key]), as = why === 'over' && settle === 'swap' ? 'awaited' : settle;
  const write = () => { try { onEdit({ supply: writeBack(job, o.id, { on, why, note, take: able.filter(l => counts[l.key]).map(l => ({ key: l.key, count: counts[l.key] })), swap: as === 'swap', expect: as === 'awaited' ? amount : null, credit: as === 'came' ? { on, amount: amount ?? 0 } : null }).supply }); } catch (e) { setProblem((e as Error).message); } };
  return <details className="new-return" open={may.length > 0 && !o.back?.length}><summary>Take something back</summary>
    {may.length > 0 ? <div className="may"><ul>{may.map(x => <li key={x.line.key}><b>{packs(x.count, x.line.unit)}</b> {x.line.name}<small>{x.why}</small></li>)}</ul><button onClick={() => { setWhy('over'); setCounts(Object.fromEntries(may.map(x => [x.line.key, x.count]))); }}>Fill in what is over</button></div>
      : <p className="hint">Count what is left under On site, Hours and receipts, and the full boxes that may go back are named here.</p>}
    {ask.map(a => <p key={a} className="caution">{a}</p>)}
    <table><thead><tr><th>What</th><th>Can go back</th><th>Goes back</th></tr></thead><tbody>{able.map(l => <tr key={l.key}><td><b>{l.name}</b><small>{l.sku && `item ${l.sku}`}</small></td><td className="of"><span className="up-to">of </span>{packs(ableBack(o, l), l.unit)}</td><td className="have"><NumberInput label={`Goes back: ${l.name}`} min={0} max={ableBack(o, l)} value={counts[l.key] ?? 0} onChange={n => setCounts(x => ({ ...x, [l.key]: n }))} /></td></tr>)}</tbody></table>
    <div className="facts"><Row label="Why"><Choice label="Why it goes back" value={why} options={Object.entries(WHY_BACK) as [SupplyReturn['why'], string][]} onChange={setWhy} /></Row><Row label="Day"><DayInput label="Day of the return" value={on} onChange={setOn} /></Row>
      <Row label="You get"><Choice label="What you get for it" value={as} options={(Object.entries(SETTLE) as [keyof typeof SETTLE, string][]).filter(([k]) => k !== 'swap' || why !== 'over')} onChange={setSettle} /></Row>
      {as !== 'swap' && <Row label={as === 'came' ? 'Credit' : 'Credit expected'}><MoneyInput label={as === 'came' ? 'Credit, with tax' : 'Credit they said, with tax'} currency={job.currency} value={amount} onChange={setAmount} /></Row>}
      <label className="long">Note<input aria-label="Note on the return" value={note} placeholder="Their fee and last day for returns, for example" onChange={e => setNote(e.target.value)} /></label></div>
    <button className="main" disabled={!some || as === 'came' && amount === null} onClick={write}>Write the return</button><p className="hint">{as === 'came' ? 'The credit, after any fee, with tax. It lowers what the job cost.' : as === 'swap' ? 'The order is open again until the new goods are checked in.' : 'Only a credit that came lowers what the job cost.'}</p>
    {problem && <p className="problem" role="alert">{problem}</p>}</details>;
}

/** Under the list of orders, over all of them: what is still owed to you, and what could go back. */
export function ReturnLine({ job, list, needs }: { job: Job; list: Pick<JobTakeoff, 'items' | 'parts'>; needs: Need[] }) {
  const { got, awaited, expected } = creditsOf(job), may = useMemo(() => mayGoBack(job, list.items, needs).lines, [job, list, needs]), cash = (n: number) => money(n, job.currency); if (!awaited.length && !may.length && !got) return null;
  return <p className="hint">{[awaited.length ? `Credit awaited from ${[...new Set(awaited.map(x => x.order.to))].join(', ')}${expected ? `, ${cash(expected)} expected` : ''}.` : '', got ? `${cash(got)} credited for returns.` : '', may.length ? `Could go back: ${may.map(x => `${packs(x.count, x.line.unit)} ${x.line.name} (order ${x.order.number})`).join(', ')}.` : ''].filter(Boolean).join(' ')}</p>;
}
