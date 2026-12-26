import type { Job, Surface } from '../core/job.ts';
import { buildSpace, type Hole, type Room, type Space } from '../core/spaces.ts';
import type { MadeRoom } from '../core/stand.ts';
import { addBehind, behindDoor, openDoors } from '../core/through.ts';
import { inches } from '../core/units.ts';
import { Choice, LengthInput, Row } from './fields.tsx';

/** A new room lies behind a doorway of a floor that is there, with the wall between them. */
export type Behind = { floor: string; door: string; wall: number; same: boolean };
const WALLS = ['front', 'back', 'left', 'right'] as const, WALL = 4.5; // in, two boards on a 2x4: a usual wall between rooms

const turnOf = (job: Job, at: Behind) => job.surfaces.find(s => s.id === at.floor)!.place.turnDeg;
const build = (job: Job, at: Behind, name: string, shape: Room) => buildSpace({ name, shape, place: { x: 0, y: 0, z: 0, turnDeg: turnOf(job, at) } }, job.surfaces.map(s => s.id));

export function startBehind(job: Job, id?: string): Behind | null {
  const all = openDoors(job), x = id === undefined ? all.find(y => y.door.next === 'tile') : all.find(y => `${y.floor.id}/${y.door.id}` === id);
  return x ? { floor: x.floor.id, door: x.door.id, wall: inches(WALL), same: x.door.next === 'tile' || x.door.next === 'unknown' } : null;
}
/** The room with the other side of the doorway in the wall that faces it, when nobody has put a door there yet. */
export function withItsDoor(job: Job, at: Behind, shape: Room): Room {
  const floor = job.surfaces.find(s => s.id === at.floor)!, door = openDoors(job).find(x => x.floor.id === at.floor && x.door.id === at.door)?.door, facing = (r: Room) => { const made = build(job, at, 'Room', r); return !made.problems.length && typeof behindDoor(floor, at.door, made.surfaces, at.wall) !== 'string'; };
  if (!door || facing(shape)) return shape;
  for (const wall of WALLS) {
    const long = wall === 'front' || wall === 'back' ? shape.width : shape.depth, width = Math.min(door.width, long), hole: Hole = { type: 'door', wall, across: (long - width) / 2, up: 0, width, height: inches(80), depth: 0, next: at.same ? 'tile' : 'unknown' }, r = { ...shape, holes: [...shape.holes, hole] };
    if (facing(r)) return r;
  }
  return shape;
}
/** The room built where it lies, and the whole job with it. */
export function builtBehind(job: Job, at: Behind, space: Space): { built: { surfaces: Surface[] }; room: MadeRoom | null; problems: string[]; notes: string[] } {
  const made = build(job, at, space.name, space.shape as Room), whole = made.problems.length ? null : addBehind(job, at, made.surfaces);
  if (whole === null || typeof whole === 'string') return { built: made, room: null, notes: made.notes, problems: whole === null ? made.problems : ['The room has no door towards that doorway. Add one under “Openings”, in the wall that faces it.'] };
  return { built: { surfaces: whole.made }, room: { surfaces: whole.surfaces, things: job.things, notes: [], problems: [] }, problems: [], notes: made.notes };
}

export function NextRoomPart({ job, at, onChange }: { job: Job; at: Behind | null; onChange: (at: Behind | null) => void }) {
  const doors = openDoors(job); if (!doors.length) return null;
  const said = doors.find(x => x.floor.id === at?.floor && x.door.id === at.door)?.door.next;
  return <><h3>Where it is in the house</h3>
    <Row label="It lies"><Choice label="It lies" value={at ? `${at.floor}/${at.door}` : ''} options={[...doors.map(x => [`${x.floor.id}/${x.door.id}`, `Behind ${x.floor.name}, ${x.door.name}`] as const), ['', 'By itself']]} onChange={id => onChange(id ? startBehind(job, id) : null)} /></Row>
    {at && <>
      <Row label="Wall between, thickness"><LengthInput label="Thickness of the wall between the rooms" units={job.units} min={0} value={at.wall} onChange={wall => onChange({ ...at, wall })} /></Row>
      {said !== 'tile' && <label className="tick"><input type="checkbox" checked={at.same} onChange={e => onChange({ ...at, same: e.target.checked })} /> The same tile runs on through it</label>}
      <p className="hint">The door towards it is under “Openings”. Move it there and the room moves with it.</p>
    </>}</>;
}
