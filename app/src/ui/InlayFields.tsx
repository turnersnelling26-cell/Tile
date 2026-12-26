import { useMemo, type ReactNode } from 'react';
import { isTile, type InlayLayer, type Job, type Material, type MosaicLayer, type Surface } from '../core/job.ts';
import { bounds, type Point } from '../core/geometry.ts';
import { MAT, type Fixes } from '../core/inlay-engine.js';
import { designSize, type InlayDesign } from '../core/inlayDesign.ts';
import type { LayerPieces } from '../core/layout.ts';
import { centerPlan, centerRules, type CENTER_ART, type Face } from '../core/centerArt.ts';
import { floorArt } from '../core/floorArt.ts';
import { inShade } from '../core/companions.ts';
import { RUNS, type Shading } from '../core/shades.ts';
import { formatLength, inches, tidy } from '../core/units.ts';
import { plural } from '../core/words.ts';
import { lockNote } from '../install/lockPage.ts';
import { ColorWays } from './ColorWays.tsx';
import { tileAmong } from '../core/colorWays.ts';
import { Choice, LengthInput, NumberInput, Row } from './fields.tsx';
import { LookRow } from './LookPick.tsx';

/** What the engine changed so the drawing can be cut, in words. */
export function changes(f: Fixes): string {
  const list = [f.thick && `widened thin ribbons in ${plural(f.thick, 'place')}`, f.tips && `rounded ${plural(f.tips, 'thin tip')}`, f.merged && `joined ${plural(f.merged, 'sliver')} to a neighbor`,
    f.dropped && `left out ${plural(f.dropped, 'speck')}`, f.seams && `split big pieces with ${plural(f.seams, 'seam')}`, f.spots && `left ${plural(f.spots, 'small spot')} between pieces to fill with grout`].filter(x => x);
  return list.length ? `So it can be cut, the shop rules ${list.join(', ')}.` : '';
}
const middleOf = (s: Surface): Point => { const b = bounds([s.outline]); return [tidy((b.x0 + b.x1) / 2), tidy((b.y0 + b.y1) / 2)]; };

/** Which material each stone of a drawing is cut from. */
export const Stones = ({ open, job, stones, names, options, onChange }: { open: boolean; job: Job; stones: InlayLayer['stones']; names: Record<string, string>; options: (readonly [string, string])[]; onChange: (s: InlayLayer['stones']) => void }) =>
  <details className="stones" open={open}><summary>Stones<span className="chips" aria-hidden="true">{[...new Set(stones.map(s => s.material))].slice(0, 9).map(id => { const m = job.materials.find(m => m.id === id); return m && <i key={id} title={m.name} style={{ background: m.color }} />; })}</span></summary>{stones.map(s => {
    const name = (code: string) => MAT[names[code]]?.n ?? names[code] ?? code;
    // O1, O2 and O3 are one stone with letters of their own only so that touching pieces stay apart: one choice for all of them.
    const base = /^([A-Za-z]+)\d+$/.exec(s.code)?.[1], same = base ? stones.filter(x => x.code.replace(/\d+$/, '') === base && /\d$/.test(x.code) && names[x.code] === names[s.code] && x.material === s.material) : [s];
    if (same.length > 1) return same[0] === s && <LookRow key={s.code} label={name(s.code)} name={`Stone for ${name(s.code)}`} job={job} value={s.material} options={options} onChange={material => onChange(stones.map(x => same.includes(x) ? { ...x, material } : x))} />;
    // A design can use one stone for several things, such as petals and leaves. Its own letter tells them apart.
    const drawn = stones.some(x => x !== s && name(x.code) === name(s.code)) ? `${name(s.code)}, ${s.code}` : name(s.code);
    return <LookRow key={s.code} label={drawn} name={`Stone for ${drawn}`} job={job} value={s.material} options={options} onChange={material => onChange(stones.map(x => x === s ? { ...s, material } : x))} />;
  })}</details>;

type Drawn = InlayLayer | MosaicLayer;
/** The size and place of a drawing, and what it is made of. */
function DrawingFields({ onColors, layer: l, job, surface, listed, onChange, onRedraw, open }: { open: boolean; onRedraw: () => void; onColors: (way: string) => void; layer: Drawn; job: Job; surface: Surface; listed: (m: Material) => readonly [string, string]; onChange: (patch: Partial<Drawn>) => void}) {
  const among = useMemo(() => tileAmong(job), [job.layers, job.surfaces, job.materials]), units = job.units, [w, h] = designSize(l.design), stone = job.materials.filter(m => isTile(m) && m.shape === 'rectangle').map(listed);
  const middle = middleOf(surface), centered = Math.hypot(middle[0] - l.center[0], middle[1] - l.center[1]) < 0.05;
  return <>
    <Row label="Overall width"><LengthInput label="Overall width" units={units} min={10} max={18288} value={tidy(inches(w) * l.scale)} onChange={mm => onChange({ scale: Math.min(50, Math.max(0.02, mm / inches(w))) })} /></Row>
    <p className="hint">Height {formatLength(inches(h) * l.scale, units)}.</p>
    <Stones open={open} job={job} stones={l.stones} names={l.design.stones} options={stone} onChange={stones => onChange({ stones })} />
    <ColorWays design={l.design} among={among} way={null} own="Now" onPick={way => { if (way) onColors(way); }} />
    <LookRow label="Grout" job={job} beside={job.materials.find(m => m.id === l.stones[0]?.material)} value={l.grout} options={job.materials.filter(m => m.type === 'grout').map(listed)} onChange={grout => onChange({ grout })} />
    <span className="order"><button onClick={onRedraw}>Edit the drawing</button>{!centered && <button onClick={() => onChange({ center: middle })}>Center on the surface</button>}</span>
  </>;
}
/** Where a drawing is, for who does not drag it there. */
const PlaceFields = ({ layer: l, units, onChange }: { layer: Drawn; units: Job['units']; onChange: (patch: Partial<Drawn>) => void }) => <>
  <Row label="Middle, from left"><LengthInput label="Middle across" units={units} value={l.center[0]} onChange={x => onChange({ center: [x, l.center[1]] })} /></Row>
  <Row label="Middle, from bottom"><LengthInput label="Middle up" units={units} value={l.center[1]} onChange={y => onChange({ center: [l.center[0], y] })} /></Row>
  <Row label="Rotation"><NumberInput label="Rotation" unit="°" value={l.rotationDeg} onChange={rotationDeg => onChange({ rotationDeg })} /></Row></>;
type Folding = { /** Puts what is needed less often away. */ fold: (less: ReactNode) => ReactNode; /** It is open. */ open: boolean };

/** Which stones are laid in more than one shade, and how one passes into the next. */
function Shades({ layer: l, job, listed, onChange }: { layer: MosaicLayer; job: Job; listed: (m: Material) => readonly [string, string]; onChange: (patch: Partial<MosaicLayer>, added?: Material[]) => void }) {
  const tiles = job.materials.filter(m => isTile(m) && m.shape === 'rectangle'), find = (id: string) => job.materials.find(m => m.id === id)!, free = l.stones.filter(s => !l.shades.some(x => x.code === s.code));
  const called = (code: string) => { const n = l.design.stones[code]; return `${MAT[n]?.n ?? n ?? code}, ${code}`; }, put = (code: string, patch: Partial<Shading>, added?: Material[]) => onChange({ shades: l.shades.map(s => s.code === code ? { ...s, ...patch } : s) }, added);
  /** Another shade of the stone drawn, made up until the user picks a real one. */
  const another = (code: string) => inShade(find(l.stones.find(s => s.code === code)!.material), job.materials);
  return <details open={l.shades.length > 0}><summary>Shades{l.shades.length ? `: ${plural(l.shades.length, 'stone')}` : ''}</summary>
    <p className="hint">Real mosaics rarely use one color for a petal or a sky. Give a stone more shades, scattered or passing from one to the next in each part of the drawing.</p>
    {l.shades.map(s => { const left = Math.max(0, 100 - s.steps.reduce((n, x) => n + x.percent, 0)), set = (steps: Shading['steps'], added?: Material[]) => steps.length ? put(s.code, { steps }, added) : onChange({ shades: l.shades.filter(x => x !== s) }); return <div key={s.code} className="area">
      <Row label={called(s.code)}><Choice label={`How ${called(s.code)} runs`} value={s.run} options={Object.entries(RUNS) as [Shading['run'], string][]} onChange={run => put(s.code, { run })} /></Row>
      <p className="hint">{find(l.stones.find(x => x.code === s.code)!.material).name}: {+left.toFixed(1)}%{s.run !== 'scatter' && ', where it starts'}. Then:</p>
      {s.steps.map((x, i) => <div key={i}>
        <LookRow label={`Shade ${i + 1}`} name={`Shade ${i + 1} of ${s.code}`} job={job} value={x.material} options={tiles.map(listed)} onChange={material => set(s.steps.map(y => y === x ? { ...x, material } : y))} />
        <Row label="Share"><NumberInput label={`Share ${i + 1} of ${s.code}`} min={0} max={x.percent + left} unit="%" value={x.percent} onChange={percent => set(s.steps.map(y => y === x ? { ...x, percent } : y))} /></Row>
        <button className="remove" onClick={() => set(s.steps.filter(y => y !== x))}>Remove shade {i + 1}</button></div>)}
      <span className="order"><button disabled={left < 1} onClick={() => { const m = another(s.code); set([...s.steps, { material: m.id, percent: Math.round(left / 2) }], [m]); }}>Add a shade</button>
        <button onClick={() => put(s.code, { seed: (s.seed + 1) % 1e6 })}>Mix again</button></span></div>; })}
    {free.length > 0 && <Row label="Shade a stone"><select aria-label="Shade a stone" value="" onChange={e => { const code = e.target.value, m = another(code); onChange({ shades: [...l.shades, { code, run: code === l.design.ground ? 'scatter' : 'in', seed: 1, steps: [{ material: m.id, percent: 40 }] }] }, [m]); }}>
      <option value="" disabled>Choose</option>{free.map(s => <option key={s.code} value={s.code}>{called(s.code)}</option>)}</select></Row>}
    {l.shades.length > 0 && <p className="hint">New shades are stand-ins, made lighter or darker by the app: set them to real stone under Materials. Shares count chips, and the working pattern gives each shade its own letter.</p>}
  </details>;
}

/** The settings that only a mosaic has. */
export function MosaicFields({ layer: l, laid, job, surface, listed, onChange, onRedraw, onColors, fold, open }: Folding & {
  onRedraw: () => void; /** A ready color way of its design was picked. */ onColors: (way: string) => void;
  layer: MosaicLayer; laid: LayerPieces | undefined; job: Job; surface: Surface; listed: (m: Material) => readonly [string, string]; onChange: (patch: Partial<MosaicLayer>, added?: Material[]) => void;
}) {
  const length = (label: string, value: number, min: number, max: number, set: (mm: number) => void) =>
    <Row label={label}><LengthInput label={label} units={job.units} min={min} max={max} value={value} onChange={set} /></Row>;
  const sheets = useMemo(() => lockNote(job, l), [job, l]);
  return <>
    <p className="hint">{l.design.id}: {laid ? `${plural(laid.pieces.length, 'chip')}, ${laid.pieces.filter(p => p.cut).length} of them nipped.` : 'not laid out'}</p>
    {sheets && <p className="hint" data-locking="">{sheets.words} The shop drawing and the map of the sheets are on the installer’s sheet of this surface.</p>}
    {length('Chip size', l.chip, 3, 100, chip => onChange({ chip, minChip: Math.min(l.minChip, chip) }))}
    <DrawingFields open={open} onColors={onColors} layer={l} job={job} surface={surface} listed={listed} onChange={onChange as (p: Partial<Drawn>) => void} onRedraw={onRedraw} />
    <p className="hint">Unproven until a test section has been made. The working pattern is under Cutting.</p>
    {fold(<>
      <p className="hint">Lines thinner than a chip are widened so a row fits in them.</p>
      {length('Least joint', l.joint, 0, 20, joint => onChange({ joint }))}
      <Row label="Background"><Choice label="Background" value={l.rows === null ? 'all' : 'some'} options={[['some', 'Straight rows'], ['all', 'Follows the drawing']]} onChange={v => onChange({ rows: v === 'all' ? null : 2 })} /></Row>
      {l.rows !== null && <Row label="Rows around the drawing first"><NumberInput label="Rows around the drawing" min={0} max={1000} value={l.rows} onChange={n => onChange({ rows: Math.round(n) })} /></Row>}
      <PlaceFields layer={l} units={job.units} onChange={onChange as (p: Partial<Drawn>) => void} />
      <Shades layer={l} job={job} listed={listed} onChange={onChange} />
      <h3>Limits, sections and gaps</h3>
      {length('Narrowest chip', l.minChip, 1, l.chip, minChip => onChange({ minChip }))}
      {length('Sections of about', l.section, 50, 5000, section => onChange({ section }))}
      {length('Edge gap', l.edgeJoint, 0, 100, edgeJoint => onChange({ edgeJoint }))}
      {length('Grout set back', l.groutRecess, 0, 100, groutRecess => onChange({ groutRecess }))}
      <p className="hint">These are starting values. Where no chip this wide fits, the place is left to the grout.</p>
    </>)}
  </>;
}

/** The settings that only an inlay has. */
export function InlayFields({ layer: l, laid, job, surface, listed, onChange, onRedraw, onColors, fold, open }: Folding & {
  onRedraw: () => void; /** A ready color way of its design was picked. */ onColors: (way: string) => void;
  layer: InlayLayer; laid: LayerPieces | undefined; job: Job; surface: Surface; listed: (m: Material) => readonly [string, string]; onChange: (patch: Partial<InlayLayer>) => void;
}) {
  const length = (label: string, value: number, min: number, max: number, set: (mm: number) => void) =>
    <Row label={label}><LengthInput label={label} units={job.units} min={min} max={max} value={value} onChange={set} /></Row>;
  return <>
    <p className="hint">{l.design.id}: {laid ? `${plural(laid.pieces.length, 'piece')}.` : 'not laid out'}</p>
    <DrawingFields open={open} onColors={onColors} layer={l} job={job} surface={surface} listed={listed} onChange={onChange as (p: Partial<Drawn>) => void} onRedraw={onRedraw} />
    <p className="hint">Unproven until a test piece has been cut and measured.</p>
    {fold(<>
      {laid?.fixes && changes(laid.fixes) && <p className="hint">{changes(laid.fixes)}</p>}
      <PlaceFields layer={l} units={job.units} onChange={onChange as (p: Partial<Drawn>) => void} />
      <h3>Shop limits and gaps</h3>
      {length('Joint inside', l.joint, 0, 10, joint => onChange({ joint }))}
      {length('Narrowest part', l.minWidth, 1, 200, minWidth => onChange({ minWidth }))}
      {length('Longest piece', l.maxPiece, 20, 3000, maxPiece => onChange({ maxPiece }))}
      {length('Edge gap', l.edgeJoint, 0, 100, edgeJoint => onChange({ edgeJoint }))}
      {length('Grout set back', l.groutRecess, 0, 100, groutRecess => onChange({ groutRecess }))}
      <p className="hint">These start at the values of the inlay shop rules. Ask the shop that will cut it for theirs.</p>
    </>)}
  </>;
}

/** Floors drawn for the very pan they lie in, as pictures. */
export function FloorPicker({ size, onPick }: { size: [number, number]; onPick: (d: InlayDesign) => void }) {
  const made = useMemo(() => floorArt(size), [size[0], size[1]]), words = (d: InlayDesign) => d.id[0].toUpperCase() + d.id.slice(1).replaceAll('-', ' ');
  return <details className="floors" open><summary>Stone floors made for this drain</summary>
    <p className="hint">Drawn to the size of this pan and ending at its drain, in pieces of up to about 5 in for the fall and for grip. Pictured looking across the floor to the drain.</p>
    {made.map(d => { const [w, h] = designSize(d); return <button key={d.id} className="card" onClick={() => onPick(d)}>
      <svg viewBox={`${-w / 2} ${-h / 2} ${w} ${h}`} aria-hidden="true"><g transform="rotate(180)">{d.parts.map((p, i) => p.t === 'shape' && <path key={i} fill={MAT[d.stones[p.s]].c} d={'M' + p.p.map(q => q.join(' ')).join('L') + 'Z'} />)}</g></svg>
      <b>{words(d)}</b><small>{d.request![0].toUpperCase() + d.request!.slice(1)}.</small></button>; })}
  </details>;
}

/** The same for a drain in the middle: one drawing over all its slopes. */
export function CenterPicker({ faces, onPick }: { faces: Face[]; onPick: (rule: typeof CENTER_ART[number]) => void }) {
  const made = useMemo(() => centerRules(faces).map(rule => ({ rule, ...centerPlan(rule, faces) })), [faces]);
  return <details className="floors" open><summary>Stone floors made for this drain</summary>
    <p className="hint">Laid on all {faces.length === 5 ? 'five' : 'four'} slopes at once. The drawing meets at the valleys, and no piece crosses one.</p>
    {made.map(({ rule, box, cells }) => <button key={rule.id} className="card" onClick={() => onPick(rule)}><svg viewBox={box.join(' ')} aria-hidden="true">{cells.map((c, i) => <path key={i} fill={MAT[c.stone].c} stroke="#8f8b84" strokeWidth={1.6} d={'M' + c.ring.map(q => q.map(n => n.toFixed(1)).join(' ')).join('L') + 'Z'} />)}</svg>
      <b>{rule.name}</b><small>{rule.words}</small></button>)}
  </details>;
}
export { middleOf };
