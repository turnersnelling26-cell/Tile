import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { isDrawing, isTile, cutFrom, inlayOf, newId, withoutSurface, readJob, writeJob, type BorderLayer, type FieldLayer, type InlayLayer, type Job, type Layer, type Material, type MosaicLayer, type Opening, type Pattern, type Surface } from '../core/job.ts';
import { bounds, crossesItself, rect, type Ring } from '../core/geometry.ts';
import { materialWarnings, narrowPieces, openProblems, suggestStarts, type Start } from '../core/checks.ts';
import { reshape } from '../core/sides.ts';
import { recordSave } from '../core/approve.ts';
import { outdated, surfaceMark } from '../core/marks.ts';
import { layoutSurface, type Piece, type SurfaceLayout } from '../core/layout.ts';
import { panelOf, withPanel, type BorderDesign, type Panel } from '../core/borderDesign.ts';
import { borderScale } from '../core/border.ts';
import { inlayDesign, type InlayDesign } from '../core/inlayDesign.ts';
import { newBorder, newField, newInlay, newMosaic, newOpening, newSurface, redrawn, redrawnBorder } from '../core/starter.ts';
import { blankDesign } from '../core/redraw.ts';
import { outOfSquare } from '../core/surface.ts';
import { alsoOn, courses, isWall, lineUp } from '../core/courses.ts';
import { changeBorder } from '../core/restart.ts';
import { sameFace } from '../core/mix.ts';
import { withPattern } from '../core/companions.ts';
import { fallOf } from '../core/shower.ts';
import { wallsRound } from '../core/spaces.ts';
import { takeoff, type TileUse } from '../core/takeoff.ts';
import { formatArea, formatLength, inches, tidy } from '../core/units.ts';
import { dropDraft, holdDraft, keepDraft } from './drafts.ts';
import { saveJob, type Opened } from './files.ts';
import { BoxFields, Choice, Corners, LengthInput, NumberInput, RoundFields, Row, TextInput } from './fields.tsx';
import { circle, newHole, roundOf } from '../core/round.ts';
import { BorderFields, BorderPicker } from './BorderFields.tsx';
import { BuyingView } from './BuyingView.tsx';
import { ClientView } from './ClientView.tsx';
import { CutView } from './CutView.tsx';
import { InstallView } from './InstallView.tsx';
import { DrawingEditor } from './DrawingEditor.tsx';
import { InlayFields, MosaicFields, InlayPicker, middleOf } from './InlayFields.tsx';
import { MaterialsView } from './MaterialsView.tsx';
import { SettingView } from './SettingView.tsx';
import { SiteView } from './SiteView.tsx';
import { ShowerForm } from './ShowerForm.tsx';
import { SpaceForm, WallsRound } from './SpaceForm.tsx';
import { SurfaceView } from './SurfaceView.tsx';
import { TileFields } from './TileFields.tsx';

const RoomView = lazy(() => import('./RoomView.tsx')), Preview = lazy(() => import('./Preview.tsx')); // the 3D code is large, so it loads when first shown
const SURFACES = [['wall', 'Wall'], ['floor', 'Floor'], ['countertop', 'Countertop'], ['panel', 'Panel'], ['other', 'Other']] as const;
const OPENINGS = [['outlet', 'Outlet or switch'], ['window', 'Window'], ['door', 'Door'], ['niche', 'Niche'], ['fixture', 'Fixture'], ['drain', 'Drain'], ['obstacle', 'Obstacle'], ['pipe', 'Pipe or valve, round']] as const;
const TABS = [['drawing', 'Drawing'], ['room', '3D view'], ['materials', 'Materials'], ['setting', 'Setting'], ['buying', 'Buying list'], ['cutting', 'Cutting'], ['install', 'Install'], ['site', 'On site'], ['client', 'Client']] as const;
const listed = (m: Material) => [m.id, m.verified ? m.name : `${m.name} (not checked)`] as const;
const count = ({ tiles, order, sheets }: TileUse) => sheets ? `${sheets.order} ${sheets.order === 1 ? 'sheet' : 'sheets'} (${sheets.whole ? sheets.used : `${tiles} tiles`} used)` : `${order} tiles (${tiles} used)`;
/** Changes one item of a list by id. */
const change = <T extends { id: string }>(items: T[], id: string, patch: Partial<T>) => items.map(x => x.id === id ? { ...x, ...patch } : x);

export function Editor({ opened, onClose }: { opened: Opened; onClose: () => void }) {
  const [past, setPast] = useState<Job[]>([]), [job, setJob] = useState(opened.job), [future, setFuture] = useState<Job[]>([]);
  const [file, setFile] = useState(opened.file), [saved, setSaved] = useState<Job | null>(opened.saved ? opened.job : null);
  // Kept apart from the job being edited, so that undo cannot take entries out. It is put into the file when saving.
  const [history, setHistory] = useState(opened.job.history);
  const [surfaceId, setSurfaceId] = useState(opened.job.surfaces[0]?.id ?? ''), [drawing, setDrawing] = useState(false), [tab, setTab] = useState<typeof TABS[number][0]>('drawing');
  const [tracing, setTracing] = useState<string | null>(null); // the layer whose area is being drawn
  const [painting, setPainting] = useState<{ layer: string; material: string } | null>(null); // clicking single tiles of a layer to change them to a material
  const [building, setBuilding] = useState<'shower' | 'space' | null>(null), [planned, setPlanned] = useState<Surface[]>([]); // the form for a shower or another space is open, and what it would add
  const [picking, setPicking] = useState<'inlay' | 'mosaic' | 'border' | null>(null); // choosing a design
  const [redrawing, setRedrawing] = useState<{ design: InlayDesign; /** The layer it is in, or the kind to make of it. */ of: InlayLayer | MosaicLayer | 'inlay' | 'mosaic' | BorderLayer; /** Which drawing of a border it is. */ panel?: Panel } | null>(null); // the drawing being changed
  const [starts, setStarts] = useState<{ layer: Layer; list: Start[] } | null>(null);
  const [busy, setBusy] = useState(false), [message, setMessage] = useState('');
  const dirty = saved !== job;

  const edit = (patch: Partial<Job>) => { setPast([...past.slice(-199), job]); setFuture([]); setJob({ ...job, ...patch }); };
  const undo = () => { if (past.length) { setFuture([job, ...future]); setJob(past.at(-1)!); setPast(past.slice(0, -1)); } };
  const redo = () => { if (future.length) { setPast([...past, job]); setJob(future[0]); setFuture(future.slice(1)); } };
  const save = async (to = file) => {
    setBusy(true);
    try {
      const next = recordSave(history, saved ?? (opened.file ? readJob(opened.file.text) : history.length ? opened.job : null), job, new Date().toISOString()), done = await saveJob({ ...job, history: next }, to);
      if (done) { setHistory(next); setFile(done === 'downloaded' ? null : done); setSaved(job); setMessage('Saved.'); }
    }
    catch (e) { setMessage(`Not saved. ${(e as Error).message}`); }
    setBusy(false);
  };
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (redrawing || !(e.ctrlKey || e.metaKey)) return; // the drawing has its own undo
      const typing = (e.target as HTMLElement).tagName === 'INPUT', key = e.key.toLowerCase();
      if (key === 's') { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur(); setTimeout(() => document.getElementById('save')?.click()); }
      else if (key === 'z' && !typing) { e.preventDefault(); e.shiftKey ? redo() : undo(); }
      else if (key === 'y' && !typing) { e.preventDefault(); redo(); }
    };
    const leaving = (e: BeforeUnloadEvent) => { if (dirty || redrawing) e.preventDefault(); };
    addEventListener('keydown', keys); addEventListener('beforeunload', leaving);
    return () => { removeEventListener('keydown', keys); removeEventListener('beforeunload', leaving); };
  });
  // Unsaved work is kept in this browser a moment after each change. One write at a time, so that a slow one cannot come after a removal.
  const [draft] = useState(() => opened.draft ?? crypto.randomUUID()), writing = useRef(Promise.resolve()), closing = useRef(false), [unkept, setUnkept] = useState(false);
  const later = (work: () => Promise<unknown>) => writing.current = writing.current.then(work).then(() => setUnkept(false), () => setUnkept(true));
  const started = saved === null && job === opened.job && !opened.draft; // a new job or a sample nobody has touched
  useEffect(() => holdDraft(draft), []);
  useEffect(() => {
    if (!dirty) { later(() => dropDraft(draft)); return; }
    if (started) return;
    const wait = setTimeout(() => later(async () => closing.current || keepDraft({ key: draft, name: job.name, at: new Date().toISOString(), text: writeJob({ ...job, history }), file })), 700);
    return () => clearTimeout(wait);
  }, [job, saved, file]);
  useEffect(() => { if (dirty) setMessage(m => m === 'Saved.' ? '' : m); }, [dirty]);

  const surface = job.surfaces.find(s => s.id === surfaceId) ?? job.surfaces[0];
  const layers = job.layers.filter(l => l.surface === surface?.id), units = job.units, mortar = (layers.at(-1) ?? job.layers.at(-1))?.mortar ?? null; // a new layer is bedded like the one before it
  const { layout, error } = useMemo((): { layout: SurfaceLayout | null; error: string } => {
    if (!surface) return { layout: null, error: '' };
    if ([surface, ...surface.openings].some(o => crossesItself(o.outline))) return { layout: null, error: '' }; // reported as a surface problem
    const crossed = job.layers.find(l => l.surface === surface.id && !isDrawing(l) && l.region && crossesItself(l.region));
    if (crossed) return { layout: null, error: `${crossed.name}: the outline of its area crosses itself.` };
    try { return { layout: layoutSurface(job, surface.id), error: '' }; } catch (e) { return { layout: null, error: (e as Error).message }; }
  }, [job.layers, job.materials, job.surfaces, surface]);
  const narrow = useMemo(() => layout ? narrowPieces(job, layout) : [], [layout, job.rules]);
  const buy = useMemo(() => layout ? takeoff(job, surface.id) : [], [layout, job.rules]);
  const fall = surface && fallOf(surface);
  const problems = useMemo(() => surface ? [...(error ? [error] : []), ...openProblems(job, surface, layout, narrow)] : [], [layout, narrow, error, job.surfaces, surface, job.units, job.rules]);

  const suits = useMemo(() => surface ? materialWarnings(job, surface.id) : [], [job.layers, job.materials, surface, job.rules]);
  const used = job.materials.filter(m => layers.some(l => cutFrom(l).includes(m.id) || l.grout === m.id || (l.type === 'field' && l.soldAs === m.id))), unchecked = used.filter(m => !m.verified);

  const stale = useMemo(() => surface && layout && job.approvals.length ? outdated(job, surface.id, surfaceMark(job, surface, layout)) : [], [layout, job.approvals, job.materials, surface]);

  // Only while its layer is there, on this surface, and the material too: undo can take either away.
  const brush = painting && job.materials.some(m => m.id === painting.material) ? layers.find((l): l is FieldLayer => l.id === painting.layer && l.type === 'field') : undefined;
  const setSurface = (patch: Partial<Surface>) => edit({ surfaces: job.surfaces.map(s => s === surface ? reshape(s, patch) : s) });
  const setOpening = (id: string, patch: Partial<Opening>) => setSurface({ openings: change(surface.openings, id, patch) });
  const setLayer = (id: string, patch: Partial<Layer>) => edit({ layers: change(job.layers, id, patch) });
  const addSurface = (outline?: Ring) => {
    const s = newSurface(newId('surface', job.surfaces.map(x => x.id)), `Surface ${job.surfaces.length + 1}`, 'wall', units === 'in' ? inches(96) : 2400, units === 'in' ? inches(48) : 1200);
    edit({ surfaces: [...job.surfaces, outline ? { ...s, outline } : s] });
    setSurfaceId(s.id); setDrawing(false);
  };
  const build = (what: typeof building) => { setBuilding(what); setPlanned([]); setDrawing(false); setTracing(null); };
  const addWalls = (height: number) => { const made = wallsRound(job, surface, height); if (made.length) edit({ surfaces: [...job.surfaces, ...made] }); setMessage(made.length ? `Added ${made.length} ${made.length === 1 ? 'wall' : 'walls'}.` : 'Every side of this floor has a wall already.'); };
  const preview = useMemo(() => ({ ...job, surfaces: [...job.surfaces.map(s => ({ ...s, color: '#aeb6b8' })), ...planned.map(s => ({ ...s, color: '#dfe3e2' }))], layers: [] }), [job.surfaces, planned]);
  const removeSurface = () => edit(withoutSurface(job, surface.id));
  const addOpening = () => {
    const b = bounds([surface.outline]), w = units === 'in' ? inches(2.75) : 70, h = units === 'in' ? inches(4.5) : 115;
    const id = newId('opening', surface.openings.map(o => o.id));
    setSurface({ openings: [...surface.openings, newOpening(id, `Opening ${surface.openings.length + 1}`, 'outlet', tidy((b.x0 + b.x1 - w) / 2), tidy((b.y0 + b.y1 - h) / 2), w, h)] });
  };
  const addHole = () => {
    const b = bounds([surface.outline]), id = newId('pipe', surface.openings.map(o => o.id));
    setSurface({ openings: [...surface.openings, newHole(id, `Pipe ${surface.openings.filter(o => o.type === 'pipe').length + 1}`, [tidy((b.x0 + b.x1) / 2), tidy((b.y0 + b.y1) / 2)], units === 'in' ? inches(1.25) : 32)] });
  };
  /** A hole for a pipe is round, and any other opening made from one is square again. */
  const reform = (o: Opening, type: Opening['type']): Partial<Opening> => {
    const b = bounds([o.outline]), w = tidy(b.x1 - b.x0), h = tidy(b.y1 - b.y0);
    return (type === 'pipe') === (o.type === 'pipe') ? {} : { outline: type === 'pipe' ? circle([tidy(b.x0 + w / 2), tidy(b.y0 + h / 2)], Math.min(w, h)) : rect(b.x0, b.y0, w, h) };
  };
  /** A starting area to adjust: the middle half of the surface. */
  const middle = (): Ring => { const b = bounds([surface.outline]), w = b.x1 - b.x0, h = b.y1 - b.y0; return rect(tidy(b.x0 + w / 4), tidy(b.y0 + h / 4), tidy(w / 2), tidy(h / 2)); };
  const addLayer = () => {
    const pick = (want: string, fits: (m: Material) => boolean) => (job.materials.find(m => m.id === want) ?? job.materials.find(fits))?.id;
    const tile = pick('white-gloss-3x6', m => isTile(m) && m.shape === 'rectangle'), grout = pick('grout-white', m => m.type === 'grout');
    if (!tile || !grout) { setMessage('Add a rectangular tile and a grout under Materials first.'); return; }
    const l = newField(newId('field', job.layers.map(x => x.id)), `Field tile ${layers.length + 1}`, surface.id, tile, grout);
    l.mortar = mortar;
    // A second one over the whole surface would hide the first.
    edit({ layers: [...job.layers, layers.length ? { ...l, region: middle() } : l] });
  };
  const addDrawing = (type: 'inlay' | 'mosaic', design: InlayDesign) => {
    const grout = job.materials.find(m => m.type === 'grout')?.id;
    if (!grout) { setMessage('Add a grout under Materials first.'); return; }
    const b = bounds([surface.outline]), number = layers.filter(l => l.type === type).length + 1, make = type === 'inlay' ? newInlay : newMosaic;
    const { layer, materials } = make(newId(type, job.layers.map(x => x.id)), `${type === 'inlay' ? 'Inlay' : 'Mosaic'} ${number}`, surface.id, design, middleOf(surface), [b.x1 - b.x0, b.y1 - b.y0], job.materials, grout);
    edit({ layers: [...job.layers, { ...layer, mortar }], materials: [...job.materials, ...materials] });
    setPicking(null); setTab('drawing');
  };
  const useDrawing = (design: InlayDesign) => {
    const { of, panel } = redrawing!;
    setRedrawing(null);
    if (typeof of === 'string') { addDrawing(of, design); return; }
    if (JSON.stringify(design) === JSON.stringify(inlayDesign(redrawing!.design, ''))) return;
    if (of.type === 'border') {
      if (of.fill.type !== 'inlay') return;
      const { fill, materials } = redrawnBorder(of, withPanel(of.fill.design, panel!, design), job.materials), next = { ...job, materials: [...job.materials, ...materials] };
      edit({ layers: changeBorder(next, of, { fill }), materials: next.materials });
      return;
    }
    const { patch, materials } = redrawn(of, design, job.materials);
    edit({ layers: change(job.layers, of.id, patch), materials: [...job.materials, ...materials] });
  };
  /** A sheet to draw on: 24 in or 600 mm, or as much as the surface has room for. */
  const newDrawing = (of: 'inlay' | 'mosaic') => { const b = bounds([surface.outline]), most = units === 'in' ? inches(24) : 600, side = (n: number) => Math.max(1, Math.round(Math.min(most, n) / inches(1) * 1000) / 1000); setRedrawing({ design: blankDesign(side(b.x1 - b.x0), side(b.y1 - b.y0)), of }); };
  const drawPanel = (l: BorderLayer, panel: Panel) => { if (l.fill.type === 'inlay') setRedrawing({ design: panelOf(l.fill.design, panel), of: l, panel }); };
  const addBorder = (of: BorderDesign | null, draw = false) => {
    const grout = job.materials.find(m => m.type === 'grout')?.id, tile = job.materials.find(m => isTile(m) && m.shape === 'rectangle');
    if (!grout || !tile) { setMessage('Add a rectangular tile and a grout under Materials first.'); return; }
    const { layer, materials } = newBorder(newId('border', job.layers.map(x => x.id)), `Border ${layers.filter(l => l.type === 'border').length + 1}`, surface.id, of ?? tile, job.materials, grout), made = { ...layer, mortar };
    edit({ layers: [...job.layers, made], materials: [...job.materials, ...materials] });
    setPicking(null); setTab('drawing');
    if (draw) drawPanel(made, 'repeat');
  };
  /** Swaps a layer with the one next to it on this surface: 1 is towards the top, -1 towards the wall. */
  const reorder = (l: Layer, step: 1 | -1) => {
    const other = layers[layers.indexOf(l) + step], swap = new Map([[l, other], [other, l]]);
    edit({ layers: job.layers.map(x => swap.get(x) ?? x) });
  };
  /** What changes when a border gets another line to follow. A strip has no corners, so it needs no corner tile. */
  const follow = (l: BorderLayer, line: 'all' | 'part' | 'strip'): Partial<BorderLayer> => {
    const fill = l.fill.type === 'tile' ? { ...l.fill, corner: line === 'strip' ? null : l.strip ? l.fill.material : l.fill.corner } : l.fill;
    return { fill, region: line === 'part' ? middle() : null, strip: line === 'strip' ? { upright: false, at: tidy(middleOf(surface)[1] - l.width / 2), span: null } : null };
  };
  /** Lays the same tile, set out the same way, on another surface, or on all that `to` stands for. */
  const copyLayer = (l: Layer, to: string) => {
    const targets = to === '*bare' ? bare : to === '*walls' ? bare.filter(isWall) : job.surfaces.filter(s => s.id === to);
    edit({ layers: [...job.layers, ...alsoOn(job, l, targets, taken => newId(l.id, taken))] });
    setMessage(`Also laid on ${targets.map(s => s.name).join(', ')}.`);
  };
  const bare = job.surfaces.filter(s => s !== surface && !job.layers.some(l => l.surface === s.id));
  /** Moves the rows of the walls round this one to meet its own. */
  const meet = (l: Layer) => { const next = lineUp(job, l), n = next.filter((x, i) => x !== job.layers[i]).length; if (n) edit({ layers: next }); setMessage(n ? `Moved the rows on ${n === 1 ? '1 other wall' : `${n} other walls`}.` : 'The rows round this wall already meet, or are not of the same height.'); };
  const setPattern = (l: FieldLayer, type: Pattern['type']) => {
    const next = withPattern(job, l, type);
    if (!next) { setMessage('Add a tile under Materials first.'); return; }
    edit({ layers: change(job.layers, l.id, next.layer), materials: [...job.materials, ...next.added] });
    if (next.added.length) setMessage(`Added to Materials, to check: ${next.added.map(m => m.name).join(', ')}.`);
  };
  /** Changes one tile by hand, or puts it back. */
  const paint = (l: FieldLayer, { tile, material }: Piece) => {
    const to = job.materials.find(m => m.id === painting!.material)!, had = l.swaps.find(s => s.tile === tile);
    if (!sameFace(to, material)) { setMessage(`That tile is not the size of ${to.name}.`); return; }
    const rest = l.swaps.filter(s => s !== had);
    if (had?.material === to.id || (!had && material.id === to.id)) { if (had) setLayer(l.id, { swaps: rest }); return; }
    setLayer(l.id, { swaps: [...rest, { tile, material: to.id }] });
  };
  const close = () => { if (!dirty || confirm('Close without saving your changes?')) { closing.current = true; void later(() => dropDraft(draft)).then(onClose); } };

  return <div className="editor">
    <header>
      <button onClick={close} disabled={!!redrawing}>Close</button>
      <TextInput label="Job name" value={job.name} onChange={name => edit({ name })} />
      <Choice label="Units" value={units} options={[['in', 'inches'], ['mm', 'millimetres']]} onChange={u => edit({ units: u })} />
      <button onClick={undo} disabled={!past.length || !!redrawing}>Undo</button><button onClick={redo} disabled={!future.length || !!redrawing}>Redo</button>
      <span className="status" role="status">{message || (dirty ? `Unsaved changes${unkept ? '. This browser cannot keep a copy of them, so save often.' : ''}` : '')}</span>
      <button onClick={() => save(null)} disabled={busy || !!redrawing}>Save as</button>
      <button id="save" className="main" onClick={() => save()} disabled={busy || !dirty || !!redrawing}>Save</button>
    </header>
    {redrawing ? <DrawingEditor design={redrawing.design} units={units} of={redrawing.of} scale={typeof redrawing.of === 'string' ? 1 : redrawing.of.type === 'border' ? borderScale(redrawing.of) : redrawing.of.scale}
      panel={redrawing.panel && typeof redrawing.of !== 'string' && redrawing.of.type === 'border' && redrawing.of.fill.type === 'inlay' ? { which: redrawing.panel, repeat: redrawing.of.fill.design.repeat } : undefined} onDone={useDrawing} onCancel={() => setRedrawing(null)}
      material={code => { const o = redrawing.of, stones = typeof o === 'string' ? [] : o.type === 'mosaic' ? o.stones : inlayOf(o)?.stones ?? []; return job.materials.find(m => m.id === stones.find(s => s.code === code)?.material)?.color ?? null; }} /> : <>
    <aside aria-label="Surfaces">
      {building && (Form => <Form job={job} onPreview={setPlanned} onCancel={() => build(null)}
        onBuild={made => { edit({ surfaces: [...job.surfaces, ...made] }); setSurfaceId(made[0].id); build(null); }} />)(building === 'shower' ? ShowerForm : SpaceForm)}
      {!building && <><h2>Surfaces</h2>
      <ul>{job.surfaces.map(s => <li key={s.id}><button aria-pressed={s === surface} onClick={() => { setSurfaceId(s.id); setDrawing(false); setTracing(null); }}>{s.name}</button></li>)}</ul>
      <button onClick={() => addSurface()}>Add rectangle</button>
      <button aria-pressed={drawing} onClick={() => { setDrawing(!drawing); setTab('drawing'); setTracing(null); }}>Draw outline</button>
      <button onClick={() => build('shower')}>Add shower</button>
      <button onClick={() => build('space')}>Add another space</button>
      {surface && !drawing && <>
        <h2>Details</h2>
        <Row label="Name"><TextInput label="Surface name" value={surface.name} onChange={name => setSurface({ name })} /></Row>
        <Row label="Kind"><Choice label="Surface kind" value={surface.type} options={SURFACES} onChange={type => setSurface({ type, place: { ...surface.place, tiltDeg: type === 'floor' || type === 'countertop' ? 0 : 90 } })} /></Row>
        <Row label="Bare color"><input type="color" aria-label="Bare color" value={surface.color} onChange={e => setSurface({ color: e.target.value })} /></Row>
        <label className="tick"><input type="checkbox" checked={surface.wet} onChange={e => setSurface({ wet: e.target.checked })} /> Gets wet (shower, tub, steam room)</label>
        <label className="tick"><input type="checkbox" checked={surface.outdoors} onChange={e => setSurface({ outdoors: e.target.checked })} /> Outdoors</label>
        <h3>Corners</h3>
        <p className="hint">Drag a corner, or type where it is. Double-click an edge to add one.</p>
        <Corners ring={surface.outline} units={units} name="Corner" onChange={outline => setSurface({ outline })} />
        {fall !== null && fall > 0 && <p>Falls {fall.toFixed(1)}%.</p>}
        {(outOfSquare(surface) ?? 0) > 0.5 && <p>Out of square: the diagonals differ by {formatLength(outOfSquare(surface)!, units)}.</p>}
        {(surface.type === 'floor' || surface.type === 'countertop') && Math.abs(surface.place.tiltDeg) < 45 && <WallsRound job={job} onAdd={addWalls} />}
        <h3>Position in the room</h3>
        {(['x', 'y', 'z'] as const).map(k => <Row key={k} label={{ x: 'Along', y: 'Back', z: 'Up' }[k]}>
          <LengthInput label={`Position ${k}`} units={units} value={surface.place[k]} onChange={v => setSurface({ place: { ...surface.place, [k]: v } })} /></Row>)}
        <Row label="Turned"><NumberInput label="Turned" unit="°" value={surface.place.turnDeg} onChange={turnDeg => setSurface({ place: { ...surface.place, turnDeg } })} /></Row>
        <Row label="Tilt (90 is plumb)"><NumberInput label="Tilt" unit="°" min={-180} max={180} value={surface.place.tiltDeg} onChange={tiltDeg => setSurface({ place: { ...surface.place, tiltDeg } })} /></Row>
        <button className="remove" onClick={removeSurface}>Remove surface</button>
      </>}</>}
    </aside>
    <section className="stage">
      {building ? <Suspense fallback={<p className="empty">Loading the 3D view</p>}><Preview job={preview} /></Suspense> : <>
      {!drawing && <nav aria-label="Show as">{TABS.map(([t, words]) =>
        <button key={t} aria-pressed={tab === t} disabled={(t === 'room' || t === 'setting') && !surface} onClick={() => { setTab(t); if (t !== 'drawing') setTracing(null); }}>{words}</button>)}</nav>}
      {tab === 'materials' && !drawing ? <MaterialsView job={job} onEdit={edit} /> : tab === 'buying' && !drawing ? <BuyingView job={job} onEdit={edit} /> : tab === 'setting' && surface && !drawing ? <SettingView job={job} surface={surface} layout={layout} listed={listed} onEdit={edit} /> : tab === 'cutting' && !drawing ? <CutView job={job} onEdit={edit} /> : tab === 'install' && !drawing ? <InstallView job={job} /> : tab === 'site' && !drawing ? <SiteView job={job} surface={surface} onEdit={edit} /> : tab === 'client' && !drawing ? <ClientView job={job} history={history} onEdit={edit} />
        : surface && tab === 'room' && !drawing ? <Suspense fallback={<p className="empty">Loading the 3D view</p>}><RoomView job={job} surfaceId={surface.id} onEdit={edit} /></Suspense> : surface || drawing
        ? <SurfaceView key={drawing ? 'draw' : surface.id} surface={drawing ? null : surface} layout={drawing ? null : layout} narrow={drawing ? [] : narrow} job={job}
            onOutline={outline => setSurface({ outline })} onOpening={(id, outline) => setOpening(id, { outline })} onInlay={(id, center) => setLayer(id, { center })} painting={brush && !drawing ? brush.id : null} onTile={p => paint(brush!, p)} tracing={!drawing && tracing !== null}
            onDrawn={outline => { if (tracing && !drawing) { setLayer(tracing, { region: outline }); setTracing(null); } else addSurface(outline); }} />
        : <p className="empty">Add a surface to start: a wall, a floor or a panel.</p>}
      {surface && !drawing && (tab === 'drawing' || tab === 'room') && <footer>
        {layout && <span>To tile: <b>{formatArea(layout.net, units)}</b></span>}
        {layout?.layers.map(l => <span key={l.layer.id}>{l.layer.name}: {inlayOf(l.layer) ? <><b>{l.pieces.length}</b> pieces of inlay</> : l.layer.type === 'mosaic' ? <><b>{l.pieces.length}</b> chips, {l.pieces.filter(p => p.cut).length} nipped</> : <>{l.sheets && <><b>{l.sheets.length}</b> sheets, {l.sheets.filter(s => !s.whole).length} of them cut; </>}<b>{new Set(l.pieces.map(p => p.tile)).size}</b> tiles, {l.pieces.filter(p => p.cut).length} cut pieces</>}</span>)}
        {suits.map(s => <span key={s.text} className={s.unsuitable ? 'problem' : 'caution'}>{s.text}</span>)}
        {unchecked.length > 0 && <span className="caution">Not checked against the real product: {unchecked.map(m => m.name).join(', ')}.</span>}
        {stale.map(a => <span key={a.id} className="problem">Changed since {a.by} approved it on {a.on}. See Client.</span>)}
        {problems.map(p => <span key={p} className="problem">{p}</span>)}
      </footer>}</>}
    </section>
    <aside aria-label="Layout">
      {surface && !drawing && !building && <>
        <h2>Openings</h2>
        {surface.openings.map(o => <details key={o.id}><summary>{o.name}</summary>
            <Row label="Name"><TextInput label="Opening name" value={o.name} onChange={name => setOpening(o.id, { name })} /></Row>
            <Row label="Kind"><Choice label="Opening kind" value={o.type} options={OPENINGS} onChange={type => setOpening(o.id, { type, ...reform(o, type) })} /></Row>
            {roundOf(o) ? <RoundFields round={roundOf(o)!} units={units} onChange={outline => setOpening(o.id, { outline })} /> : <BoxFields ring={o.outline} units={units} name="Opening" onChange={outline => setOpening(o.id, { outline })} />}
            <button className="remove" onClick={() => setSurface({ openings: surface.openings.filter(x => x !== o) })}>Remove opening</button>
          </details>)}
        <button onClick={addOpening}>Add opening</button> <button onClick={addHole}>Add round hole</button>
        {surface.openings.some(o => roundOf(o)) && <p className="hint">Round holes are for pipes and valves. The tile is cut larger all round by its edge gap. Take the size from the maker’s sheet, and check that the plate of the fitting covers the hole.</p>}
        <h2>Tile</h2>
        {layers.map(l => <details key={l.id} open><summary>{l.name}</summary>
          <Row label="Name"><TextInput label="Layer name" value={l.name} onChange={name => setLayer(l.id, { name })} /></Row>
          {!isDrawing(l) && <><Row label={l.type === 'field' ? 'Covers' : 'Follows'}><Choice label={l.type === 'field' ? 'Covers' : 'Follows'} value={l.type === 'border' && l.strip ? 'strip' : l.region ? 'part' : 'all'} options={l.type === 'field' ? [['all', 'All of the surface'], ['part', 'Part of it']] : [['all', 'The edge of the surface'], ['part', 'Its own outline'], ['strip', 'A straight line']]}
            onChange={v => { setTracing(null); setLayer(l.id, l.type === 'border' ? follow(l, v) : { region: v === 'all' ? null : middle() }); }} /></Row>
          {l.region && <div className="area">
            <BoxFields ring={l.region} units={units} name="Area" onChange={region => setLayer(l.id, { region })} />
            <button aria-pressed={tracing === l.id} onClick={() => { setTracing(tracing === l.id ? null : l.id); setTab('drawing'); }}>Draw the area</button>
            <details><summary>Corners of the area</summary><Corners ring={l.region} units={units} name="Area corner" onChange={region => setLayer(l.id, { region })} /></details>
          </div>}</>}
          {layers.length > 1 && <Row label="Order"><span className="order">
            <button disabled={l === layers.at(-1)} onClick={() => reorder(l, 1)}>Bring forward</button><button disabled={l === layers[0]} onClick={() => reorder(l, -1)}>Send back</button></span></Row>}
          {l.type === 'inlay' && <InlayFields layer={l} laid={layout?.layers.find(x => x.layer === l)} job={job} surface={surface} listed={listed} onChange={(patch: Partial<InlayLayer>) => setLayer(l.id, patch)} onRedraw={() => setRedrawing({ design: l.design, of: l })} />}
          {l.type === 'mosaic' && <MosaicFields layer={l} laid={layout?.layers.find(x => x.layer === l)} job={job} surface={surface} listed={listed} onChange={(patch: Partial<MosaicLayer>, added: Material[] = []) => edit({ layers: change(job.layers, l.id, patch), materials: added.length ? [...job.materials, ...added] : job.materials })} onRedraw={() => setRedrawing({ design: l.design, of: l })} />}
          {l.type === 'border' && <BorderFields layer={l} surface={surface} laid={layout?.layers.find(x => x.layer === l)} job={job} listed={listed} onChange={(patch: Partial<BorderLayer>) => edit({ layers: changeBorder(job, l, patch) })} onLayers={layers => edit({ layers })} onRedraw={panel => drawPanel(l, panel)} />}
          {l.type === 'field' && <><TileFields layer={l} about={layout?.layers.find(x => x.layer === l)?.about} job={job} listed={listed} onPattern={t => setPattern(l, t)} onChange={(patch, added = []) => edit({ layers: change(job.layers, l.id, patch), materials: added.length ? [...job.materials, ...added] : job.materials })}
            painting={painting?.layer === l.id ? painting.material : null} onPaint={material => { setPainting(material === null ? null : { layer: l.id, material }); setTracing(null); if (material !== null) setTab('drawing'); }} />
          <Row label="Grout"><Choice label="Grout" value={l.grout} onChange={grout => setLayer(l.id, { grout })} options={job.materials.filter(m => m.type === 'grout').map(listed)} /></Row>
          <Row label="Joint"><LengthInput label="Joint" units={units} min={0} value={l.joint} onChange={joint => setLayer(l.id, { joint: Math.min(joint, 100) })} /></Row>
          <Row label="Edge gap"><LengthInput label="Edge gap" units={units} min={0} value={l.edgeJoint} onChange={edgeJoint => setLayer(l.id, { edgeJoint: Math.min(edgeJoint, 100) })} /></Row>
          <Row label="Grout set back"><LengthInput label="Grout set back" units={units} min={0} value={l.groutRecess} onChange={n => setLayer(l.id, { groutRecess: Math.min(n, 100) })} /></Row>
          <Row label="Start, from left"><LengthInput label="Start across" units={units} value={l.origin[0]} onChange={x => setLayer(l.id, { origin: [x, l.origin[1]] })} /></Row>
          <Row label="Start, from bottom"><LengthInput label="Start up" units={units} value={l.origin[1]} onChange={y => setLayer(l.id, { origin: [l.origin[0], y] })} /></Row>
          <Row label="Rotation"><NumberInput label="Rotation" unit="°" value={l.rotationDeg} onChange={rotationDeg => setLayer(l.id, { rotationDeg })} /></Row>
          <button disabled={!layout} onClick={() => setStarts({ layer: l, list: suggestStarts(job, l) })}>Suggest a start</button>
          {/* Only while the layer is as it was when these were worked out. */}
          {starts?.layer === l && layout && <ul className="starts">{starts.list.map(s => <li key={s.name}>
            <button onClick={() => setLayer(l.id, { origin: [tidy(s.origin[0]), tidy(s.origin[1])] })}>{s.name}<span>{s.narrow} narrow, {s.cuts} cut{s.sheets !== null && `, ${s.sheets} sheets`}</span></button></li>)}</ul>}</>}
          {job.surfaces.length > 1 && <Row label="Also lay it on"><select aria-label="Also lay it on" value="" onChange={e => copyLayer(l, e.target.value)}>
            <option value="" disabled>Choose a surface</option>
            {bare.filter(isWall).length > 1 && <option value="*walls">All walls with no tile yet ({bare.filter(isWall).length})</option>}{bare.length > 1 && <option value="*bare">Everything with no tile yet ({bare.length})</option>}{job.surfaces.filter(s => s !== surface).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Row>}
          {job.surfaces.length > 1 && courses(job, l) && <button onClick={() => meet(l)}>Line up the rows round the corners</button>}
          <button className="remove" onClick={() => edit({ layers: job.layers.filter(x => x !== l) })}>{{ inlay: 'Remove inlay', mosaic: 'Remove mosaic', field: 'Remove tile', border: 'Remove border' }[l.type]}</button>
        </details>)}
        {picking === 'inlay' || picking === 'mosaic' ? <InlayPicker units={units} onPick={d => addDrawing(picking, d)} onNew={() => newDrawing(picking)} onCancel={() => setPicking(null)} /> : picking === 'border' ? <BorderPicker units={units} onPick={addBorder} onCancel={() => setPicking(null)} />
          : <><button onClick={addLayer}>Add field tile</button><button onClick={() => setPicking('border')}>Add border</button><button onClick={() => setPicking('inlay')}>Add inlay</button><button onClick={() => setPicking('mosaic')}>Add mosaic</button></>}
        {layers.length > 1 && <p className="hint">Lower in this list is in front. Tile behind is cut to fit around it.</p>}
        <h2>To buy for this surface</h2>
        {buy.map(b => inlayOf(b.layer) ? <p key={b.layer.id} className="buy">{b.layer.name}: {b.stones.map(s => <span key={s.material.id}>{s.material.name} <b>{formatArea(s.area, units)}</b> in {s.pieces} {s.pieces === 1 ? 'piece' : 'pieces'}, </span>)}{(b.groutCm3 / 1000).toFixed(2)} litres of grout</p>
          : <p key={b.layer.id} className="buy">{b.layer.name}: {b.kinds.length > 1 ? b.kinds.map(k => <span key={k.material.id}>{k.material.name} <b>{count(k)}</b>, </span>) : b.kinds[0]?.sheets ? <b>{count(b.kinds[0])}, </b> : <><b>{b.order} tiles</b> ({b.tiles} used), </>}{(b.groutCm3 / 1000).toFixed(2)} litres of grout</p>)}
        <Row label="Extra for waste"><NumberInput label="Waste" unit="%" min={0} max={200} value={job.rules.wastePercent} onChange={wastePercent => edit({ rules: { ...job.rules, wastePercent } })} /></Row>
        <Row label="Flag cuts under"><LengthInput label="Flag cuts under" units={units} min={0} value={job.rules.minPiece} onChange={n => edit({ rules: { ...job.rules, minPiece: Math.min(n, 1000) } })} /></Row>
        {surface.wet && surface.type === 'floor' && <Row label="Flag falls under"><NumberInput label="Flag falls under" unit="%" min={0} max={20} value={job.rules.minFall} onChange={minFall => edit({ rules: { ...job.rules, minFall } })} /></Row>}
        <p className="hint">Every cut tile is counted whole. Grout is for full-depth joints, with nothing added for waste.</p>
        {unchecked.length > 0 && <p className="hint">Some materials are not checked yet. Measure the real product before ordering or cutting.</p>}
      </>}
    </aside></>}
  </div>;
}
