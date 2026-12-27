// What the large picture under Materials shows: the tile as the job lays it, with its grout and joint, or as it is usually laid when the job does not use it yet.
import { inches } from '../core/units.ts';
import { rect } from '../core/geometry.ts';
import { isTile, type FieldLayer, type Job, type Material } from '../core/job.ts';
import { cover } from '../core/lay.ts';
import { tilesOf } from '../core/mix.ts';
import { newJob, newSurface } from '../core/starter.ts';

export type Sample = { job: Job; layer: FieldLayer; tile: Material; grout: Material; /** mm the picture is wide; it is two thirds as high. */ wide: number; /** The job lays it like this. */ used: boolean; /** The tile is one of several of a pattern or mix. */ mixed: boolean };
const AT = 'likeness';
/** Null for what is not seen on a finished wall, and for tile that cannot be laid as a field. */
export function sampleOf(job: Job, m: Material): Sample | null {
  if (!isTile(m) && m.type !== 'grout' && m.type !== 'set') return null;
  const fields = job.layers.filter((l): l is FieldLayer => l.type === 'field'), own = fields.find(l => (m.type === 'grout' ? l.grout : m.type === 'set' ? l.soldAs : l.material) === m.id) ?? fields.find(l => tilesOf(l).includes(m.id));
  if (m.type === 'set' && !own) return null;
  const tile = isTile(m) && (!own || own.material === m.id) ? m : job.materials.find(x => x.id === (own ?? fields[0])?.material) ?? newJob('x', 'x', job.units).materials[0];
  const grout = m.type === 'grout' ? m : job.materials.find(x => x.id === (own ?? fields[0])?.grout) ?? newJob('x', 'x', job.units).materials.find(x => x.type === 'grout')!;
  const long = Math.max(...tile.size), wide = m.type === 'grout' ? Math.min(420, Math.max(110, long * 1.5)) : Math.max(long * 1.45, Math.min(long * 3.4, 900), 220);
  // Larger than what is seen of it, so that its edge is not in the picture.
  const s = { ...newSurface(AT, 'Likeness', 'panel', wide * 2, wide * 1.5), outline: rect(0, 0, wide * 2, wide * 1.5), outdoors: true, place: { x: 0, y: 0, z: 1000, turnDeg: 0, tiltDeg: 90 } };
  const base: Job = { ...newJob(AT, 'Likeness', job.units), surfaces: [s], materials: [...job.materials.filter(x => x.id !== tile.id && x.id !== grout.id), tile, grout], layers: [] };
  try {
    // A joint crossing stands a little off the middle, where the eye goes first.
    const origin: [number, number] = [wide * 0.86, wide * 0.68], laid = own ? { ...own, id: AT, surface: AT, region: null, trim: null, mortar: null, soldAs: null, swaps: [], turns: undefined, edgeJoint: 0 } : cover(base, s, tile, { grout: grout.id, joint: long <= 60 ? 2 : inches(1 / 8), start: 'corner' });
    const [with_, layer] = 'job' in laid ? [laid.job, laid.job.layers[0] as FieldLayer] : [{ ...base, layers: [laid] }, laid];
    const field = { ...layer, origin };
    const at = { x: wide, y: 0, z: 1000 + wide * 0.75 }, away = wide * 1.9;
    return { tile, grout, wide, used: !!own, mixed: isTile(m) && tile !== m, layer: field, job: { ...with_, layers: [field],
      // Daylight from the front: a glossy face shows the edge of the window in it, a matte one does not.
      lighting: { daylight: 600, daylightFromDeg: -90, brightness: 0.62, whiteBalance: 6500, lamps: [] },
      views: [{ id: 'v', name: 'v', from: { x: at.x + wide * 0.3, y: -away, z: at.z + wide * 0.26 }, to: at, fovDeg: 19 }] } };
  } catch { return null; }
}
