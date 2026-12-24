import { useEffect, useMemo, useState } from 'react';
import { newId, type Job, type Layer, type Opening, type Pattern, type Surface } from '../core/job.ts';
import { bounds, crossesItself, type Ring } from '../core/geometry.ts';
import { isNarrow, suggestStarts, type Start } from '../core/checks.ts';
import { layoutSurface, type SurfaceLayout } from '../core/layout.ts';
import { newField, newOpening, newSurface } from '../core/starter.ts';
import { outOfSquare, surfaceProblems } from '../core/surface.ts';
import { takeoff } from '../core/takeoff.ts';
import { formatArea, formatLength, inches, tidy } from '../core/units.ts';
import { saveJob, type Opened } from './files.ts';
import { Choice, LengthInput, NumberInput, Row, TextInput } from './fields.tsx';
import { SurfaceView } from './SurfaceView.tsx';

const SURFACES = [['wall', 'Wall'], ['floor', 'Floor'], ['countertop', 'Countertop'], ['panel', 'Panel'], ['other', 'Other']] as const;
const OPENINGS = [['outlet', 'Outlet or switch'], ['window', 'Window'], ['door', 'Door'], ['niche', 'Niche'], ['fixture', 'Fixture'], ['drain', 'Drain'], ['obstacle', 'Obstacle']] as const;
const PATTERNS = [['grid', 'Grid'], ['running-bond', 'Running bond'], ['herringbone', 'Herringbone'], ['basketweave', 'Basketweave'], ['hexagon', 'Hexagon']] as const;
/** Changes one item of a list by id. */
const change = <T extends { id: string }>(items: T[], id: string, patch: Partial<T>) => items.map(x => x.id === id ? { ...x, ...patch } : x);

export function Editor({ opened, onClose }: { opened: Opened; onClose: () => void }) {
  const [past, setPast] = useState<Job[]>([]), [job, setJob] = useState(opened.job), [future, setFuture] = useState<Job[]>([]);
  const [file, setFile] = useState(opened.file), [saved, setSaved] = useState<Job | null>(opened.saved ? opened.job : null);
  const [surfaceId, setSurfaceId] = useState(opened.job.surfaces[0]?.id ?? ''), [drawing, setDrawing] = useState(false);
  const [starts, setStarts] = useState<{ layer: Layer; list: Start[] } | null>(null);
  const [busy, setBusy] = useState(false), [message, setMessage] = useState('');
  const dirty = saved !== job;

  const edit = (patch: Partial<Job>) => { setPast([...past.slice(-199), job]); setFuture([]); setJob({ ...job, ...patch }); };
  const undo = () => { if (past.length) { setFuture([job, ...future]); setJob(past.at(-1)!); setPast(past.slice(0, -1)); } };
  const redo = () => { if (future.length) { setPast([...past, job]); setJob(future[0]); setFuture(future.slice(1)); } };
  const save = async (to = file) => {
    setBusy(true);
    try {
      const done = await saveJob(job, to);
      if (done) { setFile(done === 'downloaded' ? null : done); setSaved(job); setMessage('Saved.'); }
    }
    catch (e) { setMessage(`Not saved. ${(e as Error).message}`); }
    setBusy(false);
  };
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const typing = (e.target as HTMLElement).tagName === 'INPUT', key = e.key.toLowerCase();
      if (key === 's') { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur(); setTimeout(() => document.getElementById('save')?.click()); }
      else if (key === 'z' && !typing) { e.preventDefault(); e.shiftKey ? redo() : undo(); }
      else if (key === 'y' && !typing) { e.preventDefault(); redo(); }
    };
    const leaving = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    addEventListener('keydown', keys); addEventListener('beforeunload', leaving);
    return () => { removeEventListener('keydown', keys); removeEventListener('beforeunload', leaving); };
  });
  useEffect(() => { if (dirty) setMessage(m => m === 'Saved.' ? '' : m); }, [dirty]);

  const surface = job.surfaces.find(s => s.id === surfaceId) ?? job.surfaces[0];
  const layers = job.layers.filter(l => l.surface === surface?.id), units = job.units;
  const { layout, error } = useMemo((): { layout: SurfaceLayout | null; error: string } => {
    if (!surface) return { layout: null, error: '' };
    if ([surface, ...surface.openings].some(o => crossesItself(o.outline))) return { layout: null, error: '' }; // reported as a surface problem
    try { return { layout: layoutSurface(job, surface.id), error: '' }; } catch (e) { return { layout: null, error: (e as Error).message }; }
  }, [job.layers, job.materials, surface]);
  const narrow = useMemo(() => layout?.layers.flatMap(l => l.pieces).filter(p => isNarrow(p, job.rules.minPiece)) ?? [], [layout, job.rules]);
  const buy = useMemo(() => layout ? takeoff(job, surface.id) : [], [layout, job.rules]);
  const problems = surface ? [...surfaceProblems(surface), ...(error ? [error] : []),
    ...(narrow.length ? [`${narrow.length} cut pieces have a part narrower than ${formatLength(job.rules.minPiece, units)} (red).`] : []), ...(layout?.layers.flatMap(l => l.note ? [`${l.layer.name}: ${l.note}`] : []) ?? [])] : [];

  const setSurface = (patch: Partial<Surface>) => edit({ surfaces: change(job.surfaces, surface.id, patch) });
  const setOpening = (id: string, patch: Partial<Opening>) => setSurface({ openings: change(surface.openings, id, patch) });
  const setLayer = (id: string, patch: Partial<Layer>) => edit({ layers: change(job.layers, id, patch) });
  const addSurface = (outline?: Ring) => {
    const s = newSurface(newId('surface', job.surfaces.map(x => x.id)), `Surface ${job.surfaces.length + 1}`, 'wall', units === 'in' ? inches(96) : 2400, units === 'in' ? inches(48) : 1200);
    edit({ surfaces: [...job.surfaces, outline ? { ...s, outline } : s] });
    setSurfaceId(s.id); setDrawing(false);
  };
  const removeSurface = () => edit({ surfaces: job.surfaces.filter(s => s !== surface), layers: job.layers.filter(l => l.surface !== surface.id) });
  const addOpening = () => {
    const b = bounds([surface.outline]), w = units === 'in' ? inches(2.75) : 70, h = units === 'in' ? inches(4.5) : 115;
    const id = newId('opening', surface.openings.map(o => o.id));
    setSurface({ openings: [...surface.openings, newOpening(id, `Opening ${surface.openings.length + 1}`, 'outlet', tidy((b.x0 + b.x1 - w) / 2), tidy((b.y0 + b.y1 - h) / 2), w, h)] });
  };
  const addLayer = () => edit({ layers: [...job.layers, newField(newId('field', job.layers.map(l => l.id)), `Field tile ${layers.length + 1}`, surface.id)] });
  const setPattern = (l: Layer, type: Pattern['type']) => {
    const fits = (id: string) => (job.materials.find(m => m.id === id)?.shape === 'hexagon') === (type === 'hexagon');
    const material = fits(l.material) ? l.material : job.materials.find(m => m.type !== 'grout' && fits(m.id))?.id;
    if (material) setLayer(l.id, { material, pattern: type === 'running-bond' ? { type, offset: 0.5 } : { type } });
  };
  const close = () => { if (!dirty || confirm('Close without saving your changes?')) onClose(); };

  return <div className="editor">
    <header>
      <button onClick={close}>Close</button>
      <TextInput label="Job name" value={job.name} onChange={name => edit({ name })} />
      <Choice label="Units" value={units} options={[['in', 'inches'], ['mm', 'millimetres']]} onChange={u => edit({ units: u })} />
      <button onClick={undo} disabled={!past.length}>Undo</button><button onClick={redo} disabled={!future.length}>Redo</button>
      <span className="status" role="status">{message || (dirty ? 'Unsaved changes' : '')}</span>
      <button onClick={() => save(null)} disabled={busy}>Save as</button>
      <button id="save" className="main" onClick={() => save()} disabled={busy || !dirty}>Save</button>
    </header>
    <aside aria-label="Surfaces">
      <h2>Surfaces</h2>
      <ul>{job.surfaces.map(s => <li key={s.id}><button aria-pressed={s === surface} onClick={() => { setSurfaceId(s.id); setDrawing(false); }}>{s.name}</button></li>)}</ul>
      <button onClick={() => addSurface()}>Add rectangle</button>
      <button aria-pressed={drawing} onClick={() => setDrawing(!drawing)}>Draw outline</button>
      {surface && !drawing && <>
        <h2>Details</h2>
        <Row label="Name"><TextInput label="Surface name" value={surface.name} onChange={name => setSurface({ name })} /></Row>
        <Row label="Kind"><Choice label="Surface kind" value={surface.type} options={SURFACES} onChange={type => setSurface({ type, place: { ...surface.place, tiltDeg: type === 'floor' || type === 'countertop' ? 0 : 90 } })} /></Row>
        <h3>Corners</h3>
        <p className="hint">Drag a corner, or type where it is. Double-click an edge to add one.</p>
        <ol className="corners">{surface.outline.map((p, i) => {
          const put = (q: [number, number]) => setSurface({ outline: surface.outline.map((o, k) => k === i ? q : o) });
          return <li key={i}>
            <LengthInput label={`Corner ${i + 1} across`} units={units} value={p[0]} onChange={x => put([x, p[1]])} />
            <LengthInput label={`Corner ${i + 1} up`} units={units} value={p[1]} onChange={y => put([p[0], y])} />
            <button aria-label={`Remove corner ${i + 1}`} disabled={surface.outline.length <= 3} onClick={() => setSurface({ outline: surface.outline.filter((_, k) => k !== i) })}>×</button>
          </li>;
        })}</ol>
        {(outOfSquare(surface) ?? 0) > 0.5 && <p>Out of square: the diagonals differ by {formatLength(outOfSquare(surface)!, units)}.</p>}
        <h3>Position in the room</h3>
        {(['x', 'y', 'z'] as const).map(k => <Row key={k} label={{ x: 'Along', y: 'Back', z: 'Up' }[k]}>
          <LengthInput label={`Position ${k}`} units={units} value={surface.place[k]} onChange={v => setSurface({ place: { ...surface.place, [k]: v } })} /></Row>)}
        <Row label="Turned"><NumberInput label="Turned" unit="°" value={surface.place.turnDeg} onChange={turnDeg => setSurface({ place: { ...surface.place, turnDeg } })} /></Row>
        <Row label="Tilt (90 is plumb)"><NumberInput label="Tilt" unit="°" min={-180} max={180} value={surface.place.tiltDeg} onChange={tiltDeg => setSurface({ place: { ...surface.place, tiltDeg } })} /></Row>
        <button className="remove" onClick={removeSurface}>Remove surface</button>
      </>}
    </aside>
    <section className="stage">
      {surface || drawing
        ? <SurfaceView key={drawing ? 'draw' : surface.id} surface={drawing ? null : surface} layout={drawing ? null : layout} narrow={drawing ? [] : narrow} job={job}
            onOutline={outline => setSurface({ outline })} onOpening={(id, outline) => setOpening(id, { outline })} onDrawn={addSurface} />
        : <p className="empty">Add a surface to start: a wall, a floor or a panel.</p>}
      {surface && !drawing && <footer>
        {layout && <span>To tile: <b>{formatArea(layout.net, units)}</b></span>}
        {layout?.layers.map(l => <span key={l.layer.id}>{l.layer.name}: <b>{new Set(l.pieces.map(p => p.tile)).size}</b> tiles, {l.pieces.filter(p => p.cut).length} cut pieces</span>)}
        {problems.map(p => <span key={p} className="problem">{p}</span>)}
      </footer>}
    </section>
    <aside aria-label="Layout">
      {surface && !drawing && <>
        <h2>Openings</h2>
        {surface.openings.map(o => {
          const b = bounds([o.outline]);
          const move = (x: number, y: number, w: number, h: number) => setOpening(o.id, {
            outline: o.outline.map(([px, py]) => [tidy(x + (px - b.x0) * w / (b.x1 - b.x0)), tidy(y + (py - b.y0) * h / (b.y1 - b.y0))]),
          });
          const w = tidy(b.x1 - b.x0), h = tidy(b.y1 - b.y0);
          return <details key={o.id}><summary>{o.name}</summary>
            <Row label="Name"><TextInput label="Opening name" value={o.name} onChange={name => setOpening(o.id, { name })} /></Row>
            <Row label="Kind"><Choice label="Opening kind" value={o.type} options={OPENINGS} onChange={type => setOpening(o.id, { type })} /></Row>
            <Row label="From left"><LengthInput label="From left" units={units} value={b.x0} onChange={v => move(v, b.y0, w, h)} /></Row>
            <Row label="From bottom"><LengthInput label="From bottom" units={units} value={b.y0} onChange={v => move(b.x0, v, w, h)} /></Row>
            <Row label="Width"><LengthInput label="Opening width" units={units} min={1} value={w} onChange={v => move(b.x0, b.y0, v, h)} /></Row>
            <Row label="Height"><LengthInput label="Opening height" units={units} min={1} value={h} onChange={v => move(b.x0, b.y0, w, v)} /></Row>
            <button className="remove" onClick={() => setSurface({ openings: surface.openings.filter(x => x !== o) })}>Remove opening</button>
          </details>;
        })}
        <button onClick={addOpening}>Add opening</button>
        <h2>Tile</h2>
        {layers.map(l => <details key={l.id} open><summary>{l.name}</summary>
          <Row label="Name"><TextInput label="Layer name" value={l.name} onChange={name => setLayer(l.id, { name })} /></Row>
          <Row label="Pattern"><Choice label="Pattern" value={l.pattern.type} options={PATTERNS} onChange={t => setPattern(l, t)} /></Row>
          {l.pattern.type === 'running-bond' && <Row label="Row offset"><NumberInput label="Row offset" min={0} max={100} unit="%" value={l.pattern.offset * 100} onChange={n => setLayer(l.id, { pattern: { type: 'running-bond', offset: n / 100 } })} /></Row>}
          <Row label="Tile"><Choice label="Tile" value={l.material} onChange={material => setLayer(l.id, { material })}
            options={job.materials.filter(m => m.type !== 'grout' && (m.shape === 'hexagon') === (l.pattern.type === 'hexagon')).map(m => [m.id, m.name] as const)} /></Row>
          <Row label="Grout"><Choice label="Grout" value={l.grout} onChange={grout => setLayer(l.id, { grout })} options={job.materials.filter(m => m.type === 'grout').map(m => [m.id, m.name] as const)} /></Row>
          <Row label="Joint"><LengthInput label="Joint" units={units} min={0} value={l.joint} onChange={joint => setLayer(l.id, { joint: Math.min(joint, 100) })} /></Row>
          <Row label="Edge gap"><LengthInput label="Edge gap" units={units} min={0} value={l.edgeJoint} onChange={edgeJoint => setLayer(l.id, { edgeJoint: Math.min(edgeJoint, 100) })} /></Row>
          <Row label="Start, from left"><LengthInput label="Start across" units={units} value={l.origin[0]} onChange={x => setLayer(l.id, { origin: [x, l.origin[1]] })} /></Row>
          <Row label="Start, from bottom"><LengthInput label="Start up" units={units} value={l.origin[1]} onChange={y => setLayer(l.id, { origin: [l.origin[0], y] })} /></Row>
          <Row label="Rotation"><NumberInput label="Rotation" unit="°" value={l.rotationDeg} onChange={rotationDeg => setLayer(l.id, { rotationDeg })} /></Row>
          <button disabled={!layout} onClick={() => setStarts({ layer: l, list: suggestStarts(job, l) })}>Suggest a start</button>
          {/* Only while the layer is as it was when these were worked out. */}
          {starts?.layer === l && layout && <ul className="starts">{starts.list.map(s => <li key={s.name}>
            <button onClick={() => setLayer(l.id, { origin: [tidy(s.origin[0]), tidy(s.origin[1])] })}>{s.name}<span>{s.narrow} narrow, {s.cuts} cut</span></button></li>)}</ul>}
          <button className="remove" onClick={() => edit({ layers: job.layers.filter(x => x !== l) })}>Remove tile</button>
        </details>)}
        <button onClick={addLayer}>Add field tile</button>
        <h2>To buy for this surface</h2>
        {buy.map(b => <p key={b.layer.id} className="buy">{b.layer.name}: <b>{b.order} tiles</b> ({b.tiles} used), {(b.groutCm3 / 1000).toFixed(2)} litres of grout</p>)}
        <Row label="Extra for waste"><NumberInput label="Waste" unit="%" min={0} max={200} value={job.rules.wastePercent} onChange={wastePercent => edit({ rules: { ...job.rules, wastePercent } })} /></Row>
        <Row label="Flag cuts under"><LengthInput label="Flag cuts under" units={units} min={0} value={job.rules.minPiece} onChange={n => edit({ rules: { ...job.rules, minPiece: Math.min(n, 1000) } })} /></Row>
        <p className="hint">Every cut tile is counted whole. Grout is for full-depth joints, with nothing added for waste.</p>
        <p className="hint">Tile sizes are placeholders. Measure the real product before ordering or cutting.</p>
      </>}
    </aside>
  </div>;
}
