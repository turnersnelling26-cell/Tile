import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { changeWords } from '../core/changeWords.ts';
import { isDrawing, isTile, inlayOf, newId, newLighting, withoutSurface, readJob, writeJob, type BorderLayer, type FieldLayer, type InlayLayer, type Job, type Layer, type Material, type MosaicLayer, type Opening, type Pattern, type Surface } from '../core/job.ts';
import { bounds, crossesItself, rect, type Box, type Point, type Ring } from '../core/geometry.ts';
import { narrowPieces, type Start } from '../core/checks.ts';
import { startsFor } from '../core/outlets.ts';
import { findings, laidOn, tryLayout } from '../core/findings.ts';
import { movedBy, moveOpening, toJoint, wayOf } from '../core/openings.ts';
import { runThrough, settle } from '../core/through.ts';
import { bestStarts, bestWords } from '../core/starts.ts';
import { hasPatternRound, levelPattern } from '../core/repeats.ts';
import { runOn, type Axis, repeatOf } from '../core/place.ts';
import { reshape } from '../core/sides.ts';
import { designs, openChoice } from '../core/choices.ts';
import { recordSave } from '../core/approve.ts';
import type { Piece } from '../core/layout.ts';
import { panelOf, withPanel, type BorderDesign, type Panel } from '../core/borderDesign.ts';
import { borderScale } from '../core/border.ts';
import { inlayDesign, type InlayDesign } from '../core/inlayDesign.ts';
import { firstLight, newBorder, newField, newInlay, newOpening, newSurface, redrawn, redrawnBorder } from '../core/starter.ts';
import { blankDesign } from '../core/redraw.ts';
import { outOfSquare } from '../core/surface.ts';
import { alsoOn, courses, isWall, lineUp } from '../core/courses.ts';
import { changeBorder } from '../core/restart.ts';
import { sameFace } from '../core/mix.ts';
import { withPattern } from '../core/companions.ts';
import { fallOf } from '../core/shower.ts';
import { drainFloor, FLOOR_SHOP } from '../core/floorArt.ts';
import { wallsRound } from '../core/spaces.ts';
import { takeoff, type TileUse } from '../core/takeoff.ts';
import { formatArea, formatLength, inches, tidy } from '../core/units.ts';
import { dropDraft, holdDraft, keepDraft } from './drafts.ts';
import { download, saveJob, type Opened } from './files.ts';
import { HerePart } from './HerePart.tsx';
import { useKeeping } from './keeping.ts';
import { Versions } from './Versions.tsx';
import { BoxFields, Choice, Corners, LengthInput, NumberInput, Row, TextInput } from './fields.tsx';
import { circle, newHole, roundOf } from '../core/round.ts';
import { CornerPart } from './CornerPart.tsx';
import { boxSize } from '../core/boxes.ts';
import { byHand, fillIn, fitIn, hollowOut, NEARBY, resize, setReady, takeReady, toWhole, usualSize, type Fit } from '../core/fitted.ts';
import { AroundLine } from './AroundPart.tsx';
import { BehindPart } from './BehindPart.tsx';
import { OpeningPart } from './OpeningPart.tsx';
import { Icon, Mark } from './icons.tsx';
import { cardOf } from './cards.ts';
import { rememberJob } from './recents.ts';
import { sendPicture } from './home.ts';
import { switchTheme } from './theme.ts';
import { BorderFields, BorderPicker } from './BorderFields.tsx';
import { BuildView } from './BuildView.tsx';
import { ChoicesView } from './ChoicesView.tsx';
import { SuggestView } from './SuggestView.tsx';
import { BuyingView } from './BuyingView.tsx';
import { ClosingView } from './ClosingView.tsx';
import { ClientView } from './ClientView.tsx';
import { CutView } from './CutView.tsx';
import { EstimateView } from './EstimateView.tsx';
import { ResultView } from './ResultView.tsx';
import { InstallView } from './InstallView.tsx';
import { Fold, layerSays, surfaceSays, useFolds } from './Fold.tsx';
import { SpaceSize } from './SpaceSize.tsx';
import { WishesPart } from './WishesPart.tsx';
import { SurfaceLine, SurfaceList, SurfacesHead } from './SurfaceList.tsx';
import { usePhone } from './narrow.tsx';
import { DrawingEditor } from './DrawingEditor.tsx';
import { centerFloor, layCenter, type CENTER_ART } from '../core/centerArt.ts';
import { coversAll, placeArt, placeBorder, wantsLine } from '../core/artShelf.ts';
import { borderWay, tileAmong, waySwaps } from '../core/colorWays.ts';
import { restone } from '../core/restone.ts';
import { ArtGallery } from './ArtGallery.tsx';
import { useArranged, useCut } from './cutting.ts';
import { CenterPicker, FloorPicker, InlayFields, MosaicFields, middleOf } from './InlayFields.tsx';
import { MaterialsView } from './MaterialsView.tsx';
import { SettingView } from './SettingView.tsx';
import { runWay, WayLine, type Used } from './WaysPart.tsx';
import type { Way, WayPart } from '../core/ways.ts';
import { SiteView } from './SiteView.tsx';
import { TearView } from './TearView.tsx';
import { PrepView } from './PrepView.tsx';
import type { MadeRoom } from '../core/stand.ts';
import { loadCatalog } from './catalog.ts';
import { ShowerForm } from './ShowerForm.tsx';
import { PlanView } from './PlanView.tsx';
import { SpaceForm, WallsRound } from './SpaceForm.tsx';
import { WalkView } from './WalkView.tsx';
import type { WalkKind } from '../install/walk.ts';
import { SpaceArt } from './SpaceArt.tsx';
import { SurfaceView } from './SurfaceView.tsx';
import { plural } from '../core/words.ts';
import { FiredNote } from './FiredNote.tsx';
import { PrintPart } from './PrintPart.tsx';
import { MadeAs } from './MadeAs.tsx';
import { PanelsPart } from './PanelsPart.tsx';
import { canPrint, printedOn, printNew } from '../core/printed.ts';
import { movePrint } from '../core/prints.ts';
import { ComposedPart, PictureLine } from './ComposedPart.tsx';
import { ComposeWall, FirstWalls } from './ComposeWall.tsx';
import { CarryPart } from './CarryPart.tsx';
import { restOf } from '../core/roomIdea.ts';
import { TileFields } from './TileFields.tsx';
import { LaidPicture } from './LaidPicture.tsx';
import { LookRow } from './LookPick.tsx';
import { PickTray, Wearing, type Picking } from './PickTray.tsx';

const RoomView = lazy(() => import('./RoomView.tsx')), Preview = lazy(() => import('./Preview.tsx')); // the 3D code is large, so it loads when first shown
const SURFACES = [['wall', 'Wall'], ['floor', 'Floor'], ['countertop', 'Countertop'], ['panel', 'Panel'], ['other', 'Other']] as const;
/** The steps of a job, in the groups they are done in: design it, prepare it, build it, show it. */
/** So many steps of Undo stay after somebody else changed the job: each has to be put together with their change. */
const KEPT_STEPS = 30;
const STEPS = [[['drawing', 'Drawing'], ['room', '3D view'], ['materials', 'Materials']], [['setting', 'Setting'], ['buying', 'Buying list'], ['estimate', 'Estimate'], ['cutting', 'Cutting']], [['install', 'Install'], ['site', 'On site']], [['client', 'Client']]] as const;
const TABS = STEPS.flat();
type Tab = typeof TABS[number][0] | /** Not a step of its own: opened from the bar at the top. */ 'choices';
/** Steps that are about one surface show the list of them; those that change its tile also show the fields for it. The others get the whole width. */
const LISTS: Tab[] = ['drawing', 'room', 'setting', 'site'], /** They count stone from how it is arranged. */ COUNTS: Tab[] = ['buying', 'estimate', 'install', 'client', 'choices'], FIELDS: Tab[] = ['drawing', 'room'];
const OPEN = 'tile-checks-open';
const remembered = (key: string) => { try { return localStorage.getItem(key) === '1'; } catch { return false; } }, remember = (key: string, on: boolean) => { try { localStorage.setItem(key, on ? '1' : '0'); } catch { /* only remembered less long */ } };
const listed = (m: Material) => [m.id, m.verified ? m.name : `${m.name} (not checked)`] as const;
const count = ({ tiles, order, sheets }: TileUse) => sheets ? `${sheets.order} ${sheets.order === 1 ? 'sheet' : 'sheets'} (${sheets.whole ? sheets.used : `${tiles} tiles`} used)` : `${order} tiles (${tiles} used)`;
const widest = (list: Surface[]): Surface | undefined => { const wide = (s: Surface) => { const b = bounds([s.outline]); return b.x1 - b.x0; }; return list.toSorted((a, b) => wide(b) - wide(a))[0]; };
/** Changes one item of a list by id. */
const change = <T extends { id: string }>(items: T[], id: string, patch: Partial<T>) => items.map(x => x.id === id ? { ...x, ...patch } : x);

export function Editor({ opened, onClose, onApprove }: { opened: Opened; onClose: () => void; /** Shows the page the job is approved on. */ onApprove: (id: string) => void }) {
  const [past, setPast] = useState<Job[]>([]), [job, setJob] = useState(opened.job), [future, setFuture] = useState<Job[]>([]);
  const [file, setFile] = useState(opened.file), [saved, setSaved] = useState<Job | null>(opened.saved ? opened.job : opened.was ?? null);
  // Kept apart from the job being edited, so that undo cannot take entries out. It is put into the file when saving.
  const [history, setHistory] = useState(opened.job.history);
  const [surfaceId, setSurfaceId] = useState(() => { const { surfaces, layers } = opened.job; /* a drawing in stone is what the job is about */ return (surfaces.find(s => layers.some(l => l.surface === s.id && l.type === 'inlay')) ?? /* and so is a composed wall */ widest(surfaces.filter(s => s.type === 'wall' && opened.job.composed?.at(-1)?.surfaces.includes(s.id))) ?? surfaces[0])?.id ?? ''; }), [drawing, setDrawing] = useState(opened.begin === 'draw'), [tab, setTab] = useState<Tab>(opened.designs ? 'choices' : 'drawing'), shown = useRef(!opened.designs);
  const [tracing, setTracing] = useState<string | null>(null); // the layer whose area is being drawn
  const [painting, setPainting] = useState<{ layer: string; material: string } | null>(null); // clicking single tiles of a layer to change them to a material
  const [building, setBuilding] = useState<'shower' | 'space' | 'walk' | 'plan' | null>(!opened.begin || opened.begin === 'draw' ? null : opened.begin === 'shower' ? 'shower' : 'space'), [{ made: planned, room: roomThen }, setPlanned] = useState<{ made: Surface[]; room: MadeRoom | null }>({ made: [], room: null }); // the form for a shower or another space is open, and what it would add
  const [adding, setAdding] = useState<Fit | null>(null), [pickedId, setPickedId] = useState<string | null>(null); // what the next click puts into the wall, and the opening that is chosen
  const [moving, setMoving] = useState(false); // dragging on the drawing moves the tile
  const [picking, setPicking] = useState<'inlay' | 'mosaic' | 'border' | null>(null); // choosing a design
  const [redrawing, setRedrawing] = useState<{ design: InlayDesign; /** The layer it is in, or the kind to make of it. */ of: InlayLayer | MosaicLayer | 'inlay' | 'mosaic' | BorderLayer; /** Which drawing of a border it is. */ panel?: Panel } | null>(null); // the drawing being changed
  const [handing, setHanding] = useState<false | 'client' | 'result'>(false); // the closing file, or what the job really took, is open on the On site step
  const [system, setSystem] = useState<false | 'build' | 'old' | 'floor'>(false); // the build-up behind the tile, or what is taken out, is open on the Setting step
  const [fitting, setFitting] = useState(false); // choosing fixtures is open, on the Materials step
  const [starts, setStarts] = useState<{ layer: Layer; list: Start[] } | null>(null);
  const [busy, setBusy] = useState(false), [message, setMessage] = useState('');
  const dirty = saved !== job;
  const [wide, setWide] = useState(false); // both side panels put away
  const [listing, setListing] = useState(() => remembered(OPEN)); // everything found about the surface is listed, not only counted
  const list = (on: boolean) => { setListing(on); remember(OPEN, on); };
  const [folds, setFold] = useFolds(), phone = usePhone(); // where every setting is listed, not only those of most jobs
  const [wearing, setWearing] = useState<{ what: Picking; /** The layer it is for; the first field tile of the surface when null. */ layer: string | null } | null>(null); // the pictures to choose from are open
  const [composing, setComposing] = useState<string | null>(null); // the layer whose walls are being made into one picture
  const [begun, setBegun] = useState<{ wall: string; family: string | null } | null>(null); // the same on walls that are bare
  const [justKept, setJustKept] = useState(false), byLine = useRef(false); useEffect(() => { if (!justKept) return; const t = setTimeout(() => setJustKept(false), 4000); return () => clearTimeout(t); }, [justKept]);
  const [carrying, setCarrying] = useState<{ surfaces: string[]; /** Opened from its button. */ focus: boolean } | null>(null); // the rest of the room to go with these walls is offered
  const compose = (layer: string | null, bare: typeof begun = null) => { setComposing(layer); setBegun(bare); if (layer || bare) setCarrying(null); };
  /** The composed walls that this layer belongs to, where something round them is still to be laid. */
  const speaking = (of: Job, surface: string): string[] | null => { const on = of.composed?.findLast(r => r.surfaces.includes(surface))?.surfaces; return on && of.surfaces.some(s => s.type === 'wall' && on.includes(s.id)) && restOf(of, on).length ? on : null; };
  const [trial, setTrial] = useState<{ of: Job; job: Job } | null>(null); // a tile, pattern or grout that is only pointed at

  const edit = (patch: Partial<Job>) => { setPast([...past.slice(-199), job]); setFuture([]); setJob(settle(job, { ...job, ...patch })); };
  const undo = () => { if (past.length) { setFuture([job, ...future]); setJob(past.at(-1)!); setPast(past.slice(0, -1)); } };
  const redo = () => { if (future.length) { setPast([...past, job]); setJob(future[0]); setFuture(future.slice(1)); } };
  const undoes = useMemo(() => past.length ? changeWords(past.at(-1)!, job) : '', [past, job]), redoes = useMemo(() => future.length ? changeWords(job, future[0]) : '', [future, job]);
  const started = saved === null && job === opened.job && !opened.draft; // a new job or a sample nobody has touched
  const home = opened.kept !== undefined; // kept in the jobs folder by itself
  const keeping = useKeeping({ opened, job, saved, history, waiting: dirty && !started, onSaved: (as, next) => { setSaved(as); setHistory(next); },
    onTaken: (next, theirs, words, mine) => { setPast(p => mine ? p.slice(-KEPT_STEPS).flatMap(j => mine(j) ?? []) : [...p.slice(-199), job]); setFuture([]); setJob(next); setSaved(theirs); setHistory(theirs.history); setMessage(words); } });
  const save = async (to = file) => {
    if (home) { if (!started) { setBusy(true); if (await keeping.now()) setMessage('Saved.'); setBusy(false); } return; }
    setBusy(true);
    try {
      const next = recordSave(history, saved ?? (opened.file ? readJob(opened.file.text) : history.length ? opened.job : null), job, new Date().toISOString()), done = await saveJob({ ...job, history: next }, to);
      if (done) { setHistory(next); setFile(done === 'downloaded' ? null : done); setSaved(job); setMessage('Saved.'); }
    }
    catch (e) { setMessage(`Not saved. ${(e as Error).message}`); }
    setBusy(false);
  };
  const latest = useRef(save); latest.current = save;
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (redrawing) return; // the drawing has its own keys
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement).tagName), key = e.key.toLowerCase();
      if (!(e.ctrlKey || e.metaKey)) { const step = TABS[key === '0' ? 9 : Number(key) - 1]; if (!typing && !e.altKey && !drawing && !building) { if (step) goTo(step[0]); else if (FIELDS.includes(tab) && (key === 'm' || key === 'v')) { setMoving(key === 'm'); setAdding(null); } else if (FIELDS.includes(tab) && key === 'escape') { if (adding) setAdding(null); else if (tab === 'room') setMoving(false); else setPickedId(null); } else if (tab === 'drawing' && key === 'delete' && picked) { e.preventDefault(); removeOpening(picked); } } return; }
      if (key === '\\') { e.preventDefault(); setWide(!wide); }
      if (key === 's') { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur(); setTimeout(() => home ? void latest.current() : document.getElementById('save')?.click()); }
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
  useEffect(() => holdDraft(draft), []);
  useEffect(() => {
    if (!dirty) { later(() => dropDraft(draft)); return; }
    if (started) return;
    const wait = setTimeout(() => later(async () => closing.current || keepDraft({ key: draft, name: job.name, at: new Date().toISOString(), text: writeJob({ ...job, history }), file, kept: keeping.kept })), home ? 1500 : 700);
    return () => clearTimeout(wait);
  }, [job, saved, file]);
  useEffect(() => { if (dirty) setMessage(m => m === 'Saved.' ? '' : m); }, [dirty]);

  const surface = job.surfaces.find(s => s.id === surfaceId) ?? job.surfaces[0];
  const layers = job.layers.filter(l => l.surface === surface?.id), units = job.units, mortar = (layers.at(-1) ?? job.layers.at(-1))?.mortar ?? null; // a new layer is bedded like the one before it
  /** What is seen: the job, or the job with what is being tried on. */
  const { job: seen, cutting } = useCut(trial?.of === job ? trial.job : job);
  const arranged = useArranged(job, cutting.length === 0 && (COUNTS.includes(tab) || tab === 'site' && handing === 'result' || tab === 'setting' && system === 'build'));
  const laid = useMemo(() => surface ? tryLayout(seen, surface) : { layout: null, error: '' }, [seen.layers, seen.materials, job.surfaces, surface]), { layout } = laid;
  const narrow = useMemo(() => layout ? narrowPieces(seen, layout) : [], [layout, job.rules]);
  const buy = useMemo(() => layout ? takeoff(seen, surface.id) : [], [layout, job.rules]);
  const fall = surface && fallOf(surface);
  const { wrong, unsure } = useMemo(() => surface ? findings(seen, surface, laid, narrow) : { wrong: [], unsure: [] }, [laid, narrow, job.surfaces, surface, seen.layers, seen.materials, seen.prints, seen.artworks, job.units, job.rules, job.approvals]);
  const unchecked = surface ? laidOn(job, surface.id).filter(m => !m.verified) : [];

  // A link to the file, and a picture of the work, for the start page.
  useEffect(() => { if (file) rememberJob(file.handle, job, layout, cardOf(job).catch(() => null)).catch(() => {}); }, [file]);

  // The same for a job in the folder, a little after the last change.
  useEffect(() => {
    const id = keeping.kept?.id;
    if (!id || dirty) return;
    const wait = setTimeout(() => void cardOf(job).then(p => p && sendPicture(id, p)).catch(() => {}), 1200);
    return () => clearTimeout(wait);
  }, [keeping.kept, dirty]);
  const goTo = (t: Tab) => { if ((t === 'room' || t === 'setting') && !surface) return; setTab(t); setSystem(false); if (!FIELDS.includes(t)) { setWearing(null); compose(null); setTrial(null); } if (t !== 'drawing') setTracing(null); };

  // Only while its layer is there, on this surface, and the material too: undo can take either away.
  const brush = painting && job.materials.some(m => m.id === painting.material) ? layers.find((l): l is FieldLayer => l.id === painting.layer && l.type === 'field') : undefined;
  const setSurface = (patch: Partial<Surface>) => edit({ surfaces: job.surfaces.map(s => s === surface ? reshape(s, patch) : s) });
  const picked = surface?.openings.find(o => o.id === pickedId) ?? null;
  /** Another size, with the inside following; what does not fit says why and changes nothing. */
  const sizeOpening = (o: Opening, to: Box, depth?: number, done = '') => {
    try { const { job: next, loose, unready } = resize(job, surface.id, o.id, to, depth); edit({ surfaces: next.surfaces, layers: next.layers, ...unready ? { parts: next.parts } : {} }); setMessage(unready ? `${o.name} is no longer a ready-made one, which comes in its own size only.` : loose ? `The inside of ${o.name} was drawn by hand and keeps its size. Change it too.` : done); }
    catch (e) { setMessage(`${o.name} keeps its size. ${(e as Error).message}`); }
  };
  const putIn = (kind: Fit, at: Point) => {
    try { const { job: next, opening, inside, notes } = fitIn(job, surface.id, kind, at); edit({ surfaces: next.surfaces, layers: next.layers }); setPickedId(opening); setAdding(null);
      setMessage(inside.length ? `Niche added with back, sill, top and sides${next.layers.length > job.layers.length ? ', tiled like this wall' : ''}. Its panel offers ready-made ones too.` : notes[0] ?? ''); }
    catch (e) { setMessage(`There is no room for it here. ${(e as Error).message}`); }
  };
  const removeOpening = (o: Opening) => { const { surfaces, layers, site, parts } = fillIn(job, surface.id, o.id); edit({ surfaces, layers, site, ...parts !== job.parts ? { parts } : {} }); setPickedId(null); setMessage(surfaces.length < job.surfaces.length ? `${o.name} taken out, with its inside.` : ''); };
  // One that is only moved takes its inside along, such as the back and sides of a niche.
  const setOpening = (id: string, patch: Partial<Opening>) => { const by = patch.outline && movedBy(surface.openings.find(o => o.id === id)!.outline, patch.outline); if (by) edit(moveOpening(job, surface.id, id, by)); else if (patch.outline && !patch.type && !roundOf({ type: 'pipe', outline: patch.outline })) sizeOpening(surface.openings.find(o => o.id === id)!, bounds([patch.outline])); else setSurface({ openings: change(surface.openings, id, patch) }); };
  const meetJoint = (l: FieldLayer, id: string, axis: Axis) => {
    const o = surface.openings.find(x => x.id === id)!, by = toJoint(job, l, id, axis);
    if (by) edit(moveOpening(job, surface.id, id, axis ? [0, by] : [by, 0]));
    setMessage(by === null ? `There is no free place beside a joint for ${o.name}.` : !by ? `${o.name} is at a joint already.` : `${o.name} moved ${formatLength(Math.abs(by), units)} ${wayOf(axis, by)}. Check that the framing and pipes behind the wall allow it.`);
  };
  const setBand = (l: BorderLayer, to: Partial<BorderLayer>) => { const own = job.layers.find((x): x is BorderLayer => x.id === l.id && x.type === 'border'); if (own) edit({ layers: changeBorder(job, own, to) }); };
  const setLayer = (id: string, patch: Partial<Layer>) => edit({ layers: change(job.layers, id, patch) });
  /** Tile that runs on through doorways is one floor to a setter: the other rooms go along. */
  const startTile = (id: string, origin: Point) => {
    const own = { ...job, layers: change(job.layers, id, { origin }) }, next = runThrough(own, id), along = next.layers.flatMap((l, i) => l !== own.layers[i] ? [job.surfaces.find(x => x.id === l.surface)!.name] : []); edit({ layers: next.layers });
    if (along.length) setMessage(`Moved with it, because the tile runs on through the doorways: ${along.join(', ')}.`);
  };
  const addSurface = (outline?: Ring) => {
    const s = newSurface(newId('surface', job.surfaces.map(x => x.id)), `Surface ${job.surfaces.length + 1}`, 'wall', units === 'in' ? inches(96) : 2400, units === 'in' ? inches(48) : 1200);
    edit({ surfaces: [...job.surfaces, outline ? { ...s, outline } : s] });
    setSurfaceId(s.id); setDrawing(false);
  };
  const build = (what: typeof building) => { setBuilding(what); setPlanned({ made: [], room: null }); setDrawing(false); setTracing(null); };
  const addWalls = (height: number) => { const made = wallsRound(job, surface, height); if (made.length) edit({ surfaces: [...job.surfaces, ...made] }); setMessage(made.length ? `Added ${made.length} ${made.length === 1 ? 'wall' : 'walls'}.` : 'Every side of this floor has a wall already.'); };
  const preview = useMemo(() => ({ ...job, things: roomThen?.things ?? job.things, surfaces: [...(roomThen ? roomThen.surfaces.filter(s => !planned.includes(s)) : job.surfaces).map(s => ({ ...s, color: '#d9d6cf' })), ...planned], layers: [], lighting: job.surfaces.length ? { ...newLighting(), brightness: 1.6 } /* even, whatever the job is lit with */ : job.lighting }), [job.surfaces, planned, roomThen]);
  const removeSurface = () => edit(withoutSurface(job, surface.id));
  const addOpening = () => {
    const b = bounds([surface.outline]), [w, h] = boxSize(units);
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
  const addDrawing = (type: 'inlay' | 'mosaic', design: InlayDesign, printed = false) => {
    const grout = job.materials.find(m => m.type === 'grout')?.id;
    if (!grout) { setMessage('Add a grout under Materials first.'); return; }
    const { job: next } = placeArt(job, design, { surface: surface.id, as: type, grout: wantsLine(design) ? undefined : layers[0]?.grout ?? grout });
    // Tile under a design that takes the whole surface would have nowhere to go.
    const over = layers.length > 0 && coversAll(job, design, { surface: surface.id });
    const laid = { ...next, layers: next.layers.flatMap(l => job.layers.includes(l) ? over && l.surface === surface.id ? [] : [l] : [{ ...l, mortar } as Layer]) }, instead = over ? [`Laid in place of what was on ${surface.name}. Undo brings that back.`] : [];
    if (printed) try { const made = printNew(laid, next.layers.filter(l => !job.layers.includes(l)).map(l => l.id)); edit({ layers: made.job.layers, materials: made.job.materials, prints: made.job.prints, artworks: made.job.artworks }); setMessage([...instead, ...made.said].join(' ')); } catch (e) { setMessage((e as Error).message); return; }
    else { edit({ layers: laid.layers, materials: laid.materials }); if (over) setMessage(instead[0]); }
    setPicking(null); setTab('drawing');
  };
  const pan = useMemo(() => surface ? drainFloor(job, surface) : null, [job.surfaces, job.layers, job.materials, surface]);
  const slopes = useMemo(() => surface && !pan ? centerFloor(job, surface) : null, [job.surfaces, job.layers, job.materials, surface]);
  const addCenter = (rule: typeof CENTER_ART[number]) => {
    const grout = layers[0]?.grout ?? job.materials.find(m => m.type === 'grout')?.id;
    if (!grout || !slopes) { setMessage('Add a grout under Materials first.'); return; }
    const { job: next, gone } = layCenter(job, rule, slopes, grout);
    edit({ layers: next.layers, materials: next.materials }); setMessage(`Laid on all ${slopes.length === 5 ? 'five' : 'four'} slopes${gone.length ? ', in place of what was there. Undo brings that back' : ''}.`);
  };
  /** Lays a floor made for this pan in place of the tile on it. */
  const addFloor = (design: InlayDesign) => {
    const grout = layers[0]?.grout ?? job.materials.find(m => m.type === 'grout')?.id;
    if (!grout || !pan) { setMessage('Add a grout under Materials first.'); return; }
    const { layer, materials } = newInlay(newId('floor', job.layers.map(x => x.id)), 'Stone floor', surface.id, design, pan.center, pan.size, job.materials, grout);
    edit({ layers: [...job.layers.filter(l => l.surface !== surface.id), { ...layer, ...FLOOR_SHOP, mortar }], materials: [...job.materials, ...materials] });
    setMessage(layers.length ? 'Laid in place of what was on this floor. Undo brings that back.' : 'Laid on this floor.');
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
    let made: BorderLayer, materials: Material[];
    if (of) ({ layer: made, materials } = placeBorder(job, of, { surface: surface.id })); else { ({ layer: made, materials } = newBorder(newId('border', job.layers.map(x => x.id)), `Border ${layers.filter(l => l.type === 'border').length + 1}`, surface.id, tile, job.materials, grout)); made = { ...made, mortar }; }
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
  const meet = (l: Layer) => { const next = l.type === 'field' && !repeatOf(job, l) ? levelPattern(job, l) : lineUp(job, l), n = next.filter((x, i) => x !== job.layers[i]).length; if (n) edit({ layers: next }); setMessage(n ? `Moved the rows on ${n === 1 ? '1 other wall' : `${n} other walls`}.` : 'The rows round this wall already meet, or are not of the same height.'); };
  /** Lets the tile seem to run on round the corners from this wall. */
  const moveTile = (on: boolean) => { setMoving(on); setAdding(null); if (on) setPainting(null); }, putting = (kind: Fit | null) => { setAdding(kind); if (kind) { setMoving(false); setPainting(null); setTracing(null); } };
  const setLargest = (l: FieldLayer, everywhere: boolean) => {
    const best = bestStarts(job, everywhere ? job.layers.filter(x => x.type === 'field').map(x => x.id) : [l.id], everywhere);
    if (best?.moved.length) edit({ layers: best.job.layers });
    setMessage(!best ? 'This pattern never repeats, so no start is better than another.' : `${bestWords(best, units)}${best.moved.length > 1 ? ` ${best.moved.length} surfaces moved, with their rows level.` : ''}`);
  };
  const among = useMemo(() => tileAmong(job), [job.layers, job.surfaces, job.materials]);
  const recolor = (l: InlayLayer | MosaicLayer | BorderLayer, way: string) => { try { const design = l.type !== 'border' ? l.design : l.fill.type === 'inlay' ? borderWay(l.fill.design) : null; if (!design) return; const { job: next, said } = restone(job, l.id, waySwaps(design, way, tileAmong(job))); edit({ layers: next.layers, materials: next.materials }); setMessage(said.filter(x => !/: now /.test(x)).join(' ')); } catch (e) { setMessage((e as Error).message); } };
  const goRound = (l: FieldLayer) => { const next = runOn(job, l), n = next.filter((x, i) => x !== job.layers[i]).length; if (n) edit({ layers: next }); setMessage(`The tile runs on to ${n === 1 ? '1 other wall' : `${n} other walls`}. Look at the narrow cuts there.`); };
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
  /** With many layers only one stands open in the panel: the one that was clicked, was just added, or else the main tile. */
  const /** What is added from inside a layer leaves that layer open. */ keeps = useRef(false), [openLayer, setOpenLayer] = useState<string | null>(null), layerIds = useRef<{ of: string | undefined; ids: string[] }>({ of: undefined, ids: [] });
  useEffect(() => { const ids = layers.map(l => l.id), was = layerIds.current, fresh = was.of === surface?.id ? ids.find(id => !was.ids.includes(id)) : undefined; layerIds.current = { of: surface?.id, ids }; if (fresh && !keeps.current) setOpenLayer(fresh); keeps.current = false; }, [job.layers, surface?.id]);
  /** Chosen on the drawing: its settings come into sight beside it. */
  const showLayer = (id: string) => { setOpenLayer(id); setTimeout(() => { const part = document.querySelector(`[data-part="${CSS.escape(id)}"]`), side = part?.closest('aside'); if (part && side && side.scrollHeight > side.clientHeight) side.scrollTo({ top: side.scrollTop + part.getBoundingClientRect().top - side.getBoundingClientRect().top - 12, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }, 60); };
  const many = layers.length > 2, unfolded = many ? openLayer === '' ? null : layers.find(l => l.id === openLayer) ?? layers.find(l => l.type === 'field' && !l.region) ?? layers[0] : null;
  const field = layers.find((l): l is FieldLayer => l.type === 'field' && l.id === wearing?.layer) ?? layers.find((l): l is FieldLayer => l.type === 'field' && !l.region) ?? layers.find((l): l is FieldLayer => l.type === 'field') ?? null;
  const pick = (what: Picking | null, layer: string | null = null) => { compose(null); setWearing(what && { what, layer }); setTrial(null); };
  // It belongs to its layer, not to the surface that is looked at: one may walk round the corners while it is open.
  const toCompose = composing && FIELDS.includes(tab) && !drawing && !building ? job.layers.find((l): l is FieldLayer => l.type === 'field' && l.id === composing) : null;
  const bareWall = begun && FIELDS.includes(tab) && !drawing && !building && job.surfaces.some(s => s.id === begun.wall) ? begun : null;
  const tray = toCompose || bareWall ? <ComposeWall key={toCompose?.id ?? bareWall!.wall} job={job} layer={toCompose ?? null} wall={toCompose?.surface ?? bareWall!.wall} family={bareWall?.family ?? null} onTry={next => setTrial(next && { of: job, job: next })} onClose={() => { setTrial(null); compose(null); }} onTile={() => pick('tile', toCompose?.id ?? null)}
    onKeep={(next, words) => { setTrial(null); compose(null); edit({ layers: next.layers, materials: next.materials, composed: next.composed }); setMessage(words); setJustKept(true); const on = next.composed?.at(-1) && speaking(next, next.composed.at(-1)!.surfaces[0]); setCarrying(on ? { surfaces: on, focus: false } : null); }} /> : wearing && surface && FIELDS.includes(tab) && !drawing && !building && <PickTray job={job} surface={surface} layer={field} what={wearing.what} onWhat={what => pick(what, wearing.layer)} onTry={next => setTrial(next && { of: job, job: next })}
    onUse={(next, words) => { setTrial(null); if (next !== job) { edit({ layers: next.layers, materials: next.materials, surfaces: next.surfaces }); setMessage(words); } }} />;
  const offer = carrying && surface && !tray && !drawing && !building && !moving && FIELDS.includes(tab) && carrying.surfaces.every(id => job.layers.some(l => l.surface === id && l.type === 'field')) ? carrying : null;
  /** The 3D view has the button that opens the kept picture. */ const changeHere = tab === 'room' && !!surface && !drawing && !building && !tray && !moving && !!job.composed?.length;
  const [used, setUsed] = useState<{ of: Job; what: Used } | null>(null), current = useRef(job); current.current = job; // what the usual way just put in
  /** Puts the contractor's usual way in and shows what came of it. */
  const useWay = async (w: Way, parts?: readonly WayPart[]) => {
    try {
      // The catalog may still be loading; what was changed meanwhile counts.
      for (;;) { const from = current.current, made = await runWay(from, w, parts); if (current.current !== from) continue; setPast(p => [...p.slice(-199), from]); setFuture([]); setJob(made.job); setUsed({ of: made.job, what: made.used }); break; }
      setMessage(`${w.name} is in this job.`); goTo('setting');
    }
    catch (e) { setMessage(`Your usual way could not be used. ${(e as Error).message}`); }
  };
  const [ideas, setIdeas] = useState(false); // the designs the app suggests, in the place of the comparison
  const [walking, setWalking] = useState<WalkKind | null>(null), walkRound = (kind: WalkKind | null) => { setWalking(kind); build('walk'); };
  const named = useMemo(() => job.choices ? designs(job) : [], [job.choices, job.openChoice, job.layers, job.materials]);
  const form = { job, onWalk: walkRound, onPreview: (made: Surface[], room: MadeRoom | null = null) => setPlanned({ made, room }), onCancel: () => build(null), onBuild: async (made: Surface[], room?: MadeRoom | null) => {
    let next: Partial<Job> = room ? { surfaces: room.surfaces, things: room.things } : { surfaces: [...job.surfaces, ...made], ...firstLight(job, made) };
    // Ready-made niches picked in the form go onto the buying list with it.
    if (made.some(s => s.openings.some(o => o.ready))) try { const { surfaces, layers, parts } = takeReady({ ...job, ...next }, await loadCatalog(), made.map(s => s.id)); next = { ...next, surfaces, layers, parts }; } catch (e) { setMessage(`The ready-made niche is not on the buying list yet. ${(e as Error).message}`); }
    edit(next); setSurfaceId(made[0].id); build(null);
  } };
  const close = async () => {
    if (home && dirty && !started && !await keeping.now() && !confirm('The last changes could not be saved. Close all the same?')) return;
    if (home || !dirty || confirm('Close without saving your changes?')) { closing.current = true; void later(() => dropDraft(draft)).then(onClose); }
  };
  // The page reads the job from the folder, so what is not saved goes there first.
  const toApprove = async () => { const id = await keeping.now() && keeping.id(); if (id) { closing.current = true; void later(() => dropDraft(draft)).then(() => onApprove(id)); } else setMessage('The last changes could not be saved, so there is no page to approve them on yet.'); };

  const choose = (s: Surface) => { setSurfaceId(s.id); setDrawing(false); setTracing(null); setAdding(null); setPickedId(null); };
  const listShown = building || drawing || LISTS.includes(tab) && !wide && !(tab === 'setting' && system) && !(tab === 'site' && handing);
  /** On a phone the list would take the room of a page that is not about the tile, so one line says which surface it is. */
  const oneLine = phone && listShown && !building && !drawing && surface && !FIELDS.includes(tab);
  const crossed = surface && crossesItself(surface.outline), walls = surface && (surface.type === 'floor' || surface.type === 'countertop') && Math.abs(surface.place.tiltDeg) < 45 ? <WallsRound job={job} onAdd={addWalls} /> : null, anyWall = job.surfaces.some(isWall);
  /** Why a layer cannot be laid, for its own fields. */
  const troubleOf = (l: Layer) => { if (!laid.error.startsWith(`${l.name}: `)) return ''; if (!isDrawing(l) && l.region && crossesItself(l.region)) return 'The sides of this area cross each other. Move a corner.'; const why = laid.error.slice(l.name.length + 2); return why[0].toUpperCase() + why.slice(1); };

  return <div className="editor">
    <header>
      <button className="bare home" aria-label="Close" title="Close, back to the start page" onClick={close} disabled={!!redrawing}><Icon name="back" /><Mark /></button>
      <TextInput label="Job name" value={job.name} onChange={name => edit({ name })} />
      <Choice label="Units" value={units} options={[['in', 'inches'], ['mm', 'millimetres']]} onChange={u => edit({ units: u })} />
      <span className="letters" role="group" aria-label="Designs to choose from">{named.map(d => <button key={d.id} aria-pressed={d.open} aria-label={`Design ${d.letter}, ${d.name}`} title={d.open ? `${d.letter}. ${d.name} is open` : `Open ${d.letter}. ${d.name}`} disabled={!!redrawing || !!building} onClick={() => { if (!d.open) { edit(openChoice(job, d.id)); setMessage(`${d.letter}. ${d.name} is open.`); } }}>{d.letter}</button>)}
        <button className="bare" aria-pressed={tab === 'choices' && !building && !drawing} title="Several designs of this space side by side, each with its price" disabled={!!redrawing || !!building || drawing} onClick={() => { setIdeas(false); goTo('choices'); }}><Icon name="choices" /><span>{named.length ? 'Compare' : 'Compare designs'}</span></button></span>
      <span className="pair"><button className="bare" aria-label="Undo" title={`Undo${undoes && `: ${undoes}`} (Ctrl+Z)`} onClick={undo} disabled={!past.length || !!redrawing}><Icon name="undo" /></button>
        <button className="bare" aria-label="Redo" title={`Redo${redoes && `: ${redoes}`} (Ctrl+Y)`} onClick={redo} disabled={!future.length || !!redrawing}><Icon name="redo" /></button></span>
      <span className={keeping.problem ? 'status failed' : 'status'} role="status">{keeping.problem || message || (home ? started ? '' : dirty ? 'Saving' : 'All changes saved' : dirty ? `Unsaved changes${unkept ? '. This browser cannot keep a copy of them, so save often.' : ''}` : '')}</span>
      <button className="bare" aria-label="Side panels" title="Show or hide the side panels (Ctrl+\)" aria-pressed={!wide} onClick={() => setWide(!wide)} disabled={!!redrawing}><Icon name="panels" /></button>
      <button className="bare theme" aria-label="Light or dark" title="Light or dark" onClick={switchTheme}><Icon name="light" /><Icon name="dark" /></button>
      {home ? <>{keeping.kept && <HerePart id={keeping.kept.id} />}{keeping.kept && <Versions id={keeping.kept.id} rev={keeping.kept.rev} job={job} onPick={(old, words) => { edit({ build: undefined, choices: undefined, openChoice: undefined, ...old, id: job.id }); setMessage(words); }} />}
        <button id="save" title="Every change is saved by itself. This saves a file to send or keep elsewhere." onClick={() => download(writeJob({ ...job, history }), `${keeping.kept?.id ?? job.id}.json`)} disabled={!!redrawing}>Save a copy</button></>
      : <><button onClick={() => save(null)} disabled={busy || !!redrawing}>Save as</button>
      <button id="save" className="main" title="Save (Ctrl+S)" onClick={() => save()} disabled={busy || !dirty || !!redrawing}>Save</button></>}
    </header>
    <div className="work">
    {redrawing ? <DrawingEditor design={redrawing.design} units={units} of={redrawing.of} scale={typeof redrawing.of === 'string' ? 1 : redrawing.of.type === 'border' ? borderScale(redrawing.of) : redrawing.of.scale}
      panel={redrawing.panel && typeof redrawing.of !== 'string' && redrawing.of.type === 'border' && redrawing.of.fill.type === 'inlay' ? { which: redrawing.panel, repeat: redrawing.of.fill.design.repeat } : undefined} onDone={useDrawing} onCancel={() => setRedrawing(null)}
      material={code => { const o = redrawing.of, stones = typeof o === 'string' ? [] : o.type === 'mosaic' ? o.stones : inlayOf(o)?.stones ?? []; return job.materials.find(m => m.id === stones.find(s => s.code === code)?.material)?.color ?? null; }} /> : <>
    {building === 'plan' ? <PlanView units={job.units} job={job} onAdd={form.onBuild} onClose={form.onCancel} /> : building === 'walk' ? <WalkView job={job} kind={walking} onBuild={form.onBuild} onCancel={form.onCancel} /> : <>
    <nav aria-label="Show as">{STEPS.map((group, i) => <div key={i} className="group">{group.map(([t, words]) =>
      <button key={t} aria-pressed={tab === t && !building && !drawing} title={`${words} (${(TABS.findIndex(x => x[0] === t) + 1) % 10})`} disabled={!!building || drawing || (t === 'room' || t === 'setting') && !surface} onClick={() => goTo(t)}><Icon name={t} />{words}</button>)}</div>)}</nav>
    {oneLine ? job.surfaces.length > 1 && <SurfaceLine job={job} chosen={surface} onChoose={choose} /> : listShown && <aside key={building ? 'form' : 'list'} aria-label="Surfaces">
      {building === 'shower' && <ShowerForm {...form} />}{building === 'space' && <SpaceForm {...form} kind={opened.begin === 'shower' || opened.begin === 'draw' || job.surfaces.length ? undefined : opened.begin} />}
      {!building && <><SurfacesHead empty={!job.surfaces.length} busy={drawing} whole={<><button onClick={() => build('shower')}>Add shower</button>
        <button onClick={() => build('space')}>Add another space</button>
        <button onClick={() => walkRound(null)}>Measure step by step</button>
        {home && <button onClick={() => build('plan')}>Add rooms from a plan</button>}</>}
        single={<><button onClick={() => addSurface()}>Add rectangle</button>
        <button aria-pressed={drawing} onClick={() => { setDrawing(!drawing); setTab('drawing'); setTracing(null); }}>Draw outline</button></>} />
      <SurfaceList job={job} seen={seen} chosen={surface} wrong={wrong.length} onChoose={choose} />
      {job.wishes && !drawing && <WishesPart key={job.id} wishes={job.wishes} bare={!job.layers.length} onEdit={(wishes, words) => { edit({ wishes }); setMessage(words); }} />}
      {surface && !drawing && FIELDS.includes(tab) && <>
        <SpaceSize job={job} surface={surface} onEdit={(patch, words) => { edit(patch); setMessage(words); }} />
        <h2>Details</h2>
        <Row label="Name"><TextInput label="Surface name" value={surface.name} onChange={name => setSurface({ name })} /></Row>
        <Row label="Kind"><Choice label="Surface kind" value={surface.type} options={SURFACES} onChange={type => setSurface({ type, place: { ...surface.place, tiltDeg: type === 'floor' || type === 'countertop' ? 0 : 90 } })} /></Row>
        <label className="tick"><input type="checkbox" checked={surface.wet} onChange={e => setSurface({ wet: e.target.checked })} /> Gets wet (shower, tub, steam room)</label>
        <label className="tick"><input type="checkbox" checked={surface.outdoors} onChange={e => setSurface({ outdoors: e.target.checked })} /> Outdoors</label>
        {(outOfSquare(surface) ?? 0) > 0.5 && <p>Out of square: the diagonals differ by {formatLength(outOfSquare(surface)!, units)}.</p>}
        {crossed && <p className="problem">Its sides cross each other. Move a corner.</p>}
        {!anyWall && walls}
        <Fold says={surfaceSays(surface, fall)} wrong={crossed} open={folds.includes('surface')} onOpen={on => setFold('surface', on)}>
        <h3>Corners</h3>
        <p className="hint">Drag a corner, or type where it is. Double-click an edge to add one.</p>
        <Corners ring={surface.outline} units={units} name="Corner" onChange={outline => setSurface({ outline })} />
        {fall !== null && fall > 0 && <p>Falls {fall.toFixed(1)}%.</p>}
        {anyWall && walls}
        <h3>Position in the room</h3>
        {(['x', 'y', 'z'] as const).map(k => <Row key={k} label={{ x: 'Along', y: 'Back', z: 'Up' }[k]}>
          <LengthInput label={`Position ${k}`} units={units} value={surface.place[k]} onChange={v => setSurface({ place: { ...surface.place, [k]: v } })} /></Row>)}
        <Row label="Turned"><NumberInput label="Turned" unit="°" value={surface.place.turnDeg} onChange={turnDeg => setSurface({ place: { ...surface.place, turnDeg } })} /></Row>
        <Row label="Tilt (90 is plumb)"><NumberInput label="Tilt" unit="°" min={-180} max={180} value={surface.place.tiltDeg} onChange={tiltDeg => setSurface({ place: { ...surface.place, tiltDeg } })} /></Row>
        <Row label="Bare color"><input type="color" aria-label="Bare color" value={surface.color} onChange={e => setSurface({ color: e.target.value })} /></Row>
        </Fold>
        <button className="remove" onClick={removeSurface}>Remove surface</button>
      </>}</>}
    </aside>}
    <section className="stage">
      {building ? <Suspense fallback={<p className="empty">Loading the 3D view</p>}><Preview job={preview} /></Suspense> : <>
      {/* These count every piece of the job, so they wait for the stone. */ (cutting.length > 0 && !LISTS.includes(tab) && tab !== 'materials' || !arranged && (COUNTS.includes(tab) && !(tab === 'choices' && ideas) /* suggestions count for themselves, and must not lose what was asked for */ || tab === 'site' && handing === 'result' || tab === 'setting' && system === 'build')) && !drawing ? <div className="empty" role="status"><h2>One moment</h2><p>This page counts every piece, and the stone is still being {cutting.length ? 'cut' : 'arranged'}.</p></div>
        : tab === 'choices' && !drawing && ideas ? <SuggestView job={job} onEdit={(next, words) => { if (next !== job) edit(next); setMessage(words); }} onWork={() => goTo('room')} onCompare={() => setIdeas(false)} /> : tab === 'choices' && !drawing ? <ChoicesView job={job} show={!shown.current} onShown={is => { shown.current = !is; /* the page comes back after the moment in which new tile is arranged */ }} onIdeas={() => setIdeas(true)} onEdit={(next, words) => { if (next !== job) edit(next); setMessage(words); }} onWork={() => goTo('drawing')} onEstimate={() => goTo('estimate')} /> : tab === 'materials' && !drawing ? <MaterialsView job={job} fixtures={fitting} onFixtures={() => setFitting(!fitting)} onEdit={edit} /> : tab === 'buying' && !drawing ? <BuyingView job={job} onEdit={edit} /> : tab === 'estimate' && !drawing ? <EstimateView job={job} onEdit={edit} onBuying={() => goTo('buying')} onChoices={() => goTo('choices')} onResult={() => { goTo('site'); setHanding('result'); }} /> : tab === 'setting' && system === 'old' && !drawing ? <TearView job={job} onEdit={edit} onClose={() => setSystem(false)} /> : tab === 'setting' && system === 'floor' && !drawing ? <PrepView job={job} onEdit={edit} onClose={() => setSystem(false)} /> : tab === 'setting' && system && !drawing ? <BuildView job={job} onEdit={edit} onClose={() => setSystem(false)} /> : tab === 'setting' && surface && !drawing ? <SettingView onSurface={id => choose(job.surfaces.find(x => x.id === id)!)} used={used && job.build === used.of.build && job.rules === used.of.rules && job.layers === used.of.layers ? used.what : null} onWay={(w, parts) => void useWay(w, parts)} onSystem={() => setSystem('build')} onFloor={() => setSystem('floor')} onOld={() => setSystem('old')} job={job} surface={surface} layout={layout} listed={listed} onEdit={edit} /> : tab === 'cutting' && !drawing ? <CutView job={job} onEdit={edit} onSystem={() => { goTo('setting'); setSystem('build'); }} /> : tab === 'install' && !drawing ? <InstallView job={job} onEdit={edit} onStep={goTo} /> : tab === 'site' && handing === 'result' && !drawing ? <ResultView job={job} onEdit={edit} onClose={() => setHanding(false)} /> : tab === 'site' && handing && !drawing ? <ClosingView job={job} onEdit={edit} onClose={() => setHanding(false)} /> : tab === 'site' && !drawing ? <SiteView job={job} surface={surface} onEdit={edit} onClosing={() => setHanding('client')} onResult={() => setHanding('result')} /> : tab === 'client' && !drawing ? <ClientView job={job} history={history} onEdit={edit} id={keeping.kept?.id ?? null} onApprove={toApprove} />
        : surface && tab === 'room' && !drawing ? <Suspense fallback={<p className="empty">Loading the 3D view</p>}><RoomView job={job} shown={seen} surfaceId={surface.id} onSurface={setSurfaceId} onFixtures={() => { setFitting(true); goTo('materials'); }} onEdit={edit} work={trial || tray ? undefined : { layout, layers: job.layers, chosen: openLayer, onLayer: setOpenLayer, onBand: setBand, onShape: setLayer, moving, onMoving: moveTile, adding, onAdding: putting, onPlace: putIn, onStart: startTile, onInlay: (id, center) => setLayer(id, { center }), onOpening: (id, outline) => setOpening(id, { outline }), onRunOn: goRound, onMeet: meetJoint, onLargest: setLargest }}>
          <b>{surface.name}</b><Wearing job={job} layer={field} picking={wearing?.what ?? null} onPick={pick} /></RoomView></Suspense> : surface || drawing
        ? <SurfaceView key={drawing ? 'draw' : surface.id} surface={drawing ? null : surface} layout={drawing ? null : layout} narrow={drawing ? [] : narrow} job={drawing ? job : seen} moving={moving} onMoving={moveTile}
            adding={!drawing && tab === 'drawing' ? adding : null} onAdding={putting} onPlace={putIn} picked={picked?.id ?? null} onPick={setPickedId} onLayer={showLayer} chosen={trial || tray ? null : job.layers.find(l => l.id === openLayer) ?? null} onBand={setBand} onShape={(id, to) => setLayer(id, to)} onSize={(id, to) => sizeOpening(surface.openings.find(o => o.id === id)!, to)} onStart={startTile} onRunOn={goRound} onMeet={meetJoint} onLargest={setLargest}
            onOutline={outline => setSurface({ outline })} onOpening={(id, outline) => setOpening(id, { outline })} onInlay={(id, center) => setLayer(id, { center })} onPrint={(id, by) => edit({ prints: movePrint(job, id, by).prints })} painting={brush && !drawing ? brush.id : null} onTile={p => paint(brush!, p)} tracing={!drawing && tracing !== null}
            onDrawn={outline => { if (tracing && !drawing) { setLayer(tracing, { region: outline }); setTracing(null); } else addSurface(outline); }} />
        : <div className="empty"><SpaceArt kind="room" /><h2>Add a surface to start</h2><p>Build a shower or another space from its measurements, or draw the outline of a wall or floor.</p></div>}
      {tray}
      {changeHere && <PictureLine job={job} looked={surface.id} kept={justKept} back={byLine.current} onOpen={l => { byLine.current = true; pick(null); setPainting(null); setTracing(null); setSurfaceId(l.surface); compose(l.id); }} />}
      {offer && <CarryPart key={offer.surfaces.join()} job={job} surfaces={offer.surfaces} focus={offer.focus} onTake={(next, words) => { edit(next); setMessage(words); }} onClose={() => setCarrying(null)} />}
      {surface && !job.layers.length && !drawing && !tray && !moving && FIELDS.includes(tab) && <FirstWalls job={job} looked={surface.id} onPick={(wall, family) => { setSurfaceId(wall); setPainting(null); setTracing(null); pick(null); goTo('room'); compose(null, { wall, family }); }} />}
      {/* one offer at a time */ surface && !drawing && !tray && !offer && FIELDS.includes(tab) && <WayLine job={job} onUse={w => void useWay(w)} onLook={() => goTo('setting')} />}
      {surface && !drawing && !tray && !offer && !moving && FIELDS.includes(tab) && <AroundLine key={`around ${job.id}`} job={job} onEdit={(patch, done) => { edit(patch); setMessage(done); }} />}
      {surface && !drawing && !tray && !offer && FIELDS.includes(tab) && <BehindPart line job={job} onEdit={(patch, done) => { edit(patch); setMessage(done); }} />}
      {FIELDS.includes(tab) && !drawing && <FiredNote job={job} />}
      {cutting.length > 0 && !drawing && <p className="cutting-note" role="status">Cutting the stone: {cutting.map(l => l.name).join(', ')}</p>}
      {surface && !drawing && (tab === 'drawing' || tab === 'room') && <footer>
        <div className="facts">
        {layout && <span>To tile: <b>{formatArea(layout.net, units)}</b></span>}
        {layout?.layers.map(l => <span key={l.layer.id}>{l.layer.name}: {inlayOf(l.layer) ? <><b>{l.pieces.length}</b> pieces of inlay</> : l.layer.type === 'mosaic' ? <><b>{l.pieces.length}</b> chips, {l.pieces.filter(p => p.cut).length} nipped</> : <>{l.sheets && <><b>{l.sheets.length}</b> sheets, {l.sheets.filter(s => !s.whole).length} of them cut; </>}<b>{new Set(l.pieces.map(p => p.tile)).size}</b> tiles, {l.pieces.filter(p => p.cut).length} cut pieces</>}</span>)}</div>
        <button className={`bare found ${wrong.length ? 'problem' : unsure.length ? 'caution' : 'good'}`} aria-expanded={listing} disabled={!wrong.length && !unsure.length} onClick={() => list(!listing)}>
          <Icon name={wrong.length || unsure.length ? 'warn' : 'good'} />{wrong.length || unsure.length ? [wrong.length && plural(wrong.length, 'problem'), unsure.length && `${unsure.length} to check`].filter(Boolean).join(', ') : 'Nothing found to correct'}{(wrong.length > 0 || unsure.length > 0) && <Icon name={listing ? 'down' : 'up'} />}</button>
        {listing && <ul aria-label="What was found">{wrong.map(p => <li key={p} className="problem">{p}</li>)}{unsure.map(p => <li key={p} className="caution">{p}</li>)}</ul>}
      </footer>}</>}
    </section>
    {surface && !drawing && !building && FIELDS.includes(tab) && !wide && <aside aria-label="Layout">
        <h2>Openings</h2>
        <OpeningPart job={job} surface={surface} field={field} picked={picked?.id ?? null} onPick={setPickedId} onChange={setOpening} onKind={(o, type) => setOpening(o.id, { type, ...reform(o, type) })} onRemove={removeOpening}
          onWhole={id => { const to = field && toWhole(job, field, id, NEARBY), o = surface.openings.find(x => x.id === id)!; if (to) sizeOpening(o, to.box, undefined, `${o.name} now ends at joints. Check that the framing allows this size.`); }}
          onReady={(id, to, c) => { const o = surface.openings.find(x => x.id === id)!; try { const { surfaces, layers, parts } = to ? setReady(job, c, surface.id, id, to) : byHand(job, surface.id, id); edit({ surfaces, layers, parts }); setMessage(to ? `${o.name} is now ${to.p.name}, item ${to.i.sku}. It is on the buying list.` : `${o.name} is built on site again.`); } catch (e) { setMessage(`${o.name} stays as it is. ${(e as Error).message}`); } }}
          onDepth={(id, depth) => { const o = surface.openings.find(x => x.id === id)!; sizeOpening(o, bounds([o.outline]), depth); }}
          onInside={id => { try { const { job: next } = hollowOut(job, surface.id, id, usualSize('niche', units).depth); edit({ surfaces: next.surfaces, layers: next.layers }); setMessage('Back, sill, top and sides added.'); } catch (e) { setMessage((e as Error).message); } }} />
        <button onClick={addOpening}>Add opening</button> <button onClick={addHole}>Add round hole</button>
        {surface.openings.some(o => roundOf(o)) && <p className="hint">Round holes are for pipes and valves; a valve whose square guard comes through the tile needs a square one. The tile is cut larger all round by its edge gap. Take the size from the maker’s sheet, and check that the plate of the fitting covers the hole.</p>}
        <CornerPart job={job} surface={surface} onFail={why => setMessage(`Nothing was changed. ${why}`)} onEdit={(next, done, open) => { const { surfaces, layers, things, parts, site } = next; edit({ surfaces, layers, site, ...things !== job.things ? { things } : {}, ...parts !== job.parts ? { parts } : {} }); setMessage(done); if (open) setSurfaceId(open); }} />
        <h2>Tile</h2>
        {layers.map(l => {
          const trouble = troubleOf(l), where = !isDrawing(l) && <><Row label={l.type === 'field' ? 'Covers' : 'Follows'}><Choice label={l.type === 'field' ? 'Covers' : 'Follows'} value={l.type === 'border' && l.strip ? 'strip' : l.region ? 'part' : 'all'} options={l.type === 'field' ? [['all', 'All of the surface'], ['part', 'Part of it']] : [['all', 'The edge of the surface'], ['part', 'Its own outline'], ['strip', 'A straight line']]}
            onChange={v => { setTracing(null); setLayer(l.id, l.type === 'border' ? follow(l, v) : { region: v === 'all' ? null : middle() }); }} /></Row>
          {l.region && <div className="area">
            <BoxFields ring={l.region} units={units} name="Area" onChange={region => setLayer(l.id, { region })} />
            <button aria-pressed={tracing === l.id} onClick={() => { setTracing(tracing === l.id ? null : l.id); setTab('drawing'); }}>Draw the area</button>
            <details><summary>Corners of the area</summary><Corners ring={l.region} units={units} name="Area corner" onChange={region => setLayer(l.id, { region })} /></details>
          </div>}</>;
          const also = job.surfaces.length > 1 && <Row label="Also lay it on"><select aria-label="Also lay it on" value="" onChange={e => copyLayer(l, e.target.value)}>
            <option value="" disabled>Choose a surface</option>
            {bare.filter(isWall).length > 1 && <option value="*walls">All walls with no tile yet ({bare.filter(isWall).length})</option>}{bare.length > 1 && <option value="*bare">Everything with no tile yet ({bare.length})</option>}{job.surfaces.filter(s => s !== surface).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Row>;
          /** What this kind of layer needs less often, folded with its name and its order. */
          const fold = (less: ReactNode) => <Fold says={layerSays(l, job)} wrong={!!trouble && l.type !== 'border'} open={folds.includes(l.type)} onOpen={on => setFold(l.type, on)}>
          <Row label="Name"><TextInput label="Layer name" value={l.name} onChange={name => setLayer(l.id, { name })} /></Row>
          {layers.length > 1 && <Row label="Order"><span className="order">
            <button disabled={l === layers.at(-1)} onClick={() => reorder(l, 1)}>Bring forward</button><button disabled={l === layers[0]} onClick={() => reorder(l, -1)}>Send back</button></span></Row>}
          {less}{l.type !== 'field' && also}</Fold>;
          return <details key={l.id} data-part={l.id} className={many ? 'one-of' : undefined} open={!many || l === unfolded || !!trouble} onToggle={e => { if (!many || trouble || e.target !== e.currentTarget) return; const open = e.currentTarget.open; if (open && l !== unfolded) setOpenLayer(l.id); else if (!open && l === unfolded) setOpenLayer(''); }}><summary className={trouble ? 'problem' : undefined}>{l.name}{many && l !== unfolded && !trouble && <small>{layerSays(l, job)}</small>}</summary>
          {trouble && <p className="problem">{trouble}</p>}
          {l.type === 'field' && <div className="look"><button className="picture-of" aria-label="Choose from pictures" title="Choose from pictures" onClick={() => pick(wearing ? null : 'tile', l.id)}><LaidPicture job={job} layer={l} /></button><Wearing job={job} layer={l} picking={field === l ? wearing?.what ?? null : null} onPick={what => pick(what, l.id)} /></div>}
          {l.type === 'field' && <ComposedPart job={job} layer={l} onCompose={() => { pick(null); setPainting(null); setTracing(null); compose(composing === l.id ? null : l.id); }} composing={composing === l.id} elsewhere={!!changeHere} resting={!!offer} onRest={(on => on ? () => { const open = !offer; pick(null); setPainting(null); setTracing(null); setCarrying(open ? { surfaces: on, focus: true } : null); } : null)(speaking(job, l.surface))} onJob={(next, said) => { edit({ layers: next.layers, composed: next.composed }); setMessage(said); }} />}
          {(canPrint(l) || printedOn(job, l.id)) && <MadeAs job={job} layer={l} print={printedOn(job, l.id)} onJob={(next, said) => { setOpenLayer(l.id); edit({ layers: next.layers, materials: next.materials, prints: next.prints, artworks: next.artworks }); setMessage(said); }} />}
          {l.type === 'field' && <PanelsPart layer={l} job={job} onChange={patch => setLayer(l.id, patch)} onJob={(next, said) => { edit({ surfaces: next.surfaces, layers: next.layers, room: next.room }); setMessage(said); }} />}
          {l.type === 'inlay' && <InlayFields fold={fold} open={folds.includes(l.type)} layer={l} laid={layout?.layers.find(x => x.layer === l)} job={job} surface={surface} listed={listed} onChange={(patch: Partial<InlayLayer>) => setLayer(l.id, patch)} onColors={way => recolor(l, way)} onRedraw={() => setRedrawing({ design: l.design, of: l })} />}
          {l.type === 'mosaic' && <MosaicFields fold={fold} open={folds.includes(l.type)} layer={l} laid={layout?.layers.find(x => x.layer === l)} job={job} surface={surface} listed={listed} onChange={(patch: Partial<MosaicLayer>, added: Material[] = []) => edit({ layers: change(job.layers, l.id, patch), materials: added.length ? [...job.materials, ...added] : job.materials })} onColors={way => recolor(l, way)} onRedraw={() => setRedrawing({ design: l.design, of: l })} />}
          {l.type === 'border' && <BorderFields fold={fold} open={folds.includes(l.type)} follows={where} layer={l} surface={surface} laid={layout?.layers.find(x => x.layer === l)} job={job} listed={listed} onChange={(patch: Partial<BorderLayer>, added: Material[] = []) => { const has = added.length ? { ...job, materials: [...job.materials, ...added] } : job; edit({ layers: changeBorder(has, l, patch), materials: has.materials }); }} onLayers={layers => { keeps.current = layers.length > job.layers.length; setOpenLayer(l.id); edit({ layers }); }} onColors={way => recolor(l, way)} onRedraw={panel => drawPanel(l, panel)} />}
          {l.type === 'field' && fold(<>{where}
          <TileFields layer={l} about={layout?.layers.find(x => x.layer === l)?.about} job={job} listed={listed} onPattern={t => setPattern(l, t)} onChange={(patch, added = []) => edit({ layers: change(job.layers, l.id, patch), materials: added.length ? [...job.materials, ...added] : job.materials })}
            painting={painting?.layer === l.id ? painting.material : null} onPaint={material => { setPainting(material === null ? null : { layer: l.id, material }); setTracing(null); if (material !== null) setTab('drawing'); }} />
          <LookRow label="Grout" job={job} beside={job.materials.find(m => m.id === l.material)} value={l.grout} onChange={grout => setLayer(l.id, { grout })} options={job.materials.filter(m => m.type === 'grout').map(listed)} />
          <Row label="Joint"><LengthInput label="Joint" units={units} min={0} value={l.joint} onChange={joint => setLayer(l.id, { joint: Math.min(joint, 100) })} /></Row>
          <Row label="Edge gap"><LengthInput label="Edge gap" units={units} min={0} value={l.edgeJoint} onChange={edgeJoint => setLayer(l.id, { edgeJoint: Math.min(edgeJoint, 100) })} /></Row>
          <Row label="Grout set back"><LengthInput label="Grout set back" units={units} min={0} value={l.groutRecess} onChange={n => setLayer(l.id, { groutRecess: Math.min(n, 100) })} /></Row>
          <Row label="Start, from left"><LengthInput label="Start across" units={units} value={l.origin[0]} onChange={x => setLayer(l.id, { origin: [x, l.origin[1]] })} /></Row>
          <Row label="Start, from bottom"><LengthInput label="Start up" units={units} value={l.origin[1]} onChange={y => setLayer(l.id, { origin: [l.origin[0], y] })} /></Row>
          <Row label="Rotation"><NumberInput label="Rotation" unit="°" value={l.rotationDeg} onChange={rotationDeg => setLayer(l.id, { rotationDeg })} /></Row>
          <button disabled={!layout} onClick={() => setStarts({ layer: l, list: startsFor(job, l) })}>Suggest a start</button>
          {/* Only while the layer is as it was when these were worked out. */}
          {starts?.layer === l && layout && <ul className="starts">{starts.list.map(s => <li key={s.name}>
            <button onClick={() => setLayer(l.id, { origin: [tidy(s.origin[0]), tidy(s.origin[1])] })}>{s.name}<span>{s.narrow} narrow, {s.cuts} cut{s.sheets !== null && `, ${s.sheets} sheets`}</span></button></li>)}</ul>}</>)}
          {l.type === 'field' && <PrintPart job={job} layer={l} onEdit={edit} />}
          {l.type === 'field' && also}
          {job.surfaces.length > 1 && (courses(job, l) || l.type === 'field' && hasPatternRound(job, l)) && <button onClick={() => meet(l)}>Line up the rows round the corners</button>}
          <button className="remove" onClick={() => edit({ layers: job.layers.filter(x => x !== l) })}>{{ inlay: 'Remove inlay', mosaic: 'Remove mosaic', field: 'Remove tile', border: 'Remove border' }[l.type]}</button>
        </details>; })}
        {picking === 'inlay' || picking === 'mosaic' ? <ArtGallery surface={surface} among={among} pan={pan} units={units} as={picking} onPick={(d, printed) => addDrawing(picking, d, printed)} onNew={() => newDrawing(picking)} onClose={() => setPicking(null)} /> : picking === 'border' ? <BorderPicker units={units} among={among} onPick={addBorder} onCancel={() => setPicking(null)} />
          : <>{!field && <div className="look">{tab === 'drawing' /* in 3D it stands over the picture */ && <Wearing job={job} layer={null} picking={wearing?.what ?? null} onPick={pick} />}{!job.layers.length && <button onClick={() => { setIdeas(true); goTo('choices'); }}><Icon name="ideas" />Suggest designs</button>}</div>}{!field && isWall(surface) && surface.type === 'wall' && job.layers.length > 0 && !begun && <button onClick={() => { pick(null); compose(null, { wall: surface.id, family: null }); }}>Compose this wall</button>}<button onClick={addLayer}>Add field tile</button><button onClick={() => setPicking('border')}>Add border</button><button onClick={() => setPicking('inlay')}>Add inlay</button><button onClick={() => setPicking('mosaic')}>Add mosaic</button></>}
        {slopes && !picking && <CenterPicker faces={slopes} onPick={addCenter} />}
        {pan && !picking && <FloorPicker size={pan.size} onPick={addFloor} />}
        {layers.length > 1 && <p className="hint">Lower in this list is in front. Tile behind is cut to fit around it.</p>}
        <h2>To buy for this surface</h2>
        {buy.map(b => { const grout = `${(b.groutCm3 / 1000).toFixed(2)} litres of grout`, stones = inlayOf(b.layer) ? b.stones : null, n = (stones ?? b.kinds).length;
          const says = stones ? `${plural(n, 'stone')}, ${formatArea(stones.reduce((t, s) => t + s.area, 0), units)}` : n > 1 ? `${plural(n, 'tile')}, ${b.order} in all` : b.kinds[0]?.sheets ? count(b.kinds[0]) : `${b.order} tiles (${b.tiles} used)`;
          if (n < 2) return <p key={b.layer.id} className="buy">{b.layer.name}: <b>{says}</b>, {grout}</p>;
          return <details key={b.layer.id} className="buys"><summary>{b.layer.name}<small>{says}</small></summary><ul>{stones ? stones.map(s => <li key={s.material.id}><i style={{ background: s.material.color }} /><span>{s.material.name}</span><b>{formatArea(s.area, units)}</b><small>{plural(s.pieces, 'piece')}</small></li>)
            : b.kinds.map(k => <li key={k.material.id}><i style={{ background: k.material.color }} /><span>{k.material.name}</span><b>{count(k).replace(/ \(.*/, '')}</b><small>{/\((.*)\)/.exec(count(k))?.[1]}</small></li>)}</ul><p className="hint">{grout}</p></details>; })}
        <Row label="Extra for waste"><NumberInput label="Waste" unit="%" min={0} max={200} value={job.rules.wastePercent} onChange={wastePercent => edit({ rules: { ...job.rules, wastePercent } })} /></Row>
        <Row label="Flag cuts under"><LengthInput label="Flag cuts under" units={units} min={0} value={job.rules.minPiece} onChange={n => edit({ rules: { ...job.rules, minPiece: Math.min(n, 1000) } })} /></Row>
        {surface.wet && surface.type === 'floor' && <Row label="Flag falls under"><NumberInput label="Flag falls under" unit="%" min={0} max={20} value={job.rules.minFall} onChange={minFall => edit({ rules: { ...job.rules, minFall } })} /></Row>}
        <p className="hint">Every cut tile is counted whole. Grout is for full-depth joints, with nothing added for waste.</p>
        {unchecked.length > 0 && <p className="hint">Some materials are not checked yet. Measure the real product before ordering or cutting.</p>}
    </aside>}</>}</>}
    </div>
  </div>;
}
