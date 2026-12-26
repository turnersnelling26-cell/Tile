// Laying one tile on one surface from the start, in place of the field tile there. The MCP tool `lay_tile` and the suggested designs (suggest.ts) both go through here.
import { withPattern } from './companions.ts';
import type { Ring } from './geometry.ts';
import { newId, type FieldLayer, type Job, type Layer, type Material, type Pattern, type Surface } from './job.ts';
import { misfit } from './mix.ts';
import { startsFor } from './outlets.ts';
import { newField } from './starter.ts';
import { tidy } from './units.ts';
import { easedRows, usualPattern } from './wear.ts';

export type Cover = {
  grout: string; mortar?: string; /** The usual one of the tile when left out. */ pattern?: Pattern['type']; /** For running bond and courses. */ offset?: number; joint?: number; turned?: number;
  /** Only on a part, in front of what is there. */ region?: Ring; /** In front of what is there, on the whole surface. */ over?: boolean; mix?: NonNullable<FieldLayer['mix']>;
  /** corner: a whole tile in the lower left, instead of the start with the fewest narrow cuts. */ start?: 'best' | 'corner';
};
/** Throws, in words, when the tile does not fit the pattern or the mix. */
export function cover(job: Job, s: Surface, tile: Material, a: Cover): { job: Job; id: string; added: Material[] } {
  const own = job.layers.filter(l => l.surface === s.id), front = !!a.region || !!a.over, gone = front ? [] : own.filter(l => l.type === 'field' && !l.region), kept = job.layers.filter(l => !gone.includes(l));
  let l = newField(newId(`${s.name.slice(0, 40)} tile`, kept.map(x => x.id)), a.region || own.some(x => x.type === 'field') && a.over ? 'Accent tile' : 'Field tile', s.id, tile.id, a.grout);
  l = { ...l, mortar: a.mortar ?? own.at(-1)?.mortar ?? null, joint: a.joint ?? (tile.bumps === 'ledger' ? 0 /* stacked stone is set stone on stone */ : l.joint), rotationDeg: a.turned ?? 0, region: a.region ?? null };
  const made = withPattern({ ...job, layers: kept }, l, a.pattern ?? usualPattern(tile));
  if (!made) throw new Error(`${tile.name} does not fit the pattern ${a.pattern}. Choose another pattern, or a tile of the shape it needs.`);
  l = made.layer;
  if (a.offset !== undefined) { if (!('offset' in l.pattern)) throw new Error(`“offset” is for running-bond and courses, not for ${l.pattern.type}.`); l = { ...l, pattern: { ...l.pattern, offset: a.offset } }; }
  else l = easedRows(job, l, tile);
  if (a.mix) { l = { ...l, mix: a.mix }; const every = [...job.materials, ...made.added], wrong = misfit(l, id => every.find(m => m.id === id)!); if (wrong) throw new Error(`mix: ${wrong}`); }
  // New field tile goes behind the inlays and borders already on the surface, and an accent in front.
  const first = kept.findIndex(x => x.surface === s.id), list: Layer[] = front || first < 0 ? [...kept, l] : [...kept.slice(0, first), l, ...kept.slice(first)];
  let next: Job = { ...job, materials: [...job.materials, ...made.added], layers: list };
  if (a.start !== 'corner') { const [best] = startsFor(next, l), at = l; l = { ...l, origin: [tidy(best.origin[0]), tidy(best.origin[1])] }; next = { ...next, layers: next.layers.map(x => x === at ? l : x) }; }
  return { job: next, id: l.id, added: made.added };
}
