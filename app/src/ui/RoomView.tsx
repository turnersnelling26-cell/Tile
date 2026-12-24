import { useEffect, useRef, useState, type ReactNode } from 'react';
import { newId, type Job, type Lamp, type Lighting } from '../core/job.ts';
import { bounds } from '../core/geometry.ts';
import { toRoom } from '../core/surface.ts';
import { inches, tidy } from '../core/units.ts';
import { straightOn, wholeRoom, type Look } from '../view/camera.ts';
import { LiveView } from '../view/live.ts';
import { keptPicture } from '../view/keep.ts';
import { QUALITIES, QUALITY, type QualityKey } from '../view/quality.ts';
import { renderStill } from '../view/still.ts';
import ThingsPart from './ThingsPart.tsx';
import { Choice, LengthInput, NumberInput, Row, TextInput } from './fields.tsx';

const SIZES = [['1920x1080', 'Full HD, 1920 × 1080'], ['3840x2160', '4K, 3840 × 2160'], ['2160x2700', 'Portrait, 2160 × 2700'], ['own', 'Another size']] as const;
type Still = { state: 'working'; part: number; /** Seconds, once it can be judged. */ left: number | null } | { state: 'done'; url: string; name: string; png: Blob; look: Look; walls: boolean; of: Job; kept: boolean } | { state: 'failed'; why: string };

/** The job in 3D, with its saved cameras, its lighting, and still pictures. */
export default function RoomView({ job, shown, surfaceId, onSurface, onFixtures, onEdit, children }: { job: Job; /** The job with what is being tried on, or the job itself. */ shown: Job; surfaceId: string; /** A surface was clicked. */ onSurface: (id: string) => void; /** What stands at the top left: the chosen surface and what it wears. */ children: ReactNode; onFixtures: () => void; onEdit: (patch: Partial<Job>) => void }) {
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
  useEffect(() => { setFailed(live.current!.show(shown, walls)); }, [shown.surfaces, shown.materials, shown.layers, shown.lighting, shown.things, walls]);
  // The chosen surface has a line round it from when one is first chosen here, so a saved view opens clean.
  const first = useRef(surfaceId), [marking, setMarking] = useState(false);
  useEffect(() => { if (surfaceId !== first.current) setMarking(true); }, [surfaceId]);
  useEffect(() => { live.current!.onSurface = id => { if (id) onSurface(id); setMarking(id !== null); }; live.current!.mark(marking ? surfaceId : null); });
  const url = still?.state === 'done' ? still.url : '';
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const go = (make: (aspect: number) => Look) => live.current!.look(make(live.current!.aspect));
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
  const make = async () => {
    const [width, height] = size === 'own' ? own : size.split('x').map(Number), look = live.current!.current();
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

  return <div className="room">
    <canvas ref={canvas} className="live" aria-label="3D view" />
    {!problem && <p className="loading">Building the 3D view</p>}
    <div className="wearing" role="group" aria-label="The chosen surface" title="Click a surface in the room to choose it">{children}</div>
    <div className="views" role="group" aria-label="Views">
      <button onClick={() => go(a => wholeRoom(job, a))}>Whole room</button>
      {surface && <button onClick={() => go(a => straightOn(surface, a))}>Straight on: {surface.name}</button>}
      {job.views.map(v => <span key={v.id} className="saved"><button onClick={() => go(() => v)}>{v.name}</button>
        <button aria-label={`Remove view ${v.name}`} onClick={() => onEdit({ views: job.views.filter(x => x !== v) })}>×</button></span>)}
      <form onSubmit={e => { e.preventDefault(); saveView(); }}><input aria-label="View name" placeholder="Name this view" value={name} onChange={e => setName(e.target.value)} /><button>Save view</button></form>
      <label className="check"><input type="checkbox" checked={walls} onChange={e => setWalls(e.target.checked)} /> Plain walls and floor around the job</label>
    </div>
    <div className="panels">
      <details><summary>Light</summary>
        <Row label="Daylight, lux"><NumberInput label="Daylight" min={0} max={200000} value={job.lighting.daylight} onChange={daylight => light({ daylight })} /></Row>
        <Row label="Comes from"><NumberInput label="Daylight from" unit="°" value={job.lighting.daylightFromDeg} onChange={daylightFromDeg => light({ daylightFromDeg })} /></Row>
        <Row label="Brightness"><NumberInput label="Brightness" min={0.05} max={20} value={job.lighting.brightness} onChange={brightness => light({ brightness })} /></Row>
        <Row label="White looks neutral at"><NumberInput label="White balance" unit=" K" min={2000} max={10000} value={job.lighting.whiteBalance} onChange={whiteBalance => light({ whiteBalance })} /></Row>
        {job.lighting.lamps.map(l => <details key={l.id}><summary>{l.name}</summary>
          <Row label="Name"><TextInput label="Light name" value={l.name} onChange={n => lamp(l.id, { name: n })} /></Row>
          <Row label="Lumens"><NumberInput label="Lumens" min={0} max={1e6} value={l.lumens} onChange={lumens => lamp(l.id, { lumens })} /></Row>
          <Row label="Color"><NumberInput label="Light color" unit=" K" min={1700} max={20000} value={l.kelvin} onChange={kelvin => lamp(l.id, { kelvin })} /></Row>
          {(['x', 'y', 'z'] as const).map(k => <Row key={k} label={{ x: 'Along', y: 'Back', z: 'Up' }[k]}><LengthInput label={`Light ${k}`} units={units} value={l.at[k]} onChange={v => lamp(l.id, { at: { ...l.at, [k]: v } })} /></Row>)}
          <Row label="Length"><LengthInput label="Light length" units={units} min={1} value={l.size[0]} onChange={v => lamp(l.id, { size: [Math.min(v, 1e4), l.size[1]] })} /></Row>
          <Row label="Width"><LengthInput label="Light width" units={units} min={1} value={l.size[1]} onChange={v => lamp(l.id, { size: [l.size[0], Math.min(v, 1e4)] })} /></Row>
          <Row label="Turned"><NumberInput label="Light turned" unit="°" value={l.turnDeg} onChange={turnDeg => lamp(l.id, { turnDeg })} /></Row>
          <button className="remove" onClick={() => light({ lamps: job.lighting.lamps.filter(x => x !== l) })}>Remove light</button>
        </details>)}
        <button onClick={addLamp}>Add light</button>
        <p className="hint">Lights shine straight down. The live view has no shadows; pictures do.</p>
      </details>
      <ThingsPart onFixtures={onFixtures} job={job} surface={surface} chosen={chosen} onChoose={setChosen} onEdit={onEdit} />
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
  </div>;
}
