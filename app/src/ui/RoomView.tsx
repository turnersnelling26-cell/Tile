import { HOUSE_COLORS } from '../view/yard.ts';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { newId, type Job, type Lamp, type Lighting, type RoomLook } from '../core/job.ts';
import { bounds } from '../core/geometry.ts';
import { toRoom } from '../core/surface.ts';
import { inches, tidy } from '../core/units.ts';
import { photo, SHOTS, straightOn, wholeRoom, type Look, type Shot } from '../view/camera.ts';
import { LiveView, type Step } from '../view/live.ts';
import { useFired } from './FiredNote.tsx';
import { lookOf, outdoors, shellOf } from '../view/shell.ts';
import { moodLight, moodOf, moodSays, moodsFor } from '../view/moods.ts';
import { keptPicture } from '../view/keep.ts';
import { QUALITIES, QUALITY, type QualityKey } from '../view/quality.ts';
import { renderStill } from '../view/still.ts';
import { Icon } from './icons.tsx';
import { useRoomHand, type HandWork } from './RoomHand.tsx';
import ModelPart from './ModelPart.tsx';
import ThingsPart from './ThingsPart.tsx';
import { Choice, LengthInput, NumberInput, Row, TextInput } from './fields.tsx';

const SIZES = [['1920x1080', 'Full HD, 1920 × 1080'], ['3840x2160', '4K, 3840 × 2160'], ['2160x2700', 'Portrait, 2160 × 2700'], ['own', 'Another size']] as const;
/** Our own mixes, not a maker's colors. */
const PAINTS = [['Warm white', '#ebe8e1'], ['White', '#f3f3f0'], ['Greige', '#cfc8bb'], ['Sage', '#b4bda8'], ['Dusty blue', '#a9b7c0'], ['Clay', '#c9a68e'], ['Charcoal', '#54565a']] as const;
const HOUSES = [['siding', 'Siding'], ['brick', 'Brick'], ['stucco', 'Stucco'], ['stone', 'Stone']] as const;
const FLOORS = [['oak', 'Oak boards', '#c9ab84'], ['walnut', 'Walnut boards', '#80604a'], ['concrete', 'Concrete', '#b3b0aa'], ['stone', 'Stone slabs', '#c3beb4']] as const satisfies readonly (readonly [RoomLook['floor'], string, string])[];
const KEYS: Record<string, Step> = { KeyW: 'forward', ArrowUp: 'forward', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', KeyD: 'right', ArrowLeft: 'turn-left', KeyQ: 'turn-left', ArrowRight: 'turn-right', KeyE: 'turn-right' };
const STEPS = [['turn-left', 'Turn left', -90], ['forward', 'Walk forward', 0], ['turn-right', 'Turn right', 90], ['back', 'Walk back', 180]] as const satisfies readonly (readonly [Step, string, number])[];
type Still = { state: 'working'; part: number; /** Seconds, once it can be judged. */ left: number | null } | { state: 'done'; url: string; name: string; png: Blob; look: Look; walls: boolean; of: Job; kept: boolean } | { state: 'failed'; why: string };

/** The job in 3D, with its saved cameras, its lighting, and still pictures. */
export default function RoomView({ job, shown, surfaceId, onSurface, onFixtures, onEdit, work, children }: { job: Job; /** The job with what is being tried on, or the job itself. */ shown: Job; surfaceId: string; /** A surface was clicked. */ onSurface: (id: string) => void; /** What stands at the top left: the chosen surface and what it wears. */ children: ReactNode; onFixtures: () => void; onEdit: (patch: Partial<Job>) => void; /** What can be moved on the chosen surface, as on the drawing. */ work?: HandWork }) {
  const canvas = useRef<HTMLCanvasElement>(null), live = useRef<LiveView | null>(null), paper = useRef<HTMLDivElement>(null);
  const [problem, setProblem] = useState(''), [failed, setFailed] = useState<string[]>([]), [walls, setWalls] = useState(true);
  const [name, setName] = useState('');
  const [size, setSize] = useState<string>('1920x1080'), [own, setOwn] = useState<[number, number]>([3000, 2000]), [quality, setQuality] = useState<QualityKey>('clean');
  const [still, setStill] = useState<Still | null>(null), stop = useRef<AbortController | null>(null);
  const units = job.units, [chosen, setChosen] = useState<string | null>(null);

  useEffect(() => {
    const view = live.current = new LiveView(canvas.current!, e => setProblem(`The 3D view could not start. ${e.message}`));
    view.look(wholeRoom(job, view.aspect));
    return () => { view.close(); live.current = null; stop.current?.abort(); };
  }, []);
  useEffect(() => {
    live.current!.arrange = chosen === null ? null : { chosen, step: units === 'in' ? inches(0.5) : 10, onChoose: setChosen, onMove: (id, at) => onEdit({ things: job.things.map(t => t.id === id ? { ...t, at } : t) }) };
  });
  const fired = useFired(job);
  useEffect(() => { void live.current!.show(shown, walls).then(f => { if (f) setFailed(f); }, e => setProblem(`The 3D view could not be built. ${(e as Error).message}`)); }, [shown.surfaces, shown.materials, shown.layers, shown.lighting, shown.things, shown.glass, shown.room, shown.prints, shown.artworks, fired, walls]);
  // The chosen surface has a line round it from when one is first chosen here, so a saved view opens clean.
  const first = useRef(surfaceId), [marking, setMarking] = useState(false);
  useEffect(() => { if (surfaceId !== first.current) setMarking(true); }, [surfaceId]);
  useEffect(() => { live.current!.onSurface = id => { hand.leave(); if (id) onSurface(id); setMarking(id !== null); }; live.current!.mark(marking ? surfaceId : null); });
  const url = still?.state === 'done' ? still.url : '';
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  // How the room was, over the live view from the same place. It goes when the view is turned or left.
  const [before, setBefore] = useState<string | null>(null), [part, setPart] = useState(50), old = job.views.find(v => v.id === before)?.before;
  const seam = part <= 0 ? '0%' : part >= 100 ? '100%' : `(22px + (100% - 44px) * ${part / 100})`; // under the middle of the knob, which is 44 wide and stays inside
  const go = (make: (aspect: number) => Look, over: string | null = null) => { setWalking(false); setBefore(over); setPart(50); live.current!.look(make(live.current!.aspect)); };
  const [walking, setWalking] = useState(false);
  useEffect(() => { live.current!.walk(walking); }, [walking]);
  useEffect(() => {
    if (!walking) return;
    const typing = (e: KeyboardEvent) => (e.target as HTMLElement).closest?.('input, select, textarea') || e.ctrlKey || e.metaKey || e.altKey;
    const down = (e: KeyboardEvent) => { if (typing(e)) return; if (e.key === 'Escape') setWalking(false); const step = KEYS[e.code]; if (step) { e.preventDefault(); e.stopPropagation(); live.current?.hold(step, true); } };
    const up = (e: KeyboardEvent) => { const step = KEYS[e.code]; if (step) live.current?.hold(step, false); }, rest = () => { for (const s of Object.values(KEYS)) live.current?.hold(s, false); };
    addEventListener('keydown', down, true); addEventListener('keyup', up); addEventListener('blur', rest);
    return () => { rest(); removeEventListener('keydown', down, true); removeEventListener('keyup', up); removeEventListener('blur', rest); };
  }, [walking]);
  // Kept while the job is the same: this is drawn again at every step of a drag, and to work out the room takes longer than to lay the tile.
  const look = useMemo(() => lookOf(job), [job]), room = (patch: Partial<RoomLook>) => onEdit({ room: { ...look, ...patch } }), shell = useMemo(() => shellOf(job), [job]), high = shell?.ceiling, canSnug = !!shell && !shell.recess && !shell.house && !shell.walls.some(w => w.name === 'back') && shell.walls.some(w => w.name === 'left' || w.name === 'right');
  const surface = job.surfaces.find(s => s.id === surfaceId);
  const saveView = () => {
    const title = name.trim() || `View ${job.views.length + 1}`;
    onEdit({ views: [...job.views, { id: newId(title, job.views.map(v => v.id)), name: title, ...live.current!.current() }] });
    setName('');
  };
  const light = (patch: Partial<Lighting>) => onEdit({ lighting: { ...job.lighting, ...patch } });
  const lamp = (id: string, patch: Partial<Lamp>) => light({ lamps: job.lighting.lamps.map(l => l.id === id ? { ...l, ...patch } : l) });
  const addLamp = () => {
    // Starts in front of the chosen surface, near the ceiling.
    const s = surface ?? job.surfaces[0], b = s && bounds([s.outline]);
    const [x, y] = s ? toRoom(s, [(b!.x0 + b!.x1) / 2, (b!.y0 + b!.y1) / 2], s.place.tiltDeg ? 900 : 0) : [0, 0];
    light({ lamps: [...job.lighting.lamps, {
      id: newId('light', job.lighting.lamps.map(l => l.id)), name: `Light ${job.lighting.lamps.length + 1}`,
      at: { x: tidy(x), y: tidy(y), z: units === 'in' ? inches(96) : 2400 }, size: [600, 600], turnDeg: 0, lumens: 2000, kelvin: 4000,
    }] });
  };
  // A place for the picture that will be made, which may be narrower than the window.
  const [wide, tall] = size === 'own' ? own : size.split('x').map(Number), places = useMemo(() => (Object.keys(SHOTS) as Shot[]).filter(s => photo(job, s, 1.5)), [job]);
  const mood = useMemo(() => moodOf(job), [job]), moods = useMemo(() => moodsFor(job), [job]), outside = useMemo(() => outdoors(job), [job]);
  const make = async () => {
    const [width, height] = [wide, tall], look = live.current!.current();
    const c = document.createElement('canvas'); // a fresh one each time: a canvas cannot change graphics device
    paper.current!.replaceChildren(c);
    const control = stop.current = new AbortController();
    setStill({ state: 'working', part: 0, left: null });
    let first: { part: number; time: number } | null = null;
    const progress = (part: number) => {
      const time = performance.now() / 1000;
      first ??= { part, time };
      const left = time - first.time > 2 && part > first.part ? (1 - part) * (time - first.time) / (part - first.part) : null;
      setStill(s => s?.state === 'working' ? { state: 'working', part, left } : s);
    };
    try {
      const png = await renderStill(job, look, { width, height, ...QUALITY[quality] }, walls, c, progress, control.signal);
      setStill(png && { state: 'done', url: URL.createObjectURL(png), name: `${job.id}-${width}x${height}.png`, png, look, walls, of: job, kept: false });
    } catch (e) { setStill({ state: 'failed', why: (e as Error).message }); }
    paper.current?.replaceChildren();
  };

  const keep = async (s: Extract<Still, { state: 'done' }>) => {
    try {
      const title = job.views.find(v => JSON.stringify([v.from, v.to, v.fovDeg]) === JSON.stringify([s.look.from, s.look.to, s.look.fovDeg]))?.name ?? `Picture ${job.pictures.length + 1}`;
      onEdit({ pictures: [...job.pictures, await keptPicture(s.of, s.png, { id: newId(title, job.pictures.map(p => p.id)), name: title, look: s.look, surroundings: s.walls })] });
      setStill({ ...s, kept: true });
    } catch (e) { setStill({ state: 'failed', why: (e as Error).message }); }
  };

  // In a narrow window the settings are menus over the room: one at a time, and a touch on the room puts them away.
  const menus = useRef<HTMLDivElement>(null), shutMenus = (but?: Element) => { if (matchMedia('(max-width: 1180px)').matches) for (const d of menus.current!.children) if (d instanceof HTMLDetailsElement && d !== but) d.open = false; };
  useEffect(() => { const all = menus.current!, one = (e: Event) => { const now = e.target as HTMLDetailsElement; if (now.open && now.parentElement === all) shutMenus(now); }; all.addEventListener('toggle', one, true); return () => all.removeEventListener('toggle', one, true); }, []);

  const hand = useRoomHand(live, shown, surface, still || before ? undefined : work, walking);

  return <>{hand.bar}<div className={`room${walking ? ' on-foot' : ''}${hand.busy ? ' at-work' : ''}`}>
    <canvas ref={canvas} className="live" aria-label="3D view" onPointerDown={() => { setBefore(null); if (chosen === null) shutMenus(); }} onWheel={() => setBefore(null)} />
    {old && <div className="before" role="group" aria-label="Before and after"><div><img src={old} alt="The room as it was filmed" style={{ clipPath: `inset(0 calc(100% - ${seam}) 0 0)` }} /><i style={{ left: `calc(${seam})` }} />
      {part > 18 && <b>Before</b>}{part < 82 && <b className="new">New design</b>}<input type="range" min={0} max={100} value={part} aria-label="How much of the old room is shown" onChange={e => setPart(Number(e.target.value))} /></div></div>}
    {!problem && <p className="loading">Building the 3D view</p>}
    <div className="wearing" role="group" aria-label="The chosen surface" title="Click a surface in the room to choose it">{children}</div>
    {hand.over}{hand.tools}
    <div className="views dock" role="group" aria-label="Views">
      <div className="look-from"><button onClick={() => go(a => wholeRoom(job, a))}>{outside ? 'All of it' : 'Whole room'}</button>
      {surface && <button onClick={() => go(a => straightOn(surface, a))}>Straight on: {surface.name}</button>}
      {places.length > 0 && <span className="places" role="group" aria-label="Places for a picture">{places.map(s => <button key={s} onClick={() => go(a => photo(job, s, Math.min(a, wide / tall)) ?? wholeRoom(job, a))}>{SHOTS[s]}</button>)}</span>}
      <button aria-pressed={walking} onClick={() => { setBefore(null); setWalking(!walking); }}><Icon name="walk" /> {walking ? 'Stop walking' : 'Walk through'}</button></div>
      <div className="look-more">{job.views.length > 0 && <div className="kept">{job.views.map(v => <span key={v.id} className="saved"><button aria-pressed={v.before ? before === v.id : undefined} title={v.before ? 'The new design over the room as it was filmed, from the same place' : undefined} onClick={() => go(() => v, v.before && before !== v.id ? v.id : null)}>{v.before ? v.name.replace(/^As in the video/, 'Before and after') : v.name}</button>
        <button aria-label={`Remove view ${v.name}`} onClick={() => onEdit({ views: job.views.filter(x => x !== v) })}>×</button></span>)}</div>}
      <form onSubmit={e => { e.preventDefault(); saveView(); }}><input aria-label="View name" placeholder="Name this view" value={name} onChange={e => setName(e.target.value)} /><button>Save view</button></form>
      <label className="check"><input type="checkbox" checked={walls} onChange={e => setWalls(e.target.checked)} /> {outside ? 'House and garden' : 'Room around the job'}</label>
      {walls && (high !== undefined || outside) && <label className="check" title="What such a place usually has in it: only for the pictures, on no list and in no price"><input type="checkbox" checked={!!look.furnished} onChange={e => { const { furnished: _, ...rest } = look; onEdit({ room: e.target.checked ? { ...rest, furnished: true } : rest }); }} /> {outside ? 'Table, chairs and pots' : 'Furnish the room'}</label>}
      {walls && canSnug && <label className="check" title="Side walls stand at both ends of the tiled wall, so no bare wall runs on beside it: only for the pictures"><input type="checkbox" checked={!!look.snug} onChange={e => { const { snug: _, ...rest } = look; onEdit({ room: e.target.checked ? { ...rest, snug: true } : rest }); }} /> Tile from corner to corner</label>}</div>
    </div>
    {walking && <div className="walking" role="group" aria-label="Walk">
      <p>Drag to look round. Walk with the arrows, or W A S D. Esc stops.</p>
      {STEPS.map(([step, title, deg]) => <button key={step} title={title} aria-label={title} onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); live.current!.hold(step, true); }}
        onPointerUp={() => live.current!.hold(step, false)} onPointerCancel={() => live.current!.hold(step, false)}><span style={{ transform: `rotate(${deg}deg)` }}><Icon name="ahead" /></span></button>)}
    </div>}
    <div className="panels" ref={menus}>
      <details><summary>Light</summary>
        <div className="moods" role="group" aria-label="Ready light">{moods.map(m => <button key={m} aria-pressed={mood === m} title={moodSays(job, m).says} onClick={() => onEdit({ lighting: moodLight(job, m) })}><i data-mood={m} />{moodSays(job, m).words}</button>)}</div>
        <p className="hint">{mood ? moodSays(job, mood).says : 'A ready light takes the place of the lights below. Undo brings yours back.'}</p>
        <Row label="Daylight, lux"><NumberInput label="Daylight" min={0} max={200000} value={job.lighting.daylight} onChange={daylight => light({ daylight })} /></Row>
        <Row label="Comes from"><NumberInput label="Daylight from" unit="°" value={job.lighting.daylightFromDeg} onChange={daylightFromDeg => light({ daylightFromDeg })} /></Row>
        <Row label="Brightness"><NumberInput label="Brightness" min={0.05} max={20} value={job.lighting.brightness} onChange={brightness => light({ brightness })} /></Row>
        <Row label="White looks neutral at"><NumberInput label="White balance" unit=" K" min={2000} max={10000} value={job.lighting.whiteBalance} onChange={whiteBalance => light({ whiteBalance })} /></Row>
        {job.lighting.lamps.length > 0 && <details key={mood ?? 'own'} open={mood === null} className="lamps"><summary>{job.lighting.lamps.length === 1 ? '1 light' : `${job.lighting.lamps.length} lights`}</summary>{job.lighting.lamps.map(l => <details key={l.id}><summary>{l.name}</summary>
          <Row label="Name"><TextInput label="Light name" value={l.name} onChange={n => lamp(l.id, { name: n })} /></Row>
          <Row label="Lumens"><NumberInput label="Lumens" min={0} max={1e6} value={l.lumens} onChange={lumens => lamp(l.id, { lumens })} /></Row>
          <Row label="Color"><NumberInput label="Light color" unit=" K" min={1700} max={20000} value={l.kelvin} onChange={kelvin => lamp(l.id, { kelvin })} /></Row>
          {(['x', 'y', 'z'] as const).map(k => <Row key={k} label={{ x: 'Along', y: 'Back', z: 'Up' }[k]}><LengthInput label={`Light ${k}`} units={units} value={l.at[k]} onChange={v => lamp(l.id, { at: { ...l.at, [k]: v } })} /></Row>)}
          <Row label="Kind"><Choice label="Kind of light" value={l.beam ? 'round' : 'flat'} options={[['flat', 'Flat panel or strip'], ['round', 'Round, recessed']]} onChange={k => { const { beam: _, ...rest } = l; light({ lamps: job.lighting.lamps.map(x => x !== l ? x : k === 'flat' ? { ...rest, size: [600, 600] } : { ...rest, size: [100, 100], beam: 60 }) }); }} /></Row>
          {l.beam ? <><Row label="Beam"><NumberInput label="Light beam" unit="°" min={10} max={110} value={l.beam} onChange={beam => lamp(l.id, { beam })} /></Row>
            <Row label="Across"><LengthInput label="Light across" units={units} min={1} value={l.size[0]} onChange={v => lamp(l.id, { size: [Math.min(v, 1e4), Math.min(v, 1e4)] })} /></Row></> : <>
          <Row label="Length"><LengthInput label="Light length" units={units} min={1} value={l.size[0]} onChange={v => lamp(l.id, { size: [Math.min(v, 1e4), l.size[1]] })} /></Row>
          <Row label="Width"><LengthInput label="Light width" units={units} min={1} value={l.size[1]} onChange={v => lamp(l.id, { size: [l.size[0], Math.min(v, 1e4)] })} /></Row>
          <Row label="Turned"><NumberInput label="Light turned" unit="°" value={l.turnDeg} onChange={turnDeg => lamp(l.id, { turnDeg })} /></Row></>}
          <button className="remove" onClick={() => light({ lamps: job.lighting.lamps.filter(x => x !== l) })}>Remove light</button>
        </details>)}</details>}
        <button onClick={addLamp}>Add light</button>
        {high !== undefined && <label className="check"><input type="checkbox" checked={!!job.lighting.throughWindow} onChange={e => { const { throughWindow: _, ...rest } = job.lighting; onEdit({ lighting: e.target.checked ? { ...rest, throughWindow: true } : rest }); }} /> Daylight only through the window</label>}
        <p className="hint">Lights shine straight down. The live view only shades corners and what stands close together; real shadows are in pictures.</p>
      </details>
      {outside && <details><summary>The house behind it</summary>
        <div className="floors" role="group" aria-label="Wall of the house">{HOUSES.map(([wall, name]) => <button key={wall} aria-pressed={(look.house?.wall ?? 'siding') === wall} onClick={() => room({ house: { wall } })}><i style={{ background: HOUSE_COLORS[wall] }} />{name}</button>)}</div>
        <Row label="Its color"><input type="color" aria-label="Color of the house" value={look.house?.color ?? HOUSE_COLORS[look.house?.wall ?? 'siding']} onChange={e => room({ house: { wall: look.house?.wall ?? 'siding', color: e.target.value } })} /></Row>
        <p className="hint">Only for the pictures, so that they look like the client’s house.</p>
      </details>}
      {walls && high !== undefined && <details><summary>Paint, floor and ceiling</summary>
        <div className="paints" role="group" aria-label="Paint">{PAINTS.map(([name, c]) => <button key={c} title={name} aria-label={name} aria-pressed={look.paint === c} style={{ background: c }} onClick={() => room({ paint: c })} />)}
          <input type="color" aria-label="Another paint color" title="Another color" value={look.paint} onChange={e => room({ paint: e.target.value })} /></div>
        <div className="floors" role="group" aria-label="Floor of the room">{FLOORS.map(([id, name, c]) => <button key={id} aria-pressed={look.floor === id} onClick={() => room({ floor: id })}><i style={{ background: c }} />{name}</button>)}</div>
        <Row label="Ceiling"><LengthInput label="Ceiling height" units={units} min={1800} max={12000} value={look.ceiling ?? high} onChange={ceiling => room({ ceiling })} /></Row>
        <label className="check"><input type="checkbox" checked={!look.flat} onChange={e => { const { flat: _, ...rest } = look; onEdit({ room: e.target.checked ? rest : { ...rest, flat: true } }); }} /> Tile set by hand: each leans by a hair, for looks only</label>
        <p className="hint">Only for the pictures: none of it is measured, priced or bought. The ceiling is never lower than the tile and what stands in the room.</p>
      </details>}
      <ThingsPart furnished={walls && !!look.furnished} onFixtures={onFixtures} job={job} surface={surface} chosen={chosen} onChoose={setChosen} onEdit={onEdit} />
      <details><summary>Realistic picture</summary>
        <Row label="Size"><select aria-label="Picture size" value={size} onChange={e => setSize(e.target.value)}>{SIZES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></Row>
        {size === 'own' && <>
          <Row label="Pixels wide"><NumberInput label="Pixels wide" min={16} max={16384} value={own[0]} onChange={w => setOwn([Math.round(w), own[1]])} /></Row>
          <Row label="Pixels high"><NumberInput label="Pixels high" min={16} max={16384} value={own[1]} onChange={h => setOwn([own[0], Math.round(h)])} /></Row>
        </>}
        <Row label="Quality"><Choice label="Quality" value={quality} options={QUALITIES} onChange={setQuality} /></Row>
        <button className="main" disabled={still?.state === 'working'} onClick={make}>Make picture</button>
        <p className="hint">“Clean, fast” smooths the grain away at the end, and keeps joints and veins. Compare with “Best” when a picture has to be beyond doubt, such as fine detail seen in a mirror.</p>
        <p className="hint">Taken from where the view is now. Colors, shine and tile-to-tile variation come from the material list, so they are only as true as what was entered there.</p>
      </details>
      <ModelPart key={job.id} job={job} aspect={() => innerWidth / innerHeight} />
    </div>
    {(problem || failed.length > 0) && <p className="problem note" role="alert">{problem || `Not shown, because it cannot be laid out: ${failed.join(', ')}.`}</p>}
    <div className="still" hidden={!still}>
      <div ref={paper} className="paper" hidden={still?.state !== 'working'} />
      {still?.state === 'done' && <img src={still.url} alt="Finished picture" />}
      <p role="status">
        {still?.state === 'working' && <>Working: {Math.round(still.part * 100)}%{still.left !== null && `, about ${still.left < 90 ? `${Math.ceil(still.left / 5) * 5} seconds` : `${Math.ceil(still.left / 60)} minutes`} left`} <progress value={still.part} /> <button onClick={() => stop.current?.abort()}>Stop</button></>}
        {still?.state === 'done' && <><a className="button" href={still.url} download={still.name}>Save PNG</a> <button disabled={still.kept} onClick={() => keep(still)}>{still.kept ? 'Added to the presentation' : 'Add to the presentation'}</button> <button onClick={() => setStill(null)}>Back to 3D</button></>}
        {still?.state === 'failed' && <><span className="problem">{still.why}</span> <button onClick={() => setStill(null)}>Back to 3D</button></>}
      </p>
    </div>
  </div></>;
}
