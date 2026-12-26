// The calendar over all jobs: weeks with a lane for each job, where two want the same crew, days off for all of them, and the first free day for the next one.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as Key } from 'react';
import { begun, booked, calendarOf, clashes, clashWords, dayIn, freeStarts, ics, isDay, mover, nextHolidays, withOff, sorted, span, spans, spanWords, type Booked, type OnDay } from '../core/calendar.ts';
import { dateAt, dayWords, newPlan } from '../core/days.ts';
import type { WorkPlan } from '../core/job.ts';
import { noUsual, type Usual } from '../core/price.ts';
import { plural } from '../core/words.ts';
import { jobOf, putBack, readBooked, startOn, takeOff, type Books } from './booked.ts';
import { DayInput, NumberInput, Row } from './fields.tsx';
import { download } from './files.ts';
import { hear } from './home.ts';
import { Icon } from './icons.tsx';
import { today } from './today.ts';
import { usual } from './usual.ts';
import './calendar.css';

const WEEKS = 6, COLORS = 8;
const at = (d: string) => new Date(`${d}T00:00:00Z`), sunday = (d: string) => dateAt(d, -at(d).getUTCDay());
const short = (d: string) => at(d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
/** What was done or found, always in sight: with the way back, or with days to choose from. */
type Said = { text: string; back?: () => Promise<void>; choose?: { job: { id: string; name: string }; days: { start: string; last: string }[] } };
type Run = { from: number; to: number; crew: boolean; words: string[] };
/** The days of one job in a week, joined where the same goes on. */
function runs(days: OnDay[], week: string): Run[] {
  const out: Run[] = []; for (const d of days) { const n = Math.round((Date.parse(d.date) - Date.parse(week)) / 864e5); if (n < 0 || n > 6) continue; const words = d.words.map(w => w.replace(/, (begin|finish|go on)$/, '')), last = out.at(-1);
    if (last && last.to === n - 1 && last.crew === d.crew) { last.to = n; for (const w of words) if (!last.words.includes(w)) last.words.push(w); } else out.push({ from: n, to: n, crew: d.crew, words }); }
  return out;
}

export function Calendar({ onClose, onOpen }: { onClose: () => void; onOpen: (id: string) => void }) {
  const now = today(), [kept, setKept] = useState<Usual | null>(null), [read, setRead] = useState<Books | null>(null), [far, setFar] = useState<[number, number]>([0, 0]), [problem, setProblem] = useState(''), [turn, setTurn] = useState(0);
  const [from, setFrom] = useState(sunday(now)), [day, setDay] = useState<string | null>(null), [busy, setBusy] = useState(''), [said, setSaid] = useState<Said | null>(null), [away, setAway] = useState<[string, string]>(['', '']);
  const weeks = useRef<HTMLElement>(null), detail = useRef<HTMLElement>(null), goTo = useRef<string | null>(null);
  const wrong = (e: unknown) => setProblem((e as Error).message);
  useEffect(() => { const look = () => void usual.read().then(setKept, e => { setKept(noUsual()); wrong(e); }); look(); return usual.hear(look); }, []);
  useEffect(() => hear(t => { if (t.type === 'job' || t.type === 'removed' || t.type === 'back') setTurn(n => n + 1); }), []);
  useEffect(() => { if (!kept) return; let on = true; void readBooked(kept, (a, b) => { if (on) setFar([a, b]); }, () => on).then(r => { if (on) setRead(r); }, e => { if (on) wrong(e); }); return () => { on = false; }; }, [kept, turn]);
  const set = calendarOf(kept ?? noUsual()), jobs = read?.jobs ?? [], hit = useMemo(() => clashes(jobs, set.crews, now), [read, set.crews, now]), off = new Set(set.off), named = useMemo(() => new Map(nextHolidays(now).map(h => [h.date, h.name])), [now]);
  const lined = useMemo(() => [...jobs].filter(j => j.first).sort((a, b) => a.first!.localeCompare(b.first!)), [read]), ids = useMemo(() => jobs.map(j => j.id).sort(), [read]), color = (j: Booked) => ({ '--c': `var(--job-${ids.indexOf(j.id) % COLORS})` }) as CSSProperties, clashing = new Set(hit.flatMap(c => span(c.from, c.to).filter(d => c.jobs.every(j => j.days.some(x => x.crew && x.date === d)))));
  const act = async (what: string, how: () => Promise<Said>) => { setBusy(what); setProblem(''); try { setSaid(await how()); } catch (e) { setSaid(null); wrong(e); } setBusy(''); setTurn(n => n + 1); };
  const setOff = (how: (off: string[]) => string[]) => usual.change(was => { const had = calendarOf(was); return { ...was, calendar: { ...had, off: sorted(how(had.off)) } }; }).then(next => { setKept(next); return calendarOf(next).off; });
  /** Days on which the whole job meets no other: only shown, because the client has to agree first. */
  const look = (j: { id: string; name: string }) => act(`Looking for free days for ${j.name}…`, async () => {
    const job = await jobOf(j.id), days = freeStarts({ ...job, id: j.id }, jobs, now, set, kept!).map(start => ({ start, last: booked({ ...job, plan: { ...withOff(job.plan ?? newPlan(kept!), set.off), start } }, j.id, kept!)!.last! }));
    return days.length ? { text: `${j.name} could begin on:`, choose: { job: j, days } } : { text: `${j.name} has no times for its work yet, or nothing is free for more than a year. Open it and fill in its work plan under Install.` };
  });
  const move = (j: { id: string; name: string }, start: string) => act(`Moving ${j.name}…`, async () => {
    const done = await startOn(j.id, start, kept!); if (!done) return { text: `${j.name} already begins on ${dayIn(start, now)}.` };
    if (start > dateAt(from, WEEKS * 7 - 1) || start < from) setFrom(sunday(start)); const first = booked(done.job, j.id, kept!)?.first;
    return { text: first && first !== start ? `${j.name} now begins on ${dayIn(first, now)}: nobody works from ${dayIn(start, now)} until then.` : `${j.name} now begins on ${dayIn(start, now)}.`, back: async () => { await putBack(j.id, done.was); } };
  });
  const free = (how: (off: string[]) => string[]) => act('Changing the days off…', async () => {
    const was = set.off, days = await setOff(how), changed: { id: string; was: WorkPlan | undefined }[] = [], later: string[] = [];
    for (const j of jobs) if (!j.finished && !(j.last && j.last < now)) { const c = await takeOff(j.id, days); if (!c) continue; changed.push({ id: j.id, was: c.was }); const last = booked(c.job, j.id, kept!)?.last; if (last && j.last && last !== j.last) later.push(`${j.name} is done on ${dayIn(last, now)} instead of ${dayIn(j.last, now)}.`); }
    return { text: `${days.length > was.length ? 'Nobody works then.' : 'Worked again.'} ${later.length ? later.join(' ') : 'Every job is done on the same day as before.'}`, back: async () => { await setOff(() => was); for (const c of changed) await putBack(c.id, c.was); } };
  });
  // The days are one stop for the Tab key; arrows go from day to day.
  const stop = day && day >= from && day <= dateAt(from, WEEKS * 7 - 1) ? day : now >= from && now <= dateAt(from, WEEKS * 7 - 1) ? now : from;
  const arrow = (e: Key) => { const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key], was = (e.target as HTMLElement).dataset?.day; if (!step || !was) return; e.preventDefault(); const next = dateAt(was, step); if (next < from) setFrom(dateAt(from, -7)); else if (next > dateAt(from, WEEKS * 7 - 1)) setFrom(dateAt(from, 7)); goTo.current = next; setDay(next); };
  useEffect(() => { if (goTo.current) { weeks.current?.querySelector<HTMLElement>(`[data-day="${goTo.current}"]`)?.focus(); goTo.current = null; } }, [day, from]);
  // On a narrow screen what a day holds is below the weeks, so pressing one goes there.
  const press = (d: string | null) => { setDay(d); if (d && matchMedia('(max-width: 1000px)').matches) requestAnimationFrame(() => requestAnimationFrame(() => detail.current?.scrollIntoView({ block: 'nearest' }))); };
  const save = () => download(ics(jobs, new Date()), `tile-calendar-${now}.ics`, 'text/calendar');
  const shown = day === null ? null : { on: jobs.flatMap(j => j.days.filter(d => d.date === day).map(d => ({ j, d }))), coming: jobs.flatMap(j => j.coming.filter(o => o.need === day).map(o => ({ j, o }))), begin: jobs.flatMap(j => j.begin.filter(b => b.date === day).map(b => ({ j, b }))), water: jobs.filter(j => j.water === day) };
  const loose = jobs.filter(j => !j.first && !j.finished), ahead = lined.filter(j => !j.finished), to = dateAt(from, WEEKS * 7 - 1), month = (d: string) => at(d).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }), title = month(from) === month(to) ? month(from) : from.slice(0, 4) === to.slice(0, 4) ? `${month(from).split(' ')[0]} to ${month(to)}` : `${month(from)} to ${month(to)}`;
  return <div className="crew-calendar">
    <header><button className="bare" onClick={onClose}>Back to the start page</button><h1>{title}</h1>
      <div className="actions"><button aria-label="Four weeks earlier" onClick={() => setFrom(dateAt(from, -28))}>‹</button><button onClick={() => setFrom(sunday(now))}>Today</button><button aria-label="Four weeks later" onClick={() => setFrom(dateAt(from, 28))}>›</button><button disabled={!ahead.length} title="For the calendar of your phone or office" onClick={save}>Save for my phone (.ics)</button></div></header>
    <div className="both"><section className="weeks" aria-label="Weeks" ref={weeks} onKeyDown={arrow}>
      {!read && !problem && <p role="status" className="hint">Reading your jobs{far[1] > 0 && `, ${far[0]} of ${far[1]}`}</p>}
      <div className="names" aria-hidden="true">{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => <span key={d}>{d}</span>)}</div>
      {Array.from({ length: WEEKS }, (_, w) => dateAt(from, w * 7)).map(week => { const lanes = lined.flatMap(j => { const r = runs(j.days, week); return r.length ? [{ j, r }] : []; });
        return <div key={week} className="week" style={{ gridTemplateRows: `28px ${lanes.length ? `repeat(${lanes.length}, 26px) ` : ''}minmax(8px, 1fr)` }}>
          {span(week, dateAt(week, 6)).map((d, n) => <button key={d} data-day={d} tabIndex={d === stop ? 0 : -1} style={{ gridColumn: n + 1, gridRow: `1 / span ${lanes.length + 2}` }} className={['day', d === now ? 'now' : '', d < now ? 'past' : '', off.has(d) ? 'off' : n === 0 || n === 6 ? 'end' : '', clashing.has(d) ? 'clash' : ''].filter(Boolean).join(' ')} aria-pressed={day === d} aria-label={`${dayWords(d)}${off.has(d) ? ', day off' : ''}${clashing.has(d) ? ', too many jobs' : ''}`} onClick={() => press(day === d ? null : d)}>
            <b>{d.endsWith('-01') || d === from ? at(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : +d.slice(8)}</b>{(off.has(d) || named.has(d)) && <small>{named.get(d) ?? 'Day off'}</small>}{jobs.some(j => j.coming.some(o => o.need === d)) && <i title="Something ordered is needed">▾</i>}</button>)}
          {lanes.map(({ j, r }, lane) => r.map(x => <button key={`${j.id} ${x.from}`} tabIndex={-1} style={{ ...color(j), gridColumn: `${x.from + 1} / ${x.to + 2}`, gridRow: lane + 2 }} className={['bar', x.crew ? '' : 'dries', j.firm ? '' : 'hoped', j.finished ? 'done' : ''].filter(Boolean).join(' ')} title={`${j.name}: ${x.words.join('; ')}`} onClick={e => { const box = e.currentTarget.getBoundingClientRect(); press(dateAt(week, x.from + (e.detail ? Math.min(x.to - x.from, Math.max(0, Math.floor((e.clientX - box.left) / box.width * (x.to - x.from + 1)))) : 0))); }}>{x.crew ? <><b>{j.name}</b> <span>{x.words.join(', ')}</span></> : <span>dries</span>}</button>))}
        </div>; })}
      <p className="key"><span><i className="bar" />Somebody is there</span><span><i className="bar dries" />Drying</span><span><i className="bar hoped" />Client has not said yes</span><span><i className="day clash" />More jobs than crews</span></p>
    </section>
    <aside aria-label="Calendar details">
      {!!read?.failed.length && <p className="caution">Could not be read, and left out: {read.failed.join(', ')}.</p>}
      {day && shown && <section aria-label="This day" ref={detail}><h2>{dayIn(day, now)}</h2>
        {!shown.on.length && !shown.coming.length && !shown.begin.length && !shown.water.length && <p className="hint">{off.has(day) ? 'Nobody works.' : 'Nothing planned.'}</p>}
        <ul className="what">{shown.on.map(({ j, d }) => <li key={j.id} style={color(j)}><button className="bare" onClick={() => onOpen(j.id)}>{j.name}</button>{d.words.map(w => <span key={w}>{w}</span>)}</li>)}
          {shown.begin.map(({ j, b }) => <li key={`${j.id} ${b.name}`}><button className="bare" onClick={() => onOpen(j.id)}>{j.name}</button><span>Begin making the tile of {b.name}</span></li>)}
          {shown.coming.map(({ j, o }) => <li key={`${j.id} ${o.to} ${o.what}`}><button className="bare" onClick={() => onOpen(j.id)}>{j.name}</button><span>Needed from {o.to}: {o.what}</span></li>)}
          {shown.water.map(j => <li key={`${j.id} water`}><button className="bare" onClick={() => onOpen(j.id)}>{j.name}</button><span>Water may run in the shower</span></li>)}</ul>
        <button disabled={!!busy} onClick={() => void free(was => off.has(day) ? was.filter(d => d !== day) : [...was, day])}>{off.has(day) ? 'Work on this day after all' : 'Make it a day off'}</button></section>}
      {hit.length > 0 && <section aria-label="Too many jobs at once"><h2>{set.crews === 1 ? 'Two places at once' : 'More jobs than crews'}</h2>{hit.map(c => { const one = mover(c, now); return <div key={`${c.from} ${c.to} ${c.jobs.map(j => j.id)}`} className="meet"><p className="caution">{clashWords(c, now)}.</p>{one ? <button disabled={!!busy} onClick={() => void look(one)}>Find another day for {one.name}</button> : <p className="hint">Work on all of them has begun, so none is moved here. Make it a day off for one in its own work plan, or say below that more than one crew works.</p>}</div>; })}</section>}
      <section aria-label="Jobs"><h2>Jobs</h2>
        {read && !ahead.length && !loose.length && <p className="hint">No job has a work plan yet. Open one, and fill in <b>Work plan</b> under Install: when you begin, and how fast you are.</p>}
        <ul className="list">{[...ahead, ...loose].map(j => <li key={j.id} style={j.first ? color(j) : undefined} className={j.first ? '' : 'loose'}><button className="bare" onClick={() => onOpen(j.id)}>{j.name}</button>{j.client && <small>{j.client}</small>}
          <small>{j.first ? <>{short(j.first)} to {short(j.last!)}, {plural(j.days.filter(d => d.crew).length, 'day')} with somebody there{j.last! < now && <b className="caution"> Past, and not marked as finished</b>}</> : j.start ? 'No times entered for its work yet, so its days are not known' : 'No first day yet'}</small>{j.first && j.missing.length > 0 && <small className="caution">Takes longer: no time for {j.missing.join(', ')}</small>}
          <div className="row"><DayInput label={`First day of ${j.name}`} value={j.start ?? ''} onChange={d => void move(j, d)} /><button disabled={!!busy || begun(j, now)} title={begun(j, now) ? 'Work on it has begun' : undefined} onClick={() => void look(j)}>Find free days</button></div></li>)}</ul>
        {!!read?.rest.length && <p className="hint">Without a work plan, and not agreed to yet: {read.rest.length > 6 ? `${read.rest.slice(0, 6).map(r => r.name).join(', ')} and ${read.rest.length - 6} more` : read.rest.map(r => r.name).join(', ')}.</p>}</section>
      <section aria-label="Days off"><h2>Days off</h2>
        {spans(set.off.filter(d => d >= now)).map(s => <p key={s.from} className="away"><span>{spanWords(s, now)}</span><button className="bare" aria-label={`Work on ${spanWords(s, now)}`} disabled={!!busy} onClick={() => void free(was => was.filter(d => d < s.from || d > s.to))}>×</button></p>)}
        {nextHolidays(now).some(h => !off.has(h.date)) && <><p className="hint">Holidays ahead. Press the ones you keep:</p><div className="choices">{nextHolidays(now).filter(h => !off.has(h.date)).map(h => <button key={h.date} disabled={!!busy} title={dayIn(h.date, now)} onClick={() => void free(was => [...was, h.date])}>{h.name}</button>)}</div></>}
        <form onSubmit={e => { e.preventDefault(); const [a, b] = away, end = b || a; if (!isDay(a) || !isDay(end) || end < a) { setProblem('Give a first day, and a last day that is not before it.'); return; } setAway(['', '']); if (dateAt(a, 366) < end) { setProblem('That is more than a year. Give it in parts.'); return; } void free(was => [...was, ...span(a, end)]); }}>
          <p className="hint">Away from, and up to:</p><div className="row"><input type="date" aria-label="Away from" value={away[0]} onChange={e => setAway([e.target.value, away[1]])} /><input type="date" aria-label="Away up to" value={away[1]} onChange={e => setAway([away[0], e.target.value])} /><button disabled={!away[0] || !!busy}>Add</button></div></form></section>
      <section><Row label="Crews that work at once"><NumberInput label="Crews that work at once" min={1} max={50} value={set.crews} onChange={crews => void usual.change(was => ({ ...was, calendar: { ...calendarOf(was), crews: Math.round(crews) } })).then(setKept).catch(wrong)} /></Row>
        <p className="hint">The days come from each job’s own work plan: the speeds you entered there, and the drying times of its products.</p></section>
    </aside></div>
    {(problem || busy || said) && <footer aria-label="What was done">
      {problem ? <p className="problem" role="alert">{problem}</p> : <p role="status">{busy || said!.text}</p>}
      {!busy && !problem && <div className="actions">{said!.choose?.days.map(d => <button key={d.start} onClick={() => void move(said!.choose!.job, d.start)}>{short(d.start)}, done {short(d.last)}</button>)}{said!.back && <button onClick={() => void act('Putting it back…', async () => { await said!.back!(); return { text: 'Put back as it was.' }; })}>Undo</button>}</div>}
      {!busy && <button className="bare" aria-label="Close this message" onClick={() => { setProblem(''); setSaid(null); }}>×</button>}</footer>}
  </div>;
}

/** On the start page: the way to the calendar, which then covers the page. */
export function CalendarPart({ onOpen }: { onOpen: (id: string) => void }) {
  const [shown, setShown] = useState(false), opener = useRef<HTMLButtonElement>(null), box = useRef<HTMLDivElement>(null);
  // Esc in a date box closes its own little calendar, not this one.
  useEffect(() => { if (!shown) return; box.current?.focus(); const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !(e.target instanceof HTMLInputElement)) setShown(false); }; addEventListener('keydown', esc); return () => { removeEventListener('keydown', esc); opener.current?.focus(); }; }, [shown]);
  return <><button ref={opener} className="card scan-in" onClick={() => setShown(true)}><Icon name="calendar" /><span><b>Calendar of all jobs</b><small>Who you work for when, days off, and the first free day for the next job</small></span></button>
    {shown && <div ref={box} tabIndex={-1} className="over-all" role="dialog" aria-modal="true" aria-label="Calendar"><Calendar onClose={() => setShown(false)} onOpen={onOpen} /></div>}</>;
}
