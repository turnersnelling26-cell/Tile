import { useEffect, useMemo, useState } from 'react';
import { isTile, type InlayLayer, type Job, type Material, type MosaicLayer, type Surface } from '../core/job.ts';
import { bounds, type Point } from '../core/geometry.ts';
import { inlayOutline, placeInlay } from '../core/inlay.ts';
import { MAT, type Fixes } from '../core/inlay-engine.js';
import { designSize, readDesigns, type InlayDesign } from '../core/inlayDesign.ts';
import type { LayerPieces } from '../core/layout.ts';
import { inShade } from '../core/companions.ts';
import { RUNS, type Shading } from '../core/shades.ts';
import { newInlay } from '../core/starter.ts';
import { formatLength, inches, tidy } from '../core/units.ts';
import { plural } from '../core/words.ts';
import { openText } from './files.ts';
import { Choice, LengthInput, NumberInput, Row } from './fields.tsx';
import { shapes } from './SurfaceView.tsx';

/** What the engine changed so the drawing can be cut, in words. */
export function changes(f: Fixes): string {
  const list = [f.thick && `widened thin ribbons in ${plural(f.thick, 'place')}`, f.tips && `rounded ${plural(f.tips, 'thin tip')}`, f.merged && `joined ${plural(f.merged, 'sliver')} to a neighbor`,
    f.dropped && `left out ${plural(f.dropped, 'speck')}`, f.seams && `split big pieces with ${plural(f.seams, 'seam')}`, f.spots && `left ${plural(f.spots, 'small spot')} between pieces to fill with grout`].filter(x => x);
  return list.length ? `So it can be cut, the shop rules ${list.join(', ')}.` : '';
}
const middleOf = (s: Surface): Point => { const b = bounds([s.outline]); return [tidy((b.x0 + b.x1) / 2), tidy((b.y0 + b.y1) / 2)]; };

/** Which material each stone of a drawing is cut from. */
export const Stones = ({ stones, names, options, onChange }: { stones: InlayLayer['stones']; names: Record<string, string>; options: (readonly [string, string])[]; onChange: (s: InlayLayer['stones']) => void }) =>
  <details open><summary>Stones</summary>{stones.map(s => {
    const name = (code: string) => MAT[names[code]]?.n ?? names[code] ?? code;
    // A design can use one stone for several things, such as petals and leaves. Its own letter tells them apart.
    const drawn = stones.some(x => x !== s && name(x.code) === name(s.code)) ? `${name(s.code)}, ${s.code}` : name(s.code);
    return <Row key={s.code} label={drawn}><Choice label={`Stone for ${drawn}`} value={s.material} options={options} onChange={material => onChange(stones.map(x => x === s ? { ...s, material } : x))} /></Row>;
  })}</details>;

type Drawn = InlayLayer | MosaicLayer;
/** The size and place of a drawing, and what it is made of. */
function DrawingFields({ layer: l, job, surface, listed, onChange, onRedraw }: { onRedraw: () => void; layer: Drawn; job: Job; surface: Surface; listed: (m: Material) => readonly [string, string]; onChange: (patch: Partial<Drawn>) => void}) {
  const units = job.units, [w, h] = designSize(l.design), stone = job.materials.filter(m => isTile(m) && m.shape === 'rectangle').map(listed);
  return <>
    <button onClick={onRedraw}>Edit the drawing</button>
    <Row label="Overall width"><LengthInput label="Overall width" units={units} min={10} max={18288} value={tidy(inches(w) * l.scale)} onChange={mm => onChange({ scale: Math.min(50, Math.max(0.02, mm / inches(w))) })} /></Row>
    <p className="hint">Height {formatLength(inches(h) * l.scale, units)}.</p>
    <Row label="Middle, from left"><LengthInput label="Middle across" units={units} value={l.center[0]} onChange={x => onChange({ center: [x, l.center[1]] })} /></Row>
    <Row label="Middle, from bottom"><LengthInput label="Middle up" units={units} value={l.center[1]} onChange={y => onChange({ center: [l.center[0], y] })} /></Row>
    <button onClick={() => onChange({ center: middleOf(surface) })}>Center on the surface</button>
    <Row label="Rotation"><NumberInput label="Rotation" unit="°" value={l.rotationDeg} onChange={rotationDeg => onChange({ rotationDeg })} /></Row>
    <Stones stones={l.stones} names={l.design.stones} options={stone} onChange={stones => onChange({ stones })} />
    <Row label="Grout"><Choice label="Grout" value={l.grout} options={job.materials.filter(m => m.type === 'grout').map(listed)} onChange={grout => onChange({ grout })} /></Row>
  </>;
}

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
        <Row label={`Shade ${i + 1}`}><Choice label={`Shade ${i + 1} of ${s.code}`} value={x.material} options={tiles.map(listed)} onChange={material => set(s.steps.map(y => y === x ? { ...x, material } : y))} /></Row>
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
export function MosaicFields({ layer: l, laid, job, surface, listed, onChange, onRedraw }: {
  onRedraw: () => void;
  layer: MosaicLayer; laid: LayerPieces | undefined; job: Job; surface: Surface; listed: (m: Material) => readonly [string, string]; onChange: (patch: Partial<MosaicLayer>, added?: Material[]) => void;
}) {
  const length = (label: string, value: number, min: number, max: number, set: (mm: number) => void) =>
    <Row label={label}><LengthInput label={label} units={job.units} min={min} max={max} value={value} onChange={set} /></Row>;
  return <>
    <p className="hint">{l.design.id}: {laid ? `${plural(laid.pieces.length, 'chip')}, ${laid.pieces.filter(p => p.cut).length} of them nipped.` : 'not laid out'}</p>
    {length('Chip size', l.chip, 3, 100, chip => onChange({ chip, minChip: Math.min(l.minChip, chip) }))}
    {length('Least joint', l.joint, 0, 20, joint => onChange({ joint }))}
    <Row label="Background"><Choice label="Background" value={l.rows === null ? 'all' : 'some'} options={[['some', 'Straight rows'], ['all', 'Follows the drawing']]} onChange={v => onChange({ rows: v === 'all' ? null : 2 })} /></Row>
    {l.rows !== null && <Row label="Rows around the drawing first"><NumberInput label="Rows around the drawing" min={0} max={1000} value={l.rows} onChange={n => onChange({ rows: Math.round(n) })} /></Row>}
    <DrawingFields layer={l} job={job} surface={surface} listed={listed} onChange={onChange as (p: Partial<Drawn>) => void} onRedraw={onRedraw} />
    <Shades layer={l} job={job} listed={listed} onChange={onChange} />
    <details><summary>Limits, sections and gaps</summary>
      {length('Narrowest chip', l.minChip, 1, l.chip, minChip => onChange({ minChip }))}
      {length('Sections of about', l.section, 50, 5000, section => onChange({ section }))}
      {length('Edge gap', l.edgeJoint, 0, 100, edgeJoint => onChange({ edgeJoint }))}
      {length('Grout set back', l.groutRecess, 0, 100, groutRecess => onChange({ groutRecess }))}
      <p className="hint">These are starting values. Where no chip this wide fits, the place is left to the grout.</p>
    </details>
    <p className="hint">Lines thinner than a chip are widened so a row fits in them. The working pattern is under Cutting. Unproven until a test section has been made.</p>
  </>;
}

/** The settings that only an inlay has. */
export function InlayFields({ layer: l, laid, job, surface, listed, onChange, onRedraw }: {
  onRedraw: () => void;
  layer: InlayLayer; laid: LayerPieces | undefined; job: Job; surface: Surface; listed: (m: Material) => readonly [string, string]; onChange: (patch: Partial<InlayLayer>) => void;
}) {
  const length = (label: string, value: number, min: number, max: number, set: (mm: number) => void) =>
    <Row label={label}><LengthInput label={label} units={job.units} min={min} max={max} value={value} onChange={set} /></Row>;
  return <>
    <p className="hint">{l.design.id}: {laid ? `${plural(laid.pieces.length, 'piece')}. ${laid.fixes ? changes(laid.fixes) : ''}` : 'not laid out'}</p>
    <DrawingFields layer={l} job={job} surface={surface} listed={listed} onChange={onChange as (p: Partial<Drawn>) => void} onRedraw={onRedraw} />
    <details><summary>Shop limits and gaps</summary>
      {length('Joint inside', l.joint, 0, 10, joint => onChange({ joint }))}
      {length('Narrowest part', l.minWidth, 1, 200, minWidth => onChange({ minWidth }))}
      {length('Longest piece', l.maxPiece, 20, 3000, maxPiece => onChange({ maxPiece }))}
      {length('Edge gap', l.edgeJoint, 0, 100, edgeJoint => onChange({ edgeJoint }))}
      {length('Grout set back', l.groutRecess, 0, 100, groutRecess => onChange({ groutRecess }))}
      <p className="hint">These start at the values of the inlay shop rules. Ask the shop that will cut it for theirs.</p>
    </details>
    <p className="hint">Unproven until a test piece has been cut and measured.</p>
  </>;
}

// The designs and the owner's ratings, read when the list is first opened. A new batch folder shows up by itself.
const BATCHES = import.meta.glob<string>('../../../inlay/designs/batch-*/candidates.json', { query: '?raw', import: 'default' });
const RATINGS = import.meta.glob<string>('../../../inlay/designs/batch-*/ratings.json', { query: '?raw', import: 'default' });
type Group = { name: string; designs: { design: InlayDesign; verdict: string }[] };
async function loadGroups(): Promise<Group[]> {
  const groups = await Promise.all(Object.entries(BATCHES).map(async ([path, load]): Promise<Group> => {
    const rated = RATINGS[path.replace('candidates', 'ratings')], ratings = rated ? JSON.parse(await rated()).ratings ?? {} : {};
    return { name: /batch-\d+/.exec(path)![0], designs: readDesigns(await load()).map(design => ({ design, verdict: ratings[design.id]?.verdict ?? 'not rated' })) };
  }));
  return groups.sort((a, b) => b.name.localeCompare(a.name));
}

/** The pieces in the design's own colors. */
function Preview({ design }: { design: InlayDesign }) {
  const drawn = useMemo(() => {
    const { layer, materials } = newInlay('preview', '', '', design, [0, 0], [1e6, 1e6], [], ''), b = bounds([inlayOutline(layer)]);
    try { return { pieces: placeInlay(layer).pieces, b, color: new Map(layer.stones.map(s => [s.code, materials.find(m => m.id === s.material)!.color])) }; } catch { return null; }
  }, [design]);
  if (!drawn) return <p className="problem">This design cannot be cut at its own size.</p>;
  const { b, pieces, color } = drawn;
  return <svg className="design" role="img" aria-label={`Preview of ${design.id}`} viewBox={`${b.x0} ${-b.y1} ${b.x1 - b.x0} ${b.y1 - b.y0}`}>
    {[...color].map(([code, fill]) => <path key={code} fill={fill} fillRule="evenodd" d={shapes(pieces.filter(p => p.code === code).map(p => p.shape))} />)}</svg>;
}

/** Choosing a design to lay: one of the inlay project's, or from a file. */
export function InlayPicker({ units, onPick, onNew, onCancel }: { onNew: () => void; units: Job['units']; onPick: (d: InlayDesign) => void; onCancel: () => void }) {
  const [groups, setGroups] = useState<Group[]>([]), [chosen, setChosen] = useState<InlayDesign | null>(null), [error, setError] = useState('');
  useEffect(() => {
    let here = true;
    loadGroups().then(g => { if (here) { setGroups(now => [...now, ...g]); setChosen(now => now ?? g[0]?.designs[0]?.design ?? null); } }, e => { if (here) setError(`The designs could not be read. ${(e as Error).message}`); });
    return () => { here = false; };
  }, []);
  const read = async () => {
    try {
      const file = await openText();
      if (!file) return;
      const designs = readDesigns(file.text);
      setError('');
      setGroups(now => [{ name: `From your file${now.some(g => g.name.startsWith('From')) ? ` ${now.length}` : ''}`, designs: designs.map(design => ({ design, verdict: '' })) }, ...now]);
      setChosen(designs[0]);
    } catch (e) { setError(`That file could not be used. ${(e as Error).message}`); }
  };
  const all = groups.flatMap(g => g.designs), [w, h] = chosen ? designSize(chosen).map(inches) : [0, 0];
  return <div className="area">
    {error && <p className="problem" role="alert">{error}</p>}
    {!groups.length && !error && <p className="hint">Reading the designs</p>}
    {chosen && <>
      <select aria-label="Design" value={all.findIndex(x => x.design === chosen)} onChange={e => setChosen(all[Number(e.target.value)].design)}>
        {groups.map(g => <optgroup key={g.name} label={g.name}>{g.designs.map(({ design, verdict }) => <option key={design.id} value={all.findIndex(x => x.design === design)}>{design.id}{verdict && ` (${verdict})`}</option>)}</optgroup>)}
      </select>
      <Preview design={chosen} />
      <p className="hint">{formatLength(w, units)} × {formatLength(h, units)}{chosen.request && `. ${chosen.request}`}</p>
      <button className="main" onClick={() => onPick(chosen)}>Place it</button>
    </>}
    <button onClick={read}>Open a design file</button><button onClick={onNew}>Start a new drawing</button><button onClick={onCancel}>Cancel</button>
  </div>;
}
export { middleOf };
