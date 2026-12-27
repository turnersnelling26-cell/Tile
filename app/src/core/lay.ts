// Laying one tile on one surface from the start, in place of the field tile there. The MCP tool `lay_tile` and the suggested designs (suggest.ts) both go through here.
import { withPattern } from './companions.ts';
import type { Ring } from './geometry.ts';
import { newId, type FieldLayer, type Job, type Layer, type Material, type Pattern, type Surface } from './job.ts';
import { misfit } from './mix.ts';
import { startsFor } from './outlets.ts';
import { layerAreas } from './layout.ts';
import { cutAt, repeatOf, roomBox, startFor, type End } from './place.ts';
import { newField } from './starter.ts';
import { formatCut, tidy, type Units } from './units.ts';
import { easedRows, usualPattern } from './wear.ts';

export type Cover = {
  grout: string; mortar?: string; /** The usual one of the tile when left out. */ pattern?: Pattern['type']; /** For running bond and courses. */ offset?: number; joint?: number; turned?: number;
  /** Only on a part, in front of what is there. */ region?: Ring; /** In front of what is there, on the whole surface. */ over?: boolean; /** Behind tile that ends along its own outlines (drift.ts), which else goes with the old tile. */ under?: boolean; mix?: NonNullable<FieldLayer['mix']>;
  /** corner: a whole tile in the lower left, instead of the start with the fewest narrow cuts. */ start?: 'best' | 'corner';
};
/** Throws, in words, when the tile does not fit the pattern or the mix. */
export function cover(job: Job, s: Surface, tile: Material, a: Cover): { job: Job; id: string; added: Material[] } {
  const own = job.layers.filter(l => l.surface === s.id), front = !!a.region || !!a.over, gone = front ? [] : own.filter(l => l.type === 'field' && (!l.region || l.kept && !a.under)), kept = job.layers.filter(l => !gone.includes(l));
  let l = newField(newId(`${s.name.slice(0, 40)} tile`, kept.map(x => x.id)), a.region || own.some(x => x.type === 'field') && a.over ? 'Accent tile' : 'Field tile', s.id, tile.id, a.grout);
  l = { ...l, mortar: a.mortar ?? own.at(-1)?.mortar ?? null, joint: a.joint ?? (tile.bumps === 'ledger' ? 0 /* stacked stone is set stone on stone */ : l.joint), rotationDeg: a.turned ?? 0, region: a.region ?? null };
  const made = withPattern({ ...job, layers: kept }, l, a.pattern ?? (a.offset !== undefined && usualPattern(tile) === 'grid' ? 'running-bond' : usualPattern(tile)));
  if (!made) throw new Error(`${tile.name} does not fit the pattern ${a.pattern}. Choose another pattern, or a tile of the shape it needs.`);
  l = made.layer;
  if (a.offset !== undefined) { if (!('offset' in l.pattern)) throw new Error(`“offset” is for running-bond and courses, not for ${l.pattern.type}.`); l = { ...l, pattern: { ...l.pattern, offset: a.offset } }; }
  else l = easedRows(job, l, tile);
  if (a.mix) { l = { ...l, mix: a.mix }; const every = [...job.materials, ...made.added], wrong = misfit(l, id => every.find(m => m.id === id)!); if (wrong) throw new Error(`mix: ${wrong}`); }
  // New field tile goes behind the inlays and borders already on the surface, and an accent in front.
  const first = kept.findIndex(x => x.surface === s.id), list: Layer[] = front || first < 0 ? [...kept, l] : [...kept.slice(0, first), l, ...kept.slice(first)];
  let next: Job = { ...job, materials: [...job.materials, ...made.added], layers: list };
  // The same size laid the same way as the field round it goes on in its joints; a start of its own would leave them a little apart.
  const size = (id: string) => next.materials.find(m => m.id === id)!, field = a.region && kept.findLast((x): x is FieldLayer => x.type === 'field' && x.surface === s.id && !x.region && JSON.stringify([x.pattern, x.joint, x.rotationDeg, size(x.material).shape]) === JSON.stringify([l.pattern, l.joint, l.rotationDeg, tile.shape]) && size(x.material).size.every((n, i) => Math.abs(n - tile.size[i]) < 1));
  if (field) { const at = l; l = { ...l, origin: field.origin }; next = { ...next, layers: next.layers.map(x => x === at ? l : x) }; }
  else if (a.start !== 'corner') { const [best] = startsFor(next, l), at = l; l = { ...l, origin: [tidy(best.origin[0]), tidy(best.origin[1])] }; next = { ...next, layers: next.layers.map(x => x === at ? l : x) }; }
  return { job: next, id: l.id, added: made.added };
}

/** A large tile that is cut narrow at both ends: a side at least this long (mm, just under 12 in), and both cuts less than this share of it and than 9 in. Our own choice: wider ones are what a tile centred on a wall usually leaves, and nothing is said. */
const LARGE = 290, NARROW = 1 / 3, WIDE = 230;
/** `axis` 0: side to side. `cuts`: at the left and right, or bottom and top. `one`: the only cut with a whole tile at one end. `middle`: each of the two cuts with a joint in the middle. All in mm. */
export type Strips = { axis: 0 | 1; tile: number; cuts: [number, number]; one: number; middle: number };
/** Two narrow strips where a start with a whole tile at one end, or with a joint in the middle, has wider cuts. Only where every row is cut alike: with offset rows some always end narrow. Up and down only on floors,
 *  because the rows of a wall go on round its corners. */
export function twoStrips(job: Job, l: FieldLayer): Strips[] {
  const s = job.surfaces.find(x => x.id === l.surface), r = s && !l.region && !s.movementJoints.length && l.pattern.type === 'grid' ? repeatOf(job, l) : null; if (!s || !r) return [];
  const laid = layerAreas(job, s.id).get(l), box = laid && roomBox(laid.room); if (!box) return [];
  return ([0, 1] as const).flatMap((axis): Strips[] => {
    const tile = r.tile[axis], [lo, hi] = axis ? ['bottom', 'top'] as const : ['left', 'right'] as const; if (axis && s.type !== 'floor' || !r.even[axis] || tile < LARGE) return [];
    const cuts: [number, number] = [cutAt(r, box, lo), cutAt(r, box, hi)]; if (Math.max(...cuts) >= Math.min(tile * NARROW, WIDE)) return [];
    const at = (how: 'first' | 'joint', end: End) => { const to = repeatOf(job, { ...l, origin: startFor(l, r, box, axis, how) }); return to ? cutAt(to, box, end) : 0; }, one = at('first', hi), middle = at('joint', lo);
    return Math.max(one, middle) > Math.min(...cuts) * 1.5 ? [{ axis, tile, cuts, one, middle }] : [];
  });
}
/** Said as a choice: whether a wall is better even, or better with fewer cuts, is for whoever sets it and lives with it. `how` says where each layout is had. */
export function stripWords(x: Strips, units: Units, how: { whole: string; middle: string }): string {
  const len = (n: number) => formatCut(n, units), [a, b] = x.axis ? ['bottom', 'top'] : ['left', 'right'], same = Math.abs(x.cuts[0] - x.cuts[1]) < 1.6;
  const ways = [...x.one > Math.min(...x.cuts) * 1.5 ? [`one cut of ${len(x.one)} at the ${b}, with a whole tile at the ${a} (${how.whole})`] : [], ...x.middle > Math.max(...x.cuts) * 1.5 ? [`two wide ones of ${len(x.middle)}, with a joint in the middle (${how.middle})`] : []];
  return `Two narrow strips: this tile, ${len(x.tile)} long there, is cut to ${same ? `${len(x.cuts[0])} at the ${a} and at the ${b}` : `${len(x.cuts[0])} at the ${a} and ${len(x.cuts[1])} at the ${b}`}. It can also be ${ways.join(', or ')}. Your choice: as it lies it is ${same ? 'even on both sides' : 'cut at both ends'}; one cut goes where it is seen least.`;
}
