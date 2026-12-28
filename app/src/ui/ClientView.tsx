import { BookPart } from './BookPart.tsx';
import { PaperActions } from './PdfButtons.tsx';
import { beforeOf } from '../core/before.ts';
import { useEffect, useMemo, useRef, useState } from 'react';
import { approve, approvedJob, backTo, changesSince } from '../core/approve.ts';
import { openName, otherPictures } from '../core/choices.ts';
import { newId, writeJob, type Approval, type Job, type Offer, type Picture } from '../core/job.ts';
import { jobMarks, sceneMark, standing } from '../core/marks.ts';
import { priceOf } from '../core/price.ts';
import { money, plural } from '../core/words.ts';
import { sheets } from '../install/package.ts';
import { ROLE_WORDS, standingLines } from '../install/record.ts';
import { isCurrent, presentationHtml } from '../share/presentation.ts';
import type { Look } from '../view/camera.ts';
import { QUALITIES, QUALITY, type QualityKey } from '../view/quality.ts';
import { changeOrderHtml } from '../share/changeOrder.ts';
import { billHtml } from '../share/bill.ts';
import { BillsPart } from './BillsPart.tsx';
import { OrdersPart } from './OrdersPart.tsx';
import { Choice, DayInput, Row, TextInput, Words } from './fields.tsx';
import { download } from './files.ts';
import { useRoomPicture, type RoomPicture } from './roomPicture.ts';
import { ShelfPart, useShelf } from './ShelfPart.tsx';
import { today, todayWords } from './today.ts';
import { onScreen, Sides, type Side } from './narrow.tsx';

const ROLES = Object.entries(ROLE_WORDS) as [Approval['role'], string][];

/** What the client gets to see and agrees to: the presentation, approvals, and the history of the job. */
export function ClientView({ job, history, onEdit, id, onApprove }: { job: Job; history: Job['history']; onEdit: (patch: Partial<Job>) => void; /** Of the job in the folder; null when it is not in one. */ id: string | null; onApprove: () => void }) {
  const design = [job.surfaces, job.materials, job.layers, job.stock, job.onHand, job.rules, job.units];
  const list = useMemo(() => sheets(job), design), marks = useMemo(() => jobMarks(job), design);
  const room = useRoomPicture(job), html = useMemo(() => presentationHtml(room.picture ? { ...job, pictures: [room.picture] } : job, todayWords(), list), [job, list, room.picture]);
  const now = sceneMark(job), offer = job.offer, setOffer = (patch: Partial<Offer>) => onEdit({ offer: { ...offer, ...patch } });
  const price = useMemo(() => priceOf(job), [...design, job.offer]);
  const [paper, setPaper] = useState<string | null>(null), order = job.orders?.find(o => o.id === paper) ?? null, bill = job.bills?.find(b => b.id === paper) ?? null, page = useMemo(() => order ? { title: `Change order ${order.number}`, file: `change-order-${order.number}`, kind: 'Change order', html: changeOrderHtml(job, order) } : bill ? { title: `Invoice ${bill.name}`, file: `invoice-${newId(bill.name, [])}`, kind: 'Invoice', html: billHtml(job, bill) } : null, [order, bill, job.name, job.client, job.approvals, job.orders, job.offer.from, job.currency]);
  const name = (what: string, type: string) => `${newId(job.name, [])}-${what}.${type}`;
  const [side, setSide] = useState<Side>('paper'), show = (id: string | null) => { setPaper(id); if (id) setSide('paper'); }, seen = useMemo(() => onScreen(page?.html ?? html), [page, html]);
  return <div className={`client see-${side}`}>
    <Sides side={side} own="What you enter" paper="What they see" onSide={setSide} />
    <section aria-label="For the client">
      {openName(job) && <p className="hint">For the design that is open: {openName(job)!.letter}. {openName(job)!.name}. The proposal, under Estimate, has them all.</p>}
      {id && <p className="to-approve"><button className="main" disabled={!job.layers.length} onClick={onApprove}>Open the approval page</button><small>Pictures, products, price and open points on one page. After the yes, the finished book is made by itself.</small></p>}
      <div className="actions"><PaperActions job={job} html={() => html} what="presentation" file="presentation" disabled={!list.length} /></div>
      <BookPart job={job} first="client" />
      <Row label="Client"><TextInput optional label="Client" value={job.client} onChange={client => onEdit({ client })} /></Row>
      <Row label="PO number"><TextInput optional label="PO number" value={job.po ?? ''} onChange={po => onEdit({ po: po.trim() || undefined })} /></Row>
      <label className="long">Words at the start<Words label="Words at the start" value={offer.intro} onChange={intro => setOffer({ intro })} /></label>

      <h2>Pictures</h2>
      <Pictures job={job} now={now} room={room} onEdit={onEdit} />

      <h2>Price</h2>
      <label className="tick"><input type="checkbox" checked={offer.showPrice} onChange={e => setOffer({ showPrice: e.target.checked })} /> Show a price</label>
      {offer.showPrice && <p>Total: <b>{money(price.total, job.currency)}</b></p>}
      {offer.showPrice && price.missing.length > 0 && <details className="missing"><summary className="caution">No price yet for {plural(price.missing.length, 'thing')}. The presentation says that they are left out.</summary><ul>{price.missing.map((m, i) => <li key={i}>{m}</li>)}</ul></details>}
      <p className="hint">Labor, tax and the lines of the price are under Estimate.</p>

      <h2>Approvals</h2>
      {id && <Books id={id} job={job} />}
      {job.approvals.map(a => <ApprovalCard key={a.id} job={job} approval={a} marks={marks} total={price.total} onRemove={() => { const own = (job.orders ?? []).filter(o => o.contract === a.id); if (confirm(`Remove the approval by ${a.by}?${own.length ? ` Its ${plural(own.length, 'change order')} would go too.` : ''}`)) onEdit({ approvals: job.approvals.filter(x => x !== a), ...own.length ? { orders: (job.orders ?? []).filter(o => !own.includes(o)) } : {} }); }}
        onSave={() => download(writeJob({ ...approvedJob(a), name: `${job.name}, approved ${a.on}` }), name(`approved-${a.on}`, 'json'))} onBack={() => onEdit(backTo(job, a))} />)}
      <NewApproval key={job.approvals.length} job={job} marks={marks} total={offer.showPrice ? price.total : null} onAdd={a => onEdit({ approvals: [...job.approvals, a] })} />

      <OrdersPart job={job} shown={order?.id ?? null} onShow={show} onEdit={onEdit} />
      <BillsPart job={job} shown={bill?.id ?? null} onShow={show} onEdit={onEdit} />

      <h2>History</h2>
      <p className="hint">Written each time you save.</p>
      {history.length === 0 ? <p>Not saved yet.</p> : [...history].reverse().slice(0, 50).map((h, i) => <details key={h.at + i} open={i === 0}><summary>{new Date(h.at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}</summary><ul className="changes">{h.changes.map((c, k) => <li key={k}>{c}</li>)}</ul></details>)}
      {history.length > 50 && <button onClick={() => download(history.map(h => [h.at, ...h.changes].join('\n  ')).join('\n') + '\n', name('history', 'txt'), 'text/plain')}>Save all {plural(history.length, 'entry', 'entries')}</button>}
    </section>
    {page ? <div className="order-paper"><div><b>{page.title}</b> <PaperActions key={page.file} job={job} html={() => page.html} what={page.title} printText="Print it" file={page.file} /> <button className="bare" onClick={() => setPaper(null)}>Back to the presentation</button></div><iframe title={page.kind} srcDoc={seen} sandbox="allow-same-origin" /></div>
      : list.length ? <iframe title="Presentation" srcDoc={seen} sandbox="allow-same-origin" /> : <p className="empty">Lay some tile first. The presentation is made from it.</p>}
  </div>;
}

function Books({ id, job }: { id: string; job: Job }) { return <ShelfPart id={id} job={job} shelf={useShelf(id)} />; }

function Pictures({ job, now, room, onEdit }: { job: Job; now: string; /** What the front shows while the job has no pictures. */ room: RoomPicture; onEdit: (patch: Partial<Job>) => void }) {
  const [quality, setQuality] = useState<QualityKey>('clean'), [working, setWorking] = useState<{ name: string; part: number } | null>(null), [problem, setProblem] = useState('');
  const stop = useRef<AbortController | null>(null), latest = useRef({ job, onEdit });
  latest.current = { job, onEdit }; // a picture takes a while, and the job may be edited meanwhile
  useEffect(() => () => stop.current?.abort(), []);
  const set = (pictures: Picture[]) => onEdit({ pictures });
  /** One after the other. A picture that is made again keeps its place. */
  const make = async (wanted: { id: string | null; name: string; look: Look; surroundings: boolean }[]) => {
    const control = stop.current = new AbortController();
    setProblem('');
    try {
      const { makePicture } = await import('../view/keep.ts');
      for (const w of wanted) {
        setWorking({ name: w.name, part: 0 });
        const made = await makePicture(latest.current.job, { ...w, id: w.id ?? newId(w.name, latest.current.job.pictures.map(p => p.id)), width: 1920, height: 1080, ...QUALITY[quality] }, part => setWorking({ name: w.name, part }), control.signal);
        if (!made || control.signal.aborted) break;
        const { job: j, onEdit: edit } = latest.current;
        edit({ pictures: j.pictures.some(p => p.id === made.id) ? j.pictures.map(p => p.id === made.id ? made : p) : [...j.pictures, made] });
        await new Promise(done => setTimeout(done)); // lets the edit arrive before the next one is based on it
      }
    } catch (e) { setProblem((e as Error).message); }
    setWorking(null);
  };
  const other = useMemo(() => otherPictures(job), [job.pictures, job.choices, job.openChoice, job.lighting, job.materials]);
  const old = job.pictures.filter(p => !isCurrent(job, p, now) && !other.has(p.made)), again = (p: Picture) => ({ id: p.id, name: p.name, look: p, surroundings: p.surroundings });
  const views = job.views.filter(v => !job.pictures.some(p => p.name === v.name));
  return <>
    {job.pictures.map((p, i) => <div key={p.id} className="picture"><img src={p.jpeg} alt={p.name} /><div>
      <TextInput label="Picture name" value={p.name} onChange={n => set(job.pictures.map(x => x === p ? { ...x, name: n } : x))} />
      {beforeOf(job, p) && <small>Shown beside the room as it was filmed</small>}{other.has(p.made) && !isCurrent(job, p, now) && <small>Shows {other.get(p.made)}</small>}{old.includes(p) && <small className="caution">Made before the last change of the design.</small>}
      <button disabled={i === 0} onClick={() => set(job.pictures.map((x, k) => k === i - 1 ? p : k === i ? job.pictures[i - 1] : x))}>Move up</button> <button aria-label={`Remove picture ${p.name}`} onClick={() => set(job.pictures.filter(x => x !== p))}>Remove</button></div></div>)}
    {room.working && <p role="status">Taking a picture of the room for the front…</p>}
    {room.picture && <div className="picture"><img src={room.picture.jpeg} alt="The design, from the 3D view" /><div><p>On the front for now: a quick picture from the 3D view. It follows the design until you keep it.</p><button onClick={() => set([{ ...room.picture!, id: newId(room.picture!.name, []) }])}>Keep it in the job</button></div></div>}
    {working ? <p role="status">Working on {working.name}: {Math.round(working.part * 100)}% <button onClick={() => stop.current?.abort()}>Stop</button></p> : <>
      {old.length > 0 && <button onClick={() => make(old.map(again))}>Make {plural(old.length, 'old picture')} again</button>}
      {views.length > 0 && <button onClick={() => make(views.map(v => ({ id: null, name: v.name, look: v, surroundings: true })))}>Make {views.length === 1 ? `a picture of ${views[0].name}` : `pictures of ${views.length} saved views`}</button>}
      {(old.length > 0 || views.length > 0) && <Row label="Quality"><Choice label="Picture quality" value={quality} options={QUALITIES} onChange={setQuality} /></Row>}</>}
    {problem && <p className="problem" role="alert">{problem}</p>}
    <p className="hint">{job.views.length ? 'The first one goes on the front.' : 'For a realistic one, save a view under 3D view, then make a picture of it here.'} Pictures are kept in the job file, which grows by up to 1 MB for each.</p>
  </>;
}

function ApprovalCard({ job, approval: a, marks, total, onRemove, onSave, onBack }: { job: Job; approval: Approval; marks: Map<string, string | null>; total: number; onRemove: () => void; onSave: () => void; onBack: () => void }) {
  const since = (job.orders ?? []).filter(o => o.contract === a.id && o.state === 'agreed').sort((x, y) => x.number - y.number);
  const lines = standingLines(standing(job, a, marks)), changed = lines.some(l => l.state !== 'same' && l.state !== 'new');
  const { changes, currency, problem } = useMemo(() => {
    try { return { changes: changesSince(job, a), currency: approvedJob(a).currency, problem: '' }; } catch (e) { return { changes: [], currency: job.currency, problem: (e as Error).message }; }
  }, [job, a]);
  return <div className="approval" role="group" aria-label={`Approval by ${a.by}`}><b>{a.by}</b>, {ROLE_WORDS[a.role]}, {a.on}{a.note && <small>{a.note}</small>}
    {since.length > 0 && <p>Changed since by {since.length === 1 ? 'change order' : 'change orders'} {since.map(o => o.number).join(', ')}, which the client agreed to.</p>}
    {!since.length && lines.map(l => <p key={l.state} className={l.state === 'same' ? '' : l.state === 'new' ? 'caution' : 'problem'}>{l.text}</p>)}
    {a.total !== null && since.length > 0 && <p>Price approved: {money(a.total, currency)}.</p>}
    {a.total !== null && !since.length && <p className={Math.abs(a.total - total) < 0.005 && currency === job.currency ? '' : 'caution'}>Price approved: {money(a.total, currency)}{Math.abs(a.total - total) >= 0.005 && `. It is now ${money(total, job.currency)}`}.</p>}
    {problem ? <p className="problem">The approved version could not be read. {problem}</p> : changes.length > 0 ? <details><summary>{plural(changes.length, 'change')} in the job since</summary><ul className="changes">{changes.map((c, i) => <li key={i}>{c}</li>)}</ul></details>
      : changed && <p className="hint">Nothing in the job was edited: this version of the app works the pieces out a little differently.</p>}
    <button disabled={!!problem} onClick={onSave}>Save the approved version</button> {!problem && changes.length > 0 && <button title="Surfaces, tile, materials, limits and prices as they were. The site record stays, and Undo takes it back." onClick={onBack}>Go back to this design</button>} <button aria-label={`Remove approval by ${a.by}`} onClick={onRemove}>Remove</button>
  </div>;
}

function NewApproval({ job, marks, total, onAdd }: { job: Job; marks: Map<string, string | null>; total: number | null; onAdd: (a: Approval) => void }) {
  const ready = job.surfaces.filter(s => marks.get(s.id));
  const [named, setBy] = useState<string | null>(null), by = named ?? job.client, [role, setRole] = useState<Approval['role']>('client'), [on, setOn] = useState(today), [note, setNote] = useState(''), [without, setWithout] = useState<string[]>([]), [priced, setPriced] = useState(true), [problem, setProblem] = useState('');
  const surfaces = ready.filter(s => !without.includes(s.id)).map(s => s.id);
  if (!ready.length) return <p className="hint">There is nothing to approve yet.</p>;
  return <details><summary>Record an approval</summary>
    <Row label="Who"><input aria-label="Approved by" value={by} onChange={e => setBy(e.target.value)} /></Row>
    <Row label="As"><Choice label="Approved as" value={role} options={ROLES} onChange={setRole} /></Row>
    <Row label="Day"><DayInput label="Approved on" value={on} onChange={setOn} /></Row>
    <Row label="Note"><input aria-label="Approval note" placeholder="by email, for example" value={note} onChange={e => setNote(e.target.value)} /></Row>
    {ready.map(s => <label key={s.id} className="tick"><input type="checkbox" checked={!without.includes(s.id)} onChange={e => setWithout(e.target.checked ? without.filter(x => x !== s.id) : [...without, s.id])} /> {s.name}</label>)}
    {total !== null && <label className="tick"><input type="checkbox" checked={priced} onChange={e => setPriced(e.target.checked)} /> The price, {money(total, job.currency)}</label>}
    <button className="main" disabled={!by.trim() || !surfaces.length} onClick={() => {
      try { onAdd(approve(job, { by: by.trim(), role, on, note: note.trim(), surfaces, total: priced ? total : null })); } catch (e) { setProblem((e as Error).message); }
    }}>Record approval</button>
    {problem && <p className="problem" role="alert">{problem}</p>}
    <p className="hint">This keeps a copy of the job as it is now, so later changes show. It is your note of what was said, not a signature.</p>
  </details>;
}
