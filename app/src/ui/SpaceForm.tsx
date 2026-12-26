import { useEffect, useState } from 'react';
import type { Job, Surface } from '../core/job.ts';
import { buildSpace, freePlace, MANTEL, newShape, SPACES, type Hole, type Room, type Shape, type Space, type WallName } from '../core/spaces.ts';
import { canStand, type MadeRoom } from '../core/stand.ts';
import { formatLength, inches } from '../core/units.ts';
import type { WalkKind } from '../install/walk.ts';
import { Choice, LengthInput, NumberInput, Row, TextInput } from './fields.tsx';
import { builtIn, StandPart, startStanding } from './StandPart.tsx';

/** Percent, about 1/4 in per foot: a usual start for a patio, our own choice and not from a standard. */
const PATIO_FALL = 2;
const WALLS: readonly (readonly [WallName, string])[] = [['back', 'Back wall'], ['left', 'Left wall'], ['right', 'Right wall'], ['front', 'Front wall']];
const HOLES = [['window', 'Window'], ['door', 'Door'], ['outlet', 'Outlet or switch']] as const;
const HELP: Record<Shape['kind'], string> = {
  backsplash: 'Heights are from the counter. A window or outlet is measured from the left end of its wall.',
  room: 'The floor, and tile on any of its walls. Sizes are between the bare walls. For a floor of another shape, use “Draw outline”, then “Add walls round it”.',
  fireplace: 'Heights are from the floor. The hearth is centered under the fireplace.',
  tub: 'Heights are from the floor. For a shower with a tiled floor, use “Add shower”.',
  steps: 'Measured before tile, from the edge of one step to the edge of the next.',
  block: 'For a freestanding mural panel, a column, a half wall or the outside of an island.',
};

/** Measurements of a space, turned into surfaces when the user is happy with them. */
export function SpaceForm({ job, kind: start = 'backsplash', onBuild, onPreview, onCancel, onWalk }: { job: Job; /** What it starts as. */ kind?: Shape['kind'] | 'patio'; onBuild: (surfaces: Surface[], room?: MadeRoom | null) => void; onPreview: (surfaces: Surface[], room?: MadeRoom | null) => void; onCancel: () => void; onWalk: (kind: WalkKind) => void }) {
  const { units } = job, u = (inch: number, mm: number) => units === 'in' ? inches(inch) : mm;
  const [space, setSpace] = useState<Space>(() => start === 'patio' ? { name: 'Patio', place: freePlace(job), shape: { ...newShape('room', units) as Room, width: u(192, 4800), depth: u(144, 3600), outdoors: true, fall: PATIO_FALL } }
    : { name: SPACES.find(([k]) => k === start)![1], place: freePlace(job), shape: newShape(start, units) });
  const s = space.shape, ids = job.surfaces.map(x => x.id), [stand, setStand] = useState(() => canStand(s) ? startStanding(job, s) : null);
  const { built, room, problems, notes } = canStand(s) ? builtIn(job, stand, s, space.place, place => buildSpace({ ...space, place }, ids)) : builtIn(job, null, null!, space.place, () => buildSpace(space, ids));
  useEffect(() => onPreview(problems.length ? [] : built.surfaces, room), [space, stand]);
  const put = <T extends Shape>(shape: T) => setSpace({ ...space, shape });
  const size = (label: string, value: number, onChange: (mm: number) => void, name = label, min = 1) => <Row key={name} label={label}><LengthInput label={name} units={units} min={min} value={value} onChange={onChange} /></Row>;
  const tick = (label: string, checked: boolean, onChange: (on: boolean) => void) => <label key={label} className="tick"><input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} /> {label}</label>;
  const pick = (kind: Shape['kind']) => { const names = SPACES.map(([, words]) => words as string), shape = newShape(kind, units); setStand(canStand(shape) ? startStanding(job, shape) : null); setSpace({ ...space, shape, name: names.includes(space.name) ? SPACES.find(([k]) => k === kind)![1] : space.name }); };

  const holes = (list: Hole[], walls: readonly (readonly [WallName, string])[], from: string, onChange: (holes: Hole[]) => void, /** Where doors can be: in a room also in walls without tile. */ ways = walls) => {
    const set = (i: number, patch: Partial<Hole>) => onChange(list.map((h, k) => k === i ? { ...h, ...patch } : h));
    const add = (type: Hole['type']) => onChange([...list, { wall: (type === 'door' ? ways : walls)[0]?.[0] ?? 'back', type, depth: 0, across: u(24, 600),
      ...{ window: { up: u(6, 150), width: u(24, 600), height: u(36, 900) }, door: { up: 0, width: u(32, 800), height: u(80, 2000) }, outlet: { up: u(5, 125), width: u(2.25, 57), height: u(3.75, 95) } }[type] }]);
    return <><h3>Openings</h3>
      {list.map((h, i) => { const n = `Opening ${i + 1}`; return <details key={i} open><summary>{HOLES.find(([t]) => t === h.type)![1]}</summary>
        <Row label="In the"><Choice label={`${n} wall`} value={h.wall} options={h.type === 'door' ? ways : walls} onChange={wall => set(i, { wall })} /></Row>
        {size('From left', h.across, across => set(i, { across }), `${n} from left`, 0)}
        {h.type !== 'door' && size(from, h.up, up => set(i, { up }), `${n} up`, 0)}
        {size('Width', h.width, width => set(i, { width }), `${n} width`)}{walls.some(([w]) => w === h.wall) && size('Height', h.height, height => set(i, { height }), `${n} height`)}
        {h.type !== 'outlet' && walls.some(([w]) => w === h.wall) && size('Tiled inside, depth', h.depth, depth => set(i, { depth }), `${n} depth`, 0)}
        <button className="remove" onClick={() => onChange(list.filter((_, k) => k !== i))}>Remove it</button>
      </details>; })}
      {HOLES.map(([t, words]) => <button key={t} disabled={!(t === 'door' ? ways : walls).length} onClick={() => add(t)}>Add {words.toLowerCase()}</button>)}</>;
  };

  return <div className="shower" role="form" aria-label="Space">
    <h2>Add a space</h2>
    <Row label="Kind"><Choice label="Space kind" value={s.kind} options={SPACES} onChange={pick} /></Row>
    {(s.kind === 'tub' || s.kind === 'backsplash' || s.kind === 'room') && <button className="main by-steps" onClick={() => onWalk(s.kind as WalkKind)}>Measure step by step</button>}
    <p className="hint">{HELP[s.kind]} It becomes ordinary surfaces, so what is out of square can be corrected afterwards.</p>
    <Row label="Name"><TextInput label="Space name" value={space.name} onChange={name => setSpace({ ...space, name })} /></Row>
    {s.kind === 'backsplash' && <>
      {size('Width', s.width, width => put({ ...s, width }))}{size('Height', s.height, height => put({ ...s, height }))}
      {size('Counter height', s.counter, counter => put({ ...s, counter }), 'Counter height', 0)}
      {size('On the left wall', s.left, left => put({ ...s, left }), 'On the left wall', 0)}{size('On the right wall', s.right, right => put({ ...s, right }), 'On the right wall', 0)}
      {tick('Another height behind the range or sink', s.range !== null, on => put({ ...s, range: on ? { across: Math.max(0, s.width / 2 - u(15, 380)), width: Math.min(s.width, u(30, 760)), top: u(30, 750), below: 0 } : null }))}
      {s.range && ((r: NonNullable<typeof s.range>) => <>{size('From left', r.across, across => put({ ...s, range: { ...r, across } }), 'Range from left', 0)}{size('Width', r.width, width => put({ ...s, range: { ...r, width } }), 'Range width')}
        {size('Height', r.top, top => put({ ...s, range: { ...r, top } }), 'Range height')}{size('Below the counter', r.below, below => put({ ...s, range: { ...r, below } }), 'Below the counter', 0)}</>)(s.range)}
      {tick('The counter is tiled too', s.top !== null, on => put({ ...s, top: on ? u(25, 635) : null }))}
      {s.top !== null && size('Counter depth', s.top, top => put({ ...s, top }))}
      {holes(s.holes, WALLS.filter(([w]) => w === 'back' || w === 'left' && s.left || w === 'right' && s.right), 'Above the counter', list => put({ ...s, holes: list }))}
    </>}
    {s.kind === 'room' && <>
      {size('Width', s.width, width => put({ ...s, width }))}{size('Depth', s.depth, depth => put({ ...s, depth }))}
      <h3>Tile on the walls</h3>
      {WALLS.map(([w, words]) => tick(words, s.walls[w], on => { const { fall: _, ...rest } = s; put({ ...on ? rest : s, walls: { ...s.walls, [w]: on } }); }))}
      {Object.values(s.walls).some(Boolean) && size('Tile up to', s.height, height => put({ ...s, height }))}
      <h3>Shape</h3>
      <Row label="Leave out"><Choice label="Leave out" value={s.notch?.corner ?? 'none'} options={[['none', 'Nothing'], ['back-left', 'Back left corner'], ['back-right', 'Back right corner'], ['front-left', 'Front left corner'], ['front-right', 'Front right corner']]}
        onChange={c => put({ ...s, notch: c === 'none' ? null : { width: u(36, 900), depth: u(24, 600), ...s.notch, corner: c } })} /></Row>
      {s.notch && ((c: NonNullable<typeof s.notch>) => <>{size('Its width', c.width, width => put({ ...s, notch: { ...c, width } }), 'Left out width')}{size('Its depth', c.depth, depth => put({ ...s, notch: { ...c, depth } }), 'Left out depth')}</>)(s.notch)}
      {tick('Outdoors', s.outdoors, outdoors => { const { fall: _, ...rest } = s; put({ ...rest, outdoors, ...outdoors && !Object.values(s.walls).some(Boolean) ? { fall: PATIO_FALL } : {} }); })}
      {s.outdoors && !Object.values(s.walls).some(Boolean) && <Row label="Falls to the front"><NumberInput label="Falls to the front" unit="%" min={0} max={20} value={s.fall ?? 0} onChange={fall => put({ ...s, fall })} /></Row>}
      {(!s.outdoors || Object.values(s.walls).some(Boolean)) && holes(s.holes, WALLS.filter(([w]) => s.walls[w]), 'Above the floor', list => put({ ...s, holes: list }), WALLS)}
      {s.holes.some(h => h.type === 'door') && <p className="hint">What lies past each door, and the strip that goes there, are asked under Setting once the floor is tiled.</p>}
    </>}
    {s.kind === 'fireplace' && ((o: typeof s.opening) => <>
      {size('Width', s.width, width => put({ ...s, width }))}{size('Tile up to', s.height, height => put({ ...s, height }))}
      {size('Stands out from the wall', s.projection, projection => put({ ...s, projection }), 'Stands out', 0)}
      <h3>Firebox opening</h3>
      {size('From left', o.across, across => put({ ...s, opening: { ...o, across } }), 'Firebox from left', 0)}{size(s.hearth ? 'Above the hearth' : 'Above the floor', o.up, up => put({ ...s, opening: { ...o, up } }), 'Firebox up', 0)}
      {size('Width', o.width, width => put({ ...s, opening: { ...o, width } }), 'Firebox width')}{size('Height', o.height, height => put({ ...s, opening: { ...o, height } }), 'Firebox height')}
      {size('Tiled inside, depth', o.depth, depth => put({ ...s, opening: { ...o, depth } }), 'Firebox depth', 0)}
      <h3>Hearth and mantel</h3>
      {tick('Tiled hearth', s.hearth !== null, on => put({ ...s, hearth: on ? { width: s.width, depth: u(20, 500), height: 0 } : null }))}
      {s.hearth && ((h: NonNullable<typeof s.hearth>) => <>{size('Width', h.width, width => put({ ...s, hearth: { ...h, width } }), 'Hearth width')}{size('Depth', h.depth, depth => put({ ...s, hearth: { ...h, depth } }), 'Hearth depth')}{size('Raised by', h.height, height => put({ ...s, hearth: { ...h, height } }), 'Hearth height', 0)}</>)(s.hearth)}
      {tick('Mantel', s.mantel !== null, on => put({ ...s, mantel: on ? { width: s.width, height: u(4, 100), up: (s.hearth?.height ?? 0) + o.up + o.height + u(12, 300) } : null }))}
      {s.mantel && ((m: NonNullable<typeof s.mantel>) => <>{size('Width', m.width, width => put({ ...s, mantel: { ...m, width } }), 'Mantel width')}{size('Thickness', m.height, height => put({ ...s, mantel: { ...m, height } }), 'Mantel thickness')}{size('Underside at', m.up, up => put({ ...s, mantel: { ...m, up } }), 'Mantel up')}{size('Stands out', m.depth ?? inches(MANTEL), depth => put({ ...s, mantel: { ...m, depth } }), 'Mantel depth')}
        <p className="hint">Wider than the tile is fine. With its underside at {formatLength(s.height, units)} or higher it sits on top of the tile.</p></>)(s.mantel)}
    </>)(s.opening)}
    {s.kind === 'tub' && <>
      {size('Tub length', s.width, width => put({ ...s, width }))}{size('Tub width', s.depth, depth => put({ ...s, depth }))}{size('Rim height', s.rim, rim => put({ ...s, rim }))}
      {size('Tile up to', s.height, height => put({ ...s, height }))}
      {(['back', 'left', 'right'] as const).map(w => tick(WALLS.find(([x]) => x === w)![1], s.walls[w], on => put({ ...s, walls: { ...s.walls, [w]: on } })))}
      {size('Past the tub', s.past, past => put({ ...s, past }), 'Past the tub', 0)}
      {tick('The front of the tub is tiled', s.apron, apron => put({ ...s, apron }))}
      {s.niches.map((n, i) => { const set = (patch: Partial<typeof n>) => put({ ...s, niches: s.niches.map((x, k) => k === i ? { ...x, ...patch } : x) }); return <details key={i} open><summary>Niche {i + 1}</summary>
        <Row label="In the"><Choice label={`Niche ${i + 1} wall`} value={n.wall} options={[['back', 'Back wall'], ['left', 'Left wall'], ['right', 'Right wall']]} onChange={wall => set({ wall })} /></Row>
        {([['across', 'From left'], ['up', 'Up'], ['width', 'Width'], ['height', 'Height'], ['depth', 'Depth']] as const).map(([k, words]) => size(words, n[k], v => set({ [k]: v }), `Niche ${i + 1} ${k}`))}
        <button className="remove" onClick={() => put({ ...s, niches: s.niches.filter((_, k) => k !== i) })}>Remove niche</button></details>; })}
      <button onClick={() => put({ ...s, niches: [...s.niches, { wall: 'back', across: u(24, 575), up: u(44, 1100), width: u(12, 350), height: u(12, 300), depth: u(3.5, 90) }] })}>Add niche</button>
    </>}
    {s.kind === 'steps' && <>
      {size('Width', s.width, width => put({ ...s, width }))}
      <Row label="Steps up"><NumberInput label="Steps up" min={1} max={40} value={s.rises?.length ?? s.count} onChange={v => { const n = Math.min(40, Math.max(1, Math.round(v))); put({ ...s, count: n, ...s.rises ? { rises: Array.from({ length: n }, (_, i) => s.rises![i] ?? s.rise) } : {} }); }} /></Row>
      {tick('Each step measured', !!s.rises, on => { const { rises, ...rest } = s; put(on ? { ...rest, rises: Array.from({ length: s.count }, () => s.rise) } : rest); })}
      {s.rises ? s.rises.map((r, i) => size(`Step ${i + 1} rises`, r, v => put({ ...s, rises: s.rises!.map((x, k) => k === i ? v : x) }))) : size('Each rises', s.rise, rise => put({ ...s, rise }))}{size('Tread depth', s.tread, tread => put({ ...s, tread }))}{size('Landing on top', s.landing, landing => put({ ...s, landing }), 'Landing on top', 0)}
      <Row label="Treads fall"><NumberInput label="Treads fall" unit="%" min={0} max={20} value={s.fall} onChange={fall => put({ ...s, fall })} /></Row>
      {tick('Left side is open and tiled', !!s.sides?.left, left => put({ ...s, sides: { left, right: !!s.sides?.right } }))}{tick('Right side is open and tiled', !!s.sides?.right, right => put({ ...s, sides: { left: !!s.sides?.left, right } }))}
      {tick('Outdoors', s.outdoors, outdoors => put({ ...s, outdoors }))}
    </>}
    {s.kind === 'block' && <>
      {size('Width', s.width, width => put({ ...s, width }))}{size('Thickness', s.depth, depth => put({ ...s, depth }))}{size('Height', s.height, height => put({ ...s, height }))}{size('Off the floor', s.up, up => put({ ...s, up }), 'Off the floor', 0)}
      <h3>Tiled faces</h3>
      {([['front', 'Front'], ['back', 'Back'], ['left', 'Left side'], ['right', 'Right side'], ['top', 'Top']] as const).map(([f, words]) => tick(words, s.faces[f], on => put({ ...s, faces: { ...s.faces, [f]: on } })))}
    </>}
    {canStand(s) && <StandPart job={job} stand={stand} space={s} onChange={setStand} />}
    {!(canStand(s) && stand) && <><h3>Its place</h3>
    <p className="hint">{s.kind === 'room' || s.kind === 'tub' || s.kind === 'backsplash' ? 'The back left corner, at the height of the floor.' : 'The front left corner, at the height of the floor.'}</p>
    {([['x', 'Along'], ['y', 'Back'], ['z', 'Up']] as const).map(([k, words]) => size(words, space.place[k], v => setSpace({ ...space, place: { ...space.place, [k]: v } }), `Space ${k}`, -1e5))}
    <Row label="Turned"><NumberInput label="Space turned" unit="°" value={space.place.turnDeg} onChange={turnDeg => setSpace({ ...space, place: { ...space.place, turnDeg } })} /></Row></>}
    {problems.map(p => <p key={p} className="problem" role="alert">{p}</p>)}
    {notes.map(n => <p key={n} className="caution">{n}</p>)}
    <button className="main" disabled={problems.length > 0} onClick={() => onBuild(built.surfaces, room)}>Add {built.surfaces.length} {built.surfaces.length === 1 ? 'surface' : 'surfaces'}</button> <button onClick={onCancel}>Cancel</button>
  </div>;
}

/** Adds walls round a floor of any shape. */
export function WallsRound({ job, onAdd }: { job: Job; onAdd: (height: number) => void }) {
  const [height, setHeight] = useState(job.units === 'in' ? inches(48) : 1200);
  return <><Row label="Wall tile up to"><LengthInput label="Wall tile up to" units={job.units} min={1} value={height} onChange={setHeight} /></Row><button onClick={() => onAdd(height)}>Add walls round it</button></>;
}
