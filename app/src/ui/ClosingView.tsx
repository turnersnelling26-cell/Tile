import { useMemo, useState } from 'react';
import { closingOf, testsOf, withLot, type Point } from '../core/closing.ts';
import { newId, type Job, type Site } from '../core/job.ts';
import { plural } from '../core/words.ts';
import { hasWet, wetPlan } from '../core/wet.ts';
import { usedIn, warrantyWords, READ_ON } from '../core/warranty.ts';
import { closingHtml } from '../share/closing.ts';
import { useCatalog } from './catalog.ts';
import { DayInput, NumberInput, Row, TextInput, Words } from './fields.tsx';
import { download } from './files.ts';
import { print } from './print.ts';
import { Photos } from './SiteView.tsx';
import { today, todayWords } from './today.ts';

/** The end of the job: what is still missing, filled in here, and the file for the client growing beside it. */
export function ClosingView({ job, onEdit, onClose }: { job: Job; onEdit: (patch: Partial<Job>) => void; onClose: () => void }) {
  const { catalog, problem } = useCatalog(), { site } = job, set = (patch: Partial<Site>) => onEdit({ site: { ...site, ...patch } });
  const made = useMemo(() => catalog && { ...closingOf(job, catalog), html: closingHtml(job, catalog, todayWords()) }, [job, catalog]);
  if (problem) return <p className="problem empty" role="alert">The catalog could not be read. {problem}</p>;
  if (!made) return <p className="empty">Loading the catalog</p>;
  const { points, warranties, html } = made, done = points.filter(p => p.done).length, used = usedIn(job), tests = testsOf(job), spare = site.spare ?? [], end = site.closing ?? { finished: null, promise: '' }, wet = hasWet(wetPlan(job));
  const setEnd = (patch: Partial<typeof end>) => { const next = { ...end, ...patch }; onEdit({ site: { ...site, closing: next.finished || next.promise.trim() ? next : undefined } }); };
  const jump = (p: Point) => document.getElementById(`closing-${p.go}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const places = <><option value="">Whole job</option>{job.surfaces.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</>;
  return <div className="closing">
    <section aria-label="Closing file">
      <div className="actions"><button className="main" disabled={!used.length} onClick={() => print(html)}>Print the closing file</button> <button disabled={!used.length} onClick={() => download(html, `${newId(job.name, [])}-closing-file.html`, 'text/html')}>Save it as a web page</button> <button className="bare" onClick={onClose}>Back to On site</button></div>
      <h2>Before you hand it over: {done} of {points.length}</h2>
      <ul className="points" aria-label="Before you hand it over">{points.map(p => <li key={p.id} className={p.done ? 'done' : ''}><span aria-hidden="true">{p.done ? '✓' : '○'}</span><div>{p.done ? p.text : <button className="bare" onClick={() => p.go === 'punch' ? onClose() : jump(p)}>{p.text}</button>}{!p.done && <small>{p.why}</small>}</div></li>)}</ul>

      <h2 id="closing-made">Lot and shade numbers</h2>
      <p className="hint">They are printed on the box or bag.</p>
      {used.map(m => <div key={m.id} className="lot"><span>{m.name}</span><TextInput optional label={`Lot of ${m.name}`} placeholder="Lot or shade" value={site.lots.find(l => l.material === m.id)?.lot ?? ''} onChange={lot => onEdit({ site: withLot(site, m.id, lot, taken => newId('lot', taken)) })} /></div>)}

      {(wet || tests.length > 0) && <><h2 id="closing-test">Water test</h2>
        {tests.map(t => { const put = (patch: Partial<typeof t>) => set({ tests: (site.tests ?? []).map(x => x.id === t.id ? { ...x, ...patch } : x) }); return <div key={t.id} className="test" role="group" aria-label="Water test">
          <Row label="Filled on"><DayInput label="Test filled on" value={t.on} onChange={on => put({ on })} /></Row>
          <Row label="What"><select aria-label="Test where" value={t.surface ?? ''} onChange={e => put({ surface: e.target.value || null })}><option value="">The whole shower</option>{job.surfaces.filter(s => s.wet).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Row>
          <Row label="Stood for"><NumberInput label="Test hours" unit="h" min={0.1} max={1000} value={t.hours} onChange={hours => put({ hours })} /></Row>
          <div className="tabs" role="group" aria-label="Result"><button aria-pressed={t.tight} onClick={() => put({ tight: true })}>The level held</button><button aria-pressed={!t.tight} onClick={() => put({ tight: false })}>It lost water</button></div>
          <Row label="By"><TextInput optional label="Tested by" value={t.by} onChange={by => put({ by })} /></Row>
          <Row label="Note"><TextInput optional label="Test note" value={t.note} onChange={note => put({ note })} /></Row>
          <button className="bare" onClick={() => { const left = (site.tests ?? []).filter(x => x.id !== t.id); set({ tests: left.length ? left : undefined }); }}>Remove this test</button></div>; })}
        <NewTest again={tests.length > 0} onAdd={(hours, tight) => set({ tests: [...site.tests ?? [], { id: newId('test', (site.tests ?? []).map(t => t.id)), surface: null, on: today(), hours, tight, by: site.work.at(-1)?.by ?? '', note: '' }] })} />
        <p className="hint">How high to fill it and how long it stands is for your local code or inspector to say.</p></>}

      <h2 id="closing-spare">Left with the client</h2>
      {spare.map(x => { const put = (patch: Partial<typeof x>) => set({ spare: spare.map(y => y === x ? { ...y, ...patch } : y) }), name = job.materials.find(m => m.id === x.material)!.name; return <div key={x.id} className="spare" role="group" aria-label={`Left: ${name}`}><b>{name}</b><button aria-label={`Remove ${name}`} onClick={() => { const left = spare.filter(y => y !== x); set({ spare: left.length ? left : undefined }); }}>×</button>
        <TextInput label="How much" value={x.amount} onChange={amount => put({ amount })} /><TextInput optional label="Where it is kept" placeholder="Where it is kept" value={x.note} onChange={note => put({ note })} /></div>; })}
      <select aria-label="Leave some of" value="" onChange={e => set({ spare: [...spare, { id: newId('spare', spare.map(x => x.id)), material: e.target.value, amount: '1 box', note: '' }] })}><option value="" disabled>Write down spare tile or grout</option>{used.filter(m => !spare.some(x => x.material === m.id)).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select>

      <h2 id="closing-end">The end of the job</h2>
      {end.finished ? <Row label="Finished on"><DayInput label="Finished on" value={end.finished} onChange={finished => setEnd({ finished })} /></Row> : <button onClick={() => setEnd({ finished: today() })}>Finished today</button>}
      <label className="long">Your own warranty, in your words<Words label="Your own warranty" value={end.promise} placeholder="How long you stand behind your work, and for what" onChange={promise => setEnd({ promise })} /></label>

      <h2 id="closing-warranty">Makers’ warranties</h2>
      {warranties.length === 0 && <p className="hint">No system warranty of Schluter, LATICRETE, Custom or MAPEI matches this job: it has no mortar or waterproofing of theirs, or they are not real products yet. Those four are the ones the app knows.</p>}
      {warranties.map(j => <div key={j.doc.id} className="warranty" role="group" aria-label={j.doc.title}><b>{j.doc.maker}</b> <span className={j.fits ? 'fits' : 'caution'}>{j.fits ? 'In the file' : 'Not in the file'}</span><p>{j.doc.title}, {j.doc.length}.</p><p className={j.fits ? 'hint' : 'caution'}>{warrantyWords(j)}</p>
        <details><summary>What it asks for</summary><ul>{[...j.doc.asks, ...j.doc.not].map(t => <li key={t}>{t}</li>)}</ul><p><b>A claim:</b> {j.doc.claim}</p></details><small><a href={j.doc.url} target="_blank" rel="noreferrer">{j.doc.version}</a>, read on {READ_ON}{j.doc.seller && ', at a seller'}</small></div>)}
      {warranties.length > 0 && <p className="hint">Only the maker decides whether its warranty applies. The text in force on the day of the purchase counts.</p>}

      <h2 id="closing-photos">Photos{site.photos.length > 0 && `: ${plural(site.photos.length, 'photo')}`}</h2>
      <p className="hint">Say what each one shows. Those without it stay in the as-built record and are left out here.</p>
      <Photos site={site} here={undefined} places={places} onAdd={list => set({ photos: list.reduce((all, p) => [...all, { ...p, id: newId('photo', all.map(x => x.id)), surface: null, note: '' }], site.photos) })} onChange={(id, patch) => set({ photos: site.photos.map(p => p.id === id ? { ...p, ...patch } : p) })} onDrop={id => set({ photos: site.photos.filter(p => p.id !== id) })} />
    </section>
    {used.length ? <iframe title="Closing file" srcDoc={html} sandbox="allow-same-origin" /> : <p className="empty">Lay some tile first. The closing file is made from it.</p>}
  </div>;
}

function NewTest({ again, onAdd }: { again: boolean; onAdd: (hours: number, tight: boolean) => void }) {
  const [hours, setHours] = useState(24);
  return <div className="new-test"><span>{again ? 'Another test. It stood for' : 'It stood for'}</span><NumberInput label="Hours it stood" unit="h" min={0.1} max={1000} value={hours} onChange={setHours} /><button onClick={() => onAdd(hours, true)}>The level held</button><button onClick={() => onAdd(hours, false)}>It lost water</button></div>;
}
