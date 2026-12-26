// The saw list under Cutting: every cut of the job by size, to tick off at the saw, on a tablet with wet hands. On paper it is the page "At the saw" of the installer's package.
import { useMemo, useState } from 'react';
import type { Job } from '../core/job.ts';
import { isPanel } from '../core/panels.ts';
import { plural } from '../core/words.ts';
import { benchCount, benchOf, type BenchLine } from '../install/bench.ts';
import { cutSvg } from '../install/sheet.ts';
import './saw.css';

const KEY = 'tile-sawn-', read = (id: string): string[] => { try { const v: unknown = JSON.parse(localStorage.getItem(KEY + id) ?? '[]'); return Array.isArray(v) ? v.filter(x => typeof x === 'string') : []; } catch { return []; } };
const Numbers = ({ line }: { line: BenchLine }) => <span className="saw-numbers">{line.pieces.map(p => <span key={p.label}><b>{p.label}</b>{p.count > 1 && ` × ${p.count}`}{p.twice && ' †'}{p.miters > 0 && (p.miters === p.count ? ' miter' : `, ${p.miters} miter`)}</span>)}</span>;

export function SawPart({ job }: { job: Job }) {
  const bench = useMemo(() => benchOf(job), [job.surfaces, job.materials, job.layers, job.rules, job.units]);
  // Kept on this device and not in the job: what has been cut is no change to the design, and must not ask the client to approve it again.
  const [done, setDone] = useState(() => read(job.id)), [open, setOpen] = useState(false), [only, setOnly] = useState('');
  const keep = (ids: string[]) => { setDone(ids); try { localStorage.setItem(KEY + job.id, JSON.stringify(ids)); } catch { /* only kept while this page is open */ } };
  const all = bench.flatMap(t => t.lines), ticked = new Set(done), cut = all.filter(l => ticked.has(l.id)).length, tiles = bench.filter(t => !only || t.material.id === only);
  if (!all.length) return null;
  const tick = (l: BenchLine) => keep(ticked.has(l.id) ? done.filter(x => x !== l.id) : [...done.filter(x => all.some(a => a.id === x)), l.id]);
  return <section className="saw-list" aria-label="Saw list">
    <div className="lead"><div><h2>Saw list</h2><p>Every cut of the job by size: set the fence once, cut all pieces of a line, write the numbers on them and tick it off. {plural(benchCount(bench), 'piece')} in {plural(all.length, 'line')}.{job.layers.some(l => l.type === 'field' && job.materials.some(m => m.id === l.material && isPanel(m))) && ' Large panels are not in it: their pieces stand under Large panels.'}</p></div>
      <div className="saw-count" role="status"><b>{cut} of {all.length}</b><span>lines cut</span><progress value={cut} max={all.length} aria-label="Lines cut" /></div></div>
    <p className="caution">Measure on site first. Leave the cuts along the last wall and round niches, drains and curbs until the tile beside them is set.</p>
    <div className="saw-bar">
      {bench.length > 1 && <div role="group" aria-label="Which tile">{[['', 'All tile'], ...bench.map(t => [t.material.id, t.material.name])].map(([id, name]) => <button key={id} aria-pressed={only === id} onClick={() => setOnly(id)}>{name}</button>)}</div>}
      <label><input type="checkbox" checked={open} onChange={e => setOpen(e.target.checked)} /> Only what is still to cut</label>
      {cut > 0 && <button onClick={() => keep([])}>Start over</button>}
    </div>
    {tiles.map(({ material: m, size, lines }) => { const shown = lines.filter(l => !open || !ticked.has(l.id)), plain = shown.filter(l => !l.cut), drawn = shown.filter(l => l.cut);
      return <div key={m.id} className="saw-tile"><h3><i style={{ background: m.color }} />{m.name} <small>{size}</small></h3>
        {!shown.length && <p className="hint">All cut.</p>}
        {plain.length > 0 && <ul className="saw-lines">{plain.map(l => <li key={l.id}><label className={ticked.has(l.id) ? 'done' : ''}><input type="checkbox" checked={ticked.has(l.id)} onChange={() => tick(l)} /><b className="saw-size">{l.keep}</b><span className="saw-what">{l.what}</span><span className="saw-many">{l.count}<small>{l.count === 1 ? 'piece' : 'pieces'}</small></span><Numbers line={l} /></label></li>)}</ul>}
        {drawn.length > 0 && <ul className="saw-cards">{drawn.map(l => <li key={l.id}><label className={ticked.has(l.id) ? 'done' : ''}><span className="paper" dangerouslySetInnerHTML={{ __html: cutSvg(l.cut!, job.units) }} /><span className="saw-head"><input type="checkbox" checked={ticked.has(l.id)} onChange={() => tick(l)} /><b>{l.what}</b><span>{plural(l.count, 'piece')}</span></span><span className="saw-of">{l.keep}</span><Numbers line={l} />{l.notes.map(n => <small key={n}>{n}</small>)}</label></li>)}</ul>}
      </div>; })}
    <p className="hint">Sizes are what is kept of the tile. A number names the surface first: 2-7 is cut 7 on surface 2.{all.some(l => l.pieces.some(p => p.twice)) && ' † is cut both ways, so it stands in two lines.'} Ticks are kept on this device; when the drawing changes, lines that changed are open again. Tile on sheets, inlay and mosaic are not here.</p>
  </section>;
}
