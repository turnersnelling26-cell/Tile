// The work plan under Install: the contractor says how fast they are and when they begin; the days, the waiting and what to bring follow from the drawing.
import { PdfButton } from './PdfButtons.tsx';
import { stamped } from '../share/stamp.ts';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { dated, dayWords, newPlan, paceOf, planDays, daysLine, speedFrom, speedOf, TASK_WORDS, taskName, tasksOf, unitOf, withTime, workWords } from '../core/days.ts';
import { newId, type Job, type WorkPlan } from '../core/job.ts';
import { booked, calendarOf, clashes, firstFree, spanWords, type Booked } from '../core/calendar.ts';
import { readOthers } from './booked.ts';
import { hear } from './home.ts';
import { formatArea } from '../core/units.ts';
import { needsOf, notHere } from '../core/supply.ts';
import { noUsual, type Usual } from '../core/price.ts';
import { offWords, planGaps, PLAN_NOTES, tellable, waitWords, WORKSHOP_NOTE, workshopRow } from '../install/daySheet.ts';
import { clientPlanHtml, planHtml } from '../install/package.ts';
import { DayInput, DecimalInput, NumberInput, Row } from './fields.tsx';
import { print } from './print.ts';
import { today, todayWords } from './today.ts';
import { usual } from './usual.ts';
import { SheetButtons } from './SpeechChoice.tsx';

export function DaysPart({ job, onEdit, parts }: { job: Job; onEdit: (patch: Partial<Job>) => void; parts: ReactNode }) {
  const [known, setKnown] = useState<Usual>(noUsual), [said, setSaid] = useState('');
  useEffect(() => { const read = () => void usual.read().then(setKnown, e => setSaid(`Your usual speeds could not be read. ${(e as Error).message}`)); read(); return usual.hear(read); }, []);
  const plan = job.plan ?? newPlan(known), set = (patch: Partial<WorkPlan>) => { setSaid(''); onEdit({ plan: { ...plan, ...patch } }); }, drawn = [job.surfaces, job.materials, job.layers, job.parts, job.build, job.rules, job.stock, job.onHand, job.units, job.tearout, job.prints];
  const tasks = useMemo(() => tasksOf(job), drawn), p = useMemo(() => planDays(job, plan), [...drawn, job.plan, known]), shown = dated(plan, p), gaps = planGaps(p), tell = tellable(plan, p), needs = useMemo(() => job.supply ? needsOf(job) : [], [...drawn, job.supply]);
  // Whoever is needed here cannot be at another job: the calendar over all jobs, seen from this one.
  const [others, setOthers] = useState<Booked[]>([]), calendar = calendarOf(known);
  useEffect(() => { let on = true; const look = () => void readOthers(job.id, known, () => on).then(o => { if (on) setOthers(o); }, () => {}); look(); const stop = hear(t => { if (t.type === 'job' || t.type === 'removed') look(); }); return () => { on = false; stop(); }; }, [job.id, known]);
  const meet = useMemo(() => { const me = others.length && plan.start ? booked({ ...job, plan }, job.id, known) : null; return me ? clashes([me, ...others], calendar.crews, today()).filter(c => c.jobs.includes(me)).map(c => ({ when: spanWords(c, today()), who: c.jobs.filter(j => j !== me).map(j => j.name).join(' and ') })) : []; }, [others, p]);
  const keep = () => void usual.change(was => ({ ...was, pace: paceOf(plan, was.pace) })).then(now => { setKnown(now); setSaid('Kept. The next work plan starts with these speeds.'); }, e => setSaid(`Not kept. ${(e as Error).message}`));
  return <div className="days">
    <div className="actions">{parts}<SheetButtons job={job} html={() => planHtml(job, plan, todayWords())} what="work plan" file="work-plan" />
      <button disabled={!tell} title={tell ? 'Which part of the work is when, without speeds or products' : 'Set the first day and every time first'} onClick={() => print(clientPlanHtml(job, plan, todayWords()))}>Print the days for the client</button><PdfButton disabled={!tell} text="Days for the client as PDF" name={`${newId(job.name, [])}-days-for-the-client`} html={() => stamped(clientPlanHtml(job, plan, todayWords()), job, todayWords())} /></div>
    <section className="form" aria-label="How you work">
      <h2>When you begin</h2>
      <Row label="First day"><DayInput label="First day" value={plan.start ?? ''} onChange={start => set({ start })} /></Row>
      {others.length > 0 && p.timed && <div className="adding"><button onClick={() => { const start = firstFree({ ...job, plan }, others, today(), calendar, known); if (start) set({ start }); else setSaid('Nothing is free for more than a year.'); }}>Take the first free day</button></div>}
      {meet.map(m => <p key={m.when} className="caution">{m.when}: you are at {m.who} then.</p>)}
      <Row label="Hours in a day"><NumberInput label="Hours in a day" min={1} max={16} value={plan.hours} onChange={hours => set({ hours })} /></Row>
      <label className="tick"><input type="checkbox" checked={plan.weekends} onChange={e => set({ weekends: e.target.checked })} /> We work on weekends too</label>
      <h2>How long it takes you</h2>
      <p className="hint">Areas are from the drawing. Enter what your crew does; 0 hours leaves the work out.</p>
      {[...tasks].map(([task, amount]) => { const area = TASK_WORDS[task].by === 'area', v = plan.times.find(t => t.task === task)?.value ?? null; return <div key={task} className="pace"><span>{taskName(task, tasks)}{amount !== null && <small>{formatArea(amount, job.units)}</small>}</span>
        <DecimalInput label={`Time: ${taskName(task, tasks)}`} min={area ? 0.1 : 0} max={area ? 10000 : 1000} value={v === null ? null : area ? speedOf(v, job.units) : v} onChange={n => set({ times: withTime(plan, task, n === null ? null : area ? speedFrom(n, job.units) : n).times })} /><small>{unitOf(task, job.units)}</small></div>; })}
      {tasks.has('test') && <p className="hint">How long the water has to stand is for your local code and inspector to say.</p>}
      <div className="adding"><button disabled={!plan.times.length} onClick={keep}>Keep my speeds for the next job</button></div>{said && <p className="hint" role="status">{said}</p>}
    </section>
    <section className="calendar" aria-label="Work plan">
      <h2>{daysLine(plan, p)}</h2>
      {p.recess.map(t => <p key={t} className="caution">{t}</p>)}
      {gaps.map(t => <p key={t} className="caution">{t}</p>)}
      {p.workshop.length > 0 && <div className="workshop"><h3>Decorated tile, made beforehand</h3><ul>{p.workshop.map(w => { const r = workshopRow(w, shown); return <li key={w.making.p.id}><b>{r.begin}</b>: {r.name}. {r.time && `${r.time.replace(/^./, c => c.toUpperCase())}. `}{r.ready}.</li>; })}</ul><p className="hint">{WORKSHOP_NOTE}</p></div>}
      <ol>{p.days.map(d => <li key={d.at} className={d.work.length ? '' : 'idle'}><h3>Day {d.number}{d.date && <small>{dayWords(d.date)}</small>}</h3><div>
        {d.work.length ? <ul className="do">{d.work.map(w => <li key={w.step.task}>{workWords(w)}</li>)}</ul> : <p>Nothing to do on this job</p>}
        {d.drying.map(w => <p key={w.what} className="dries" title={`${w.says} (${w.source})`}>{waitWords(w, shown, d.at)}</p>)}
        {(late => late.length > 0 && <details className="not-here" open={late.length < 4}><summary className="caution">Not here yet for this day: {late.length === 1 ? '1 thing' : `${late.length} things`}</summary><ul>{late.map(t => <li key={t}>{t}</li>)}</ul></details>)(notHere(job, d.bring.map(b => b.name), d.date, needs))}
        {d.bring.length > 0 && <details><summary>On site that morning: {d.bring.length === 1 ? '1 thing' : `${d.bring.length} things`}</summary><ul>{d.bring.map(b => <li key={b.name}>{b.name}: <b>{b.amount}</b></li>)}</ul></details>}
      </div></li>)}</ol>
      {offWords(shown, p) && <p className="hint">{offWords(shown, p)} They are kept in the calendar on the start page.</p>}
      {p.ready.length > 0 && <><h3>Before water in the shower</h3>{p.ready.map(w => <p key={w.says} className="hint">{w.says}. {w.source}</p>)}</>}
      {p.steam.length > 0 && <><h3>Before steam in the shower</h3>{p.steam.map(w => <p key={w.says} className="hint">{w.says}. {w.source}</p>)}</>}
      {PLAN_NOTES.map(t => <p key={t} className="hint">{t}</p>)}
    </section>
  </div>;
}
