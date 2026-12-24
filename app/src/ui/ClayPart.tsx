import { useMemo, useState } from 'react';
import { newId, type Job, type Tooling } from '../core/job.ts';
import { formatArea, formatLength } from '../core/units.ts';
import { plural } from '../core/words.ts';
import { labelPoint, type ClayPieces } from '../make/nest.ts';
import { poly } from '../core/geometry.ts';
import { clayFiles, clayPlan, placedOutline, slabDxf, UNPROVEN_CLAY, type ClayPlan } from '../make/clay.ts';
import { zip } from '../make/zip.ts';
import { Choice, LengthInput, NumberInput, Row } from './fields.tsx';
import { download } from './files.ts';
import { shapes } from './SurfaceView.tsx';

const WAYS = [['cutters', 'Printed cutters, pressed into the clay'], ['machine', 'A machine that cuts a slab']] as const;

/** Every plate or slab with the wet tiles on it, seen from above. */
const Sheets = ({ plan, cutters }: { plan: ClayPlan; cutters: boolean }) => <div className="sheets">{plan.sheets.map(({ size: [w, h], placed }, i) => {
  const tiles = placed.map(({ tile, spot }) => ({ label: tile.label, shape: poly(placedOutline(tile, spot, cutters)) })), words = `${cutters ? 'Plate' : 'Slab'} ${i + 1}`;
  return <figure key={i}><svg className="sheet" role="img" aria-label={`${plan.material.name}, ${words.toLowerCase()}`} viewBox={`0 ${-h} ${w} ${h}`}>
    <rect y={-h} width={w} height={h} fill="none" stroke="#777" strokeWidth={w / 300} />
    <path fill={plan.material.color} stroke="#222" strokeWidth={w / 500} d={shapes(tiles.map(t => t.shape))} />
    {tiles.map((t, k) => { const { at: [x, y], room } = labelPoint(t.shape); return <text key={k} x={x} y={-y} textAnchor="middle" dominantBaseline="central" fontSize={Math.min(w / 32, room * 1.4)}>{t.label}</text>; })}</svg>
    <figcaption>{words}: {plural(placed.length, cutters ? 'cutter' : 'tile')}</figcaption></figure>;
})}</div>;

/** Tiles of an inlay that the user forms from clay, with files for cutters or for a machine. */
export default function ClayPart({ job, clays, onEdit }: { job: Job; clays: ClayPieces[]; onEdit: (patch: Partial<Job>) => void }) {
  const [shown, setShown] = useState(''), tools = job.clay, units = job.units, cutters = tools.way === 'cutters';
  const plans = useMemo(() => clays.map(c => ({ ...c, plan: clayPlan(job, c) })), [clays, tools, units, job.name]);
  const set = (patch: Partial<Tooling>) => onEdit({ clay: { ...tools, ...patch } });
  const length = (label: string, key: 'wall' | 'plate' | 'vent' | 'gap' | 'bit' | 'least' | 'longest', min: number, max: number) => <Row label={label}><LengthInput label={label} units={key === 'least' || key === 'longest' ? units : 'mm'} min={min} max={max} value={tools[key]} onChange={n => set({ [key]: n })} /></Row>;
  const pair = (label: string, key: 'bed' | 'slab', min: number, max: number) => ([0, 1] as const).map(i => <Row key={i} label={`${label}, ${i ? 'depth' : 'width'}`}><LengthInput label={`${label}, ${i ? 'depth' : 'width'}`} units="mm" min={min} max={max} value={tools[key][i]} onChange={n => set({ [key]: i ? [tools[key][0], n] : [n, tools[key][1]] })} /></Row>);
  const name = (plan: ClayPlan, type: string) => `${newId(job.name, [])}-clay-${newId(plan.material.name, [])}.${type}`;
  return <>
    <h2>Tiles made in clay</h2>
    <p className="caution">{UNPROVEN_CLAY} Make one tile of each clay first.</p>
    <div className="cut-rules">
      <Row label="Formed with"><Choice label="Formed with" value={tools.way} options={WAYS} onChange={way => set({ way })} /></Row>
      <Row label="Spares, at least 1 of a shape"><NumberInput label="Spare tiles" unit="%" min={0} max={300} value={tools.spares} onChange={spares => set({ spares })} /></Row>
      {cutters ? <>{pair('Printer plate', 'bed', 50, 2000)}{length('Cutter wall', 'wall', 0.4, 10)}{length('Cutter plate', 'plate', 0.8, 20)}{length('Air holes', 'vent', 0, 30)}</>
        : <>{pair('Clay slab', 'slab', 50, 5000)}{length('Between tiles on the slab', 'gap', 1, 100)}{length('Bit', 'bit', 0.2, 30)}</>}
      {length('Name tiles narrower than', 'least', 0, 100)}{length('Name tiles longer than', 'longest', 10, 2000)}
    </div>
    <p className="hint">All of these are starting values that nobody has tried on real clay. The sizes of the tools are in millimetres in every job. Set them to your printer or machine, and correct them after your first tiles.</p>
    <table>
      <thead><tr><th>Glaze</th><th>Tiles to make</th><th>{cutters ? 'Cutters' : 'Shapes'}</th><th>{cutters ? 'Plates' : 'Slabs'}</th><th>Files</th></tr></thead>
      <tbody>{plans.map(({ material, pieces, plan }) => <tr key={material.id}>
        <td><b>{material.name}</b>{!plan ? <small className="problem">Enter how much this clay shrinks under Materials. There are no files until then.</small> : <>
          <small>Roll it {plan.thick.toFixed(1)} mm thick, for {formatLength(material.thickness, units)} when fired. {plan.litres.toFixed(1)} litres of clay without offcuts, {formatArea(plan.glazed, units)} to glaze.</small>
          {plan.problems.map(p => <small key={p} className="problem">{p}</small>)}</>}</td>
        <td><b>{plan ? plan.made : pieces.length}</b>{plan && <small>{plural(pieces.length, 'piece')} in the design</small>}</td><td>{plan?.tiles.length}</td><td>{plan?.sheets.length}</td>
        <td>{plan && plan.sheets.length > 0 && <><button onClick={() => download(zip(clayFiles(job, plan)), name(plan, 'zip'), 'application/zip')}>{cutters ? 'Cutters (ZIP)' : 'All files (ZIP)'}</button> {!cutters && <button onClick={() => download(slabDxf(job, plan), name(plan, 'dxf'), 'application/dxf')}>DXF</button>}{' '}
          <button aria-pressed={shown === material.id} onClick={() => setShown(shown === material.id ? '' : material.id)}>Show</button></>}</td></tr>)}</tbody>
    </table>
    {plans.map(({ plan }) => plan && plan.material.id === shown && <Sheets key={shown} plan={plan} cutters={cutters} />)}
    <p className="hint">{cutters ? 'Each ZIP holds an STL file for every plate of the printer, a drawing of the plates, a list that says which cutter makes which tiles, and how to use them. Tiles of one shape share a cutter, which carries the number of the first.'
      : 'The tiles lie face down on the slab, so the drawing shows their backs. The machine has to cut outside the lines: the width of the bit is not added.'} The numbered maps say where each tile goes.</p>
  </>;
}
