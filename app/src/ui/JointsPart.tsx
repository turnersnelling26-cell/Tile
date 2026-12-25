// Under Setting: movement joints for every floor and long wall at once, over the joints of the slab, at the rows of the tile, wide enough, with sealant or a real profile.
import { useMemo, useState } from 'react';
import { bounds } from '../core/geometry.ts';
import type { Job, Surface } from '../core/job.ts';
import { jointed, jointLine, jointProfiles, overSlab, putJoints, type JointWish, type SlabJoint } from '../core/joints.ts';
import { leadOf, MOVEMENT_SOURCE, MOVEMENT_WORDS } from '../core/movement.ts';
import { finishesOf } from '../core/stairs.ts';
import { spacingFor } from '../core/edges.ts';
import { formatSpan, inches, tidy } from '../core/units.ts';
import { useCatalog } from './catalog.ts';
import { Choice, LengthInput, NumberInput, Row } from './fields.tsx';

const SEALANT = 'sealant';
/** The surface from above with its joints, the size of each part between them, and the joints of the slab. */
function Plan({ job, s }: { job: Job; s: Surface }) {
  const b = bounds([s.outline]), w = b.x1 - b.x0, h = b.y1 - b.y0, k = Math.max(w / 440, h / 230), pad = 26 * k, len = (n: number) => formatSpan(n, job.units);
  const at = (runs: 'up' | 'across') => { const line = s.movementJoints.filter(j => j.runs === runs).sort((p, q) => p.at - q.at), stops = runs === 'up' ? [b.x0, b.x1] : [b.y0, b.y1]; return [stops[0], ...line.flatMap(j => [j.at - j.width / 2, j.at + j.width / 2]), stops[1]]; };
  const parts = (v: number[]) => Array.from({ length: v.length / 2 }, (_, i) => [v[2 * i], v[2 * i + 1]] as const);
  return <svg role="img" aria-label={`Movement joints of ${s.name}`} viewBox={`${b.x0 - pad * 3.4} ${-b.y1 - 6 * k} ${w + pad * 3.7} ${h + pad + 6 * k}`} style={{ width: (w + pad * 3.7) / k, maxWidth: '100%', height: 'auto' }}>
    <polygon points={s.outline.map(p => `${p[0]},${-p[1]}`).join(' ')} fill="#efece5" stroke="#6d675c" strokeWidth={1.2 * k} />
    {s.openings.map(o => <polygon key={o.id} points={o.outline.map(p => `${p[0]},${-p[1]}`).join(' ')} fill="#d5d0c5" />)}
    {s.movementJoints.map(j => { const line = (v: number) => j.runs === 'up' ? { x1: v, x2: v, y1: -b.y0, y2: -b.y1 } : { x1: b.x0, x2: b.x1, y1: -v, y2: -v }; return <g key={j.id}>
      {j.slab && <line {...line(j.slab.at)} stroke="#b4463c" strokeWidth={5 * k} strokeOpacity={0.35} />}<line data-joint={j.runs} {...line(j.at)} stroke="#2f6fb0" strokeWidth={Math.max(j.width, 2 * k)} /></g>; })}
    {parts(at('up')).map(([p, q]) => <text key={p} x={(p + q) / 2} y={-b.y0 + 17 * k} fontSize={11.5 * k} textAnchor="middle" fill="#2b2822">{len(q - p)}</text>)}
    {parts(at('across')).map(([p, q]) => <text key={p} x={b.x0 - 7 * k} y={-(p + q) / 2} fontSize={11.5 * k} textAnchor="end" dominantBaseline="central" fill="#2b2822">{len(q - p)}</text>)}
  </svg>;
}

export function JointsPart({ job, onEdit }: { job: Job; onEdit: (patch: Partial<Job>) => void }) {
  const { catalog } = useCatalog(), need = useMemo(() => jointed(job), [job]), floors = useMemo(() => overSlab(job), [job]), shown = [...need, ...floors.filter(s => !need.includes(s))];
  const [told, setTold] = useState<{ said: string[]; open: string[]; bad?: string } | null>(null), [swing, setSwing] = useState(0);
  const lines = useMemo(() => new Map(need.map(s => [s.id, jointLine(job, s)])), [job, need]);
  if (!shown.length) return null;
  const has = shown.flatMap(s => s.movementJoints), profile = job.materials.find(m => m.id === has.find(j => j.profile)?.profile), sealant = job.materials.find(m => m.id === has.find(j => j.sealant)?.sealant), list = catalog ? jointProfiles(catalog) : [], own = list.find(p => p.id === profile?.product), thick = Math.max(0, ...shown.map(s => job.materials.find(m => m.id === leadOf(job, s)!.material)!.thickness));
  const open = need.filter(s => !s.movementJoints.length), slabOf = (s: Surface): SlabJoint[] => s.movementJoints.flatMap(j => j.slab ? [{ runs: j.runs, ...j.slab }] : []), near = has.some(j => j.slab && !j.slab.moves && Math.abs(j.slab.at - j.at) > 0.5);
  const put = (wish: JointWish, ids: string[] | null = null) => {
    try { const d = putJoints(job, catalog, ids, { swing, saw: near ? 'nearest' : 'over', edges: true, ...wish }); setTold(d); if (d.job !== job) onEdit({ surfaces: d.job.surfaces, materials: d.job.materials, layers: d.job.layers }); } catch (e) { setTold({ said: [], open: [], bad: (e as Error).message }); }
  };
  const setSlab = (s: Surface, slab: SlabJoint[], more: JointWish = {}) => put({ slab: { [s.id]: slab }, ...more }, [s.id]);
  return <section className="joints-part" aria-label="Movement joints">
    <h2>Movement joints</h2>
    {!need.length && <p>No floor here is long enough to need one. Joints of the slab still have to come up through the tile: add them where there are any.</p>}
    {open.length > 0 && <p className="problem">{open.map(s => `${s.name}: ${lines.get(s.id)}.`).join(' ')}</p>}
    {need.length > 0 && <div className="actions"><button className={open.length ? 'main' : ''} disabled={!catalog} onClick={() => put({})}>{open.length ? 'Put them in where they are needed' : 'Space them again'}</button></div>}
    {has.length > 0 && <>
      <Row label="Filled with"><Choice label="Movement joints are filled with" value={own?.id ?? SEALANT} options={[[SEALANT, sealant ? `Sealant: ${sealant.name}` : 'Sealant'], ...list.map(p => [p.id, p.name] as const)]} onChange={id => { const first = job.surfaces.flatMap(s => s.edges).find(e => e.sealant)?.sealant ?? job.materials.find(m => m.type === 'sealant')?.id; if (id !== SEALANT) put({ profile: { product: id } }); else if (first) put({ sealant: first }); else setTold({ said: [], open: [], bad: 'There is no sealant in the job yet. Choose a system first, or add a sealant under Materials.' }); }} /></Row>
      {own && <Row label="Color of the profile"><Choice label="Color of the profile" value={profile!.name.replace(/^.*?joint,? /, '')} options={(o => o.some(([v]) => v === profile!.name.replace(/^.*?joint,? /, '')) ? o : [[profile!.name.replace(/^.*?joint,? /, ''), 'Choose another'] as const, ...o])(finishesOf(own, thick).map(x => [x, x] as const))} onChange={x => put({ profile: { product: own.id, finish: x } })} /></Row>}
      {shown.some(s => s.outdoors) && <Row label="Tile gets warmer from winter to summer by (°F)"><NumberInput label="Swing of temperature" min={0} max={250} value={swing} onChange={v => { setSwing(v); put({ swing: v }); }} /></Row>}
    </>}
    {shown.map(s => { const slab = slabOf(s), b = bounds([s.outline]), zero = (x: SlabJoint) => x.runs === 'up' ? b.x0 : b.y0, set = (i: number, patch: Partial<SlabJoint>) => setSlab(s, slab.map((x, k) => k === i ? { ...x, ...patch } : x)); return <div key={s.id} className="jointed" role="group" aria-label={`Joints of ${s.name}`}>
      <h3>{s.name}</h3>
      {s.movementJoints.length > 0 && <><p>{(lines.get(s.id) ?? '').replace(/^./, x => x.toUpperCase())}.</p><div className="joints-picture"><Plan job={job} s={s} /></div><p className="hint">Blue: movement joint. The sizes are the parts of tile between them.{slab.length > 0 && ' Red behind it: the joint of the slab.'}</p></>}
      {slab.map((x, i) => <div key={i} className="joint"><span>In the slab</span>
        <Choice label={`Slab joint ${i + 1} runs`} value={x.runs} options={[['up', 'Up, this far from the left'], ['across', 'Across, this far up']]} onChange={runs => set(i, { runs, at: runs === 'up' ? (b.x0 + b.x1) / 2 : (b.y0 + b.y1) / 2 })} />
        <LengthInput label={`Slab joint ${i + 1} at`} units={job.units} min={0} value={tidy(x.at - zero(x))} onChange={at => set(i, { at: tidy(at + zero(x)) })} />
        <Choice label={`Slab joint ${i + 1} is`} value={x.moves ? 'moves' : 'cut'} options={[['cut', 'Saw cut'], ['moves', 'Expansion joint: the slab moves']]} onChange={v => set(i, { moves: v === 'moves' })} />
        <button aria-label={`Remove slab joint ${i + 1}`} onClick={() => setSlab(s, slab.filter((_, k) => k !== i))}>×</button></div>)}
      {s.type === 'floor' && <div className="actions"><button disabled={!catalog} onClick={() => setSlab(s, [...slab, { runs: 'up', at: tidy((b.x0 + b.x1) / 2 + slab.length * inches(12)), moves: false }])}>Add a joint of the slab</button>
        {slab.length > 0 && <button onClick={() => setSlab(s, slab, { start: true, saw: 'over' })}>Start the tile at it, so nothing is cut</button>}
        {slab.some(x => !x.moves) && <button onClick={() => setSlab(s, slab, { saw: near ? 'over' : 'nearest' })}>{near ? 'Put the joint right over the saw cut' : 'Move the joint to the nearest row'}</button>}</div>}
    </div>; })}
    {told?.bad && <p className="problem">{told.bad}</p>}
    {told && told.said.length + told.open.length > 0 && <ul aria-live="polite">{told.open.map(t => <li key={t}>{t}</li>)}{told.said.filter(t => !shown.some(s => t.startsWith(`${s.name}: `))).map(t => <li key={t}>{t}</li>)}</ul>}
    <p className="hint">At most {[...new Set(shown.map(s => formatSpan(spacingFor(job, s), job.units)))].join(' or ')} of tile without a joint: change it under Your limits. Outdoors 3/8 in wide up to 8 ft apart and 1/2 in up to 12 ft, with 1/16 in more for each 15 °F over 100 °F between summer and winter; indoors 1/4 in. {MOVEMENT_WORDS} <a href={MOVEMENT_SOURCE.widths.split(', ').at(-1)} target="_blank" rel="noreferrer">Read it</a></p>
  </section>;
}
