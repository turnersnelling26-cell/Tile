import { useMemo, useState } from 'react';
import { newId, type Job } from '../core/job.ts';
import { formatLength } from '../core/units.ts';
import { plural } from '../core/words.ts';
import { cutPlan, isWeak, type StonePlan } from '../make/nest.ts';
import { mapSvg, patternSvg, stoneDxf, stoneSvg } from '../make/cutfile.ts';
import { printMap, printPattern } from '../make/paper.ts';
import { patterns } from '../make/sections.ts';
import { PaperButton, PaperChoice, usePaper } from './PaperButton.tsx';
import { LengthInput, Row } from './fields.tsx';
import { download } from './files.ts';
import { shapes } from './SurfaceView.tsx';

/** One tile or slab with its pieces. */
const Sheet = ({ plan: { sheet: [w, h], sheets, material }, index, weak }: { plan: StonePlan; index: number; weak: Set<string> }) =>
  <svg className="sheet" role="img" aria-label={`${material.name}, sheet ${index + 1}`} viewBox={`0 ${-h} ${w} ${h}`}>
    <rect y={-h} width={w} height={h} fill={material.color} fillOpacity="0.35" stroke="#777" strokeWidth={w / 300} />
    <path fill={material.color} stroke="#222" strokeWidth={w / 500} fillRule="evenodd" d={shapes(sheets[index].filter(p => !weak.has(p.label)).map(p => p.shape))} />
    <path className="weak" fill={material.color} strokeWidth={w / 250} fillRule="evenodd" d={shapes(sheets[index].filter(p => weak.has(p.label)).map(p => p.shape))} /></svg>;

/** Inlay arranged on its stone, with files for the shop. */
export function CutView({ job, onEdit }: { job: Job; onEdit: (patch: Partial<Job>) => void }) {
  const { stones, maps, failed } = useMemo(() => cutPlan(job), [job.surfaces, job.materials, job.layers, job.rules]), units = job.units;
  const [shown, setShown] = useState(''), [paper, setPaper] = usePaper(job);
  const prints = useMemo(() => maps.map(m => printMap(job, m, paper)), [job, maps, paper]);
  const mosaics = useMemo(() => patterns(job), [job.surfaces, job.materials, job.layers]), bench = useMemo(() => mosaics.patterns.map(p => ({ p, prints: ([false, true] as const).map(mirrored => ({ mirrored, print: printPattern(job, p, mirrored, paper) })) })), [job.name, mosaics, paper]);
  const red = useMemo(() => new Set(stones.flatMap(s => s.sheets.flat()).filter(isWeak).map(p => p.label)), [stones]), weak = (s: StonePlan) => s.sheets.flat().filter(p => red.has(p.label)).length;
  if (!stones.length && !failed.length && !bench.length && !mosaics.failed.length) return <p className="empty">Lay an inlay, a mosaic or a drawn border first. Its pieces are arranged here for cutting.</p>;
  const name = (what: string, type: string) => `${newId(job.name, [])}-${newId(what, [])}.${type}`;
  const rule = (label: string, key: 'cutGap' | 'cutMargin') =>
    <Row label={label}><LengthInput label={label} units={units} min={0} max={200} value={job.rules[key]} onChange={n => onEdit({ rules: { ...job.rules, [key]: n } })} /></Row>;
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
  if (!stones.length && !failed.length) return <div className="buying">{patternsPart}</div>;
  return <div className="buying">
    {patternsPart}
    <h2>Inlay, arranged for cutting</h2>
    <p className="caution">Unproven until a test piece has been cut and measured.</p>
    {failed.length > 0 && <p className="problem">Not here, because {failed.length === 1 ? 'it has' : 'they have'} a problem to fix first: {failed.join(', ')}.</p>}
    <div className="cut-rules">{rule('Between pieces', 'cutGap')}{rule('From the edge of the sheet', 'cutMargin')}</div>
    <p className="hint">These two are only starting values. Ask the shop that will cut it for theirs.</p>
    <table>
      <thead><tr><th>Stone</th><th>Pieces</th><th>Tiles or slabs</th><th>In use</th><th>Files</th></tr></thead>
      <tbody>{stones.map(s => <tr key={s.material.id}>
        <td><b>{s.material.name}</b><small>{formatLength(s.sheet[0], units)} × {formatLength(s.sheet[1], units)}</small>{!s.material.verified && <small className="caution">Size not checked against the real product</small>}
          {weak(s) > 0 && <small className="problem">{plural(weak(s), 'piece')} with a part narrower than the shop’s limit, such as a thin spur (red under Show). Have the shop round them off, or change the drawing.</small>}
          {s.tooBig.length > 0 && <small className="problem">{plural(s.tooBig.length, 'piece')} too big for one tile or slab, so not in the files: {s.tooBig.slice(0, 6).map(p => p.label).join(', ')}{s.tooBig.length > 6 && ' and more'}</small>}</td>
        <td>{s.sheets.flat().length}</td><td><b>{s.sheets.length}</b></td><td>{Math.round(s.yield * 100)}%</td>
        <td>{s.sheets.length > 0 && <><button onClick={() => download(stoneDxf(job, s), name(s.material.name, 'dxf'), 'application/dxf')}>DXF</button> <button onClick={() => download(stoneSvg(job, s), name(s.material.name, 'svg'), 'image/svg+xml')}>SVG</button>{' '}
          <button aria-pressed={shown === s.material.id} onClick={() => setShown(shown === s.material.id ? '' : s.material.id)}>Show</button></>}</td></tr>)}</tbody>
    </table>
    {stones.filter(s => s.material.id === shown).map(s => <div key={shown} className="sheets">{s.sheets.map((_, i) => <Sheet key={i} plan={s} index={i} weak={red} />)}</div>)}
    <h2>Which piece goes where</h2>
    {maps.length > 0 && <PaperChoice paper={paper} onChoose={setPaper} />}
    {maps.map((m, i) => <p key={m.layer.id}><button onClick={() => download(mapSvg(job, m), name(`${m.surface} ${m.layer.name} map`, 'svg'), 'image/svg+xml')}>{m.letter}: {m.surface}, {m.layer.name} ({m.pieces.length})</button> <PaperButton plan={prints[i]} what={`map ${m.letter}`} /></p>)}
    <p className="hint">Each map is the layer at full size with every piece numbered. The same numbers are on the cut files. The button saves it as one large SVG; Print spreads it over pages of ordinary paper, with marks to join them and a line on each to check the scale.</p>
    <p className="hint">All outlines are the finished size, face up, in millimetres. The width of the cut is not added: the machine allows for it. Pieces are turned to save stone, without looking at which way veins run. A shop can often fit more on a sheet.</p>
  </div>;
}
