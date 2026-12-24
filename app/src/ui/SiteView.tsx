import { useState } from 'react';
import { cutFrom, newId, settingOf, type Job, type Site, type Surface } from '../core/job.ts';
import { formatLength } from '../core/units.ts';
import { siteHtml } from '../install/package.ts';
import { siteSizes } from '../install/setout.ts';
import { print } from './print.ts';
import { DayInput, MaybeLengthInput, TextInput } from './fields.tsx';
import { today, todayWords } from './today.ts';

const WORK = ['Surface checked and flat', 'Waterproofing put on', 'Waterproofing tested', 'Tile set', 'Grouted', 'Sealant put in', 'Sealed', 'Cleaned and handed over'];

/** What was measured, done and used on site, and what is still open. All of it is kept in the job file and prints with the job package. */
export function SiteView({ job, surface, onEdit }: { job: Job; surface: Surface | undefined; onEdit: (patch: Partial<Job>) => void }) {
  const { site, units } = job, set = (patch: Partial<Site>) => onEdit({ site: { ...site, ...patch } });
  const [who, setWho] = useState(site.work.at(-1)?.by ?? ''), [doing, setDoing] = useState(''), [open, setOpen] = useState('');
  const change = <K extends 'work' | 'lots' | 'punch'>(list: K, id: string, patch: Partial<Site[K][number]>) => set({ [list]: (site[list] as { id: string }[]).map(x => x.id === id ? { ...x, ...patch } : x) });
  const drop = (list: 'work' | 'lots' | 'punch', id: string) => set({ [list]: (site[list] as { id: string }[]).filter(x => x.id !== id) });
  const next = (what: string, list: { id: string }[]) => newId(what, list.map(x => x.id));
  const places = <><option value="">Whole job</option>{job.surfaces.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</>;
  const used = new Set([...job.layers.flatMap(l => [...cutFrom(l), l.grout]), ...job.surfaces.flatMap(s => settingOf(job, s))]);
  const waiting = site.punch.filter(p => p.done === null).length;
  return <div className="record">
    <div className="actions"><button className="main" onClick={() => print(siteHtml(job, todayWords()))}>Print the as-built record</button></div>

    <h2>Measured on site{surface && `: ${surface.name}`}</h2>
    {!surface ? <p className="hint">Add a surface first.</p> : <>
      <p className="hint">Type what the tape says. The drawing does not change by itself: if a size is off, correct the surface at the left, and the cuts follow.</p>
      <table aria-label="Measured sizes"><thead><tr><th>Size</th><th>In the drawing</th><th>Measured</th><th>Difference</th></tr></thead><tbody>{siteSizes(surface).map(s => {
        const mine = site.sizes.find(x => x.surface === surface.id && x.check === s.check), off = mine ? mine.measured - s.size : 0;
        return <tr key={s.check}><td>{s.what}</td><td>{formatLength(s.size, units)}</td>
          <td><MaybeLengthInput label={`Measured, ${s.what}`} value={mine?.measured ?? null} units={units} onChange={v => {
            const others = site.sizes.filter(x => x !== mine);
            set({ sizes: v === null ? others : [...others, { surface: surface.id, check: s.check, drawn: s.size, measured: v }] });
          }} /></td>
          <td>{mine && (Math.abs(off) < 0.05 ? 'none' : `${formatLength(Math.abs(off), units)} ${off > 0 ? 'more' : 'less'}`)}{mine && Math.abs(mine.drawn - s.size) > 0.05 && <small className="caution">The drawing said {formatLength(mine.drawn, units)} when this was measured.</small>}</td></tr>;
      })}</tbody></table></>}

    <h2>Work done</h2>
    <form className="actions" onSubmit={e => {
      e.preventDefault();
      if (!doing.trim()) return;
      set({ work: [...site.work, { id: next('work', site.work), surface: surface?.id ?? null, on: today(), what: doing.trim(), by: who.trim(), note: '' }] });
      setDoing('');
    }}>
      <input aria-label="What was done" list="work-kinds" placeholder="What was done" value={doing} onChange={e => setDoing(e.target.value)} /><datalist id="work-kinds">{WORK.map(w => <option key={w} value={w} />)}</datalist>
      <input aria-label="Done by" placeholder="By whom" value={who} onChange={e => setWho(e.target.value)} /><button disabled={!doing.trim()}>Add{surface && `, for ${surface.name}`}</button>
    </form>
    {site.work.length > 0 && <table aria-label="Work done"><thead><tr><th>What</th><th>Where</th><th>Date</th><th>By</th><th>Note</th><th /></tr></thead><tbody>{site.work.map(w => <tr key={w.id}>
      <td><TextInput label="Work" value={w.what} onChange={what => change('work', w.id, { what })} /></td><td><select aria-label="Work where" value={w.surface ?? ''} onChange={e => change('work', w.id, { surface: e.target.value || null })}>{places}</select></td>
      <td><DayInput label="Work date" value={w.on} onChange={on => change('work', w.id, { on })} /></td><td><TextInput optional label="Work by" value={w.by} onChange={by => change('work', w.id, { by })} /></td>
      <td><TextInput optional label="Work note" value={w.note} onChange={note => change('work', w.id, { note })} /></td><td><button aria-label={`Remove work ${w.what}`} onClick={() => drop('work', w.id)}>×</button></td></tr>)}</tbody></table>}

    <h2>Materials used</h2>
    <p className="hint">The lot, shade or batch number on the packs, for repairs later.</p>
    {site.lots.length > 0 && <table aria-label="Lots"><thead><tr><th>Material</th><th>Lot or shade</th><th>Note</th><th /></tr></thead><tbody>{site.lots.map(l => <tr key={l.id}>
      <td>{job.materials.find(m => m.id === l.material)!.name}</td><td><TextInput optional label="Lot" value={l.lot} onChange={lot => change('lots', l.id, { lot })} /></td>
      <td><TextInput optional label="Lot note" value={l.note} onChange={note => change('lots', l.id, { note })} /></td><td><button aria-label="Remove lot" onClick={() => drop('lots', l.id)}>×</button></td></tr>)}</tbody></table>}
    <select aria-label="Add a lot for" value="" onChange={e => set({ lots: [...site.lots, { id: next('lot', site.lots), material: e.target.value, lot: '', note: '' }] })}>
      <option value="" disabled>Add a lot number for</option>{job.materials.filter(m => used.has(m.id)).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select>

    <h2>Punch list{site.punch.length > 0 && `: ${waiting ? `${waiting} open` : 'all done'}`}</h2>
    <form className="actions" onSubmit={e => {
      e.preventDefault();
      if (!open.trim()) return;
      set({ punch: [...site.punch, { id: next('point', site.punch), surface: surface?.id ?? null, text: open.trim(), by: '', found: today(), done: null }] });
      setOpen('');
    }}><input aria-label="Still to do" placeholder="What still has to be put right" value={open} onChange={e => setOpen(e.target.value)} /><button disabled={!open.trim()}>Add{surface && `, for ${surface.name}`}</button></form>
    {site.punch.length > 0 && <table aria-label="Punch list"><thead><tr><th>Done</th><th>What</th><th>Where</th><th>For</th><th>Found</th><th>Done on</th><th /></tr></thead><tbody>{site.punch.map(p => <tr key={p.id}>
      <td><input type="checkbox" aria-label={`Done: ${p.text}`} checked={p.done !== null} onChange={e => change('punch', p.id, { done: e.target.checked ? today() : null })} /></td>
      <td><TextInput label="Point" value={p.text} onChange={text => change('punch', p.id, { text })} /></td><td><select aria-label="Point where" value={p.surface ?? ''} onChange={e => change('punch', p.id, { surface: e.target.value || null })}>{places}</select></td>
      <td><TextInput optional label="Point for" value={p.by} onChange={by => change('punch', p.id, { by })} /></td><td>{p.found}</td>
      <td>{p.done && <DayInput label="Done on" value={p.done} onChange={done => change('punch', p.id, { done })} />}</td><td><button aria-label={`Remove point ${p.text}`} onClick={() => drop('punch', p.id)}>×</button></td></tr>)}</tbody></table>}
  </div>;
}
