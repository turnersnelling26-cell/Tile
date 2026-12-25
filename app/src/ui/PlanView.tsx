import { useEffect, useMemo, useRef, useState, type DragEvent, type PointerEvent as Press, type ReactNode } from 'react';
import { bounds, ringArea, type Point, type Ring } from '../core/geometry.ts';
import { newId, writeJob, type Job, type Surface } from '../core/job.ts';
import { newPlanRoom, offPrinted, planSurfaces, printedScales, PRINTED_WITHIN, roomArea, roomLabels, roomOnSheet, roomSize, scaleBetween, snapPlan, tidyOutline, USUAL_SCALES, type PlanRoom, type Raster, type RoomLabel, type Sheet } from '../core/plan.ts';
import { startedJob } from '../core/starter.ts';
import { formatArea, type Units } from '../core/units.ts';
import { plural } from '../core/words.ts';
import { LengthInput, Row, TextInput } from './fields.tsx';
import type { Opened } from './files.ts';
import { keepNew, openKept, readPlanFile } from './home.ts';
import { Icon, type IconName } from './icons.tsx';

const FILES = '.pdf,.png,.jpg,.jpeg,.webp';
type Tool = 'room' | 'trace' | 'leave' | 'door' | 'scale';
const TOOLS: readonly (readonly [Tool, IconName, string, string])[] = [
  ['room', 'room', 'Click a room', 'Click in the middle of a room. Its walls are looked for by themselves.'], ['trace', 'trace', 'Trace', 'Click from corner to corner. Click the first corner again, or press Enter, to finish.'],
  ['leave', 'leave', 'Leave out', 'Trace what gets no tile inside the chosen room, such as an island.'], ['door', 'door', 'Opening', 'Click both sides of a door or opening in a wall of the chosen room.'], ['scale', 'ruler', 'Measure', 'Click both ends of something whose size is printed on the sheet.'],
];
type Taken = { scales: Record<number, number>; rooms: PlanRoom[] };
type Shown = { sheet: Sheet; url: string; raster: Raster };
type View = { x: number; y: number; w: number };
type Grab = { what: 'corner' | 'side'; i: number; was: PlanRoom; from: Point } | { what: 'pan'; x: number; y: number; view: View; moved: boolean };
/** What was traced on a file is kept in this browser, so the same file can be brought again later. Never the plan itself. */
const PLACE = 'tile-plan-', keepTaken = (key: string, t: Taken) => { try { localStorage.setItem(PLACE + key, JSON.stringify(t)); } catch { /* no room: only the convenience is lost */ } };
const had = (key: string): Taken => { try { const t = JSON.parse(localStorage.getItem(PLACE + key) ?? '') as Taken; if (t.scales && Array.isArray(t.rooms)) return t; } catch { /* none */ } return { scales: {}, rooms: [] }; };
const about = (mm: number, units: Units) => { if (units === 'mm') return `${Math.round(mm)} mm`; const n = Math.round(mm / 25.4 * 4) / 4, f = Math.floor(n / 12), i = n - f * 12, w = Math.floor(i), q = ['', '1/4', '1/2', '3/4'][Math.round((i - w) * 4)]; return `${f ? `${f}' ` : ''}${w || !q ? w : ''}${w && q ? ' ' : ''}${q}"`; };

/** Rooms taken off a floor plan. `job`: they are added to that one with `onAdd`; otherwise they start a job of their own. */
export function PlanView({ units, title = '', job, onAdd, onOpen, onClose }: { units: Units; title?: string; job?: Job; onAdd?: (surfaces: Surface[]) => void; onOpen?: (o: Opened) => void; onClose: () => void }) {
  const [file, setFile] = useState<File | null>(null), [key, setKey] = useState(''), [shown, setShown] = useState<Shown | null>(null), [taken, setTaken] = useState<Taken>({ scales: {}, rooms: [] }), [error, setError] = useState(''), [said, setSaid] = useState(''), [busy, setBusy] = useState(false);
  const [tool, setTool] = useState<Tool>('room'), [picked, setPicked] = useState<number | null>(null), [line, setLine] = useState<Ring>([]), [hover, setHover] = useState<ReturnType<typeof snapPlan> | null>(null), [real, setReal] = useState(3048), [name, setName] = useState(title), pick = useRef<HTMLInputElement>(null);
  const [past, setPast] = useState<Taken[]>([]);
  const put = (next: Taken) => { setPast(p => [...p.slice(-49), taken]); setTaken(next); if (key) keepTaken(key, next); }, undo = () => { const was = past.at(-1); if (!was) return; setPast(past.slice(0, -1)); setTaken(was); setPicked(p => p !== null && p < was.rooms.length ? p : null); if (key) keepTaken(key, was); };

  const load = async (f: File, page: number) => {
    setBusy(true); setError(''); setSaid('');
    try {
      const { sheet, picture } = await readPlanFile(f, page), url = `data:image/png;base64,${picture}`, img = new Image(); img.src = url; await img.decode();
      const canvas = document.createElement('canvas'); canvas.width = img.naturalWidth; canvas.height = img.naturalHeight; const c = canvas.getContext('2d', { willReadFrequently: true })!; c.drawImage(img, 0, 0);
      const { data } = c.getImageData(0, 0, canvas.width, canvas.height), gray = new Uint8Array(canvas.width * canvas.height); for (let i = 0, o = 0; o < gray.length; i += 4, o++) gray[o] = (data[i] * 77 + data[i + 1] * 151 + data[i + 2] * 28) >> 8;
      const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await f.arrayBuffer()))].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
      const was = hash === key ? taken : had(hash), printed = printedScales(sheet);
      // One scale on the sheet is taken; of several, the user has to say which counts for the plan.
      const next = !was.scales[page] && printed.length === 1 ? { ...was, scales: { ...was.scales, [page]: printed[0].mm } } : was;
      if (hash !== key) { setPast([]); if (was.rooms.length) setSaid(`${plural(was.rooms.length, 'room')} that you took off this file before ${was.rooms.length === 1 ? 'is' : 'are'} here again.`); if (!name) setName(f.name.replace(/\.[^.]+$/, '')); }
      setFile(f); setKey(hash); setTaken(next); setShown({ sheet, url, raster: { width: canvas.width, height: canvas.height, gray } }); setPicked(null); setLine([]); setTool(next.scales[page] ? 'room' : 'scale');
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const give = (f?: File) => { if (f) void load(f, 1); }, drop = (e: DragEvent) => { e.preventDefault(); give(e.dataTransfer.files[0]); };
  const sheet = shown?.sheet, page = sheet?.page ?? 1, mm = taken.scales[page] ?? 0, room = picked === null ? null : taken.rooms[picked] ?? null, labels = useMemo(() => sheet ? roomLabels(sheet, units) : [], [sheet, units]), scales = useMemo(() => sheet ? printedScales(sheet) : [], [sheet]);
  const target = useMemo(() => job ?? startedJob('plan', 'Plan', units), [job, units]), made = useMemo(() => { const right = job?.surfaces.length ? Math.max(...job.surfaces.map(s => s.place.x + Math.max(...s.outline.map(p => Math.abs(p[0]))))) + 2000 : 0; return planSurfaces(taken.rooms, taken.scales, target, { x: right, y: 0 }); }, [taken, target]);
  const setScale = (v: number) => { put({ ...taken, scales: { ...taken.scales, [page]: v } }); setLine([]); setTool('room'); setSaid('The scale is set. Check it: measure one more size that is printed on the sheet.'); };
  const setRoom = (patch: Partial<PlanRoom>) => put({ ...taken, rooms: taken.rooms.map((r, i) => i === picked ? { ...r, ...patch } : r) });
  const addRoom = (r: PlanRoom) => { put({ ...taken, rooms: [...taken.rooms, r] }); setPicked(taken.rooms.length); };
  const free = (n: string) => { let out = n, k = 2; while (taken.rooms.some(r => r.name === out)) out = `${n} ${k++}`; return out; };
  /** The label that stands inside an outline. */
  const labelIn = (ring: Ring): RoomLabel | undefined => labels.find(l => inside(ring, l.at));
  const find = (at: Point, label?: RoomLabel) => {
    if (!shown || !mm || busy) return;
    const there = taken.rooms.findIndex(r => r.page === page && inside(r.outline, at)); if (there >= 0) { setPicked(there); return; }
    setBusy(true); setSaid('Looking for its walls');
    setTimeout(() => { // the words above have to be drawn first
      const near = label ?? labels.filter(l => l.size).find(l => Math.hypot(l.at[0] - at[0], l.at[1] - at[1]) * mm < 1500), got = roomOnSheet(shown.sheet, shown.raster, at, mm, near?.size); setBusy(false);
      if (!got) { setSaid('No closed walls were found round that place. Trace it: click from corner to corner.'); setTool('trace'); return; }
      const l = label ?? labelIn(got.outline); setSaid(''); addRoom(newPlanRoom(free(l?.name ?? `Room ${taken.rooms.length + 1}`), page, got.outline, units, { leave: got.inside, doors: got.doors, size: l?.size ?? null, sizeWords: l?.sizeWords ?? '' }));
    }, 30);
  };
  const finish = (ring = line) => {
    const out = tidyOutline(ring, mm); setLine([]); setHover(null); setSaid(''); if (out.length < 3 || ringArea(out) * mm * mm < 1e4) return;
    if (tool === 'leave') { if (room) setRoom({ leave: [...room.leave, out] }); setTool('room'); return; }
    const l = labelIn(out); addRoom(newPlanRoom(free(l?.name ?? `Room ${taken.rooms.length + 1}`), page, out, units, { size: l?.size ?? null, sizeWords: l?.sizeWords ?? '' })); setTool('room');
  };
  const click = (p: Point, reach: number) => {
    if (tool === 'room') { find(p); return; }
    const at = tool === 'trace' && line.length > 2 && Math.hypot(p[0] - line[0][0], p[1] - line[0][1]) < reach ? line[0] : snapPlan(p, sheet!.lines, reach, line.at(-1)).at;
    if (tool === 'scale') { const next = line.length === 1 ? [line[0], at] : [at]; setLine(next); if (next.length === 2 && mm) setReal(Math.round(Math.hypot(at[0] - next[0][0], at[1] - next[0][1]) * mm * 10) / 10); return; }
    if (tool === 'door') { if (line.length !== 1) { setLine([at]); return; } setLine([]); if (room) setRoom({ doors: [...room.doors, [line[0], at]] }); return; }
    if (line.length > 2 && at[0] === line[0][0] && at[1] === line[0][1]) { finish(); return; }
    setLine([...line, at]);
  };
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = e => {
    if ((e.target as HTMLElement).matches('input,select,textarea') || !shown) return;
    if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); if (line.length) setLine(line.slice(0, -1)); else undo(); } else if (e.key === 'Escape') setLine([]); else if (e.key === 'Backspace' && line.length) setLine(line.slice(0, -1)); else if (e.key === 'Enter' && (tool === 'trace' || tool === 'leave') && line.length > 2) finish();
  };
  useEffect(() => { const on = (e: KeyboardEvent) => keys.current(e); window.addEventListener('keydown', on); return () => window.removeEventListener('keydown', on); }, []);
  const start = async () => {
    if (onAdd) { onAdd(made.surfaces); return; }
    setBusy(true);
    try { const n = name.trim() || 'Floor plan', fresh = startedJob(newId(n, []), n, units); onOpen!(await openKept((await keepNew(writeJob({ ...fresh, surfaces: made.surfaces, notes: `Rooms taken off ${file!.name}. Sizes come from the drawing and have to be measured on site before anything is cut or ordered.` }))).id)); }
    catch (e) { setError((e as Error).message); setBusy(false); }
  };
  const total = taken.rooms.reduce((n, r) => n + roomArea(r, taken.scales[r.page] ?? 0), 0), measured = line.length === 2 ? Math.hypot(line[1][0] - line[0][0], line[1][1] - line[0][1]) * mm : 0;
  const choose = (t: Tool) => { setTool(t); setLine([]); setSaid(''); };

  return <main className="scan plan">
    <header><button className="bare" onClick={onClose}><Icon name="back" />{job ? 'Back to the job' : 'Back'}</button><h1>Rooms from a floor plan</h1>{file && <span>{file.name}</span>}
      {sheet && sheet.pages > 1 && <label className="pages">Page <select aria-label="Page" value={page} disabled={busy} onChange={e => void load(file!, Number(e.target.value))}>{Array.from({ length: sheet.pages }, (_, i) => <option key={i} value={i + 1}>{i + 1} of {sheet.pages}{taken.rooms.some(r => r.page === i + 1) ? `, ${plural(taken.rooms.filter(r => r.page === i + 1).length, 'room')}` : ''}</option>)}</select></label>}
      {file && <button onClick={() => pick.current!.click()} disabled={busy}>Another file</button>}</header>
    <input ref={pick} type="file" accept={FILES} aria-label="Floor plan" onChange={e => { give(e.target.files?.[0]); e.target.value = ''; }} hidden />
    {error && <p className="problem" role="alert">{error}</p>}
    {!shown ? <div className="give">
      <section className="drop" onDragOver={e => e.preventDefault()} onDrop={drop}><h2>Price the job before you see the house</h2><p>Bring the plan from the architect or builder: a PDF, or a picture of it. It stays on this PC.</p>
        <button className="main" disabled={busy} onClick={() => pick.current!.click()}><Icon name="file" />{busy ? 'Reading the plan' : 'Choose a plan'}</button><small>or drop it here</small></section>
      <section className="guide"><h2>How it goes</h2><ol><li><b>The scale.</b> Read off the sheet where it is printed, or set by one size you know.</li><li><b>The rooms.</b> Click a room and its walls are found, or trace it from corner to corner. Drag any side to correct it.</li><li><b>The job.</b> Floors, and walls where you want tile, with doors and islands taken out.</li></ol>
        <p className="hint">A PDF straight from the drawing program is best: corners snap to its lines. A scan or photo works when it is flat and square. Measure the real rooms before you cut or order.</p></section></div>
    : <div className="takeoff">
      <aside aria-label="Rooms and scale">
        <h2>Scale</h2>
        {mm ? <p className="scale-now"><b>{[...scales.map(s => [s.words, s.mm] as const), ...USUAL_SCALES].find(([, v]) => sheet!.paper && Math.abs(v / mm - 1) < 1e-4)?.[0] ?? 'Set by a size you know'}</b><button onClick={() => choose('scale')}>Check or change</button></p> : <p className="caution" role="status">{scales.length > 1 ? 'This sheet prints several scales. Which one is the plan drawn in?' : 'No scale is printed that can be read. Pick it, or measure something you know the size of.'}</p>}
        {(!mm || tool === 'scale') && <>
          {sheet!.paper && <div className="tiles" role="group" aria-label="Printed scale">{(scales.length ? scales.map(s => [s.words, s.mm] as const) : USUAL_SCALES).map(([words, v]) => <button key={words} aria-pressed={Math.abs(v / (mm || 1) - 1) < 1e-4} onClick={() => setScale(v)}>{words}</button>)}</div>}
          <p className="hint">{line.length === 2 ? mm ? <>This reads <b>{about(measured, units)}</b>. If the sheet says otherwise, type what it says.</> : 'How long is that really?' : line.length === 1 ? 'Now click the other end.' : 'Click both ends of something whose size is printed, the longer the better.'}</p>
          {line.length === 2 && <><Row label="It is really"><LengthInput label="It is really" units={units} min={50} value={real} onChange={setReal} /></Row><button className="main" onClick={() => setScale(scaleBetween(line[0], line[1], real))}>Use this size</button></>}</>}
        {mm > 0 && labels.length > 0 && <><h2>Rooms on this sheet</h2><ul className="labels" aria-label="Rooms on this sheet">{labels.map((l, i) => { const at = taken.rooms.findIndex(r => r.page === page && inside(r.outline, l.at)); return <li key={i}><button disabled={busy} aria-pressed={at >= 0} onClick={() => at >= 0 ? setPicked(at) : find(l.at, l)}>{at >= 0 ? <Icon name="good" /> : <Icon name="plus" />}<span>{l.name}{l.sizeWords && <small>{l.sizeWords}</small>}</span></button></li>; })}</ul></>}
        {taken.rooms.length > 0 && <><h2>Taken off</h2><ul className="rooms" aria-label="Taken off">{taken.rooms.map((r, i) => <li key={i}><button aria-pressed={i === picked} onClick={() => { if (r.page !== page) void load(file!, r.page).then(() => setPicked(i)); else setPicked(i === picked ? null : i); }}><span>{r.name}{r.page !== page && <small>page {r.page}</small>}</span><b>{formatArea(roomArea(r, taken.scales[r.page] ?? 0), units)}</b></button></li>)}</ul></>}
        {room && room.page === page && <Chosen key={picked} room={room} mm={mm} units={units} onChange={setRoom} onRemove={() => { put({ ...taken, rooms: taken.rooms.filter((_, i) => i !== picked) }); setPicked(null); }} />}
        {!job && <><h2>The job</h2><Row label="Name"><TextInput label="Name of the job" value={name} onChange={setName} /></Row></>}
      </aside>
      <section className="over" aria-label="The plan">
        <div className="add" role="toolbar" aria-label="Tools">{TOOLS.map(([t, icon, words, help]) => <button key={t} aria-pressed={tool === t} title={help} disabled={t !== 'scale' && !mm || (t === 'leave' || t === 'door') && !room} onClick={() => choose(t)}><Icon name={icon} />{words}</button>)}
          <button onClick={undo} disabled={!past.length} title="Undo (Ctrl+Z)"><Icon name="undo" />Undo</button></div>
        <Drawing shown={shown} taken={taken} page={page} mm={mm} picked={picked} tool={tool} line={line} hover={hover} units={units} onHover={setHover} onClick={click} onRooms={rooms => setTaken({ ...taken, rooms })} onDropped={was => { setPast(p => [...p.slice(-49), { ...taken, rooms: was }]); keepTaken(key, taken); }} />
        <p className="tell" role="status">{busy ? said || 'Reading the page' : said || TOOLS.find(([t]) => t === tool)![3]}{(tool === 'trace' || tool === 'leave') && line.length > 2 && <button className="main" onClick={() => finish()}>Finish it</button>}{line.length > 0 && tool !== 'scale' && <button onClick={() => setLine(line.slice(0, -1))}>Take back the last corner</button>}</p>
        <div className="end"><span>{taken.rooms.length ? <><b>{formatArea(total, units)}</b> of floor in {plural(taken.rooms.length, 'room')}</> : 'No rooms yet'}{made.problems.map(p => <em key={p} className="problem">{p}</em>)}{made.surfaces.length > 0 && <small>{made.notes.join(' ')}</small>}</span>
          <button className="main" disabled={busy || !made.surfaces.length || made.problems.length > 0} onClick={() => void start()}>{job ? 'Add to the job' : 'Start the job'}{made.surfaces.length ? `, ${plural(made.surfaces.length, 'surface')}` : ''}</button></div>
      </section></div>}
  </main>;
}
/** Whether a point lies in an outline. */
const inside = (r: Ring, [x, y]: Point): boolean => { let is = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) is = !is; return is; };

/** One room: its name, what the sheet says about its size, and which of its walls get tile. */
function Chosen({ room: r, mm, units, onChange, onRemove }: { room: PlanRoom; mm: number; units: Units; onChange: (p: Partial<PlanRoom>) => void; onRemove: () => void }): ReactNode {
  const [w, h] = roomSize(r, mm), off = offPrinted(r, mm), any = r.walls.some(Boolean), all = r.walls.every(Boolean);
  return <div className="room-set"><h2>{r.name}</h2><Row label="Name"><TextInput label="Name of the room" value={r.name} onChange={name => onChange({ name })} /></Row>
    <p>{about(w, units)} across, {about(h, units)} up the sheet.{off !== null && off <= PRINTED_WITHIN && <> <span className="agrees">The sheet says {r.sizeWords}: it agrees.</span></>}</p>
    {off !== null && off > PRINTED_WITHIN && <p className="caution" role="status">The sheet says {r.sizeWords}. A tub, shower or counter may end the floor there, a side may be off, or the scale is not right.</p>}
    <label className="tick"><input type="checkbox" checked={all} ref={e => { if (e) e.indeterminate = any && !all; }} onChange={() => onChange({ walls: r.walls.map(() => !all) })} /> Tile on the walls</label>
    {any && <Row label="Up to"><LengthInput label="Wall tile up to" units={units} min={50} max={12000} value={r.height} onChange={height => onChange({ height })} /></Row>}
    {any && <div className="tiles sides" role="group" aria-label="Walls with tile">{r.outline.map((p, i) => { const q = r.outline[(i + 1) % r.outline.length]; return <button key={i} aria-pressed={r.walls[i]} onClick={() => onChange({ walls: r.walls.map((on, k) => k === i ? !on : on) })}>{i + 1}: {about(Math.hypot(q[0] - p[0], q[1] - p[1]) * mm, units)}</button>; })}</div>}
    {r.leave.map((l, i) => <p key={i} className="out"><span>Left out: {formatArea(ringArea(l) * mm * mm, units)}</span><button className="bare" aria-label={`Put back what is left out ${i + 1}`} onClick={() => onChange({ leave: r.leave.filter((_, k) => k !== i) })}>×</button></p>)}
    {r.doors.map(([a, b], i) => <p key={i} className="out"><span>Opening: {about(Math.hypot(a[0] - b[0], a[1] - b[1]) * mm, units)}</span><button className="bare" aria-label={`Remove opening ${i + 1}`} onClick={() => onChange({ doors: r.doors.filter((_, k) => k !== i) })}>×</button></p>)}
    <button className="remove" onClick={onRemove}>Remove this room</button></div>;
}

/** The sheet with what was taken off it. A drag on the sheet moves it, the wheel makes it larger, and corners and sides of the chosen room are dragged. */
function Drawing({ shown: { sheet, url }, taken, page, mm, picked, tool, line, hover, units, onHover, onClick, onRooms, onDropped }: { shown: Shown; taken: Taken; page: number; mm: number; picked: number | null; tool: Tool; line: Ring; hover: ReturnType<typeof snapPlan> | null; units: Units; onHover: (s: ReturnType<typeof snapPlan> | null) => void; onClick: (p: Point, reach: number) => void; onRooms: (r: PlanRoom[]) => void; onDropped: (was: PlanRoom[]) => void }) {
  const svg = useRef<SVGSVGElement>(null), [size, setSize] = useState<[number, number]>([1000, 700]), [view, setView] = useState<View | null>(null), [grab, setGrab] = useState<Grab | null>(null), was = useRef<PlanRoom[]>([]);
  useEffect(() => { const e = svg.current!, see = new ResizeObserver(() => setSize([e.clientWidth || 1000, e.clientHeight || 700])); see.observe(e); return () => see.disconnect(); }, []);
  // At first what is drawn fills the view, not the empty paper round it.
  const whole = useMemo((): View => { const long = sheet.lines.filter(l => Math.hypot(l[2] - l[0], l[3] - l[1]) < Math.max(sheet.width, sheet.height) * 0.6), xs = long.flatMap(l => [l[0], l[2]]), ys = long.flatMap(l => [l[1], l[3]]), few = xs.length < 20, lo = (v: number[], d: number) => few ? d : v.reduce((a, b) => Math.min(a, b), Infinity), hi = (v: number[], d: number) => few ? d : v.reduce((a, b) => Math.max(a, b), -Infinity);
    const x0 = Math.max(0, lo(xs, 0) - 30), x1 = Math.min(sheet.width, hi(xs, sheet.width) + 30), y0 = Math.max(0, lo(ys, 0) - 30), y1 = Math.min(sheet.height, hi(ys, sheet.height) + 70), w = Math.max(x1 - x0, (y1 - y0) * size[0] / size[1]); return { x: (x0 + x1 - w) / 2, y: (y0 + y1 - w * size[1] / size[0]) / 2, w }; }, [sheet, size]);
  useEffect(() => setView(null), [sheet]);
  const v = view ?? whole, u = v.w / size[0], reach = 11 * u, at = (e: { clientX: number; clientY: number }): Point => { const b = svg.current!.getBoundingClientRect(); return [v.x + (e.clientX - b.left) * u, v.y + (e.clientY - b.top) * u]; };
  const zoom = (by: number, p: Point = [v.x + v.w / 2, v.y + v.w * size[1] / size[0] / 2]) => { const w = Math.min(sheet.width * 3, Math.max(20, v.w * by)), f = w / v.w; setView({ x: p[0] - (p[0] - v.x) * f, y: p[1] - (p[1] - v.y) * f, w }); };
  const wheel = useRef((_: WheelEvent) => {}); wheel.current = e => { e.preventDefault(); zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.004), at(e)); };
  useEffect(() => { const e = svg.current!, on = (w: WheelEvent) => wheel.current(w); e.addEventListener('wheel', on, { passive: false }); return () => e.removeEventListener('wheel', on); }, []);
  const hold = (e: Press, what: 'corner' | 'side', i: number) => { if (tool !== 'room' || e.button) return; e.stopPropagation(); svg.current!.setPointerCapture(e.pointerId); was.current = taken.rooms; setGrab({ what, i, was: taken.rooms[picked!], from: at(e) }); };
  const down = (e: Press) => { if (e.button > 1) return; svg.current!.setPointerCapture(e.pointerId); setGrab({ what: 'pan', x: e.clientX, y: e.clientY, view: v, moved: e.button === 1 }); };
  const move = (e: Press) => {
    const p = at(e);
    if (!grab) { onHover(tool === 'room' || !mm && tool !== 'scale' ? null : snapPlan(p, sheet.lines, reach, line.at(-1))); return; }
    if (grab.what === 'pan') { const dx = e.clientX - grab.x, dy = e.clientY - grab.y; if (grab.moved || Math.hypot(dx, dy) > 5) { if (!grab.moved) setGrab({ ...grab, moved: true }); setView({ ...grab.view, x: grab.view.x - dx * u, y: grab.view.y - dy * u }); } return; }
    const o = grab.was.outline, n = o.length, i = grab.i, j = (i + 1) % n; let next: Ring;
    if (grab.what === 'corner') { const s = snapPlan(p, sheet.lines, reach, o[(i + n - 1) % n]); next = o.map((q, k) => k === i ? s.at : q); }
    else { // A side keeps its direction, and catches on a line that runs the same way.
      const a = o[i], b = o[j], L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L; let d = (p[0] - grab.from[0]) * nx + (p[1] - grab.from[1]) * ny;
      const off = (q: Point) => (q[0] - a[0]) * nx + (q[1] - a[1]) * ny, best = sheet.lines.flatMap(l => { const x = off([l[0], l[1]]), y = off([l[2], l[3]]); return Math.abs(x - y) < 0.05 && Math.abs(x - d) < reach ? [x] : []; }).sort((x, y) => Math.abs(x - d) - Math.abs(y - d))[0]; if (best !== undefined) d = best;
      // Its ends slide along the sides beside it, so a slanted neighbour keeps its slant.
      const slide = (q: Point, r: Point): Point => { const tx = q[0] - r[0], ty = q[1] - r[1], along = tx * nx + ty * ny; return Math.abs(along) < Math.hypot(tx, ty) * 0.2 ? [q[0] + nx * d, q[1] + ny * d] : [q[0] + tx * d / along, q[1] + ty * d / along]; };
      const na = slide(a, o[(i + n - 1) % n]), nb = slide(b, o[(j + 1) % n]); next = o.map((q, k) => k === i ? na : k === j ? nb : q); }
    if (ringArea(next) * mm * mm > 1e4) onRooms(taken.rooms.map((r, k) => k === picked ? { ...r, outline: next } : r));
  };
  const up = (e: Press) => { if (!grab) return; setGrab(null); if (grab.what === 'pan') { if (!grab.moved) onClick(at(e), reach); } else if (taken.rooms !== was.current) onDropped(was.current); };
  const path = (r: Ring) => `${r.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join('')}Z`, here = taken.rooms.map((r, i) => ({ r, i })).filter(({ r }) => r.page === page), chosen = here.find(x => x.i === picked)?.r, tip = hover?.at;
  return <div className="plan-sheet"><svg ref={svg} data-tool={tool} data-moving={grab?.what === 'pan' && grab.moved || undefined} viewBox={`${v.x} ${v.y} ${v.w} ${v.w * size[1] / size[0]}`} role="img" aria-label="The plan, with the rooms taken off it" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setGrab(null)} onPointerLeave={() => onHover(null)}>
    <image href={url} width={sheet.width} height={sheet.height} />
    {here.map(({ r, i }) => { const { y0, y1 } = bounds([r.outline]), c = r.outline.reduce(([x, y], p) => [x + p[0] / r.outline.length, y + p[1] / r.outline.length], [0, 0]); return <g key={i} className="taken" data-picked={i === picked || undefined}><path fillRule="evenodd" strokeWidth={2 * u} d={[r.outline, ...r.leave].map(path).join('')} />
      {r.walls.map((on, k) => { const a = r.outline[k], b = r.outline[(k + 1) % r.outline.length]; return on && a && b ? <path key={k} className="tiled" strokeWidth={5 * u} d={`M${a[0]} ${a[1]}L${b[0]} ${b[1]}`} /> : null; })}
      {r.doors.map(([a, b], k) => <path key={k} className="way" strokeWidth={6 * u} d={`M${a[0]} ${a[1]}L${b[0]} ${b[1]}`} />)}
      {Math.max(...r.outline.map(p => p[0])) - Math.min(...r.outline.map(p => p[0])) > 84 * u && <text x={c[0]} y={y0 + Math.max(38 * u, (y1 - y0) * 0.2)} fontSize={13 * u} strokeWidth={4 * u}>{formatArea(roomArea(r, mm), units)}</text>}</g>; })}
    {chosen && chosen.outline.map((p, i) => { const q = chosen.outline[(i + 1) % chosen.outline.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]), s = Math.sign(chosen.outline.reduce((n, a, k) => { const b = chosen.outline[(k + 1) % chosen.outline.length]; return n + a[0] * b[1] - b[0] * a[1]; }, 0)), out: Point = [(q[1] - p[1]) / (L || 1) * s, -(q[0] - p[0]) / (L || 1) * s];
      return <g key={i}><path className="reach" data-side={i} strokeWidth={16 * u} style={{ cursor: Math.abs(p[0] - q[0]) < Math.abs(p[1] - q[1]) ? 'ew-resize' : 'ns-resize' }} d={`M${p[0]} ${p[1]}L${q[0]} ${q[1]}`} onPointerDown={e => hold(e, 'side', i)} />
        {L > 76 * u && <text className="long" x={(p[0] + q[0]) / 2 - out[0] * 15 * u} y={(p[1] + q[1]) / 2 - out[1] * 15 * u + 4 * u} fontSize={12 * u} strokeWidth={4 * u} transform={Math.abs(out[0]) > 0.7 ? `rotate(-90 ${(p[0] + q[0]) / 2 - out[0] * 15 * u} ${(p[1] + q[1]) / 2 - out[1] * 15 * u})` : undefined}>{about(L * mm, units)}</text>}</g>; })}
    {chosen && tool === 'room' && chosen.outline.map((p, i) => <circle key={i} className="corner" cx={p[0]} cy={p[1]} r={6 * u} strokeWidth={2 * u} onPointerDown={e => hold(e, 'corner', i)}><title>Drag this corner</title></circle>)}
    {line.length > 0 && <path className="drawn" strokeWidth={2.4 * u} d={[...line, ...(tip && !(tool === 'scale' && line.length === 2) ? [tip] : [])].map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('')} />}
    {line.map((p, i) => <circle key={i} className="set" cx={p[0]} cy={p[1]} r={(i ? 3.5 : 6) * u} strokeWidth={2 * u} />)}
    {tip && !grab && <><circle className="tip" data-to={hover!.to ?? undefined} cx={tip[0]} cy={tip[1]} r={(hover!.to === 'corner' ? 6 : 4) * u} strokeWidth={2 * u} />{line.length > 0 && mm > 0 && !(tool === 'scale' && line.length === 2) && <text x={tip[0] + 12 * u} y={tip[1] - 10 * u} className="long go" fontSize={13 * u} strokeWidth={4 * u}>{about(Math.hypot(tip[0] - line.at(-1)![0], tip[1] - line.at(-1)![1]) * mm, units)}</text>}</>}
  </svg><div className="zoom" role="group" aria-label="Size of the view"><button aria-label="Larger" title="Larger" onClick={() => zoom(0.7)}><Icon name="plus" /></button><button aria-label="Smaller" title="Smaller" onClick={() => zoom(1.4)}><Icon name="minus" /></button><button aria-label="Whole plan" title="Whole plan" onClick={() => setView(null)}><Icon name="fit" /></button></div></div>;
}
