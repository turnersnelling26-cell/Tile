// Was it worth it, over all jobs: what each brought in, which kind pays best, and the speeds, rates and waste that hold for more than one job, kept with one press.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Icon } from './icons.tsx';
import { speedOf, unitOf } from '../core/days.ts';
import type { Job } from '../core/job.ts';
import { noUsual, type Usual } from '../core/price.ts';
import { dayHoursOf, ENOUGH, hasResult, JOB_KINDS, jobResult, keepAll, keepWastes, kindsWords, onJobs, resultsOf, wasteOfWays, worthKeeping, type JobResult, type Over } from '../core/resultsAll.ts';
import { money, plural } from '../core/words.ts';
import { MoneyInput, Row } from './fields.tsx';
import { readResults, saveTable, type Read } from './allJobs.ts';
import { hear } from './home.ts';
import { changeWays, useWays, usual } from './usual.ts';
import './results-all.css';

const cashIn = (currency: string) => (n: number) => `${n < 0 ? '−' : ''}${money(Math.abs(n), currency)}`;
const percent = (n: number) => `${n < 0 ? '−' : ''}${Math.abs(n).toFixed(1)}%`;

/** One bar for what an hour brought in. All bars of the page have the same scale, and the upright mark is what an hour has to bring in. */
function Bar({ value, scale: [from, to], goal, title }: { value: number | null; scale: [number, number]; goal: number | null; title: string }) {
  const at = (n: number) => (n - from) / (to - from) * 100;
  return <span className="hour-bar" title={title} aria-hidden="true">{value !== null && <i className={value < 0 ? 'under' : ''} style={{ left: `${at(Math.min(0, value))}%`, width: `${at(Math.abs(value)) - at(0)}%` }} />}<b style={{ left: `${at(0)}%` }} />{goal !== null && <em style={{ left: `${at(goal)}%` }} />}</span>;
}

/** `job`: the one that is open, as it is in this window. */
export function ResultsAll({ job, onClose, onOpen, back }: { job: Job | null; onClose: () => void; /** Opens another job; without it the names are only words. */ onOpen?: (id: string) => void; back: string }) {
  const [read, setRead] = useState<Read | null>(null), [far, setFar] = useState<[number, number]>([0, 0]), [problem, setProblem] = useState(''), [known, setKnown] = useState<Usual>(noUsual), [said, setSaid] = useState(''), [filed, setFiled] = useState(''), [newest, setNewest] = useState(false), ways = useWays(), id = job?.id ?? null;
  useEffect(() => {
    let on = true, turn = 0; const look = () => { const mine = ++turn; void readResults(id, (done, of) => { if (on && mine === turn) setFar([done, of]); }, () => on && mine === turn).then(r => { if (on && mine === turn) { setRead(r); setProblem(''); } }, e => { if (on) setProblem(`Your jobs could not be read. ${(e as Error).message}`); }); };
    look(); let stop = () => {}; const heard = (t: { type: string }) => { if (t.type === 'job' || t.type === 'removed' || t.type === 'back') look(); };
    stop = hear(heard); return () => { on = false; stop(); };
  }, [id]);
  useEffect(() => { const look = () => void usual.read().then(setKnown, e => setSaid(`What you keep for all jobs could not be read. ${(e as Error).message}`)); look(); return usual.hear(look); }, []);
  const goal = known.hour ?? null, here = useMemo(() => job && hasResult(job) ? jobResult(job) : null, [job]), r = useMemo(() => resultsOf([...read?.jobs ?? [], ...here ? [here] : []], goal), [read, here, goal]), list = ways.list ?? [], units = r.jobs[0]?.job.units ?? 'in';
  const cash = cashIn(r.currency), wastes = useMemo(() => wasteOfWays(r, list), [r, list]), n = worthKeeping(r, list), day = dayHoursOf(known), speed = (v: number) => `${+speedOf(v * day, units).toFixed(1)}`;
  const same = n > 0 && JSON.stringify(keepAll(known, r)) === JSON.stringify(known) && keepWastes(r, list).every((w, i) => w === list[i]);
  const keep = async () => { try { setKnown(await usual.change(was => keepAll(was, r))); if (wastes.some(w => w.waste.jobs >= ENOUGH)) await changeWays(all => keepWastes(r, all)); setSaid('Kept. The next work plan, estimate and way of building start with these. Your jobs stay as they are.'); } catch (e) { setSaid(`Not kept. ${(e as Error).message}`); } };
  const table = async (what: 'receipts' | 'invoices' | 'money') => { try { setFiled(await saveTable(what, job) ? '' : what === 'money' ? 'No job has a payment or a receipt yet.' : what === 'receipts' ? 'No job has a receipt yet.' : 'No job has an invoice yet.'); } catch (e) { setFiled(`The list could not be made. ${(e as Error).message}`); } };
  const mine = r.jobs.filter(j => j.result.finished && j.job.currency === r.currency && j.result.perHour !== null).map(j => j.result.perHour!), scale: [number, number] = [Math.min(0, ...mine), Math.max(1, goal ?? 0, ...mine) * 1.02], best = r.kinds.length > 1 ? r.kinds[0] : null;
  const jobs = newest ? [...r.jobs].sort((a, b) => (b.on ?? '').localeCompare(a.on ?? '')) : r.jobs, range = (x: Over, say: (n: number) => string) => x.jobs > 1 ? `${say(x.low)} to ${say(x.high)}` : '';
  const rests = (x: Over) => <span className={x.jobs < ENOUGH ? 'caution' : ''}>{onJobs(x)}</span>;
  const short = r.all && goal !== null ? goal - r.all.perHour : null;
  return <div className="all-jobs"><div>
    <div className="actions"><button className="bare" onClick={onClose}>{back}</button></div>
    <h1>All my jobs</h1><p className="hint">Only for you. None of this is on a paper for the client.</p>
    {problem && <p className="problem" role="alert">{problem}</p>}
    {!read && !problem && <p role="status" className="hint">Reading your jobs{far[1] > 0 && `, ${far[0]} of ${far[1]}`}</p>}
    {read && !read.home && <p className="caution">Ceramic Studio was opened without its jobs folder, so only the job that is open can be shown. Start it by double-clicking Ceramic Studio to see all of them.</p>}
    {!!read?.failed.length && <p className="caution">Could not be read, and left out: {read.failed.join(', ')}.</p>}
    {read && !r.jobs.length && <p className="none-yet">No job has hours written down yet. Open a job, go to On site, and write down what it took under <b>Hours, receipts, was it worth it?</b></p>}
    {read && r.jobs.length > 0 && <>
      <div className="verdict"><div><h2>An hour of work brought in</h2><p className="big">{r.all ? cash(r.all.perHour) : '–'}</p>
        <p className={short !== null && short > 0.005 ? 'caution' : 'hint'}>{!r.all ? r.finished ? 'The finished jobs have no price or no hours yet.' : 'No job is marked as finished yet, so there is nothing to average.' : <>{r.all.jobs === 1 ? 'On one finished job. One job alone can mislead.' : `Over ${r.all.jobs} finished jobs, from ${cash(r.all.low)} to ${cash(r.all.high)}.`}{short !== null && (short > 0.005 ? ` That is ${cash(short)} an hour less than you want.` : ' That is what you want, or more.')}</>}</p></div>
        <div className="goal"><Row label="An hour has to bring in"><MoneyInput label="An hour has to bring in" currency={r.currency} value={goal} onChange={hour => void usual.change(was => ({ ...was, hour: hour ?? undefined })).then(setKnown, e => setSaid(`Not kept. ${(e as Error).message}`))} /></Row><p className="hint">For one person: wages, their taxes and insurance, truck, tools, office and profit.{goal !== null && ' It is the upright mark on every bar.'}</p></div></div>
      {r.notes.map(x => <p key={x} className="caution">{x}</p>)}

      {r.kinds.length > 0 && <section aria-label="Which kind pays best"><h2>{best ? `${JOB_KINDS[best.kind]} pays best${best.jobs < ENOUGH ? ', but that is one job' : ''}` : 'By kind of job'}</h2>
        <table className="kinds by-row" aria-label="Kinds of job"><thead><tr><th>Kind of job</th><th /><th className="n">An hour</th><th className="n">Lowest to highest</th><th className="n">Hours</th><th className="n">Rests on</th></tr></thead><tbody>
          {r.kinds.map(k => <tr key={k.kind}><td>{JOB_KINDS[k.kind]}</td><td className="across"><Bar value={k.perHour} scale={scale} goal={goal} title={`${JOB_KINDS[k.kind]}: ${cash(k.perHour)} an hour`} /></td><td className="n" data-label="An hour"><b>{cash(k.perHour)}</b></td><td className="n" data-label={k.jobs > 1 ? 'Lowest to highest' : undefined}>{range(k, cash)}</td><td className="n" data-label="Hours">{+k.hours.toFixed(1)}</td><td className="n" data-label="Rests on">{rests(k)}</td></tr>)}</tbody></table>
        <p className="hint">Finished jobs only. A job counts for the kind it has the most tile of, and a long job counts for more than a short one.</p></section>}

      <section aria-label="Every job"><div className="with"><h2>Every job</h2><div className="choices" role="group" aria-label="Order of the jobs"><button aria-pressed={!newest} onClick={() => setNewest(false)}>Best paid first</button><button aria-pressed={newest} onClick={() => setNewest(true)}>Newest first</button></div></div>
        <table className="jobs by-row" aria-label="Jobs"><thead><tr><th>Job</th><th className="n">Income</th><th className="n">Materials</th><th className="n">Other costs</th><th className="n">Hours</th><th /><th className="n">An hour</th></tr></thead><tbody>
          {jobs.map(j => <JobRow key={j.id} j={j} open={j.id === id} scale={j.result.finished && j.job.currency === r.currency ? scale : null} goal={goal} onOpen={onOpen} />)}</tbody></table>
        <p className="hint">Income is without the client’s tax. Credits that came for returned goods are taken off the materials.</p></section>

      <section aria-label="For the next jobs"><h2>For the next jobs</h2>
        {!r.speeds.length && !r.rates.length && !r.waste ? <p className="hint">Finished jobs with hours give you real speeds and rates; leftover tile gives you the real waste.</p> : <>
          {(r.speeds.length > 0 || r.rates.length > 0 || r.waste) && <table className="learned by-row" aria-label="Speeds, rates and waste"><thead><tr><th>Work</th><th className="n">Average</th><th className="n">Lowest to highest</th><th className="n">Rests on</th><th className="n">You keep</th></tr></thead>
            {r.speeds.length > 0 && <tbody><tr className="part"><th colSpan={5}>Speed, {unitOf(r.speeds[0].task, units)} of {+day.toFixed(1)} hours</th></tr>{r.speeds.map(s => { const had = known.pace?.times.find(t => t.task === s.task)?.value; return <tr key={s.task}><td>{s.name}<small>{s.of[0] === s.of[1] ? plural(s.of[0], 'person', 'people') : `${s.of[0]} to ${s.of[1]} people at once`}</small></td><td className="n" data-label="Average"><b>{speed(s.perHour)}</b></td><td className="n" data-label={s.jobs > 1 ? 'Lowest to highest' : undefined}>{range(s, speed)}</td><td className="n" data-label="Rests on">{rests(s)}</td><td className="n" data-label="You keep">{had === undefined ? '–' : speed(had / day)}</td></tr>; })}</tbody>}
            {r.rates.length > 0 && <tbody><tr className="part"><th colSpan={5}>Rate that brings in {cash(goal!)} an hour</th></tr>{r.rates.map(x => { const had = known.labor.find(l => l.of === x.labor.of && l.per === x.labor.per)?.rate ?? null; return <tr key={`${x.labor.of} ${x.labor.per}`}><td>{x.labor.text}<small>you charged {cash(x.charged)} a {x.per}</small></td><td className="n" data-label="Average"><b>{cash(x.needed)}</b> <small>a {x.per}</small></td><td className="n" data-label={x.jobs > 1 ? 'Lowest to highest' : undefined}>{range(x, cash)}</td><td className="n" data-label="Rests on">{rests(x)}</td><td className="n" data-label="You keep">{had === null ? '–' : cash(had)}</td></tr>; })}</tbody>}
            {r.waste && <tbody><tr className="part"><th colSpan={5}>Waste of tile, beyond a whole tile for every cut</th></tr><tr><td>All finished jobs</td><td className="n" data-label="Average"><b>{percent(r.waste.waste)}</b></td><td className="n" data-label={r.waste.jobs > 1 ? 'Lowest to highest' : undefined}>{range(r.waste, percent)}</td><td className="n" data-label="Rests on">{rests(r.waste)}</td><td /></tr>
              {wastes.map(({ way, waste: w }) => <tr key={way.id}><td>“{way.name}”<small>your way of building, where it is offered</small></td><td className="n" data-label="Average"><b>{percent(w.waste)}</b> <small>so {w.allow}%</small></td><td className="n" data-label={w.jobs > 1 ? 'Lowest to highest' : undefined}>{range(w, percent)}</td><td className="n" data-label="Rests on">{rests(w)}</td><td className="n" data-label="You keep">{way.waste ? `${way.waste[0]}%` : '–'}</td></tr>)}</tbody>}</table>}
          <div className="keep"><button className="main" disabled={!n || same} onClick={() => void keep()}>{same ? 'Kept as my usual ones' : 'Keep these as my usual ones'}</button><p className="hint">{n ? `Keeps what rests on ${ENOUGH} jobs or more. What only one job says you can keep in that job.` : `Nothing rests on ${ENOUGH} finished jobs yet. What one job says you can keep in that job.`} Jobs you have already stay as they are.{r.waste && !wastes.length && ' Waste is kept in a way of building, and none is kept yet: see Setting.'}{goal === null && ' Rates come once you say what an hour has to bring in.'}{r.rates.length > 0 && ' Tile rates carry the hours for grout and sealant, and what you charge for trim, niches and holes is taken off first.'}</p></div></>}
        {said && <p role="status" className="said">{said}</p>}
      </section>
    </>}
    {read && <section aria-label="For the bookkeeper"><h2>For the bookkeeper</h2><div className="actions"><button onClick={() => void table('receipts')}>All receipts (CSV)</button><button onClick={() => void table('invoices')}>All invoices (CSV)</button><button title="What clients paid and what you paid, by day, in one table" onClick={() => void table('money')}>Money in and out (CSV)</button></div><p className="hint">Every receipt of every job with its day, job, supplier, what it was, amount and credit, for Excel or another spreadsheet.</p>{filed && <p role="status" className="said">{filed}</p>}</section>}
  </div></div>;
}

function JobRow({ j, open, scale, goal, onOpen }: { j: JobResult; open: boolean; /** Null: not finished, or in money that cannot be compared. */ scale: [number, number] | null; goal: number | null; onOpen?: (id: string) => void }) {
  const r = j.result, cash = cashIn(j.job.currency), low = scale && goal !== null && r.perHour !== null && r.perHour < goal;
  return <tr><td className="across">{onOpen && !open ? <button className="bare" onClick={() => onOpen(j.id)}>{j.job.name}</button> : <b>{j.job.name}{open && ' (open now)'}</b>}<small>{[kindsWords(j.kinds), r.finished ? `finished ${j.on}` : 'not finished'].join(', ')}</small></td>
    <td className="n" data-label="Income">{r.income === null ? 'not priced' : cash(r.income)}{r.income !== null && !r.agreed && <small>by the estimate</small>}</td><td className="n" data-label="Materials">{r.materials.paid === null && !j.job.offer.materials ? <>–<small>not in the estimate</small></> : <>{cash(j.materials)}{r.materials.paid === null && <small>by the buying list</small>}</>}</td><td className="n" data-label="Other costs">{r.other ? cash(r.other) : '–'}</td><td className="n" data-label="Hours">{r.hours ? +r.hours.toFixed(1) : '–'}</td>
    <td className="across">{scale && r.perHour !== null && <Bar value={r.perHour} scale={scale} goal={goal} title={`${j.job.name}: ${cash(r.left!)} left for ${plural(+r.hours.toFixed(1), 'hour')}`} />}</td><td className={low ? 'n low' : 'n'} data-label={r.finished ? 'An hour' : 'An hour so far'}>{r.perHour === null ? '–' : <><b>{cash(r.perHour)}</b>{!r.finished ? <small>so far</small> : low && <small>below {cash(goal!)}</small>}</>}</td></tr>;
}

/** On the start page: the way to the table over all jobs, which then covers the page. */
export function AllJobsPart({ onOpen, beside }: { onOpen: (id: string) => void; /** Another way to look at all jobs, shown first. */ beside?: ReactNode }) {
  const [shown, setShown] = useState(false), [said, setSaid] = useState('');
  useEffect(() => { if (!shown) return; const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setShown(false); }; addEventListener('keydown', esc); return () => removeEventListener('keydown', esc); }, [shown]);
  return <section aria-label="All jobs together"><h2>All jobs together</h2><div className="ways-in">{beside}<button className="card scan-in" onClick={() => setShown(true)}><Icon name="worth" /><span><b>Was it worth it?</b><small>Hours, income and speeds of all jobs, side by side</small></span></button></div><div className="actions"><button onClick={() => void saveTable('receipts', null).then(ok => setSaid(ok ? '' : 'No job has a receipt yet.'), e => setSaid(`The list could not be made. ${(e as Error).message}`))}>All receipts for the bookkeeper (CSV)</button></div>{said && <p role="status">{said}</p>}
    {shown && <div className="over-all" role="dialog" aria-modal="true" aria-label="All my jobs"><ResultsAll job={null} back="Back to the start page" onClose={() => setShown(false)} onOpen={onOpen} /></div>}</section>;
}
