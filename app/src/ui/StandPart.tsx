import type { Place } from '../core/build.ts';
import type { Job, Surface, Thing } from '../core/job.ts';
import type { WallName } from '../core/spaces.ts';
import { floorsToStandOn, FREE_WALL, freeWalls, placeIn, standIn, wallOf, type MadeRoom, type Stand, type Standable } from '../core/stand.ts';
import { withThings } from '../core/things.ts';
import { formatLength } from '../core/units.ts';
import { Choice, LengthInput, Row } from './fields.tsx';

export type Standing = Stand & { draw: boolean };
const WALLS: readonly (readonly [WallName, string])[] = [['back', 'Back wall'], ['left', 'Left wall'], ['right', 'Right wall'], ['front', 'Front wall']];

/** Where a new space starts when the job has a room: against the wall it just fits, or else the first one that is long enough. */
export function startStanding(job: Job, s: Standable, floor = floorsToStandOn(job)[0]?.id): Standing | null {
  const f = job.surfaces.find(x => x.id === floor); if (!f) return null;
  const walls = WALLS.map(([w]) => ({ w, length: wallOf(f, w)?.length ?? 0 })), wall = (walls.find(x => Math.abs(x.length - s.width) < 1) ?? walls.find(x => x.length >= s.width) ?? walls[0]).w;
  return { floor: f.id, wall, across: null, draw: true };
}

type Made = { surfaces: Surface[]; problems: string[]; notes: string[]; things?: Thing[] };
/** A space built where it stands, and what the room then looks like. */
export function builtIn<T extends Made>(job: Job, stand: Standing | null, s: Standable, by: Place, build: (place: Place) => T): { built: T; room: MadeRoom | null; problems: string[]; notes: string[]; place: Place } {
  const spot = stand && placeIn(job, stand, s), place = spot?.place ?? by, built = build(place);
  const room = stand && spot?.place && !built.problems.length ? standIn(job, stand, s, place, built.surfaces, stand.draw, built.things) : !built.problems.length && built.things ? { surfaces: [...job.surfaces, ...built.surfaces], things: withThings(job.things, built.things), notes: [], problems: [] } : null;
  return { built, room, place, problems: [...spot?.problem ? [spot.problem] : [], ...built.problems, ...room?.problems ?? []], notes: [...room?.notes ?? [], ...built.notes] };
}

/** “It stands”: by itself, or against a wall of a room that is there. */
export function StandPart({ job, stand, space, onChange }: { job: Job; stand: Standing | null; space: Standable; onChange: (stand: Standing | null) => void }) {
  const floors = floorsToStandOn(job); if (!floors.length) return null;
  const free = stand ? freeWalls(job, stand, space) : [], floor = floors.find(f => f.id === stand?.floor), long = floor && stand ? wallOf(floor, stand.wall)?.length : undefined;
  return <><h3>Where it is in the room</h3>
    <Row label="It stands"><Choice label="It stands" value={stand?.floor ?? ''} options={[...floors.map(f => [f.id, `On ${f.name}`] as const), ['', 'By itself']]} onChange={id => onChange(id ? startStanding(job, space, id) : null)} /></Row>
    {stand && <>
      <Row label="Against the"><Choice label="Against the" value={stand.wall} options={WALLS.filter(([w]) => floor && wallOf(floor, w))} onChange={wall => onChange({ ...stand, wall, across: null })} /></Row>
      {long !== undefined && long - space.width > 1 && <Row label="From the left end"><LengthInput label="From the left end of the wall" units={job.units} min={0} value={stand.across ?? (space.kind === 'shower' || space.kind === 'tub' ? 0 : (long - space.width) / 2)} onChange={across => onChange({ ...stand, across })} /></Row>}
      {free.length > 0 && <Row label={free.length > 1 ? 'Side walls, thickness' : `${free[0].side === 'left' ? 'Left' : 'Right'} wall, thickness`}><LengthInput label="Thickness of the wall that stands out into the room" units={job.units} min={0} value={stand.thick ?? FREE_WALL} onChange={thick => onChange({ ...stand, thick })} /></Row>}
      {long !== undefined && <p className="hint">That wall is {formatLength(long, job.units)} long, seen from inside the room. The floor will end where this stands.</p>}
      {(space.kind === 'tub' || space.kind === 'backsplash') && <label className="tick"><input type="checkbox" checked={stand.draw} onChange={e => onChange({ ...stand, draw: e.target.checked })} /> {space.kind === 'tub' ? 'Draw the tub' : 'Draw cabinets, counter and range'}</label>}
    </>}</>;
}
