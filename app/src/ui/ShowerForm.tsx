import { useEffect, useState } from 'react';
import { CEILING_FALL, type LowSide } from '../core/ceiling.ts';
import type { Job, Surface } from '../core/job.ts';
import { angledMiddle, angledStart, buildShower, newShower, type Shower, type Side, type Wall } from '../core/shower.ts';
import type { WalkKind } from '../install/walk.ts';
import { freePlace } from '../core/spaces.ts';
import type { MadeRoom, Standable } from '../core/stand.ts';
import { formatLength, inches } from '../core/units.ts';
import { Choice, LengthInput, NumberInput, Row, TextInput } from './fields.tsx';
import { NicheFields } from './NicheFields.tsx';
import { SpaceArt } from './SpaceArt.tsx';
import { builtIn, StandPart, startStanding } from './StandPart.tsx';

const WALLS = [['back', 'Back wall'], ['left', 'Left wall'], ['right', 'Right wall']] as const;
const SIDES = [['back', 'Back wall'], ['front', 'Entrance'], ['left', 'Left wall'], ['right', 'Right wall']] as const;

const LOW_SIDES = [['level', 'Level'], ['back', 'Slopes to the back'], ['front', 'Slopes to the entrance'], ['left', 'Slopes to the left'], ['right', 'Slopes to the right']] as const;

/** Measurements of a shower, turned into surfaces when the user is happy with them. */
export function ShowerForm({ job, onBuild, onPreview, onCancel, onWalk }: { job: Job; onBuild: (surfaces: Surface[], room?: MadeRoom | null) => void; onPreview: (surfaces: Surface[], room?: MadeRoom | null) => void; onCancel: () => void; onWalk: (kind: WalkKind) => void }) {
  const { units } = job, u = (inch: number, mm: number) => units === 'in' ? inches(inch) : mm;
  const [s, setS] = useState<Shower>(() => ({ ...newShower(units, job.rules.minFall), place: freePlace(job) }));
  const set = (patch: Partial<Shower>) => setS(resize({ ...s, ...patch }, s)), { drain, curb, bench } = s, openLeft = !s.walls.left;
  const what: Standable = { kind: 'shower', ...s }, [stand, setStand] = useState(() => startStanding(job, what));
  const { built, room, problems, notes, place } = builtIn(job, stand, what, s.place, place => buildShower({ ...s, place }, job.surfaces.map(x => x.id)));
  useEffect(() => onPreview(problems.length ? [] : built.surfaces, room), [s, stand]);
  /** Most showers in one press, for whoever wants to see tile before measuring: every size can be changed afterwards. */
  const addUsual = () => {
    const usual: Shower = { ...newShower(units, job.rules.minFall), place: s.place, height: u(96, 2400), niches: [{ wall: 'back', across: u(24, 575), up: u(42, 1050), width: u(12, 350), height: u(24, 600), depth: u(3.5, 90) }] }, what: Standable = { kind: 'shower', ...usual };
    const made = builtIn(job, startStanding(job, what), what, usual.place, place => buildShower({ ...usual, place }, job.surfaces.map(x => x.id))); onBuild(made.built.surfaces, made.room);
  };
  const drop = Math.max(0, ...built.surfaces.map(x => place.z - x.place.z));
  const size = (label: string, value: number, onChange: (mm: number) => void, name = label) => <Row label={label}><LengthInput label={name} units={units} min={1} value={value} onChange={onChange} /></Row>;

  return <div className="shower" role="form" aria-label="Shower">
    <h2>Add a shower</h2>
    {!job.surfaces.length && <button className="usual-shower" onClick={addUsual}><SpaceArt kind="shower" /><span><b>A usual shower</b><small>{units === 'in' ? '60 x 36 in, 8 ft high' : '1500 x 900 mm, 2.4 m high'}, with a curb, a niche and a drain along the back. Then choose its tile.</small></span></button>}
    <button className="by-steps" onClick={() => onWalk('shower')}>Measure step by step</button>
    <p className="hint">Measure to the backer board or pan the tile will be set on, from inside. Heights are from the edge of the floor at the entrance. It becomes ordinary surfaces, so out-of-square corners can be corrected afterwards.</p>
    <Row label="Name"><TextInput label="Shower name" value={s.name} onChange={name => set({ name })} /></Row>
    <Row label="Shape"><Choice label="Shower shape" value={s.angled ? 'neo' : 'square'} options={[['square', 'Rectangle'], ['neo', 'Neo-angle']]} onChange={v => {
      if (v === 'square') { setS({ ...s, angled: null, walls: { back: true, left: true, right: true }, width: u(60, 1500), depth: u(36, 900), drain: { type: 'linear', along: 'back', length: u(60, 1500), width: u(2.5, 65) } }); return; }
      const walls = { back: true, left: true, right: false }, width = u(38, 965), depth = width, angled = { side: angledStart(depth, units), front: angledStart(width, units) };
      setS(centered({ ...s, width, depth, walls, angled, bench: null, curb: s.curb ?? { height: u(4, 100), width: u(5, 125) } }, u(4, 100)));
    }} /></Row>
    {s.angled && <Row label="Corner"><Choice label="Corner it stands in" value={openLeft ? 'right' : 'left'} options={[['left', 'Left'], ['right', 'Right']]} onChange={v => { const next = { ...s, walls: { back: true, left: v === 'left', right: v === 'right' } }; setS(drain.type === 'point' ? { ...next, drain: { ...drain, fromLeft: s.width - drain.fromLeft } } : drain.along === 'back' ? next : { ...next, drain: { ...drain, along: v } }); }} /></Row>}
    {size('Width', s.width, width => set({ width }), 'Shower width')}
    {size('Depth', s.depth, depth => set({ depth }), 'Shower depth')}
    {s.angled && <>{size('Straight at the front', s.angled.front, front => set({ angled: { ...s.angled!, front } }), 'Front run')}{size('Straight at the side', s.angled.side, side => set({ angled: { ...s.angled!, side } }), 'Side run')}
      <p className="hint">Width and depth are those of the two walls, to the inside of the curb. The straight parts are the floor beside the entrance, from each wall to where the slant starts. The entrance is {formatLength(Math.hypot(s.width - s.angled.front, s.depth - s.angled.side), units)} along the floor.</p></>}
    {size('Tile up to', s.height, height => set({ height }), 'Shower height')}
    <label className="tick"><input type="checkbox" checked={!!s.ceiling} onChange={e => set({ ceiling: e.target.checked ? { towards: null, perFoot: CEILING_FALL } : null })} /> Tile the ceiling</label>
    {s.ceiling && <><Row label="Ceiling"><Choice label="Ceiling" value={s.ceiling.towards ?? 'level'} options={LOW_SIDES} onChange={v => set({ ceiling: { ...s.ceiling!, towards: v === 'level' ? null : v as LowSide } })} /></Row>
      {s.ceiling.towards && (units === 'in' ? <Row label="Slope, in per foot"><NumberInput label="Ceiling fall" unit=" in" min={0} max={12} value={s.ceiling.perFoot} onChange={perFoot => set({ ceiling: { ...s.ceiling!, perFoot } })} /></Row>
        : <Row label="Slope"><NumberInput label="Ceiling fall" unit="%" min={0} max={100} value={+(s.ceiling.perFoot / 0.12).toFixed(2)} onChange={v => set({ ceiling: { ...s.ceiling!, perFoot: v * 0.12 } })} /></Row>)}
      <p className="hint">“Tile up to” is then the height of the ceiling at its low side. The boards go on joists; say which way they run under Cutting.</p></>}
    {!s.angled && WALLS.map(([w, words]) => <label key={w} className="tick"><input type="checkbox" checked={s.walls[w]} onChange={e => set({ walls: { ...s.walls, [w]: e.target.checked }, ...curb && w !== 'back' && !e.target.checked ? { curb: { ...curb, round: { ...curb.round, [w]: true } } } : {} })} /> {words}</label>)}
    <h3>Floor and drain</h3>
    <Row label="Drain"><Choice label="Drain" value={drain.type} options={[['linear', 'Linear'], ['point', 'Square or round']]}
      onChange={type => type === 'point' && s.angled ? setS(centered(s, u(4, 100))) : set({ drain: type === 'linear' ? { type, along: 'back', length: side(s, 'back'), width: u(2.5, 65) } : { type, fromLeft: s.width / 2, fromBack: s.depth / 2, size: u(4, 100) } })} /></Row>
    {drain.type === 'linear' ? <>
      <Row label="Along the"><Choice label="Drain along" value={drain.along} options={s.angled ? SIDES.filter(([w]) => w === 'back' || w === (openLeft ? 'right' : 'left')) : SIDES} onChange={along => set({ drain: { ...drain, along, length: side(s, along) } })} /></Row>
      {size('Length', drain.length, length => set({ drain: { ...drain, length } }), 'Drain length')}
      {size('Width', drain.width, width => set({ drain: { ...drain, width } }), 'Drain width')}
    </> : <>
      {size('Middle, from left', drain.fromLeft, fromLeft => set({ drain: { ...drain, fromLeft } }), 'Drain from left')}
      {size('Middle, from back', drain.fromBack, fromBack => set({ drain: { ...drain, fromBack } }), 'Drain from back')}
      {size('Size', drain.size, n => set({ drain: { ...drain, size: n } }), 'Drain size')}
    </>}
    <Row label="Slope"><NumberInput label="Fall" unit="%" min={0} max={20} value={s.fall} onChange={fall => set({ fall })} /></Row>
    <p className="hint">2% is about 1/4 in per foot. Secondary sources quote it as the least allowed by section P2709 of the International Residential Code. That was not checked in the code itself, so confirm the figure that applies to you.</p>
    <h3>Curb, bench and niches</h3>
    <label className="tick"><input type="checkbox" checked={curb !== null} onChange={e => set({ curb: e.target.checked ? { height: u(4, 100), width: u(5, 125), round: { left: !s.walls.left, right: !s.walls.right } } : null })} /> Curb at the entrance</label>
    {curb && <>{size('Height', curb.height, height => set({ curb: { ...curb, height } }), 'Curb height')}{size('Thickness', curb.width, width => set({ curb: { ...curb, width } }), 'Curb thickness')}
      {(['left', 'right'] as const).filter(w => !s.angled && !s.walls[w] && bench?.along !== w).map(w => <label key={w} className="tick"><input type="checkbox" checked={!!curb.round?.[w]} onChange={e => set({ curb: { ...curb, round: { ...curb.round, [w]: e.target.checked } } })} /> Curb along the open {w} side too</label>)}</>}
    {s.angled ? <p className="hint">A corner seat can be added once the shower is there.</p> : <Row label="Bench"><Choice label="Bench" value={bench?.along ?? 'none'} options={[['none', 'None'], ...WALLS]}
      onChange={v => set({ bench: v === 'none' ? null : { depth: u(15, 380), height: u(18, 460), ...bench, along: v as Wall } })} /></Row>}
    {bench && <>{size('Depth', bench.depth, depth => set({ bench: { ...bench, depth } }), 'Bench depth')}{size('Seat height', bench.height, height => set({ bench: { ...bench, height } }))}</>}
    <NicheFields job={job} niches={s.niches} onChange={niches => set({ niches })} />
    <StandPart job={job} stand={stand} space={what} onChange={setStand} />
    {!stand && <><h3>Its place</h3>
    <p className="hint">The back left corner, at the height of the floor at the entrance.</p>
    {([['x', 'Along'], ['y', 'Back'], ['z', 'Up']] as const).map(([k, words]) => <Row key={k} label={words}><LengthInput label={`Shower ${k}`} units={units} value={s.place[k]} onChange={v => set({ place: { ...s.place, [k]: v } })} /></Row>)}
    <Row label="Turned"><NumberInput label="Shower turned" unit="°" value={s.place.turnDeg} onChange={turnDeg => set({ place: { ...s.place, turnDeg } })} /></Row></>}
    {problems.map(p => <p key={p} className="problem" role="alert">{p}</p>)}
    {notes.map(n => <p key={n} className="caution">{n}</p>)}
    {built.surfaces.length > 0 && <p>The floor slopes {built.falls[0].toFixed(1)}%{built.falls[1] > built.falls[0] + 0.05 ? ` to ${built.falls[1].toFixed(1)}%` : ''} towards the drain{drop > 0.5 ? `, which is ${formatLength(drop, units)} below its edge at the entrance` : ''}.</p>}
    {/* In sight at all times: most of the form is right as it is offered. */}<div className="form-end"><button className="main" disabled={problems.length > 0} onClick={() => onBuild(built.surfaces, room)}>Add {built.surfaces.length} surfaces</button> <button onClick={onCancel}>Cancel</button></div>
  </div>;
}

/** Length of the side of the floor a linear drain runs along. */
const side = ({ width, depth, bench }: Shower, along: Side): number => along === 'back' || along === 'front'
  ? width - (bench && bench.along !== 'back' ? bench.depth : 0) : depth - (bench?.along === 'back' ? bench.depth : 0);
/** With the drain as far from the walls as from the slanted entrance. */
const centered = (s: Shower, size: number): Shower => { const at = angledMiddle({ ...s, angled: s.angled! }); return { ...s, drain: { type: 'point', fromLeft: s.walls.left ? at : s.width - at, fromBack: at, size: s.drain.type === 'point' ? s.drain.size : size } }; };
/** Whether the drain still lies where the app put it. */
const isCentered = (s: Shower): boolean => { const d = s.drain; if (!s.angled || d.type !== 'point') return false; const c = centered(s, d.size).drain; return c.type === 'point' && Math.abs(c.fromLeft - d.fromLeft) + Math.abs(c.fromBack - d.fromBack) < 0.1; };
/** Keeps a drain that ran from wall to wall doing so when the shower changes size. */
const resize = (next: Shower, was: Shower): Shower => next.angled && next.drain === was.drain && isCentered(was) && next.angled.front < next.width && next.angled.side < next.depth ? centered(next, 0) : next.drain.type === 'linear' && next.drain === was.drain && was.drain.length === side(was, next.drain.along)
  ? { ...next, drain: { ...next.drain, length: side(next, next.drain.along) } } : next;
