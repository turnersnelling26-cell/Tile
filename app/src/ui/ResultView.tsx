// Was it worth it? Hours, receipts and leftovers as they come, and beside them what the job really brings in and what the next one should learn from it.
import { useEffect, useMemo, useState } from 'react';
import { speedOf, taskName, tasksOf, unitOf } from '../core/days.ts';
import type { Job, Spent, Task } from '../core/job.ts';
import { noUsual, type Usual } from '../core/price.ts';
import { addHours, addReceipt, keepRate, keepSpeed, leftable, loggable, resultOf, setLeft, wasteToAllow, withSpent } from '../core/result.ts';
import { jobTakeoff } from '../core/takeoff.ts';
import { formatArea } from '../core/units.ts';
import { money, plural } from '../core/words.ts';
import { keepWay, wayFor } from '../core/ways.ts';
import { Choice, DayInput, DecimalInput, MoneyInput, NumberInput, Row } from './fields.tsx';
import { today } from './today.ts';
import { changeWays, useWays, usual } from './usual.ts';
import { ResultsAll } from './ResultsAll.tsx';

/** Enter in a box sends the form too; what is missing is only said to who pressed the button. The words then stay until the next press, so that the button does not move away under it. */
const typing = () => document.activeElement instanceof HTMLInputElement;
const hoursWords = (n: number) => `${+n.toFixed(2)} h`;

export function ResultView({ job, onEdit, onClose }: { job: Job; onEdit: (patch: Partial<Job>) => void; onClose: () => void }) {
  const [known, setKnown] = useState<Usual>(noUsual), [said, setSaid] = useState(''), [all, setAll] = useState(false), ways = useWays();
  useEffect(() => { const read = () => void usual.read().then(setKnown, e => setSaid(`What you keep for all jobs could not be read. ${(e as Error).message}`)); read(); return usual.hear(read); }, []);
  const cash = (n: number) => `${n < 0 ? '−' : ''}${money(Math.abs(n), job.currency)}`, goal = known.hour ?? null, r = useMemo(() => resultOf(job, goal), [job, goal]), spent = job.spent;
  const keep = (how: (was: Usual) => Usual, words: string) => void usual.change(how).then(now => { setKnown(now); setSaid(words); }, e => setSaid(`Not kept. ${(e as Error).message}`));
  const allow = wasteToAllow(r), way = ways.list ? wayFor(job, ways.list) : null, areas = r.did.filter(d => d.speed !== null && d.task !== null), short = r.short !== null && r.short > 0.005;
  if (all) return <ResultsAll job={job} back="Back to this job" onClose={() => setAll(false)} />;
  return <div className="result">
    <section aria-label="What it took">
      <div className="actions"><button className="bare" onClick={onClose}>Back to On site</button><button onClick={() => setAll(true)}>All my jobs</button></div>
      <p className="hint">Only for you. None of this is on a paper for the client.</p>
      <NewHours job={job} last={spent?.hours.at(-1)} onAdd={h => onEdit(addHours(job, h))} />
      {!!spent?.hours.length && <ul className="log" aria-label="Hours">{spent.hours.toReversed().map(h => <li key={h.id}><span>{h.task === null ? 'Driving, buying, meetings' : taskName(h.task, tasksOf(job))}<small>{h.on}{h.people > 1 && `, ${h.people} people`}{h.note && `, ${h.note}`}</small></span><b>{h.people > 1 ? `${h.people} × ` : ''}{hoursWords(h.hours)}</b>
        <button className="bare" aria-label={`Remove hours of ${h.on}`} onClick={() => onEdit(withSpent(job, { hours: spent.hours.filter(x => x !== h) }))}>×</button></li>)}</ul>}
      <NewReceipt job={job} onAdd={x => onEdit(addReceipt(job, x))} />
      {!!spent?.receipts.length && <ul className="log" aria-label="Receipts">{spent.receipts.toReversed().map(x => <li key={x.id}><span>{x.from || (x.kind === 'materials' ? 'Materials' : 'Other cost')}<small>{x.on}, {x.kind === 'materials' ? 'materials' : 'other cost'}{x.text && `, ${x.text}`}</small></span><b>{cash(x.amount)}</b>
        <button className="bare" aria-label={`Remove receipt ${x.from || x.on}`} onClick={() => onEdit(withSpent(job, { receipts: spent.receipts.filter(y => y !== x) }))}>×</button></li>)}</ul>}
      <Leftovers job={job} onEdit={onEdit} />
    </section>

    <section aria-label="Was it worth it">
      <div className="verdict"><div><h2>{r.finished ? 'An hour of work brought in' : 'So far, an hour of work brings in'}</h2><p className="big">{r.perHour === null ? '–' : cash(r.perHour)}</p>
        <p className={short ? 'caution' : 'hint'}>{r.perHour === null ? r.income === null ? 'Fill in the estimate first: nothing is priced yet.' : 'Write down the first hours, and it is worked out.' : goal === null ? 'Say what an hour has to bring in, and you see whether that is enough.' : short ? `${cash(goal - r.perHour)} an hour less than you want, ${cash(r.short!)} on the whole job.` : `That is what you want, and ${cash(-r.short!)} more on the whole job.`}</p></div>
        <div className="goal"><Row label="An hour has to bring in"><MoneyInput label="An hour has to bring in" currency={job.currency} value={goal} onChange={hour => keep(was => ({ ...was, hour: hour ?? undefined }), 'Kept for all your jobs.')} /></Row><p className="hint">For one person: wages, their taxes and insurance, truck, tools, office and profit.</p></div></div>
      {r.notes.map(n => <p key={n} className="caution">{n}</p>)}{said && <p role="status" className="said">{said}</p>}

      <h2>Where the money went</h2>
      <table className="ledger" aria-label="Where the money went"><tbody>
        <tr><th>{r.agreed ? 'The client pays, without tax' : 'By the estimate, without tax'}</th><td>{r.income === null ? 'not priced' : cash(r.income)}</td><td /></tr>
        <tr><th>Materials{r.materials.paid === null && ', by the buying list'}</th><td>{cash(-(r.materials.paid ?? r.materials.planned))}</td><td>{r.materials.paid !== null && !r.materials.unpriced && r.materials.planned > 0 && <small>{Math.abs(r.materials.paid - r.materials.planned) < 0.005 ? 'as on the buying list' : `${cash(Math.abs(r.materials.paid - r.materials.planned))} ${r.materials.paid > r.materials.planned ? 'more' : 'less'} than the buying list`}</small>}</td></tr>
        {(r.credits.got > 0 || r.credits.awaited > 0) && <tr><th>Credit for what went back</th><td>{r.credits.got ? `+${cash(r.credits.got)}` : cash(0)}</td><td>{r.credits.awaited > 0 && <small>{[r.credits.expected ? cash(r.credits.expected) : '', r.credits.got ? 'more' : '', 'awaited, not counted'].filter(Boolean).join(' ')}</small>}</td></tr>}
        <tr><th>Other costs</th><td>{cash(-r.other)}</td><td /></tr>
        <tr className="sum"><th>Left for the work</th><td>{r.left === null ? '–' : cash(r.left)}</td><td><small>{r.hours > 0 && `for ${plural(+r.hours.toFixed(2), 'hour')} of work, all people together`}</small></td></tr></tbody></table>

      {r.stages.length > 0 && <><h2>Which work earned it</h2>
        <table aria-label="Which work earned it"><thead><tr><th>Work</th><th className="n">You charge</th><th className="n">Hours</th><th className="n">An hour</th></tr></thead><tbody>{r.stages.map(s => <tr key={s.id}><td>{s.name}</td><td className="n">{s.charged ? cash(s.charged) : 'not by itself'}</td><td className="n">{s.people ? hoursWords(s.people) : ''}</td><td className={goal !== null && s.perHour !== null && s.perHour < goal ? 'n low' : 'n'}>{s.perHour !== null && cash(s.perHour)}</td></tr>)}</tbody></table>
        <p className="hint">By the labor lines of the estimate as it is now, without what you add to materials.{r.loose > 0 && ` ${hoursWords(r.loose)} of driving, buying and meetings belong to no line.`}{r.unplaced.length > 0 && ` Not placed: ${r.unplaced.join(', ')}.`}</p></>}

      <h2>For the next job</h2>
      {!areas.length && !r.rates.length && allow === null && <p className="hint">Hours give you real speeds and rates; leftover tile gives you the real waste. What you want to keep goes into your next work plan and estimate.</p>}
      {areas.length > 0 && <table aria-label="Speeds"><thead><tr><th>Speed</th><th className="n">In the plan</th><th className="n">Here</th><th className="n">You keep</th><th /></tr></thead><tbody>{areas.map(d => { const had = known.pace?.times.find(t => t.task === d.task)?.value, had8 = had === undefined ? null : had / known.pace!.hours * (job.plan?.hours ?? 8), same = had8 !== null && Math.abs(had8 / d.speed! - 1) < 0.005, say = (v: number | null) => v === null ? '' : `${+speedOf(v, job.units).toFixed(1)}`; return <tr key={d.task}><td>{d.name}<small>{formatArea(d.amount!, job.units)} in {hoursWords(d.crew)}, {d.of[0] === d.of[1] ? plural(d.of[0], 'person', 'people') : `${d.of[0]} to ${d.of[1]} people`}</small></td><td className="n">{say(d.plannedSpeed)}</td><td className="n"><b>{say(d.speed)}</b> <small>{unitOf(d.task!, job.units)}</small></td><td className="n">{say(had8)}</td>
        <td><button disabled={same} aria-label={`Keep this speed: ${d.name}`} onClick={() => keep(was => keepSpeed(was, job, d), `${d.name}: this speed is kept for the next work plan.`)}>{same ? 'Kept' : 'Keep'}</button></td></tr>; })}</tbody></table>}
      {r.rates.length > 0 && <table aria-label="Rates"><thead><tr><th>Rate</th><th className="n">Here</th><th className="n">For {cash(goal!)} an hour</th><th className="n">You keep</th><th /></tr></thead><tbody>{r.rates.map(x => { const had = known.labor.find(l => l.of === x.labor.of && l.per === x.labor.per)?.rate ?? null; return <tr key={x.labor.id}><td>{x.labor.text}</td><td className="n">{cash(x.labor.rate!)}</td><td className="n"><b>{cash(x.needed)}</b> <small>a {x.per}</small></td><td className="n">{had !== null && cash(had)}</td>
        <td><button disabled={had === x.needed} aria-label={`Keep this rate: ${x.labor.text}`} onClick={() => keep(was => keepRate(was, x.labor, x.needed), `${x.labor.text}: ${cash(x.needed)} a ${x.per} is kept for the next estimate.`)}>{had === x.needed ? 'Kept' : 'Keep'}</button></td></tr>; })}</tbody></table>}
      {r.rates.length > 0 && <p className="hint">Tile carries its share of the hours for grout and sealant. For walls, what you charge for trim, niches and holes is taken off first. One job is one job: compare a few under <button className="link" onClick={() => setAll(true)}>All my jobs</button> before you change a rate.</p>}
      {r.leftovers.length > 0 && <table aria-label="Waste"><thead><tr><th>Left over</th><th className="n">Bought</th><th className="n">Left</th><th className="n">Used beyond the drawing</th></tr></thead><tbody>{r.leftovers.map(x => <tr key={x.material}><td>{x.name}{!x.unit && <small>no longer in the drawing</small>}</td><td className="n">{x.bought ?? 'say how much'} {x.bought !== null && x.unit}</td><td className="n">{x.count}{x.back > 0 && <small> {x.back} went back</small>}</td><td className="n">{x.beyond !== null && `${x.beyond < 0 ? '−' : ''}${Math.abs(x.beyond).toFixed(1)}%`}</td></tr>)}</tbody></table>}
      {allow !== null && <p>The tile took <b>{r.waste!.toFixed(1)}%</b> beyond a whole tile for every cut; this job allowed {job.rules.wastePercent}%.{way && <> <button disabled={way.waste?.[0] === allow} onClick={() => void changeWays(all => { const now = all.find(w => w.id === way.id); return now ? keepWay(all, { ...now, waste: [allow, now.waste?.[1] ?? job.rules.minPiece] }) : all; }).then(() => setSaid(`“${way.name}” now allows ${allow}% waste.`), e => setSaid(`Not kept. ${(e as Error).message}`))}>{way.waste?.[0] === allow ? `“${way.name}” allows ${allow}%` : `Allow ${allow}% in “${way.name}”`}</button></>}{r.waste! < 0 && ' Below zero means that offcuts were used again.'}</p>}
    </section>
  </div>;
}

function NewHours({ job, last, onAdd }: { job: Job; last: Spent['hours'][number] | undefined; onAdd: (h: Omit<Spent['hours'][number], 'id'>) => void }) {
  const tasks = useMemo(() => tasksOf(job), [job]), can = loggable(job, tasks), [task, setTask] = useState<Task | ''>(last ? last.task ?? '' : can[0] ?? ''), [on, setOn] = useState(today), [people, setPeople] = useState(last?.people ?? 1), [hours, setHours] = useState<number | null>(null), [note, setNote] = useState(''), [asked, setAsked] = useState(false);
  const now = task && !can.includes(task) ? '' : task;
  return <form aria-label="New hours" onSubmit={e => { e.preventDefault(); setAsked(!hours && !typing()); if (hours) { onAdd({ task: now || null, on, people, hours, note: note.trim() }); setHours(null); setNote(''); } }}><h2>Hours</h2>
    <Row label="Work"><Choice label="Work done" value={now} options={[...can.map(t => [t, taskName(t, tasks)] as const), ['', 'Driving, buying, meetings'] as const]} onChange={setTask} /></Row>
    <Row label="Day"><DayInput label="Day of the work" value={on} onChange={setOn} /></Row>
    <Row label="People"><NumberInput label="People" min={1} max={100} value={people} onChange={setPeople} /></Row>
    <Row label="Hours each"><DecimalInput label="Hours each" min={0.01} max={2000} value={hours} onChange={setHours} /></Row>
    <Row label="Note"><input aria-label="Note on the hours" value={note} onChange={e => setNote(e.target.value)} /></Row>
    {asked && <p className="caution" role="alert">Enter how many hours first.</p>}<button className="main">Add the hours</button></form>;
}

function NewReceipt({ job, onAdd }: { job: Job; onAdd: (r: Omit<Spent['receipts'][number], 'id'>) => void }) {
  const [kind, setKind] = useState<'materials' | 'other'>('materials'), [on, setOn] = useState(today), [from, setFrom] = useState(''), [text, setText] = useState(''), [amount, setAmount] = useState<number | null>(null), [back, setBack] = useState(false), [asked, setAsked] = useState(false);
  return <form aria-label="New receipt" onSubmit={e => { e.preventDefault(); setAsked(!amount && !typing()); if (amount) { onAdd({ kind, on, from: from.trim(), text: text.trim(), amount: back ? -amount : amount }); setAmount(null); setText(''); setBack(false); } }}><h2>Receipts</h2>
    <Row label="For"><Choice label="Receipt for" value={kind} options={[['materials', 'Materials'], ['other', 'Dump, rental, helper, permit']]} onChange={setKind} /></Row>
    <Row label="Day"><DayInput label="Day of the receipt" value={on} onChange={setOn} /></Row>
    <Row label="From"><input aria-label="Receipt from" placeholder="Showroom, store" value={from} onChange={e => setFrom(e.target.value)} /></Row>
    <Row label="What"><input aria-label="What it was for" value={text} onChange={e => setText(e.target.value)} /></Row>
    <Row label="Paid, with tax"><MoneyInput label="Receipt amount" currency={job.currency} value={amount} onChange={setAmount} /></Row>
    <label className="tick"><input type="checkbox" checked={back} onChange={e => setBack(e.target.checked)} /> Money back, for what was returned</label>
    {asked && <p className="caution" role="alert">Enter what was paid first.</p>}<button className="main">Add the receipt</button></form>;
}

function Leftovers({ job, onEdit }: { job: Job; onEdit: (patch: Partial<Job>) => void }) {
  const items = useMemo(() => leftable(jobTakeoff(job).items), [job]), left = job.spent?.left ?? [];
  return <><h2>Left over</h2><p className="hint">Count tile by the piece, and bags, tubes and rolls by the pack: half a bag is 0.5. Count what goes back to the supplier too; the return itself is written under Buying list, Orders to suppliers.</p>
    {left.map(x => { const it = items.find(i => i.purchase.material.id === x.material), put = (patch: Partial<typeof x>) => onEdit(setLeft(job, x.material, { count: x.count, bought: x.bought, ...patch })); return <div key={x.material} className="over" role="group" aria-label={`Left over: ${it?.purchase.material.name ?? x.name}`}><b>{it?.purchase.material.name ?? x.name}</b><button className="bare" aria-label={`Remove ${x.name}`} onClick={() => onEdit(setLeft(job, x.material, null))}>×</button>
      <label>Left, {it?.unit ?? 'pieces'}<NumberInput label="How much is left" min={0} max={1e6} value={x.count} onChange={count => put({ count })} /></label>
      <label>Bought<DecimalInput label="How much was bought" min={0} max={1e6} value={x.bought ?? it?.bought ?? null} onChange={bought => put({ bought: bought === it?.bought ? null : bought })} /></label></div>; })}
    <select aria-label="Something is left of" value="" onChange={e => onEdit(setLeft(job, e.target.value, { count: 0, bought: null }))}><option value="" disabled>Something is left of</option>{items.filter(i => !left.some(x => x.material === i.purchase.material.id)).map(i => <option key={i.purchase.material.id} value={i.purchase.material.id}>{i.purchase.material.name}</option>)}</select></>;
}
