import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { inlayOf, newId, type Job, type Stock } from '../core/job.ts';
import { formatLength, type Units } from '../core/units.ts';
import { plural } from '../core/words.ts';
import { isWeak, placedOf, type CutPlan, type StonePlan } from '../make/nest.ts';
import { mapSvg, patternSvg, stoneDxf, stoneSvg } from '../make/cutfile.ts';
import { printMap, printPattern } from '../make/paper.ts';
import { patterns } from '../make/sections.ts';
import { BoardsPart, useBoards } from './BoardsPart.tsx';
import { SawPart } from './SawPart.tsx';
import { TapePart } from './TapePart.tsx';
import { HeatPart } from './HeatPart.tsx';
import { useWet, WetPart } from './WetPart.tsx';
import { PaperButton, PaperChoice, usePaper } from './PaperButton.tsx';
import { Choice, LengthInput, NumberInput, Row, TextInput } from './fields.tsx';
import { download } from './files.ts';
import { cutBeside, useCutPlan } from './cutting.ts';
import { shapes } from './SurfaceView.tsx';

const ClayPart = lazy(() => import('./ClayPart.tsx')); // it brings part of the 3D code, which is large

/** One tile or slab with its pieces. */
const Sheet = ({ plan: { sheets, material }, index, weak, units }: { plan: StonePlan; index: number; weak: Set<string>; units: Units }) => {
  const { size: [w, h], stock, placed } = sheets[index];
  return <figure><svg className="sheet" role="img" aria-label={`${material.name}, sheet ${index + 1}`} viewBox={`0 ${-h} ${w} ${h}`}>
    <rect y={-h} width={w} height={h} fill={material.color} fillOpacity="0.35" stroke="#777" strokeWidth={w / 300} />
    <path fill={material.color} stroke="#222" strokeWidth={w / 500} fillRule="evenodd" d={shapes(placed.filter(p => !weak.has(p.label)).map(p => p.shape))} />
    <path className="weak" fill={material.color} strokeWidth={w / 250} fillRule="evenodd" d={shapes(placed.filter(p => weak.has(p.label)).map(p => p.shape))} /></svg>
    <figcaption>{index + 1}: {stock ? `on hand, ${stock.name}` : 'to buy'}, {formatLength(w, units)} × {formatLength(h, units)}</figcaption></figure>;
};

/** Stone that is there already, which is cut before new stone is bought. */
function StockTable({ job, onEdit }: { job: Job; onEdit: (patch: Partial<Job>) => void }) {
  const used = new Set(job.layers.flatMap(l => inlayOf(l)?.stones.map(s => s.material) ?? [])), choices = job.materials.filter(m => used.has(m.id) && !m.clay || job.stock.some(s => s.material === m.id));
  const change = (id: string, patch: Partial<Stock>) => onEdit({ stock: job.stock.map(s => s.id === id ? { ...s, ...patch } : s) });
  const add = () => { const id = newId('stock', job.stock.map(s => s.id)), m = choices[0]; onEdit({ stock: [...job.stock, { id, material: m.id, name: `Piece ${job.stock.length + 1}`, size: [...m.size], count: 1 }] }); };
  return <>
    <h2>Stone on hand</h2>
    {job.stock.length > 0 && <table aria-label="Stone on hand" className="stock">
      <thead><tr><th>Stone</th><th>Name</th><th>Width</th><th>Height</th><th>How many</th><th /></tr></thead>
      <tbody>{job.stock.map((s, i) => { const n = `Stone on hand ${i + 1}`; return <tr key={s.id}>
        <td><Choice label={`${n} material`} value={s.material} options={choices.map(m => [m.id, m.name] as const)} onChange={material => change(s.id, { material })} /></td>
        <td><TextInput label={`${n} name`} value={s.name} onChange={name => change(s.id, { name })} /></td>
        <td><LengthInput label={`${n} width`} units={job.units} min={1} value={s.size[0]} onChange={w => change(s.id, { size: [w, s.size[1]] })} /></td>
        <td><LengthInput label={`${n} height`} units={job.units} min={1} value={s.size[1]} onChange={h => change(s.id, { size: [s.size[0], h] })} /></td>
        <td><NumberInput label={`${n} count`} min={1} max={1000} value={s.count} onChange={c => change(s.id, { count: Math.round(c) })} /></td>
        <td><button aria-label={`Remove ${n.toLowerCase()}`} onClick={() => onEdit({ stock: job.stock.filter(x => x !== s) })}>×</button></td></tr>; })}</tbody></table>}
    <p><button disabled={!choices.length} onClick={add}>Add stone on hand</button></p>
    <p className="hint">Slabs, tiles and offcuts you already have. Measure the largest clean rectangle in each, without cracks or bad edges. They are cut first, the smallest first, and only what is still missing is on the buying list. One that is not needed is not shown above.</p>
  </>;
}

/** What can be on the page, and where it is. */
const PARTS: Record<string, string> = { 'Backer board': '.boards:not([aria-label=Waterproofing], [aria-label="Floor warming"])', 'Board cut list': 'table[aria-label="Board pieces"]', Waterproofing: '[aria-label=Waterproofing]', 'Strips to cut': 'table[aria-label="Membrane strips"]', 'Floor warming': '[aria-label="Floor warming"]', 'Saw list': '.saw-list', 'Inlay and mosaic': '.inlay-cuts' };

/** Everything that is cut before it goes on the wall: backer board and waterproofing first, then field tile at the saw, then inlay and mosaic where there is any. */
export function CutView({ job, onEdit, onSystem }: { job: Job; onEdit: (patch: Partial<Job>) => void; onSystem: () => void }) {
  const plans = useBoards(job), wet = useWet(job), art = job.layers.some(l => inlayOf(l) || l.type === 'mosaic');
  // The page is long, so what is on it stands above it, and is one touch away.
  const page = useRef<HTMLDivElement>(null), [parts, setParts] = useState<string[]>([]);
  useEffect(() => { const there = Object.keys(PARTS).filter(k => page.current!.querySelector(PARTS[k])); setParts(was => was.join() === there.join() ? was : there); });
  // Cutting a drawing into hundreds of stones takes seconds: it is done beside the screen, and the boards can be read meanwhile.
  const [soon, setSoon] = useState(false);
  useEffect(() => { let on = true; const wait = setTimeout(() => void (art ? cutBeside(job) : Promise.resolve()).then(() => { if (on) setSoon(true); }), 60); return () => { on = false; clearTimeout(wait); }; }, []);
  return <div className="buying cutting" ref={page}>
    {parts.length > 1 && <nav className="jump" aria-label="On this page">{parts.map(k => <button key={k} onClick={() => page.current!.querySelector(PARTS[k])?.scrollIntoView({ block: 'start' })}>{k}</button>)}</nav>}
    <TapePart job={job} onEdit={onEdit} />
    {plans.length > 0 ? <BoardsPart job={job} plans={plans} onEdit={onEdit} /> : <div className="boards"><div className="lead"><div><h2>Backer board</h2><p>{job.parts.some(p => /-board$/.test(p.role ?? '')) ? 'The board in this job was chosen before the app could lay sheets out. Open the build-up and put it into the job again.' : 'No board in this job yet. Choose what goes on the studs or the subfloor, such as HardieBacker, and every sheet is laid out here with a cut list.'}</p></div><button className="main" onClick={onSystem}>Choose the board</button></div></div>}
    <WetPart job={job} plan={wet} onEdit={onEdit} onSystem={onSystem} />
    <HeatPart job={job} onEdit={onEdit} />
    {soon && <SawPart job={job} />}
    {art && (soon ? <Arranged job={job} onEdit={onEdit} /> : <Arranging />)}
  </div>;
}

const Arranging = () => <div className="inlay-cuts"><h2>Inlay and mosaic</h2><p role="status" className="working">Arranging the pieces on their stone</p></div>;
/** The pieces once they are arranged. After a change the last arrangement stays to be read, with a word that a new one is coming, and its files wait for it. */
function Arranged({ job, onEdit }: { job: Job; onEdit: (patch: Partial<Job>) => void }) {
  const now = useCutPlan(job);
  return now ? <InlayCuts job={job} of={now.of} plan={now.plan} busy={now.busy} onEdit={onEdit} /> : <Arranging />;
}

/** Inlay arranged on its stone, with files for the shop. `of`: the job as it was arranged, which is `job` unless it is `busy`. */
function InlayCuts({ job: now, of: job, plan, busy, onEdit }: { job: Job; of: Job; plan: CutPlan; busy: boolean; onEdit: (patch: Partial<Job>) => void }) {
  const { stones, clays, maps, failed } = plan, units = now.units;
  const [shown, setShown] = useState(''), [paper, setPaper] = usePaper(job);
  const prints = useMemo(() => maps.map(m => printMap(job, m, paper)), [job, maps, paper]);
  const mosaics = useMemo(() => patterns(job), [job.surfaces, job.materials, job.layers]), bench = useMemo(() => mosaics.patterns.map(p => ({ p, prints: ([false, true] as const).map(mirrored => ({ mirrored, print: printPattern(job, p, mirrored, paper) })) })), [job.name, mosaics, paper]);
  const red = useMemo(() => new Set(stones.flatMap(placedOf).filter(isWeak).map(p => p.label)), [stones]), weak = (s: StonePlan) => placedOf(s).filter(p => red.has(p.label)).length, own = (s: StonePlan) => s.sheets.filter(x => x.stock).length;
  if (!stones.length && !clays.length && !failed.length && !bench.length && !mosaics.failed.length) return <p className="empty">Lay an inlay, a mosaic or a drawn border first. Its pieces are arranged here for cutting.</p>;
  const name = (what: string, type: string) => `${newId(job.name, [])}-${newId(what, [])}.${type}`;
  const rule = (label: string, key: 'cutGap' | 'cutMargin') =>
    <Row label={label}><LengthInput label={label} units={units} min={0} max={200} value={now.rules[key]} onChange={n => onEdit({ rules: { ...now.rules, [key]: n } })} /></Row>;
  const patternsPart = (bench.length > 0 || mosaics.failed.length > 0) && <>
    <h2>Mosaic patterns</h2>
    <p className="caution">Unproven until a test section has been made and measured.</p>
    {mosaics.failed.length > 0 && <p className="problem">Not here, because of a problem to fix first: {mosaics.failed.join(', ')}.</p>}
    {!maps.length && <PaperChoice paper={paper} onChoose={setPaper} />}
    {bench.map(({ p, prints }) => <div key={p.layer.id}>
      <h3>{p.letter}: {p.surface}, {p.layer.name}</h3>
      {prints.map(({ mirrored, print }) => <p key={String(mirrored)}><button onClick={() => download(patternSvg(job, p, mirrored), name(`${p.surface} ${p.layer.name} pattern${mirrored ? ' mirrored' : ''}`, 'svg'), 'image/svg+xml')}>{mirrored ? 'Mirrored pattern' : 'Pattern from the front'}</button> <PaperButton plan={print} what={`pattern ${p.letter}${mirrored ? ' mirrored' : ''}`} /></p>)}
      <details><summary>{plural(p.sections.length, 'section')}, with the chips for each</summary><table>
        <thead><tr><th>Section</th>{[...p.keys].map(([m, k]) => <th key={m.id}>{k}: {m.name}</th>)}</tr></thead>
        <tbody>{p.sections.map(s => <tr key={s.number}><td>{s.label}</td>{[...p.keys].map(([m]) => <td key={m.id}>{s.counts.get(m) ?? ''}</td>)}</tr>)}</tbody></table></details>
    </div>)}
    <p className="hint">The pattern is at full size, with every chip and what it is made of, in numbered sections to make on a bench and set one by one. Use the mirrored one to glue chips face down on paper; use the other for mesh, or to work straight on the surface.</p>
  </>;
  const clayPart = clays.length > 0 && <Suspense fallback={<p>Loading…</p>}><ClayPart job={job} clays={clays} onEdit={onEdit} /></Suspense>;
  const mapsPart = maps.length > 0 && <>
    <h2>Which piece goes where</h2>
    <PaperChoice paper={paper} onChoose={setPaper} />
    {maps.map((m, i) => <p key={m.layer.id}><button onClick={() => download(mapSvg(job, m), name(`${m.surface} ${m.layer.name} map`, 'svg'), 'image/svg+xml')}>{m.letter}: {m.surface}, {m.layer.name} ({m.pieces.length})</button> <PaperButton plan={prints[i]} what={`map ${m.letter}`} /></p>)}
    <p className="hint">Each map is the layer at full size with every piece numbered. The same numbers are on the cut files. The button saves it as one large SVG; Print spreads it over pages of ordinary paper, with marks to join them and a line on each to check the scale.</p>
  </>;
  if (!stones.length && !failed.length) return <div className="inlay-cuts">{patternsPart}{clayPart}{mapsPart}</div>;
  return <div className="inlay-cuts" aria-busy={busy}>
    {patternsPart}
    {clayPart}
    <h2>Inlay, arranged for cutting{busy && <small role="status" className="working">Arranging again</small>}</h2>
    <p className="caution">Unproven until a test piece has been cut and measured.</p>
    {failed.length > 0 && <p className="problem">Not here, because {failed.length === 1 ? 'it has' : 'they have'} a problem to fix first: {failed.join(', ')}.</p>}
    <div className="cut-rules">{rule('Between pieces', 'cutGap')}{rule('From the edge of the sheet', 'cutMargin')}</div>
    <p className="hint">These two are only starting values. Ask the shop that will cut it for theirs.</p>
    <table>
      <thead><tr><th>Stone</th><th>Pieces</th><th>Tiles or slabs</th><th>In use</th><th>Files</th></tr></thead>
      <tbody>{stones.map(s => <tr key={s.material.id}>
        <td><b>{s.material.name}</b><small>New: {formatLength(s.sheet[0], units)} × {formatLength(s.sheet[1], units)}</small>{!s.material.verified && <small className="caution">Size not checked against the real product</small>}
          {weak(s) > 0 && <small className="problem">{plural(weak(s), 'piece')} with a part narrower than the shop’s limit, such as a thin spur (red under Show). Have the shop round them off, or change the drawing.</small>}
          {s.tooBig.length > 0 && <small className="problem">{plural(s.tooBig.length, 'piece')} too big for one tile or slab, so not in the files: {s.tooBig.slice(0, 6).map(p => p.label).join(', ')}{s.tooBig.length > 6 && ' and more'}</small>}</td>
        <td>{placedOf(s).length}</td><td><b>{s.sheets.length}</b>{own(s) > 0 && <small>{own(s)} on hand</small>}</td><td>{Math.round(s.yield * 100)}%</td>
        <td>{s.sheets.length > 0 && <><button disabled={busy} onClick={() => download(stoneDxf(job, s), name(s.material.name, 'dxf'), 'application/dxf')}>DXF</button> <button disabled={busy} onClick={() => download(stoneSvg(job, s), name(s.material.name, 'svg'), 'image/svg+xml')}>SVG</button>{' '}
          <button aria-pressed={shown === s.material.id} onClick={() => setShown(shown === s.material.id ? '' : s.material.id)}>Show</button></>}</td></tr>)}</tbody>
    </table>
    {stones.filter(s => s.material.id === shown).map(s => <div key={shown} className="sheets">{s.sheets.map((_, i) => <Sheet key={i} plan={s} index={i} weak={red} units={units} />)}</div>)}
    <StockTable job={now} onEdit={onEdit} />
    {mapsPart}
    <p className="hint">All outlines are the finished size, face up, in millimetres. The width of the cut is not added: the machine allows for it. Pieces are fitted together by their outlines and turned to save stone (only right round where you set a direction for the veins under Materials), so they need a machine that follows curves, such as a waterjet. The shop’s own software may fit more on a sheet.</p>
  </div>;
}
