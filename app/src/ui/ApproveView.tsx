// The page a design is approved on: pictures, what goes where, products, price, days, and what is not settled, with one button. Whoever drives the app through MCP can open this page,
// but only a person can press the button. What is approved is exactly what the page shows: when the job was changed meanwhile, the page shows the new state and asks again.
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { approve, recordSave } from '../core/approve.ts';
import { describeChanges } from '../core/changes.ts';
import { openName } from '../core/choices.ts';
import { planDays, whenWords } from '../core/days.ts';
import { schedule } from '../core/fixtures.ts';
import { bounds, ringArea } from '../core/geometry.ts';
import { glassToClient } from '../core/glassOrder.ts';
import { bookNeeds, sinceYes } from '../core/issue.ts';
import { cutFrom, readJob, writeJob, type Job } from '../core/job.ts';
import { jobMarks } from '../core/marks.ts';
import { agreedOf, dateWords } from '../core/orders.ts';
import { priceOf } from '../core/price.ts';
import { faceWords } from '../core/tileShape.ts';
import { formatLength } from '../core/units.ts';
import { madeBy, money, laidWords, plural } from '../core/words.ts';
import { sheets } from '../install/package.ts';
import { colorSvg, isCurrent } from '../share/presentation.ts';
import { useCatalog } from './catalog.ts';
import type { Opened } from './files.ts';
import { hear, HomeError, keepAgain, readKept, whoWords, type Kept } from './home.ts';
import { Mark } from './icons.tsx';
import { ShelfPart, useShelf } from './ShelfPart.tsx';
import { today } from './today.ts';

const Preview = lazy(() => import('./Preview.tsx'));

export function ApproveView({ opened, onOpen, onClose }: { opened: Opened & { kept: Kept }; /** Opens the job itself. */ onOpen: () => void; onClose: () => void }) {
  const [job, setJob] = useState(opened.job), at = useRef(opened.kept), [news, setNews] = useState(''), shelf = useShelf(opened.kept.id), { catalog } = useCatalog();
  const [by, setBy] = useState(opened.job.client), [note, setNote] = useState(''), [busy, setBusy] = useState(false), [problem, setProblem] = useState(''), [shown, setShown] = useState<number | 'live'>(0), now = useRef(job);
  now.current = job;
  /** Shows the job as it is in the folder now, and says what is different. */
  const again = async () => {
    const { kept, text, by, who } = await readKept(at.current.id); if (kept.rev === at.current.rev) return false;
    const next = readJob(text), changes = describeChanges(now.current, next); at.current = kept; setJob(next);
    // What was just written down here is no news to whoever pressed it.
    if (by === 'app:answer') setNews(''); else if (changes.length) setNews(`Changed a moment ago by ${whoWords(by, who)}: ${changes.slice(0, 3).join('; ')}${changes.length > 3 ? `; and ${changes.length - 3} more` : ''}. The page shows it as it is now.`);
    return true;
  };
  useEffect(() => hear(t => { if (t.type === 'back' || t.type === 'job' && t.id === at.current.id && t.rev !== at.current.rev) void again().catch(e => setProblem((e as Error).message)); }), []);

  const list = useMemo(() => sheets(job), [job]), marks = useMemo(() => jobMarks(job), [job]), since = useMemo(() => sinceYes(job), [job]), needs = useMemo(() => catalog ? bookNeeds(job, catalog).filter(n => n.state !== 'done') : [], [job, catalog]);
  const yes = since && !since.changes.length ? since.approval : null, deal = agreedOf(job), bound = !!since && !yes && deal?.total != null, price = useMemo(() => job.offer.showPrice ? priceOf(job) : null, [job]), days = useMemo(() => job.plan ? planDays(job, job.plan) : null, [job]);
  const pictures = useMemo(() => job.pictures.filter(p => isCurrent(job, p)), [job]), picture = shown === 'live' ? null : pictures[shown] ?? pictures[0], used = new Map(job.materials.map(m => [m.id, m])), len = (v: number) => formatLength(v, job.units);
  const broken = [...marks].filter(([, m]) => !m).map(([id]) => job.surfaces.find(s => s.id === id)!.name), ready = marks.size > 0 && !broken.length, design = openName(job), fixtures = schedule(job).filter(r => !r.hidden), glass = glassToClient(job);
  // The large places are drawn, the largest first; curbs and the sides of a niche are named.
  const laid = list.filter(s => s.layout).map(s => ({ ...s, big: ringArea(s.surface.outline) })).sort((a, b) => b.big - a.big), big = laid.filter((x, i) => i < 3 || x.big > 0.5e6), small = laid.filter(x => !big.includes(x));
  const tileOf = (surface: string) => job.layers.filter(l => l.surface === surface).map(l => `${cutFrom(l).map(id => used.get(id)!.name).join(' and ')}${l.type === 'field' ? `, ${laidWords(l, used.get(l.material))}` : ''}`);

  const agree = async () => {
    setBusy(true); setProblem('');
    try {
      const a = approve(job, { by: by.trim(), role: 'client', on: today(), note: note.trim(), total: price ? price.total : null, surfaces: [...marks.keys()] });
      const next: Job = { ...job, approvals: [...job.approvals, a] }, text = writeJob({ ...next, history: recordSave(job.history, job, next, new Date().toISOString()) });
      at.current = await keepAgain(at.current, text); setJob(readJob(text)); setNews(''); setNote('');
    } catch (e) {
      // Somebody changed the job while the page was being read: what was on it is not what would be approved.
      if (e instanceof HomeError && e.status === 409) { await again().catch(() => {}); setProblem('Not approved yet: the job was changed while you were reading. Look at it again, then press the button.'); } else setProblem((e as Error).message);
    }
    setBusy(false);
  };

  return <div className="approving">
    <header><button className="bare home" onClick={onClose} aria-label="All jobs" title="All jobs"><Mark /></button><b>Approval</b><span /><button onClick={onOpen}>Open the job</button></header>
    <main>
      <div className="show">
        {shown === 'live' || !picture ? <Suspense fallback={<p className="loading">Building the 3D view</p>}><Preview job={job} /></Suspense> : <img src={picture.jpeg} alt={picture.name} />}
        <div className="shots" role="group" aria-label="Pictures">{pictures.map((p, i) => <button key={p.id} aria-pressed={shown !== 'live' && picture === p} onClick={() => setShown(i)} title={p.name}><img src={p.jpeg} alt={p.name} /></button>)}{pictures.length > 0 && <button aria-pressed={shown === 'live'} onClick={() => setShown('live')}>Look round<br />in 3D</button>}</div>
      </div>
      <section className="deal" aria-label="Approval">
        <h1>{job.name}</h1>
        <p className="for">{[job.client && `For ${job.client}`, job.offer.from.trim().split('\n')[0] && `by ${job.offer.from.trim().split('\n')[0]}`].filter(Boolean).join(', ')}</p>
        {design && <p>Design {design.letter}: {design.name}. The others stay in the job.</p>}
        {price && <p className="sum"><b>{money(price.total, job.currency)}</b><span className={price.missing.length ? 'caution' : undefined}>{price.missing.length ? `${plural(price.missing.length, 'item')} without a price yet ${price.missing.length === 1 ? 'is' : 'are'} left out` : price.tax ? 'with tax' : 'in all'}</span></p>}
        {days && days.days.length > 0 && !days.missing.length && <p>{job.plan!.start ? `Work starts ${whenWords(job.plan!, 0)} and takes` : 'The work takes'} {plural(days.days.length, 'working day')}.</p>}
        {news && <p className="news" role="status">{news}</p>}
        {yes ? <p className="yes"><b>Approved by {yes.by}</b><br />{dateWords(yes.on)}{yes.note && `, ${yes.note}`}</p> : <>
          {since && <div className="news"><b>{since.approval.by} approved an earlier version on {dateWords(since.approval.on)}.</b> Different now:<ul className="changes">{since.changes.slice(0, 12).map(c => <li key={c}>{c}</li>)}</ul></div>}
          {bound ? <p>A price was agreed on, so this change needs a change order: open the job, go to <b>Client</b>, <b>Change orders</b>. Once the client agrees to it, the new book is made.</p> : <form onSubmit={e => { e.preventDefault(); void agree(); }}>
            <label>Name of the client<input value={by} onChange={e => setBy(e.target.value)} autoComplete="off" /></label>
            <label>Note <em>if they said yes another way</em><input value={note} onChange={e => setNote(e.target.value)} placeholder="by email, for example" autoComplete="off" /></label>
            <button className="main" disabled={busy || !ready || !by.trim()}>{busy ? 'One moment' : `Approve the design${price ? ' and the price' : ''}`}</button>
            <p className="hint">{ready ? 'This keeps the job exactly as this page shows it, and makes the book: one PDF with everything, and copies for client, installer and buyer. It is a record of what was said, not a signature.' : broken.length ? `Cannot be laid out, so it cannot be approved yet: ${broken.join(', ')}.` : 'No tile is laid yet, so there is nothing to approve.'}</p></form>}</>}
        {problem && <p className="problem" role="alert">{problem}</p>}
        <ShelfPart id={opened.kept.id} job={job} shelf={shelf} />
      </section>

      {needs.length > 0 && !yes && <section className="unsettled"><h2>Not settled yet</h2><p>You can approve all the same. The book says so wherever it matters.</p><dl>{needs.map(n => <div key={n.step}><dt>{n.step}</dt><dd>{n.text}</dd></div>)}</dl></section>}
      <section><h2>What goes where</h2><div className="faces">{big.map(({ surface: s, layout }) => {
        const b = bounds([s.outline]);
        return <figure key={s.id}><div dangerouslySetInnerHTML={{ __html: colorSvg(job, s, layout!, [90, 60]) }} /><figcaption><b>{s.name}</b> <em>{len(b.x1 - b.x0)} × {len(b.y1 - b.y0)}</em>{tileOf(s.id).map(t => <span key={t}>{t}</span>)}</figcaption></figure>;
      })}</div>{small.length > 0 && <dl className="small-places">{[...Map.groupBy(small, x => tileOf(x.surface.id).join('; '))].map(([tile, on]) => <div key={tile}><dt>{on.map(x => x.surface.name).join(', ')}</dt><dd>{tile}</dd></div>)}</dl>}</section>
      <section className="two"><div><h2>Tile and grout</h2><ul className="goods">{[...new Set(job.layers.flatMap(l => [...cutFrom(l), l.grout]))].map(id => used.get(id)!).map(m => <li key={m.id}><i style={{ background: m.color }} /><span><b>{m.name}</b>{[madeBy(m), m.shape !== 'none' && faceWords(m, len), m.shape !== 'none' && m.finish].filter(Boolean).join(', ')}</span></li>)}</ul></div>
        {fixtures.length + glass.length > 0 && <div><h2>Fixtures and glass</h2><ul className="goods">{fixtures.map(r => <li key={r.part.id + r.slot}><span><b>{r.slot}</b>{[r.part.name, r.part.maker, r.part.sku && `item ${r.part.sku}`].filter(Boolean).join(', ')}</span></li>)}{glass.map(g => <li key={g.place}><span><b>{g.place}</b>{g.what}</span></li>)}</ul></div>}</section>
      {price && <section className="two"><div><h2>Price</h2><table><tbody>{(job.offer.itemized ? price.lines : [{ text: 'Work and materials', amount: price.subtotal }]).map((l, i) => <tr key={i}><td>{l.text}</td><td>{money(l.amount, job.currency)}</td></tr>)}{price.tax !== 0 && <tr><td>Tax</td><td>{money(price.tax, job.currency)}</td></tr>}<tr className="all"><td>Total</td><td>{money(price.total, job.currency)}</td></tr></tbody></table>{price.missing.length > 0 && <p className="caution">Not in this price: {price.missing.join(', ')}.</p>}</div>
        {(job.offer.excludes.trim() || job.offer.terms.trim()) && <div>{job.offer.excludes.trim() && <><h2>Not included</h2><p className="lines">{job.offer.excludes.trim()}</p></>}{job.offer.terms.trim() && <><h2>Conditions</h2><p className="lines">{job.offer.terms.trim()}</p></>}</div>}</section>}
      <p className="hint last">Pictures and drawings are our own likeness of each material, not the maker’s pictures. Real tile and stone differ from piece to piece: judge color and finish from samples in the light of the room.{job.pictures.length > 0 && ' Furniture, towels and plants only show the room and are not part of the work.'}</p>
    </main>
  </div>;
}
