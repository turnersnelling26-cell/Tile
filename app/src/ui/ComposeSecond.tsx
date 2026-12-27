// One tile that changes into another, in the composer (ComposeWall.tsx): where the line runs, by picture and in plain words, the tile it changes into, and how many tiles are cut for it.
import { memo, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { withPattern } from '../core/companions.ts';
import { driftFor, undrifted } from '../core/drift.ts';
import type { FieldLayer, Job, Material } from '../core/job.ts';
import { useProduct, type Catalog } from '../core/products.ts';
import { byLight, sizeOf } from '../core/readyCompositions.ts';
import { newField } from '../core/starter.ts';
import { usualPattern } from '../core/wear.ts';
import { formatCut } from '../core/units.ts';
import { plural } from '../core/words.ts';
import { arrows } from './ComposeColor.tsx';
import { asked, edgesOf, INCH, endOf, secondTiles, type Line, type Second } from './ComposeDrift.ts';
import type { Answer, Ask } from './ComposeDriftWorker.ts';
import { Icon } from './icons.tsx';
import { LaidPicture } from './LaidPicture.tsx';
import './ComposeSecond.css';

/** What was set, so that it is there again after a look at the pictures. */
export type SecondSet = { line: Line; tile: string | null; color: string } | null;
const SHAPES: [Line['shape'], string, string][] = [['level', 'Level', 'M0 13H36'], ['slant', 'Slant', 'M0 20 36 6'], ['curve', 'Curve', 'M0 9C10 1 22 25 36 15']], keyOf = (t: Second) => `${t.p.id}/${t.i.name}`, /** ms a slider rests before the wall follows. */ REST = 140;

const AsLaid = memo(function AsLaid({ t, grout }: { t: Second; grout: Material }) {
  const { job, layer } = useMemo(() => { const job = { materials: [t.m, grout], layers: [], surfaces: [], units: 'in' } as unknown as Job, l = newField('field', 'Field tile', 'picture', t.m.id, grout.id); return { job, layer: withPattern(job, l, usualPattern(t.m))?.layer ?? l }; }, [t, grout]);
  return <LaidPicture job={job} layer={layer} />;
});

export function SecondTile({ catalog, job, layer, walls, tones, set, onJob, onBack }: { catalog: Catalog; /** With the picture that is chosen; it stays as it is while this is open. */ job: Job; layer: FieldLayer; walls: string[]; /** Colors on the wall. */ tones: string[]; set: RefObject<SecondSet>; onJob: (job: Job | null, words: string) => void; onBack: () => void }) {
  const base = useMemo(() => undrifted(job, walls), [job, walls]), lies = useMemo(() => !!driftFor(job, walls), [job, walls]), own = job.materials.find(m => m.id === layer.material)!, grout = job.materials.find(m => m.id === layer.grout)!, wet = walls.some(id => job.surfaces.find(s => s.id === id)?.wet), edges = useMemo(() => edgesOf(job, walls), [job, walls]), { h } = useMemo(() => sizeOf(job, walls, INCH, layer), [job, walls, layer]);
  const shades = useMemo(() => byLight([...new Set(tones)].map(color => ({ color }))).map(t => t.color).reverse(), [tones]);
  const [line, setLine] = useState<Line>(set.current?.line ?? { at: edges[0]?.at ?? Math.round(h * 0.55), edge: edges[0]?.name ?? null, shape: 'level', bend: 50, loose: 0, above: true }), [color, setColor] = useState(set.current?.color ?? shades[0]), [key, setKey] = useState(set.current?.tile ?? null), [part, setPart] = useState<'line' | 'tile'>('line'), [single, setSingle] = useState(false);
  const tiles = useMemo(() => secondTiles(catalog, color, own, wet), [catalog, color, own, wet]), [last, setLast] = useState<Second | null>(null), tile = tiles.find(t => keyOf(t) === key) ?? (key && last && keyOf(last) === key ? last : tiles[0]) ?? null;
  set.current = { line, tile: tile && keyOf(tile), color }; const change = (l: Partial<Line>) => { setSingle(false); setLine(was => ({ ...was, ...l })); };

  const [made, setMade] = useState<{ of: string; answer: Answer } | null>(null), mark = JSON.stringify([line, tile && keyOf(tile), walls]), told = useRef(onJob); told.current = onJob;
  useEffect(() => {
    if (single) { told.current(base, 'One tile again.'); return; } if (!tile) { told.current(null, ''); return; }
    let w: Worker | null = null; const t = setTimeout(() => {
      const { job: next, id } = useProduct(base, catalog, tile.p, tile.i), words = `${tile.name} goes on ${line.above ? 'above' : 'below'} ${line.edge ? line.edge.replace(/^(Top|Foot|Under)/, x => x === 'Under' ? 'the foot of' : `the ${x.toLowerCase()}`) : 'the line'}.`;
      w = new Worker(new URL('./ComposeDriftWorker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<Answer>) => { setMade({ of: mark, answer: e.data }); if ('failed' in e.data) told.current(null, ''); else told.current({ ...base, layers: e.data.layers, materials: e.data.materials }, words); };
      // On an edge the line stays there, and only the start of the second tile is sought.
      w.postMessage({ job: { ...next, history: [] }, drift: { ...asked(line, walls, h), into: { tile: id } }, ...line.edge ? { within: 0 } : {} } satisfies Ask);
    }, REST); return () => { clearTimeout(t); w?.terminate(); };
  }, [mark, base, single]);
  const answer = made?.of === mark ? made.answer : null, busy = !single && !!tile && (!answer || !('failed' in answer) && !answer.done), cut = answer && !('failed' in answer) ? answer : null;

  /** What a critic would say of the line, told before it is kept: it was read as “the tile ran out” wherever it did not end on something (docs/REVIEWS.md). */
  const end = cut && line.edge ? endOf(job, cut.layers, layer, walls, line) : null, off = typeof end === 'number' ? end - line.at : 0, place = line.edge?.replace(/^(Top|Foot)/, x => `the ${x.toLowerCase()}`).replace(/^Under/, 'the foot of') ?? '', meant = !!line.edge && typeof end === 'number' && Math.abs(off) < 0.75;
  const says = !line.edge ? edges.length ? 'Free on the wall it often looks as if the tile ran out. An edge is safer.' : 'With no niche, hood or tub to end on, it often looks as if the tile ran out. One tile that fades is safer.'
    : meant ? `It ends on ${place}, so the change looks meant.` : !cut || end === null ? `It ends at ${place}.` : end === 'uneven' ? `Near ${place}, but the rows of these walls do not end at one height.` : end === 'steps' ? `It ends at ${place} in steps: this tile has no level rows.` : `The nearest row ends ${formatCut(Math.abs(off) * INCH, job.units)} ${off > 0 ? 'above' : 'below'} ${place}.`;
  const box = useRef<HTMLDivElement>(null); useEffect(() => { box.current?.querySelector<HTMLElement>('.second-line [aria-pressed=true]')?.focus({ preventScroll: true }); }, []);
  return <div ref={box} className="compose-second" data-part={part}>
    <div className="second-ask">
      <h3><button className="bare" aria-label="Back to the pictures, without a second tile" title="Back to the pictures, without a second tile" onClick={onBack}><Icon name="back" /></button><span>Where it changes</span></h3>
      <div className="second-parts" role="tablist" aria-label="What to change">{(['line', 'tile'] as const).map(p => <button key={p} role="tab" aria-selected={part === p} onClick={() => setPart(p)}>{p === 'line' ? 'Line' : 'Tile'}</button>)}</div>
      <div className="second-line">
        {edges.length > 0 && <div className="second-edges" role="group" aria-label="End it on">{edges.map(e => <button key={e.name} aria-pressed={line.edge === e.name} onClick={() => change({ at: e.at, edge: e.name, shape: 'level', loose: 0 })}>{e.name}</button>)}</div>}
        <div className="second-shapes" role="group" aria-label="Shape of the line">{SHAPES.map(([id, name, d]) => <button key={id} aria-pressed={line.shape === id} onClick={() => change({ shape: id, edge: id === 'level' ? edges.find(e => Math.abs(e.at - line.at) < 0.2)?.name ?? null : null })}><svg viewBox="0 0 36 26" aria-hidden="true"><path className="low" d={`${d}V26H0Z`} /><path d={d} /></svg>{name}</button>)}</div>
        <label><span>Height<small>low to high</small></span><input type="range" aria-label="Height" min={Math.round(h * 0.1)} max={Math.round(h * 0.9)} step={0.5} value={line.at} onChange={e => change({ at: Number(e.target.value), edge: null })} /></label>
        {line.shape !== 'level' && <label><span>{line.shape === 'slant' ? 'Slope' : 'Swing'}<small>{line.shape === 'slant' ? 'falls to rises' : 'one way to the other'}</small></span><input type="range" aria-label={line.shape === 'slant' ? 'Slope' : 'Swing'} min={-100} max={100} step={5} value={line.bend} onChange={e => change({ bend: Number(e.target.value) })} /></label>}
        <label><span>Edge<small>clean to scattered</small></span><input type="range" aria-label="Edge" min={0} max={100} step={5} value={line.loose} onChange={e => change({ loose: Number(e.target.value) })} /></label>
        <div className="second-side" role="group" aria-label="The second tile lies">{([[true, 'Second tile above'], [false, 'Below']] as const).map(([up, words]) => <button key={words} aria-pressed={line.above === up} onClick={() => change({ above: up })}>{words}</button>)}</div>
        {lies && <button aria-pressed={single} onClick={() => setSingle(!single)}>One tile again</button>}
      </div>
    </div>
    <div className="second-into">
      <div className="second-top"><p className="second-cost" role="status" data-busy={busy ? '' : undefined}>{single ? <span>One tile over the whole wall.</span> : !tile ? <span>No tile of another size is near this color.</span> : answer && 'failed' in answer ? <span className="problem">{answer.failed}</span>
          : cut ? <><b>{plural(cut.cut, 'tile')} cut to fit the line</b><span>{busy ? 'Looking for cleaner cuts' : cut.narrow ? `${cut.narrow} of them narrow` : 'None too narrow'}</span></> : <span>Laying the second tile</span>}</p>
        {!single && <p className="second-note" data-free={meant || line.edge && !cut ? undefined : ''}><Icon name={meant || line.edge && !cut ? 'good' : 'warn'} />{says}</p>}
        <div className="second-colors" role="group" aria-label="Near the color of">{shades.map((c, i) => <button key={c} className="swatch" aria-label={`Tone ${i + 1} of ${shades.length}, from the lightest`} title="Tile near this color of the wall" aria-pressed={c === color} style={{ background: c }} onClick={() => { setLast(tile); setKey(tile && keyOf(tile)); setColor(c); }} />)}</div></div>
      <ul className="color-tiles" aria-label="Changes into" onKeyDown={arrows}>{tiles.map(t => <li key={keyOf(t)}><button aria-pressed={!single && !!tile && keyOf(tile) === keyOf(t)} title={t.tile} onClick={() => { setSingle(false); setKey(keyOf(t)); }}><AsLaid t={t} grout={grout} /><span><b>{t.name}</b><small>{t.tile}</small></span></button></li>)}</ul>
    </div>
  </div>;
}
