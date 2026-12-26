// The murals this app draws itself, seen as they will be drawn for the size of the panel, before one is laid.
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import type { FieldLayer, Job, Print } from '../core/job.ts';
import { drawMural, MURALS, type Mural } from '../core/muralArt.ts';
import { layMural, muralIn, startSize, type MuralAsk } from '../core/muralArtLay.ts';
import { artOf, svgUrl } from '../core/prints.ts';
import { formatLength } from '../core/units.ts';
import { LengthInput } from './fields.tsx';
import './art.css';
import './mural.css';

const cards = new Map<string, string>();
const cardOf = (m: Mural): string => { let c = cards.get(m.id); if (!c) cards.set(m.id, c = svgUrl(drawMural(m.id, ...m.best).svg)); return c; };
export function MuralPicker({ job, layer, old, onLay, onClose }: { job: Job; layer: FieldLayer; /** The one that is changed. */ old: Print | null; onLay: (job: Job) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null), had = useMemo(() => old && muralIn(artOf(job, old)), []), [ask, setAsk] = useState<MuralAsk | null>(had), [size, setSize] = useState<[number, number] | null>(old?.size ?? null), [problem, setProblem] = useState('');
  useEffect(() => { dialog.current?.showModal(); }, []);
  const m = MURALS.find(m => m.id === ask?.id), start = useMemo(() => m ? startSize(job, layer.id, m) : null, [m, job.layers, job.surfaces, job.materials]), now = size ?? start, all = useMemo(() => { try { return startSize(job, layer.id, { ...MURALS[0], best: [1e6, 1e6] }); } catch { return null; } }, [job.layers]);
  const calm = useDeferredValue(JSON.stringify([ask, now])), large = useMemo(() => { const [a, s] = JSON.parse(calm) as [MuralAsk | null, [number, number] | null]; return a && s ? svgUrl(drawMural(a.id, ...s, a.way).svg) : ''; }, [calm]), units = job.units, words = (s: [number, number]) => `${formatLength(s[0], units)} x ${formatLength(s[1], units)}`;
  const lay = () => { try { const full = all && now && Math.abs(now[0] - all[0]) < 1 && Math.abs(now[1] - all[1]) < 1; onLay(layMural(job, old?.layers ?? [layer.id], ask!, full ? {} : { size: now! }, old).job); } catch (e) { setProblem((e as Error).message); } };
  return <dialog ref={dialog} className="gallery murals" aria-label="Murals" onClose={onClose} onClick={e => { if (e.target === dialog.current) onClose(); }}><div>
    <header><h1>Murals</h1><span /><button onClick={onClose}>Cancel</button></header>
    <div className="gallery-body">
      <div className="gallery-wall"><ul>{MURALS.map(m => <li key={m.id}><button className="art-card" data-mural={m.id} aria-pressed={ask?.id === m.id} onClick={() => setAsk({ id: m.id })}><span className="art-face"><img src={cardOf(m)} alt="" /></span><b>{m.name}</b><small>{m.place}</small></button></li>)}</ul></div>
      {m && ask && now && <section aria-label="Chosen mural"><div className="art-large"><img src={large} alt={`${m.name}, drawn for ${words(now)}`} /></div>
        <h2>{m.name}</h2><p>{m.words}</p>
        <div className="order">{m.ways.map(w => <button key={w.id} aria-pressed={(ask.way ?? m.ways[0].id) === w.id} onClick={() => setAsk({ id: m.id, way: w.id })}>{w.name}</button>)}</div>
        <div className="mural-size"><label>Width<LengthInput label="Width of the mural" units={units} min={100} value={now[0]} onChange={w => setSize([w, now[1]])} /></label><label>Height<LengthInput label="Height of the mural" units={units} min={100} value={now[1]} onChange={h => setSize([now[0], h])} /></label></div>
        {all && <div className="order"><button aria-pressed={now[0] === all[0] && now[1] === all[1]} onClick={() => setSize(all)}>All of the tile</button><button onClick={() => setSize(null)}>As it looks best</button></div>}
        <p className="hint">It is drawn anew for its size, never stretched, and ends where whole tiles end when they lie in straight rows. Drawn by this app, so you may use it.</p>
        {problem && <p className="problem">{problem}</p>}
        <button className="main" onClick={lay}>{old ? 'Change the mural' : 'Put it on the tile'}</button></section>}
    </div></div></dialog>;
}
