import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { bandSearch, type BandCuts } from '../core/bandCuts.ts';
import { onRow } from '../core/border.ts';
import { bounds } from '../core/geometry.ts';
import { canStartAgain, pastStrip, sameHeight, startAgain } from '../core/restart.ts';
import { isTile, type BorderLayer, type FieldLayer, type Job, type Material, type Surface } from '../core/job.ts';
import { blankBorder, borderStones, plainBlock, readBorders, type BorderDesign, type Panel } from '../core/borderDesign.ts';
import { placePanel } from '../core/inlay.ts';
import { designSize } from '../core/inlayDesign.ts';
import type { LayerPieces } from '../core/layout.ts';
import { borderArt } from '../core/borderArt.ts';
import { newBorder } from '../core/starter.ts';
import { formatLength, inches, tidy } from '../core/units.ts';
import { plural } from '../core/words.ts';
import BORDERS from '../../../inlay/borders/borders.json?raw';
import { download, openText } from './files.ts';
import { uncut } from './cutting.ts';
import { Choice, LengthInput, NumberInput, Row } from './fields.tsx';
import { LookRow } from './LookPick.tsx';
import { borderIn, borderWay, tileAmong, type Among } from '../core/colorWays.ts';
import { ColorWays } from './ColorWays.tsx';
import { changes, Stones } from './InlayFields.tsx';
import { shapes } from './SurfaceView.tsx';

/** Where a straight strip runs. */
function StripFields({ layer: l, surface, job, onChange, onLayers }: { layer: BorderLayer; surface: Surface; job: Job; onChange: (patch: Partial<BorderLayer>) => void; onLayers: (layers: Job['layers']) => void }) {
  const strip = l.strip!, { upright, at, span } = strip, units = job.units, b = bounds([surface.outline]), set = (patch: Partial<typeof strip>) => onChange({ strip: { ...strip, ...patch } });
  const place = (label: string, value: number, change: (mm: number) => void, min = -1e6) => <Row label={label}><LengthInput label={label} units={units} min={min} max={1e6} value={value} onChange={change} /></Row>;
  const middle = (up: boolean) => tidy((up ? b.x0 + b.x1 : b.y0 + b.y1) / 2 - l.width / 2), ends = (up: boolean): [number, number] => up ? [b.y0, b.y1] : [b.x0, b.x1];
  // The field right under it, as far as its rows run the same way.
  const field = job.layers.slice(0, job.layers.indexOf(l)).reverse().find((x): x is FieldLayer => x.type === 'field' && x.surface === surface.id && onRow(l, x, job.materials.find(m => m.id === x.material)!) !== null);
  const row = field ? onRow(l, field, job.materials.find(m => m.id === field.material)!)! : at, past = pastStrip(job, l), others = sameHeight(job, l).length - 1;
  return <>
    <Row label="Runs"><Choice label="Strip runs" value={upright ? 'up' : 'level'} options={[['level', 'Level'], ['up', 'Upright']]} onChange={v => { const up = v === 'up'; set({ upright: up, at: middle(up), span: span && ends(up) }); }} /></Row>
    {place(upright ? 'Left edge, from left' : 'Lower edge, from bottom', at, n => set({ at: n }))}
    {Math.abs(row - at) > 0.01 && <button onClick={() => set({ at: row })}>Set it on a joint of {field!.name} ({formatLength(row, units)})</button>}
    {canStartAgain(job, l) ? <><button onClick={() => onLayers(startAgain(job, l))}>Start the tile again {upright ? 'to the right of it' : 'above it'}</button>
      <p className="hint">Now a {upright ? 'column' : 'row'} can be cut there. This starts {past?.field.name ?? 'the tile'} with a whole {upright ? 'column' : 'row'} past the strip{others ? `, and past the ${plural(others, 'strip')} at the same height on other walls` : ''}, as a layer of its own.</p></>
      : past?.own && <p className="hint">{past.field.name} starts here with a whole {upright ? 'column' : 'row'}, and moves with the strip.</p>}
  </>;
}

/** Narrow cuts that the band brings, and for a strip the nearest place without them. Looked for once the drawing has been still for a moment, one layout at a time, so that nothing waits for it. */
function BandLine({ layer: l, job, onPlace }: { layer: BorderLayer; job: Job; onPlace: (at: number) => void }) {
  const [found, setFound] = useState<{ of: Job['layers']; more: number; /** Undefined: this surface takes too long to look for one. */ better?: BandCuts['better'] } | null>(null);
  useEffect(() => {
    const search = bandSearch(job, l), here = { ...job, layers: job.layers.filter(x => x.surface === l.surface) }; let wait = window.setTimeout(function on() {
      if (uncut(here).length) { wait = window.setTimeout(on, 400); return; } // laying it out would cut the stone here, while the worker is at it
      for (const start = performance.now(); ;) {
        const from = performance.now(), n = search.next(), now = performance.now();
        if (n.done) return setFound({ of: job.layers, more: n.value?.more ?? 0, better: n.value?.better }); if (n.value && now - from > 150) return setFound({ of: job.layers, more: n.value });
        if (now - start > 25) break;
      }
      wait = window.setTimeout(on, 10);
    }, 500);
    return () => clearTimeout(wait);
  }, [job.layers, job.surfaces, job.materials, job.rules]);
  if (found?.of !== job.layers || !found.more) return null; const { more, better } = found, up = l.strip?.upright, by = better && better.at - l.strip!.at, thing = l.strip ? 'strip' : 'border';
  return <div className="band-line" role="status"><p><b>This {thing} leaves {plural(more, 'narrow cut')} more in the tile beside it.</b>{!better && !(l.strip && better === undefined) && ` ${l.strip ? 'No place within 6 in is better: moving the tile may help.' : 'Another distance from the edge, another width or moving the tile may help.'}`}</p>
    {better && <button className="main" onClick={() => onPlace(better.at)}>Move it {formatLength(Math.abs(by!), job.units)} {up ? by! > 0 ? 'right' : 'left' : by! > 0 ? 'up' : 'down'}: {better.left ? `${better.left} left` : 'none left'}</button>}</div>;
}

/** How far a strip reaches. */
function StripReach({ layer: l, surface, job, onChange }: { layer: BorderLayer; surface: Surface; job: Job; onChange: (patch: Partial<BorderLayer>) => void }) {
  const strip = l.strip!, { upright, span } = strip, b = bounds([surface.outline]), set = (span: [number, number] | null) => onChange({ strip: { ...strip, span } });
  const place = (label: string, value: number, change: (mm: number) => void, min = -1e6) => <Row label={label}><LengthInput label={label} units={job.units} min={min} max={1e6} value={value} onChange={change} /></Row>;
  return <><Row label="Reaches"><Choice label="Strip reaches" value={span ? 'part' : 'all'} options={[['all', 'From edge to edge'], ['part', 'Part of the way']]} onChange={v => set(v === 'all' ? null : upright ? [b.y0, b.y1] : [b.x0, b.x1])} /></Row>
    {span && <>{place('Strip starts at', span[0], n => set([n, n + span[1] - span[0]]))}{place('Strip length', tidy(span[1] - span[0]), n => set([span[0], span[0] + n]), 5)}</>}</>;
}

/** The settings that only a border has. */
export function BorderFields({ onColors, layer: l, surface, laid, job, listed, onChange, onLayers, onRedraw, fold, open, follows }: { /** Puts what is needed less often away. */ fold: (less: ReactNode) => ReactNode; /** It is open. */ open: boolean; /** What the border runs along. */ follows: ReactNode;
  onRedraw: (which: Panel) => void; /** A ready color way of its vine was picked. */ onColors: (way: string) => void; layer: BorderLayer; surface: Surface; laid: LayerPieces | undefined; job: Job; listed: (m: Material) => readonly [string, string]; onChange: (patch: Partial<BorderLayer>, added?: Material[]) => void; onLayers: (layers: Job['layers']) => void;
}) {
  const among = useMemo(() => tileAmong(job), [job.layers, job.surfaces, job.materials]), units = job.units, { fill } = l, tiles = job.materials.filter(m => isTile(m) && m.shape === 'rectangle'), sides = laid?.plan?.sides ?? [];
  const length = (label: string, value: number, min: number, max: number, set: (mm: number) => void) =>
    <Row label={label}><LengthInput label={label} units={units} min={min} max={max} value={value} onChange={set} /></Row>;
  const setFill = (patch: object) => onChange({ fill: { ...fill, ...patch } as BorderLayer['fill'] });
  const tile = fill.type === 'tile' ? job.materials.find(m => m.id === fill.material)! : null, row = tile && fill.type === 'tile' ? tile.size[fill.across ? 0 : 1] : 0;
  /** The band that whole rows make: the number nearest to its width now, but at least one. */
  const rows = tile ? Math.max(1, Math.round((l.width + l.joint) / (row + l.joint))) : 0, exact = rows * (row + l.joint) - l.joint;
  const pattern = fill.type === 'inlay' ? fill.design : null, asDrawing = useMemo(() => pattern && borderWay(pattern), [pattern]);
  const drawn = fill.type === 'inlay' ? fill : null, square = drawn && !l.strip && !drawn.miter;
  return <>
    {fill.type === 'tile' ? <LookRow label="Tile" name="Border tile" job={job} value={fill.material} options={tiles.map(listed)} onChange={material => setFill({ material })} like={tile!} onTake={(material, added) => onChange({ fill: { ...fill, material } }, added)} />
      : <p className="hint">{fill.design.id}: {laid ? `${plural(laid.pieces.length, 'piece')}.` : 'not laid out'}</p>}
    {length('Width of the band', l.width, 5, 1e4, width => onChange({ width }))}
    {tile && Math.abs(exact - l.width) > 0.01 && <button onClick={() => onChange({ width: Math.max(5, exact) })}>Make it {plural(rows, 'whole row')} ({formatLength(exact, units)})</button>}
    {follows}
    <BandLine layer={l} job={job} onPlace={at => onChange({ strip: { ...l.strip!, at } })} />
    {l.strip ? <StripFields layer={l} surface={surface} job={job} onChange={onChange} onLayers={onLayers} /> : length('In from the edge', l.inset, 0, 1e5, inset => onChange({ inset }))}
    {drawn && <Stones open={open} job={job} stones={drawn.stones} names={Object.fromEntries(borderStones(drawn.design))} options={tiles.map(listed)} onChange={stones => setFill({ stones })} />}
    {asDrawing && <ColorWays design={asDrawing} among={among} way={null} own="Now" onPick={way => { if (way) onColors(way); }} />}
    <LookRow label="Grout" name="Border grout" job={job} beside={tile ?? job.materials.find(m => m.id === drawn?.stones[0]?.material)} value={l.grout} options={job.materials.filter(m => m.type === 'grout').map(listed)} onChange={grout => onChange({ grout })} />
    {drawn && <span className="order"><button onClick={() => onRedraw('repeat')}>Edit the repeat</button></span>}
    {drawn && <p className="hint">Unproven until a test piece has been cut and measured.</p>}
    {fold(<>
      {drawn && laid?.fixes && changes(laid.fixes) && <p className="hint">{changes(laid.fixes)}</p>}
      {!l.strip && <Row label="Corners"><Choice label="Corners" value={fill.type === 'tile' ? fill.corner ? 'block' : 'miter' : fill.miter ? 'miter' : 'block'} options={[['block', 'Square block'], ['miter', 'Cut on the diagonal']]}
        onChange={v => setFill(fill.type === 'tile' ? { corner: v === 'block' ? fill.material : null } : { miter: v === 'miter' })} /></Row>}
      {fill.type === 'tile' && <>
        {fill.corner && <LookRow label="Corner tile" job={job} value={fill.corner} options={tiles.map(listed)} onChange={corner => setFill({ corner })} />}
        <Row label="Tiles run"><Choice label="Tiles run" value={fill.across ? 'across' : 'along'} options={[['along', 'Along the band'], ['across', 'Across the band']]} onChange={v => setFill({ across: v === 'across' })} /></Row>
        <Row label="Row offset"><NumberInput label="Border row offset" min={0} max={100} unit="%" value={fill.offset * 100} onChange={n => setFill({ offset: n / 100 })} /></Row></>}
      {l.strip && <StripReach layer={l} surface={surface} job={job} onChange={onChange} />}
      {drawn && <span className="order">{square && <><button onClick={() => onRedraw('corner')}>{drawn.design.corner ? 'Edit' : 'Draw'} the corner</button>
        <button onClick={() => onRedraw('turn')}>{drawn.design.turn ? 'Edit' : 'Draw'} the inner turn</button></>}<button onClick={() => download(JSON.stringify(drawn.design, null, 1) + '\n', `${drawn.design.id.replace(/[^A-Za-z0-9-]+/g, '-') || 'border'}.json`)}>Save as a design file</button></span>}
      {square && <p className="hint">The inner turn is for corners that point into the room.</p>}
      {drawn && sides.length > 0 && <details><summary>{l.strip ? 'Repeats' : 'Repeats on each side'}</summary><ol className="hint">{sides.map((s, i) => {
        const by = (s.stretch - 1) * 100;
        return <li key={i}>{plural(s.repeats, 'repeat')} of {formatLength((s.end - s.start) / s.repeats, units)}, {Math.abs(by) < 0.05 ? 'as drawn' : `${Math.abs(by).toFixed(1)}% ${by > 0 ? 'longer' : 'shorter'} than drawn`}</li>;
      })}</ol></details>}
      <h3>{drawn ? 'Shop limits and gaps' : 'Gaps'}</h3>
      {length('Border joint', l.joint, 0, drawn ? 10 : 100, joint => onChange({ joint }))}
      {drawn && <>{length('Narrowest part', drawn.minWidth, 1, 200, minWidth => setFill({ minWidth }))}{length('Longest piece', drawn.maxPiece, 20, 3000, maxPiece => setFill({ maxPiece }))}</>}
      {length('Border edge gap', l.edgeJoint, 0, 100, edgeJoint => onChange({ edgeJoint }))}
      {length('Border grout set back', l.groutRecess, 0, 100, groutRecess => onChange({ groutRecess }))}
      {drawn && <p className="hint">These start at the values of the inlay shop rules. Ask the shop that will cut it for theirs.</p>}
    </>)}
  </>;
}

/** Two repeats and a corner, in the drawing's own colors. */
function Preview({ design }: { design: BorderDesign }) {
  const drawn = useMemo(() => {
    const { layer, materials } = newBorder('preview', '', '', design, [], ''), fill = layer.fill;
    if (fill.type !== 'inlay') return null;
    const [w, h] = designSize(design.repeat).map(inches), shop = { ...fill, joint: layer.joint }, color = new Map(fill.stones.map(s => [s.code, materials.find(m => m.id === s.material)!.color]));
    const at = (d: typeof design.repeat, x: number) => placePanel(d, 1, 1, shop, [x, 0], 0).pieces;
    try { return { color, pieces: [...at(design.repeat, -1.5 * w), ...at(design.repeat, -w / 2), ...at(design.corner ?? plainBlock(design.repeat), h / 2)], box: `${-2 * w} ${-h / 2} ${2 * w + h} ${h}` }; } catch { return null; }
  }, [design]);
  if (!drawn) return <p className="problem">This border cannot be cut at its own size.</p>;
  return <svg className="design" role="img" aria-label={`Preview of ${design.id}`} viewBox={drawn.box}>
    {[...drawn.color].map(([code, fill]) => <path key={code} fill={fill} fillRule="evenodd" d={shapes(drawn.pieces.filter(p => p.code === code).map(p => p.shape))} />)}</svg>;
}

const PICTURES = Object.fromEntries(Object.entries(import.meta.glob<string>('../assets/designs/border-*.webp', { eager: true, import: 'default' })).map(([path, url]) => [path.split('/border-').at(-1)!.slice(0, -5), url]));
const spoken = (id: string) => { const n = id.replaceAll('-', ' '); return n[0].toUpperCase() + n.slice(1); };
/** Choosing what a border is made of. Null means rows of plain tile. */
export function BorderPicker({ units, among, onPick, onCancel }: { units: Job['units']; /** The tile of the job. */ among: Among; onPick: (d: BorderDesign | null, /** Open it in the drawing editor. */ draw?: boolean) => void; onCancel: () => void }) {
  const [designs, setDesigns] = useState(() => [...borderArt(), ...readBorders(BORDERS)]), [chosen, choose] = useState<BorderDesign | null>(null), [way, setWay] = useState<string | null>(null), [error, setError] = useState('');
  const read = async () => {
    try {
      const file = await openText();
      if (!file) return;
      const found = readBorders(file.text);
      setError(''); setDesigns([...found, ...designs]); setChosen(found[0]);
    } catch (e) { setError(`That file could not be used. ${(e as Error).message}`); }
  };
  const setChosen = (d: BorderDesign | null) => { choose(d); setWay(null); }, drawing = useMemo(() => chosen && borderWay(chosen), [chosen]), colored = useMemo(() => chosen && way ? borderIn(chosen, way, among) : chosen, [chosen, way, among]);
  const [w, h] = chosen ? designSize(chosen.repeat).map(inches) : [0, 0];
  return <div className="area">
    {error && <p className="problem" role="alert">{error}</p>}
    <ul className="border-cards" role="radiogroup" aria-label="Border made of">
      <li><button role="radio" aria-checked={!chosen} onClick={() => setChosen(null)}><svg viewBox="0 0 160 53" aria-hidden="true"><path d="M0 0H160V53H0Z" className="under" /><path d="M2 2h20v16H2zM24 2h40v7H24zM66 2h40v7H66zM108 2h52v7h-52zM24 11h20v7H24zM46 11h40v7H46zM88 11h40v7H88zM130 11h30v7h-30zM2 20h9v33H2zM13 20h9v33h-9z" className="tile" /></svg><b>Rows of tile</b></button></li>
      {designs.map((d, i) => <li key={i}><button role="radio" aria-checked={d === chosen} onClick={() => setChosen(d)}>{d === chosen && way ? <Preview design={colored!} /> : PICTURES[d.id] ? <img src={PICTURES[d.id]} alt="" loading="lazy" /> : <Preview design={d} />}<b>{spoken(d.id)}</b></button>
        {d === chosen && <><p className="hint">{formatLength(h, units)} wide, repeats every {formatLength(w, units)}. {chosen.request ?? ''}{chosen.corner ? '' : ' It has no corner drawing, so the corners are plain blocks.'}</p>{drawing && <ColorWays design={drawing} among={among} way={way} onPick={setWay} />}</>}</li>)}
    </ul>
    <button className="main" onClick={() => onPick(colored)}>Place it</button>
    <button onClick={() => onPick(units === 'in' ? blankBorder(8, 4) : blankBorder(200 / 25.4, 100 / 25.4), true)}>Start a new drawing</button>
    <button onClick={read}>Open a design file</button><button onClick={onCancel}>Cancel</button>
  </div>;
}
