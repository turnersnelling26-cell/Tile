import { PdfButton } from './PdfButtons.tsx';
import { stamped } from '../share/stamp.ts';
import { useMemo, useRef, useState } from 'react';
import { cutFrom, newId, PHOTO_STAGES, settingOf, type Job, type Site, type Surface } from '../core/job.ts';
import { BLOCKING_NOTE } from '../core/blocking.ts';
import { STAGE_WORDS, type PhotoStage } from '../core/closing.ts';
import { isWall } from '../core/courses.ts';
import { flatLimit, judge, leanWords, stepLimit } from '../core/flat.ts';
import { formatLength, inches } from '../core/units.ts';
import { siteHtml } from '../install/package.ts';
import { correct, refit } from '../install/refit.ts';
import { leanOf, leanTo, MOST_LEAN } from '../install/plumb.ts';
import { siteSizes } from '../install/setout.ts';
import { print } from './print.ts';
import { DayInput, LengthInput, MaybeLengthInput, TextInput } from './fields.tsx';
import { TapePart } from './TapePart.tsx';
import { shrink } from './photo.ts';
import { SidesPicture } from './SettingView.tsx';
import { Standing, type Stand } from './Standing.tsx';
import { dayOf, today, todayWords } from './today.ts';

const WORK = ['Surface checked and flat', BLOCKING_NOTE, 'Waterproofing put on', 'Waterproofing tested', 'Tile set', 'Grouted', 'Sealant put in', 'Sealed', 'Cleaned and handed over'];

/** What was measured, done and used on site, and what is still open. All of it is kept in the job file and prints with the job package. */
export function SiteView({ job, surface, onEdit, onClosing, onResult }: { job: Job; surface: Surface | undefined; onEdit: (patch: Partial<Job>) => void; onClosing: () => void; onResult: () => void }) {
  const { site, units } = job, set = (patch: Partial<Site>) => onEdit({ site: { ...site, ...patch } });
  const [who, setWho] = useState(site.work.at(-1)?.by ?? ''), [doing, setDoing] = useState(''), [open, setOpen] = useState('');
  const change = <K extends 'work' | 'lots' | 'punch' | 'photos'>(list: K, id: string, patch: Partial<Site[K][number]>) => set({ [list]: (site[list] as { id: string }[]).map(x => x.id === id ? { ...x, ...patch } : x) });
  const drop = (list: 'work' | 'lots' | 'punch' | 'level' | 'photos', id: string) => set({ [list]: (site[list] as { id: string }[]).filter(x => x.id !== id) });
  const next = (what: string, list: { id: string }[]) => newId(what, list.map(x => x.id));
  const places = <><option value="">Whole job</option>{job.surfaces.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</>;
  const used = new Set([...job.layers.flatMap(l => [...cutFrom(l), l.grout, ...(l.type === 'field' && l.soldAs ? [l.soldAs] : [])]), ...job.surfaces.flatMap(s => settingOf(job, s))]);
  const waiting = site.punch.filter(p => p.done === null).length, top = useRef<HTMLDivElement>(null), tiled = job.surfaces.filter(s => job.layers.some(l => l.surface === s.id)), wet = tiled.some(s => s.wet), test = site.tests?.at(-1);
  const go = (part: string) => () => top.current?.querySelector(`[data-part="${part}"]`)?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }), some = (list: { surface: string | null }[]) => tiled.filter(s => list.some(x => x.surface === s.id)).length, over = site.level.filter(r => judge(job, r).over).length;
  const stands: Stand[] = [
    { id: 'sizes', state: tiled.length && some(site.sizes) === tiled.length ? 'good' : 'none', title: 'Sizes', says: `${some(site.sizes)} of ${tiled.length} surfaces`, onGo: go('sizes') },
    { id: 'flat', state: over ? 'open' : tiled.length && some(site.level) === tiled.length ? 'good' : 'none', title: 'Flatness', says: over ? `${over} over your limit` : `${some(site.level)} of ${tiled.length} surfaces`, onGo: go('flat') },
    ...wet ? [{ id: 'water', state: !test ? 'none' as const : test.tight ? 'good' as const : 'open' as const, title: 'Water test', says: !test ? 'None written down' : test.tight ? `Tight after ${test.hours} hours` : 'It was not tight' }] : [],
    { id: 'work', state: site.work.length ? 'good' : 'none', title: 'Work', says: site.work.length ? `Last: ${site.work.at(-1)!.what}` : 'Nothing written down', onGo: go('work') },
    { id: 'photos', state: site.photos.length ? 'good' : 'none', title: 'Photos', says: site.photos.length ? `${site.photos.length} kept` : 'None yet', onGo: go('photos') },
    { id: 'punch', state: waiting ? 'open' : site.punch.length ? 'good' : 'none', title: 'Still to do', says: waiting ? `${waiting} open` : site.punch.length ? 'All done' : 'Nothing on the list', onGo: go('punch') },
  ];
  return <div className="record" ref={top}>
    <div className="actions"><button className="main" onClick={onClosing}>Closing file for the client</button> <button onClick={() => print(siteHtml(job, todayWords()))}>Print the as-built record</button> <PdfButton text="As-built record as PDF" name={`${newId(job.name, [])}-as-built`} html={() => stamped(siteHtml(job, todayWords()), job, todayWords())} /> <button onClick={onResult}>Hours, receipts, was it worth it?</button></div>

    <Standing label="How far the site is" list={stands} />
    <TapePart job={job} onEdit={onEdit} always />
    <h2 data-part="sizes">Measured on site{surface && `: ${surface.name}`}</h2>
    {!surface ? <p className="hint">Add a surface first.</p> : <>
      <p className="hint">Type what the tape says. The drawing does not change by itself. With every side and enough diagonals measured, the button below corrects it, and the cuts follow.</p>
      <div className="measured"><table aria-label="Measured sizes"><thead><tr><th>Size</th><th>In the drawing</th><th>Measured</th><th>Difference</th></tr></thead><tbody>{siteSizes(surface).map(s => {
        const mine = site.sizes.find(x => x.surface === surface.id && x.check === s.check), off = mine ? mine.measured - s.size : 0;
        return <tr key={s.check}><td>{s.what}</td><td>{formatLength(s.size, units)}</td>
          <td><MaybeLengthInput label={`Measured, ${s.what}`} value={mine?.measured ?? null} units={units} onChange={v => {
            const others = site.sizes.filter(x => x !== mine);
            set({ sizes: v === null ? others : [...others, { surface: surface.id, check: s.check, drawn: s.size, measured: v }] });
          }} /></td>
          <td>{mine && (Math.abs(off) < 0.05 ? 'none' : `${formatLength(Math.abs(off), units)} ${off > 0 ? 'more' : 'less'}`)}{mine && Math.abs(mine.drawn - s.size) > 0.05 && <small className="caution">The drawing said {formatLength(mine.drawn, units)} when this was measured.</small>}</td></tr>;
      })}</tbody></table><figure><SidesPicture s={surface} /><figcaption className="hint">The numbers are the corners in the list.</figcaption></figure></div>
      <Correct key={surface.id} job={job} surface={surface} onEdit={onEdit} />

      <Level key={`level ${surface.id}`} job={job} surface={surface} onAdd={r => set({ level: [...site.level, { ...r, id: next(r.type, site.level), surface: surface.id, on: today() }] })} onDrop={id => drop('level', id)} onEdit={onEdit} /></>}

    <h2 data-part="work">Work done</h2>
    <form className="actions" onSubmit={e => {
      e.preventDefault();
      if (!doing.trim()) return;
      set({ work: [...site.work, { id: next('work', site.work), surface: surface?.id ?? null, on: today(), what: doing.trim(), by: who.trim(), note: '' }] });
      setDoing('');
    }}>
      <input aria-label="What was done" list="work-kinds" placeholder="What was done" value={doing} onChange={e => setDoing(e.target.value)} /><datalist id="work-kinds">{WORK.map(w => <option key={w} value={w} />)}</datalist>
      <input aria-label="Done by" placeholder="By whom" value={who} onChange={e => setWho(e.target.value)} /><button disabled={!doing.trim()}>Add{surface && `, for ${surface.name}`}</button>
    </form>
    {site.work.length > 0 && <table aria-label="Work done" className="by-row"><thead><tr><th>What</th><th>Where</th><th>Date</th><th>By</th><th>Note</th><th /></tr></thead><tbody>{site.work.map(w => <tr key={w.id}>
      <td data-label="What" className="whole"><TextInput label="Work" value={w.what} onChange={what => change('work', w.id, { what })} /></td><td data-label="Where"><select aria-label="Work where" value={w.surface ?? ''} onChange={e => change('work', w.id, { surface: e.target.value || null })}>{places}</select></td>
      <td data-label="Date"><DayInput label="Work date" value={w.on} onChange={on => change('work', w.id, { on })} /></td><td data-label="By"><TextInput optional label="Work by" value={w.by} onChange={by => change('work', w.id, { by })} /></td>
      <td data-label="Note"><TextInput optional label="Work note" value={w.note} onChange={note => change('work', w.id, { note })} /></td><td className="gone"><button aria-label={`Remove work ${w.what}`} onClick={() => drop('work', w.id)}>×</button></td></tr>)}</tbody></table>}

    <h2>Materials used</h2>
    <p className="hint">The lot, shade or batch number on the packs, for repairs later.</p>
    {site.lots.length > 0 && <table aria-label="Lots" className="by-row"><thead><tr><th>Material</th><th>Lot or shade</th><th>Note</th><th /></tr></thead><tbody>{site.lots.map(l => <tr key={l.id}>
      <td>{job.materials.find(m => m.id === l.material)!.name}</td><td data-label="Lot or shade"><TextInput optional label="Lot" value={l.lot} onChange={lot => change('lots', l.id, { lot })} /></td>
      <td data-label="Note"><TextInput optional label="Lot note" value={l.note} onChange={note => change('lots', l.id, { note })} /></td><td className="gone"><button aria-label="Remove lot" onClick={() => drop('lots', l.id)}>×</button></td></tr>)}</tbody></table>}
    <select aria-label="Add a lot for" value="" onChange={e => set({ lots: [...site.lots, { id: next('lot', site.lots), material: e.target.value, lot: '', note: '' }] })}>
      <option value="" disabled>Add a lot number for</option>{job.materials.filter(m => used.has(m.id)).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select>

    <h2 data-part="punch">Punch list{site.punch.length > 0 && `: ${waiting ? `${waiting} open` : 'all done'}`}</h2>
    <form className="actions" onSubmit={e => {
      e.preventDefault();
      if (!open.trim()) return;
      set({ punch: [...site.punch, { id: next('point', site.punch), surface: surface?.id ?? null, text: open.trim(), by: '', found: today(), done: null }] });
      setOpen('');
    }}><input aria-label="Still to do" placeholder="What still has to be put right" value={open} onChange={e => setOpen(e.target.value)} /><button disabled={!open.trim()}>Add{surface && `, for ${surface.name}`}</button></form>
    {site.punch.length > 0 && <table aria-label="Punch list" className="by-row"><thead><tr><th>Done</th><th>What</th><th>Where</th><th>For</th><th>Found</th><th>Done on</th><th /></tr></thead><tbody>{site.punch.map(p => <tr key={p.id}>
      <td><label className="ticked"><input type="checkbox" aria-label={`Done: ${p.text}`} checked={p.done !== null} onChange={e => change('punch', p.id, { done: e.target.checked ? today() : null })} /><span>Done</span></label></td>
      <td data-label="What" className="whole"><TextInput label="Point" value={p.text} onChange={text => change('punch', p.id, { text })} /></td><td data-label="Where"><select aria-label="Point where" value={p.surface ?? ''} onChange={e => change('punch', p.id, { surface: e.target.value || null })}>{places}</select></td>
      <td data-label="For"><TextInput optional label="Point for" value={p.by} onChange={by => change('punch', p.id, { by })} /></td><td data-label="Found">{p.found}</td>
      <td data-label="Done on">{p.done && <DayInput label="Done on" value={p.done} onChange={done => change('punch', p.id, { done })} />}</td><td className="gone"><button aria-label={`Remove point ${p.text}`} onClick={() => drop('punch', p.id)}>×</button></td></tr>)}</tbody></table>}

    <h2 data-part="photos">Photos</h2>
    <Photos site={site} here={surface} places={places} onAdd={made => set({ photos: made.reduce((all, p) => [...all, { ...p, id: next('photo', all), surface: surface?.id ?? null, note: '' }], site.photos) })} onChange={(id, patch) => change('photos', id, patch)} onDrop={id => drop('photos', id)} />
  </div>;
}

/** Turns the measured sizes into a corrected surface, and says what else moved in the room and what no longer meets. */
function Correct({ job, surface, onEdit }: { job: Job; surface: Surface; onEdit: (patch: Partial<Job>) => void }) {
  const [done, setDone] = useState(''), { surface: next, missing, problem } = useMemo(() => refit(job, surface), [job.site.sizes, surface, job.units]);
  if (!job.site.sizes.some(x => x.surface === surface.id)) return null;
  return <div>
    {problem ? <p className="problem" role="alert">{problem}</p> : <>
      {missing.length > 0 && <p className="hint">To correct the outline, also measure: {missing.join(', ')}.</p>}
      {next !== surface && <p><button className="main" onClick={() => {
        const { patch, moved, apart } = correct(job, next);
        onEdit(patch);
        setDone([`${surface.name} now has the measured sizes.`, moved.length ? `Moved along with it: ${moved.join(', ')}.` : '', apart.length ? `These no longer meet: ${apart.join('; ')}. Measure and correct them too.` : ''].filter(Boolean).join(' '));
      }}>Correct the drawing to these sizes</button></p>}</>}
    {done && next === surface && <p role="status">{done}</p>}
    <p className="hint">Corner 1 and the direction of side 1 to 2 stay where they are. Inlay, borders and starting points stay at their distance from there, so look at the layout again.</p>
  </div>;
}

type Found = { type: 'flat'; length: number; gap: number } | { type: 'step'; step: number } | { type: 'plumb'; length: number; lean: number };
/** Out of plumb: read off a level, and carried into the drawing when asked. */
function Plumb({ job, surface, onAdd }: { job: Job; surface: Surface; onAdd: (r: Found) => void }) {
  const u = job.units, len = (n: number) => formatLength(n, u), [length, setLength] = useState(u === 'in' ? inches(72) : 2000), [off, setOff] = useState<number | null>(null), [way, setWay] = useState<'in' | 'away'>('in'), far = off !== null && off > MOST_LEAN * length;
  return <><p className="hint">Hold a level upright against the wall until its bubble says plumb. If the top touches first, the wall leans into the room; measure the gap at the other end. In the drawing: {leanWords(leanOf(surface, length), len).toLowerCase()} over {len(length)}.</p>
    <div className="actions level"><label>Level <LengthInput label="Length of the level" units={u} min={100} max={10000} value={length} onChange={setLength} /></label><label>Gap at one end <MaybeLengthInput label="Out of plumb" units={u} value={off} onChange={setOff} /></label>
      <label>The top leans <select aria-label="Which way it leans" value={way} onChange={e => setWay(e.target.value as 'in' | 'away')}><option value="in">into the room</option><option value="away">away from the room</option></select></label>
      <button disabled={off === null || far} onClick={() => { onAdd({ type: 'plumb', length, lean: way === 'in' || !off ? off! : -off }); setOff(null); }}>Add reading</button></div>
    {far && <p className="problem" role="alert">That is too far to be a wall out of plumb. Change its tilt under Drawing instead.</p>}</>;
}

/** How flat the bare surface is, and how even the finished tile. */
function Level({ job, surface, onAdd, onDrop, onEdit }: { job: Job; surface: Surface; onAdd: (r: Found) => void; onDrop: (id: string) => void; onEdit: (patch: Partial<Job>) => void }) {
  const [said, setSaid] = useState('');
  const use = (r: { lean: number; length: number }) => {
    const done = leanTo(job, surface.id, r.lean, r.length);
    if (!done) { setSaid('This surface is not upright enough to be leaned this way.'); return; }
    onEdit(done.patch);
    setSaid([`${surface.name} now stands as it was found.`, done.cut.length ? `Cut to it where they meet: ${done.cut.join(', ')}.` : '', done.moved.length ? `Moved along with it: ${done.moved.join(', ')}.` : '', done.apart.length ? `These no longer meet: ${done.apart.join('; ')}. Measure and correct them too.` : ''].filter(Boolean).join(' '));
  };
  const u = job.units, [length, setLength] = useState(u === 'in' ? inches(72) : 2000), [gap, setGap] = useState<number | null>(null), [step, setStep] = useState<number | null>(null), len = (n: number) => formatLength(n, u), mine = job.site.level.filter(r => r.surface === surface.id);
  return <><h2 data-part="flat">Flat and level: {surface.name}</h2>
    <p className="hint">Before tile: the widest gap under a straightedge, laid in several directions. For the tile on this surface your limits give {len(flatLimit(job, surface.id, length))} under one {len(length)} long. After: the most one tile edge stands above the next; your limit is {len(stepLimit(job, surface.id))}. Both are set under Setting.</p>
    <div className="actions level"><label>Straightedge <LengthInput label="Straightedge" units={u} min={100} max={10000} value={length} onChange={setLength} /></label><label>Widest gap <MaybeLengthInput label="Widest gap" units={u} value={gap} onChange={setGap} /></label>
      <button disabled={gap === null || gap > 1000} onClick={() => { onAdd({ type: 'flat', length, gap: gap! }); setGap(null); }}>Add gap</button>
      <label>Highest step <MaybeLengthInput label="Highest step" units={u} value={step} onChange={setStep} /></label><button disabled={step === null || step > 100} onClick={() => { onAdd({ type: 'step', step: step! }); setStep(null); }}>Add step</button></div>
    {isWall(surface) && <Plumb job={job} surface={surface} onAdd={onAdd} />}
    {mine.length > 0 && <table aria-label="Flat and level" className="by-row"><tbody>{mine.map(r => { const j = judge(job, r); return <tr key={r.id}><td>{r.on}</td><td className="whole">{j.what}</td><td className={j.over ? 'problem' : ''}>{r.type === 'plumb' ? Math.abs(leanOf(surface, r.length) - r.lean) < 0.05 ? 'as in the drawing' : <button onClick={() => use(r)}>Lean the wall in the drawing</button> : `${j.over ? 'over' : 'within'} your limit of ${len(j.limit!)}`}</td><td className="gone"><button aria-label={`Remove: ${j.what}`} onClick={() => onDrop(r.id)}>×</button></td></tr>; })}</tbody></table>}
    {said && <p role="status">{said}</p>}
    {mine.some(r => r.type === 'plumb') && <p className="hint">Leaning the drawing makes the cuts beside this wall taper to fit it. If the wall will be made plumb first, leave the drawing as it is. A wall that leans by different amounts along its length is twisted: the drawing can only follow one reading.</p>}</>;
}

type Photo = Site['photos'][number];
export function Photos({ site, here, places, onAdd, onChange, onDrop }: { site: Site; here: Surface | undefined; places: React.ReactNode; onAdd: (made: Pick<Photo, 'on' | 'width' | 'height' | 'jpeg'>[]) => void; onChange: (id: string, patch: Partial<Photo>) => void; onDrop: (id: string) => void }) {
  const [problem, setProblem] = useState(''), [busy, setBusy] = useState(false), latest = useRef(onAdd);
  latest.current = onAdd; // the job may be edited while photos are read
  const read = async (files: File[]) => {
    const made: Parameters<typeof onAdd>[0] = [], bad: string[] = [];
    setBusy(true); setProblem('');
    for (const f of files) try { made.push({ on: dayOf(new Date(f.lastModified)), ...await shrink(f) }); } catch (e) { bad.push((e as Error).message); }
    if (made.length) latest.current(made);
    setBusy(false); setProblem(bad.join(' '));
  };
  return <><p className="hint">What is behind the tile, before it is covered: framing, pipes, wires, waterproofing. Photos are made smaller, lose the place written into them, and are kept in the job file, which grows by up to about 0.5 MB for each. The day is that of the file; correct it if it is wrong.</p>
    <div className="photos">{site.photos.map(p => <figure key={p.id}><img src={p.jpeg} alt={p.note || 'Photo from the site'} /><TextInput optional label="Photo note" placeholder="What it shows" value={p.note} onChange={note => onChange(p.id, { note })} />
      <select aria-label="What the photo shows" value={p.stage ?? ''} onChange={e => onChange(p.id, { stage: e.target.value as PhotoStage || undefined })}><option value="">What it shows</option>{PHOTO_STAGES.map(s => <option key={s} value={s}>{STAGE_WORDS[s]}</option>)}</select>
      <span className="actions"><select aria-label="Photo where" value={p.surface ?? ''} onChange={e => onChange(p.id, { surface: e.target.value || null })}>{places}</select><DayInput label="Photo date" value={p.on} onChange={on => onChange(p.id, { on })} /><button aria-label="Remove photo" onClick={() => onDrop(p.id)}>×</button></span></figure>)}</div>
    {problem && <p className="problem" role="alert">{problem}</p>}
    <label className="file">{busy ? 'Reading…' : `Add photos${here ? `, for ${here.name}` : ''}`} <input type="file" aria-label="Add photos" accept="image/*" multiple disabled={busy} onChange={e => { const files = [...e.target.files ?? []]; e.target.value = ''; if (files.length) read(files); }} /></label></>;
}
