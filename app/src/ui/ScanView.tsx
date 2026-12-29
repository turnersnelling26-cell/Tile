import { lazy, Suspense, useEffect, useMemo, useRef, useState, type DragEvent, type PointerEvent as Press } from 'react';
import { withFrames } from '../core/before.ts';
import { newId, writeJob, type Job } from '../core/job.ts';
import { scanRecord } from '../core/taped.ts';
import { alongWall, boxOver, boxSize, buildScan, fromPicture, MARKS, moveBox, onWall, readScan, roundScan, SCAN_KINDS, scaleOf, scanHints, scanNote, startScanPlan, toPicture, wallWidth, type Box, type BoxSize, type Mark, type MarkType, type Scanned, type ScanPlan, type ScanWall } from '../core/scanned.ts';
import { startedJob } from '../core/starter.ts';
import { formatLength, inches, type Units } from '../core/units.ts';
import { plural } from '../core/words.ts';
import { Choice, LengthInput, Row, TextInput } from './fields.tsx';
import type { Opened } from './files.ts';
import { addScan, hear, keepNew, letPhone, listScans, openKept, phoneState, removeScan, scanAgain, scanPictureUrl, scanResult, WEB, type PhoneState, type ScanState } from './home.ts';
import { Icon } from './icons.tsx';
import { PhonePart } from './PhonePart.tsx';

const Preview = lazy(() => import('./Preview.tsx'));
const STAGES: Record<string, string> = { follow: 'Following points on the walls through the video', camera: 'Working out where the phone was', walls: 'Finding walls, floor and corners', pictures: 'Putting each wall together straight on' };
const FILMS = '.mp4,.mov,.m4v,.avi,.mkv,.webm,.3gp,.obj,.ply';
/** Tile that is often on the wall already (in): along the wall, up, and the usual joint. */
const TILES = [['3 x 6 bricks', 6, 3, 1 / 8], ['4 1/4 square', 4.25, 4.25, 1 / 16], ['6 x 6', 6, 6, 1 / 8], ['12 x 12', 12, 12, 1 / 8], ['12 x 24 lying', 24, 12, 1 / 8], ['12 x 24 upright', 12, 24, 1 / 8]] as const;
const WALLS: readonly (readonly [ScanWall, string])[] = [['back', 'Back wall'], ['left', 'Left wall'], ['right', 'Right wall'], ['front', 'Front wall']];
const SIZES: readonly (readonly [BoxSize, string])[] = [['width', 'Width'], ['depth', 'Depth'], ['height', 'Height']];

/** From a phone video to a job: give the file, wait, correct what was found, set the size, start. */
export function ScanView({ units, onOpen, onClose }: { units: Units; onOpen: (o: Opened) => void; onClose: () => void }) {
  const [scans, setScans] = useState<ScanState[]>([]), [id, setId] = useState<string | null>(null), [error, setError] = useState(''), [sending, setSending] = useState(false), file = useRef<HTMLInputElement>(null), [phone, setPhone] = useState<PhoneState | null>(null), door = useRef<PhoneState | null>(null);
  const fail = (e: unknown) => setError((e as Error).message), look = () => listScans().then(setScans, fail);
  useEffect(() => { void look(); return hear(t => { if (t.type === 'scan' || t.type === 'back') void look(); }); }, []);
  // The door for a phone is open only while this screen is; a video that is arriving is let in all the same.
  const heard = (s: PhoneState) => { door.current = s; setPhone(s); if (s.got) { const { got } = s; void look().then(() => setId(got)); void letPhone(false); } };
  useEffect(() => { const ask = () => void phoneState().then(heard, () => {}); ask(); const stop = hear(t => { if (t.type === 'phone' || t.type === 'back') ask(); }); return () => { stop(); if (door.current?.open && !door.current.coming) void letPhone(false).catch(() => {}); }; }, []);
  const callPhone = () => { setError(''); letPhone(true, units).then(heard, fail); };
  const send = async (f: File | undefined) => { if (!f) return; setError(''); setSending(true); try { const s = await addScan(f); await look(); setId(s.id); } catch (e) { fail(e); } setSending(false); };
  const drop = (e: DragEvent) => { e.preventDefault(); void send(e.dataTransfer.files[0]); };
  const scan = scans.find(s => s.id === id) ?? null, busy = scan?.state === 'waiting' || scan?.state === 'reading';
  const remove = (s: ScanState) => { if (confirm(`Delete ${s.name}, with the video and its pictures? Jobs made from it stay.`)) removeScan(s.id).then(() => { if (id === s.id) setId(null); return look(); }, fail); };
  return <main className="scan" aria-label="Scan a room">
    <header><button className="bare" onClick={scan ? () => setId(null) : onClose}><Icon name="back" />{scan ? 'All scans' : 'Start page'}</button><h1>Scan a room</h1>{scan && <span>{scan.name}</span>}</header>
    {error && <p className="problem" role="alert">{error}</p>}
    {scan?.state === 'done' ? <Found key={scan.id + scan.at} scan={scan} units={units} onOpen={onOpen} onFail={fail} />
      : scan ? <section className="wait">
        {busy ? <><h2>{scan.state === 'waiting' ? 'Waiting for another scan to finish' : STAGES[scan.stage] ?? 'Reading the video'}</h2><progress aria-label="How much is done" max={1} value={scan.share} /><p>{Math.round(scan.share * 100)}% done. A video of 20 seconds takes {WEB ? 'about 5 to 10' : '1 to 3'} minutes. You can go on with other work; it is kept under “All scans”.</p></>
          : <><h2>This one could not be read</h2><p className="problem" role="alert">{scan.error}</p></>}
        <div className="actions">{!busy && <><button className="main" onClick={() => setId(null)}>Choose another video</button><button onClick={() => scanAgain(scan.id).then(look, fail)}>Read it again</button></>}<button className="remove" onClick={() => remove(scan)}>{busy ? 'Stop and delete it' : 'Delete it'}</button></div></section>
      : <div className="give">
        {phone?.open ? <section className="drop"><PhonePart state={phone} units={units} onState={heard} onFail={fail} /></section> : <section className="drop" onDragOver={e => e.preventDefault()} onDrop={drop}>
          <h2>Film what is there, and design on top of it</h2><p>Give a phone video of the shower, tub or room. A room scan from a phone app works too (OBJ or PLY). {WEB ? 'It is kept with your jobs.' : 'It stays on this PC.'}</p>
          {phone?.problem && <p className="caution" role="status">{phone.problem}</p>}
          <input ref={file} type="file" accept={FILMS} aria-label="Video or room scan" onChange={e => { void send(e.target.files?.[0]); e.target.value = ''; }} hidden />
          <div className="ways">{!WEB && <button className="main" disabled={sending} onClick={callPhone}><Icon name="phone" />Send it from your phone</button>}<button className={WEB ? 'main' : undefined} disabled={sending} onClick={() => file.current!.click()}><Icon name="file" />{sending ? 'Copying it' : WEB ? 'Choose a video' : 'Choose a video on this PC'}</button></div><small>or drop it here{WEB && '. On your phone, open this same page, sign in, and choose the video there.'}</small></section>}
        <section className="guide"><h2>How to film</h2><ol><li><b>Walk, slowly, from one side to the other</b>, for about 20 seconds. Turning on one spot measures nothing.</li><li><b>Show every corner</b>, floor to the top of the tile, and end where you began.</li><li><b>Open the glass door</b> or stand inside. Sizes seen through glass come out worse.</li><li><b>Switch on every light.</b></li><li><b>Measure one thing</b>: a tile on the wall, or the width. A video alone does not know how large anything is.</li></ol>
          <p className="hint">Tiled walls work well. Bare painted walls mostly do not yet. Good enough to design and estimate with. Tape the sizes that matter before you cut or order.</p></section>
        {scans.length > 0 && <section className="had" aria-label="Scans"><h2>{WEB ? 'Scans' : 'Scans on this PC'}</h2><ul>{scans.map(s => <li key={s.id}><button className="card" onClick={() => setId(s.id)}>{s.files.includes('frame-4.jpg') ? <img src={scanPictureUrl(s.id, 'frame-4.jpg')} alt="" /> : <span className="none"><Icon name="room" /></span>}<b>{s.name}</b><small>{s.state === 'done' ? new Date(s.at).toLocaleString() : s.state === 'failed' ? 'Could not be read' : s.state === 'waiting' ? 'Waiting' : `${Math.round(s.share * 100)}% read`}</small></button><button className="bare forget" aria-label={`Delete ${s.name}`} title="Delete the video and what was found in it" onClick={() => remove(s)}>×</button></li>)}</ul></section>}
      </div>}
  </main>;
}

/** What was found, over the pictures of the video, to put right. */
function Found({ scan, units, onOpen, onFail }: { scan: ScanState; units: Units; onOpen: (o: Opened) => void; onFail: (e: unknown) => void }) {
  const [r, setR] = useState<Scanned | null>(null), [plan, setPlan] = useState<ScanPlan | null>(null), [view, setView] = useState(''), [picked, setPicked] = useState<number | null>(null), [making, setMaking] = useState(false), [blind, setBlind] = useState<ScanWall>('back'); // the wall things are added to where there are no pictures
  useEffect(() => { scanResult(scan.id).then(d => { const got = readScan(d); setR(got); const fresh = startScanPlan(got, 'shower', units); setPlan(scan.width ? { ...fresh, ruler: { by: 'width', mm: scan.width } } : fresh); setView(got.frames?.length ? got.frames[Math.floor(got.frames.length / 2)].file : got.sheets?.back ? 'back.jpg' : ''); }).catch(onFail); }, []);
  const blank = useMemo(() => startedJob('scan', 'Scan', units), [units]), built = useMemo(() => r && plan && buildScan(r, plan, blank), [r, plan, blank]);
  // Before anything sets the size, the shape is still worth seeing.
  const shape = useMemo(() => r && plan && (scaleOf(r, plan).known ? built : buildScan({ ...r, sizedBy: 'known size' }, plan, blank)), [r, plan, built, blank]), shown = useMemo((): Job | null => shape && { ...blank, surfaces: shape.surfaces, layers: [], things: shape.things }, [shape, blank]);
  if (!r || !plan || !built || !shown) return <p className="empty">Loading what was found</p>;
  const { factor, about, known } = scaleOf(r, plan), raw = boxSize(plan.box), hints = scanHints(r, plan, units), n = (v: number) => units === 'in' ? inches(v) : Math.round(inches(v) / 5) * 5;
  const unsure = plan.ruler.by === 'width' ? raw.depth : raw.width; // one that was measured is not in doubt
  const put = (patch: Partial<ScanPlan>) => setPlan({ ...plan, ...patch }), mark = picked === null ? null : plan.marks[picked] ?? null, setMark = (patch: Partial<Mark>) => put({ marks: plan.marks.map((m, i) => i === picked ? { ...m, ...patch } : m) });
  const wall = (view.replace('.jpg', '') in (r.sheets ?? {}) ? view.replace('.jpg', '') : null) as ScanWall | 'floor' | null, onto = view ? wall && wall !== 'floor' ? wall : null : blind;
  const add = (m: Mark) => { put({ marks: [...plan.marks, m], walls: { ...plan.walls, [m.wall]: true } }); setPicked(plan.marks.length); };
  const addNew = (type: MarkType) => { const [w, h, d] = MARKS[type].size.map(v => inches(v) / factor), wide = wallWidth(plan.box, onto!); add({ type, wall: onto!, across: Math.max(0, (wide - w) / 2), up: type === 'door' ? 0 : Math.max(0, Math.min(raw.height - h, inches(type === 'shower-head' ? 74 : type === 'tub-spout' ? 24 : 44) / factor)), width: Math.min(w, wide), height: Math.min(h, raw.height), depth: d }); };
  const setSize = (k: BoxSize, mm: number) => plan.ruler.by === k ? put({ ruler: { by: k, mm } }) : setPlan(moveBox(plan, k === 'width' ? { right: plan.box.left + mm / factor } : k === 'depth' ? { front: plan.box.back - mm / factor } : { top: plan.box.floor + mm / factor }));
  const len = (v: number) => formatLength(roundScan(v * factor, units), units);
  const start = async () => {
    setMaking(true);
    try {
      const job = startedJob(newId(plan.name, []), plan.name, units), made = buildScan(r, plan, job), files = new Map<string, Uint8Array>();
      for (const f of Object.values(made.frames)) { const a = await fetch(scanPictureUrl(scan.id, f)); if (a.ok) files.set(f, new Uint8Array(await a.arrayBuffer())); }
      const views = withFrames(made.views, made.frames, files);
      onOpen(await openKept((await keepNew(writeJob({ ...job, surfaces: made.surfaces, things: made.things, views, scans: [scanRecord(job, made, { name: plan.name, file: scan.name, on: scan.at.slice(0, 10), measured: plan.ruler.by === 'tile' || plan.ruler.by === 'scan' ? null : plan.ruler.by })], notes: scanNote(scan.name, scan.at.slice(0, 10), made.about) }))).id));
    } catch (e) { onFail(e); setMaking(false); }
  };
  const sent = scan.width !== undefined && plan.ruler.by === 'width' && plan.ruler.mm === scan.width;
  const frames = r.frames ?? [], sheets = (['back', 'left', 'right', 'front', 'floor'] as const).filter(w => r.sheets?.[w] && scan.files.includes(`${w}.jpg`)), tile = plan.ruler.by === 'tile' ? plan.ruler : null;
  const adding = onto && <div className="add" role="group" aria-label={`Add to the ${onto} wall`}>{(Object.keys(MARKS) as MarkType[]).filter(t => plan.kind === 'room' ? t !== 'niche' : t !== 'door').map(t => <button key={t} onClick={() => addNew(t)}><Icon name="plus" />{MARKS[t].words}</button>)}</div>;
  return <div className={view ? 'found' : 'found bare'}>
    <aside aria-label="What was found">
      <Row label="Name"><TextInput label="Name of the job" value={plan.name} onChange={name => put({ name })} /></Row>
      <div className="kinds" role="group" aria-label="What it is">{SCAN_KINDS.map(([k, words]) => <button key={k} aria-pressed={plan.kind === k} onClick={() => { const fresh = startScanPlan(r, k, units); setPlan({ ...plan, kind: k, name: SCAN_KINDS.some(([, w]) => w === plan.name) ? words : plan.name, curb: fresh.curb, walls: { ...plan.walls, front: k === 'room' && plan.walls.front } }); }}>{words}</button>)}</div>
      {r.warnings.map(w => <p key={w} className="caution">{w}</p>)}
      <h2>How large is it?</h2>
      {sent && <p className="hint">The width of {formatLength(scan.width!, units)} was measured by tape and came with the video. It sets all the others.</p>}
      {r.tile?.across || r.tile?.up ? <><p className="hint">{sent ? 'If that is not right, pick the tile that is on the wall now, or type another size.' : 'Pick the tile that is on the wall now, or type one size you measured.'}</p>
        <div className="tiles">{TILES.map(([words, w, h, j]) => { const width = inches(w + j), height = inches(h + j); return <button key={words} aria-pressed={tile !== null && Math.abs(tile.width - width) < 0.1 && Math.abs(tile.height - height) < 0.1} onClick={() => put({ ruler: { by: 'tile', width, height } })}>{words}</button>; })}</div>
        <details><summary>Another tile</summary><p className="hint">From the middle of one joint to the middle of the next.</p>{([['width', 'Along the wall'], ['height', 'Up']] as const).map(([k, words]) => <Row key={k} label={words}><LengthInput label={`Tile and joint, ${words.toLowerCase()}`} units={units} min={5} value={tile?.[k] ?? n(6)} onChange={v => put({ ruler: { by: 'tile', width: tile?.width ?? n(6), height: tile?.height ?? n(6), [k]: v } })} /></Row>)}</details></>
        : known ? <p className="hint">The scan has its own size. Correct it with one you measured if they differ.</p> : <p className="hint">Type one size you measured.</p>}
      <table className="sizes"><tbody>{SIZES.map(([k, words]) => <tr key={k}><th>{words}</th><td><LengthInput label={words} units={units} min={50} value={plan.ruler.by === k ? plan.ruler.mm : roundScan(raw[k] * factor, units)} onChange={mm => known ? setSize(k, mm) : put({ ruler: { by: k, mm } })} /></td>
        <td><button aria-pressed={plan.ruler.by === k} title="This size was taken with a tape or laser, and sets all the others" aria-label={`${words} is measured`} onClick={() => put({ ruler: plan.ruler.by === k ? { by: 'scan' } : { by: k, mm: roundScan(raw[k] * factor, units) } })}>Measured</button></td></tr>)}</tbody></table>
      {known ? <p className="about">From the {scan.kind === 'mesh' ? 'scan' : 'video'}, about {Math.round(about * 100)}% either way: {plan.ruler.by === 'width' ? 'the depth of ' : 'the width of '}{len(unsure)} may be {formatLength(roundScan(unsure * factor * about, units), units)} off.</p> : <p className="caution" role="status">These are only a guess until you pick the tile or type a measured size.</p>}
      <h2>Tiled walls</h2><div className="ticks">{WALLS.filter(([w]) => plan.kind === 'room' || w !== 'front').map(([w, words]) => <label key={w} className="tick"><input type="checkbox" checked={plan.walls[w]} onChange={e => put({ walls: { ...plan.walls, [w]: e.target.checked } })} /> {words}</label>)}</div>
      {plan.kind === 'tub' && <Row label="Rim height"><LengthInput label="Rim height" units={units} min={1} value={plan.rim} onChange={rim => put({ rim })} /></Row>}
      {plan.kind === 'shower' && <><label className="tick"><input type="checkbox" checked={plan.curb !== null} onChange={e => put({ curb: e.target.checked ? { height: n(4), width: n(5) } : null })} /> Curb</label>
        {plan.curb && <><Row label="Curb height"><LengthInput label="Curb height" units={units} min={1} value={plan.curb.height} onChange={height => put({ curb: { ...plan.curb!, height } })} /></Row><Row label="Curb width"><LengthInput label="Curb width" units={units} min={1} value={plan.curb.width} onChange={width => put({ curb: { ...plan.curb!, width } })} /></Row></>}
        <label className="tick"><input type="checkbox" checked={plan.bench !== null} onChange={e => put({ bench: e.target.checked ? { along: 'right', depth: n(15), height: n(18) } : null })} /> Bench</label>
        {plan.bench && <><Row label="Along"><Choice label="Bench along" value={plan.bench.along} options={[['back', 'Back wall'], ['left', 'Left wall'], ['right', 'Right wall']]} onChange={along => put({ bench: { ...plan.bench!, along } })} /></Row><Row label="Bench depth"><LengthInput label="Bench depth" units={units} min={1} value={plan.bench.depth} onChange={depth => put({ bench: { ...plan.bench!, depth } })} /></Row><Row label="Bench height"><LengthInput label="Bench height" units={units} min={1} value={plan.bench.height} onChange={height => put({ bench: { ...plan.bench!, height } })} /></Row></>}</>}
      <h2>In the walls</h2>
      {hints.map(h => <p key={h.words} className="hint perhaps">{h.words} <button onClick={() => { if (h.mark) { add(h.mark); if (scan.files.includes(`${h.mark.wall}.jpg`)) setView(`${h.mark.wall}.jpg`); } if (h.rim) put({ rim: h.rim }); if (h.curb) setPlan({ ...moveBox(plan, { front: h.curb.front }), curb: { height: h.curb.height, width: h.curb.width } }); }}>{h.mark ? 'Yes, add it' : 'Yes, use it'}</button></p>)}
      {!view && <><Row label="Add to the"><Choice label="Add to the wall" value={blind} options={WALLS} onChange={setBlind} /></Row>{adding}</>}
      {view && !plan.marks.length && <p className="hint">{onto ? 'Add what is in this wall, then drag it into place on the picture.' : 'Open the picture of a wall to mark a niche, window, valve or shower head on it.'}</p>}
      <ul className="marks">{plan.marks.map((m, i) => <li key={i}><button aria-pressed={i === picked} onClick={() => { setPicked(i === picked ? null : i); if (scan.files.includes(`${m.wall}.jpg`)) setView(`${m.wall}.jpg`); }}>{MARKS[m.type].words}, {m.wall} wall</button><button className="bare" aria-label={`Remove ${MARKS[m.type].words.toLowerCase()} ${i + 1}`} onClick={() => { put({ marks: plan.marks.filter((_, k) => k !== i) }); setPicked(null); }}>×</button></li>)}</ul>
      {mark && <>{([['across', 'From left'], ['up', 'Up'], ['width', 'Width'], ['height', 'Height'], ['depth', 'Depth']] as const).filter(([k]) => k !== 'depth' || mark.type === 'niche' || mark.type === 'window').map(([k, words]) => <Row key={k} label={words}><LengthInput label={`Mark, ${words.toLowerCase()}`} units={units} min={0} value={roundScan(mark[k] * factor, units)} onChange={v => setMark({ [k]: v / factor })} /></Row>)}</>}
    </aside>
    {view && <section className="over" aria-label="Over the video">
      <Over scan={scan} r={r} plan={plan} view={view} wall={wall} picked={picked} onPick={setPicked} onPlan={setPlan} />
      {adding}
      {wall === 'floor' && plan.kind === 'shower' && <div className="add"><button onClick={() => put({ drain: plan.drain ? null : { x: (plan.box.left + plan.box.right) / 2, y: (plan.box.front + plan.box.back) / 2 } })}>{plan.drain ? 'Take the drain away' : <><Icon name="plus" />Drain</>}</button></div>}
      <div className="strip" role="group" aria-label="Pictures">{sheets.map(w => <button key={w} aria-pressed={view === `${w}.jpg`} onClick={() => setView(`${w}.jpg`)}><img src={scanPictureUrl(scan.id, `${w}.jpg`)} alt="" /><small>{w === 'floor' ? 'Floor' : `${w[0].toUpperCase()}${w.slice(1)} wall`}</small></button>)}
        {frames.map((f, i) => <button key={f.file} aria-pressed={view === f.file} onClick={() => setView(f.file)}><img src={scanPictureUrl(scan.id, f.file)} alt="" /><small>Video {i + 1}</small></button>)}</div>
    </section>}
    <section className="made" aria-label="The space">
      <Suspense fallback={<p className="empty">Loading the 3D view</p>}><Preview job={shown} /></Suspense>
      {built.problems.filter(() => known).map(p => <p key={p} className="problem" role="alert">{p}</p>)}{known && built.notes.map(p => <p key={p} className="caution">{p}</p>)}
      <button className="main" disabled={making || !built.surfaces.length} onClick={() => void start()}>{built.surfaces.length ? `Start the job, ${plural(built.surfaces.length, 'surface')}` : 'Start the job'}</button>
    </section>
  </div>;
}

type Grab = { what: 'corner'; i: number } | { what: 'side'; side: 'start' | 'end' | 'top' | 'floor' } | { what: 'mark' | 'size'; i: number; from: [number, number]; was: Mark } | { what: 'drain' };
/** One picture with the room drawn over it. Corners are dragged on the video; ends, top, floor and marks on the straight-on pictures. */
function Over({ scan, r, plan, view, wall, picked, onPick, onPlan }: { scan: ScanState; r: Scanned; plan: ScanPlan; view: string; wall: ScanWall | 'floor' | null; picked: number | null; onPick: (i: number | null) => void; onPlan: (p: ScanPlan) => void }) {
  const svg = useRef<SVGSVGElement>(null), [grab, setGrab] = useState<Grab | null>(null), b = plan.box, sheet = wall ? r.sheets![wall] : null, picture = r.frames?.find(f => f.file === view)?.picture ?? 0;
  const [W, H] = sheet ? [sheet.width, sheet.height] : [r.camera!.width, r.camera!.height], u = Math.max(W, H) / 640;
  const dot = (a: readonly number[], c: readonly number[]) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2];
  const toPx = (p: [number, number, number]): [number, number] => { const d = p.map((v, i) => v - sheet!.start[i]); return [dot(d, sheet!.right) / sheet!.step, -dot(d, sheet!.up) / sheet!.step]; };
  const toRoom = ([x, y]: [number, number]) => sheet!.start.map((v, i) => v + x * sheet!.step * sheet!.right[i] - y * sheet!.step * sheet!.up[i]) as [number, number, number];
  const at = (e: Press): [number, number] => { const m = svg.current!.getScreenCTM()!.inverse(), p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m); return [p.x, p.y]; };
  const hold = (e: Press, g: Grab) => { e.stopPropagation(); if (e.button) return; svg.current!.setPointerCapture(e.pointerId); setGrab(g); };
  const corner = (i: number): [number, number, number] => [i & 1 ? b.right : b.left, i & 2 ? b.front : b.back, i & 4 ? b.top : b.floor];
  const drag = (e: Press) => {
    if (!grab) return;
    const px = at(e);
    if (grab.what === 'corner') {
      const { i } = grab, front = (i & 2) > 0, p = front ? fromPicture(r, picture, px, 0, i & 1 ? b.right : b.left) : fromPicture(r, picture, px, 1, b.back);
      if (!p || Math.max(...p.map(Math.abs)) > 20000) return;
      onPlan(moveBox(plan, { ...front ? { front: p[1] } : i & 1 ? { right: p[0] } : { left: p[0] }, ...i & 4 ? { top: p[2] } : { floor: p[2] } }));
      return;
    }
    const p = toRoom(px);
    if (grab.what === 'drain') { onPlan({ ...plan, drain: { x: Math.min(b.right, Math.max(b.left, p[0])), y: Math.min(b.back, Math.max(b.front, p[1])) } }); return; }
    if (grab.what === 'side') {
      const next: Partial<Box> = grab.side === 'top' ? wall === 'floor' ? { back: p[1] } : { top: p[2] } : grab.side === 'floor' ? wall === 'floor' ? { front: p[1] } : { floor: p[2] }
        : grab.side === 'start' ? wall === 'left' ? { front: p[1] } : wall === 'right' ? { back: p[1] } : wall === 'front' ? { right: p[0] } : { left: p[0] } : wall === 'left' ? { back: p[1] } : wall === 'right' ? { front: p[1] } : wall === 'front' ? { left: p[0] } : { right: p[0] };
      onPlan(moveBox(plan, next)); return;
    }
    const [x0, y0] = alongWall(b, wall as ScanWall, toRoom(grab.from)), [x1, y1] = alongWall(b, wall as ScanWall, p), { was } = grab, wide = wallWidth(b, wall as ScanWall), high = b.top - b.floor, keep = (v: number, most: number) => Math.min(Math.max(0, v), Math.max(0, most));
    const m = grab.what === 'mark' ? { ...was, across: keep(was.across + x1 - x0, wide - was.width), up: was.type === 'door' ? 0 : keep(was.up + y1 - y0, high - was.height) } : { ...was, width: Math.max(20, Math.min(was.width + x1 - x0, wide - was.across)), height: Math.max(20, Math.min(was.height + y1 - y0, high - was.up)) };
    onPlan({ ...plan, marks: plan.marks.map((o, i) => i === grab.i ? m : o) });
  };
  const drop = () => setGrab(null);
  const sides = () => {
    const [[x0, y1], [x1, y0]] = wall === 'floor' ? [toPx([b.left, b.front, b.floor]), toPx([b.right, b.back, b.floor])] : [toPx(onWall(b, wall as ScanWall, 0, 0)), toPx(onWall(b, wall as ScanWall, wallWidth(b, wall as ScanWall), b.top - b.floor))];
    const names = wall === 'floor' ? { start: 'Left wall', end: 'Right wall', top: 'Back wall', floor: 'Front' } : { start: 'Left end', end: 'Right end', top: 'Top of the tile', floor: 'Floor' };
    const lines = { start: [x0, y0, x0, y1], end: [x1, y0, x1, y1], top: [x0, y0, x1, y0], floor: [x0, y1, x1, y1] } as const;
    return <>{(['start', 'end', 'top', 'floor'] as const).map(k => { const [ax, ay, bx, by] = lines[k]; return <g key={k} className="side" data-side={k} onPointerDown={e => hold(e, { what: 'side', side: k })}><path className="room" strokeWidth={2.4 * u} d={`M${ax} ${ay}L${bx} ${by}`} /><path className="reach" strokeWidth={26 * u} style={{ cursor: ax === bx ? 'ew-resize' : 'ns-resize' }} d={`M${ax} ${ay}L${bx} ${by}`} /><circle cx={(ax + bx) / 2} cy={(ay + by) / 2} r={7 * u} strokeWidth={2 * u} /><title>{names[k]}: drag it to where it really is</title></g>; })}</>;
  };
  return <svg ref={svg} viewBox={`${-12 * u} ${-12 * u} ${W + 24 * u} ${H + 24 * u}`} role="img" aria-label={wall ? `The ${wall === 'floor' ? 'floor' : `${wall} wall`} straight on, with the edges of the tile` : 'A picture of the video with the room drawn over it'} onPointerMove={drag} onPointerUp={drop} onPointerCancel={drop} onPointerDown={() => onPick(null)}>
    <image href={scanPictureUrl(scan.id, view)} width={W} height={H} />
    {wall ? <>{sides()}
      {wall === 'floor' && plan.drain && ((p: [number, number]) => <circle className="drain" cx={p[0]} cy={p[1]} r={10 * u} strokeWidth={3 * u} onPointerDown={e => hold(e, { what: 'drain' })}><title>Drain</title></circle>)(toPx([plan.drain.x, plan.drain.y, b.floor]))}
      {plan.marks.map((m, i) => { if (m.wall !== wall) return null; const [x0, y1] = toPx(onWall(b, m.wall, m.across, m.up)), [x1, y0] = toPx(onWall(b, m.wall, m.across + m.width, m.up + m.height)); return <g key={i} className="mark" data-picked={i === picked || undefined}><rect x={x0} y={y0} width={Math.max(1, x1 - x0)} height={Math.max(1, y1 - y0)} strokeWidth={2.4 * u} onPointerDown={e => { onPick(i); hold(e, { what: 'mark', i, from: at(e), was: m }); }}><title>{MARKS[m.type].words}</title></rect>
        <text x={x0} y={y0 - 5 * u} fontSize={13 * u}>{MARKS[m.type].words}</text>{i === picked && <circle cx={x1} cy={y0} r={7 * u} strokeWidth={2 * u} onPointerDown={e => hold(e, { what: 'size', i, from: at(e), was: m })}><title>Drag to size it</title></circle>}</g>; })}</>
      : <>{boxOver(r, picture, b).map((l, i) => <path key={i} className="room" strokeWidth={2.4 * u} d={l.map(([x, y], k) => `${k ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')} />)}
        {Array.from({ length: 8 }, (_, i) => { const p = toPicture(r, picture, corner(i)); return p && p[0] >= 0 && p[1] >= 0 && p[0] <= W && p[1] <= H ? <circle key={i} className="corner" cx={p[0]} cy={p[1]} r={9 * u} strokeWidth={2.4 * u} onPointerDown={e => hold(e, { what: 'corner', i })}><title>Drag this corner to where it really is</title></circle> : null; })}</>}
  </svg>;
}
