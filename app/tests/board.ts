// Every surface the app knows on a panel of its own, with the same tile, light and camera, so that a picture of one differs from the next by its finish alone.
import { SURFACE_IDS, SURFACES } from '../src/core/finishes.ts';
import { rect } from '../src/core/geometry.ts';
import type { Job } from '../src/core/job.ts';
import { newField, newJob, newSurface } from '../src/core/starter.ts';

const WIDE = 640, HIGH = 430, APART = 4000, UP = 850;
/** By daylight a mirror would show the edge of the bright window halfway up the panel; at night it would show the lamp. */
export function board(lamp: boolean, color = '#6f8a86'): Job {
  const j = newJob('b', 'Finish board', 'mm'), tile = j.materials.find(m => m.id === 'charcoal-matte-12x24')!, x = (n: number) => n * APART;
  j.materials.push(...SURFACE_IDS.map(k => ({ ...tile, id: `s-${k}`, name: SURFACES[k].name, type: k === 'glass' ? 'glass' as const : 'tile' as const, size: [200, 100] as [number, number], thickness: 8, color, finish: SURFACES[k].finish, surface: k, variation: 0 })));
  j.surfaces = SURFACE_IDS.map((k, n) => ({ ...newSurface(k, SURFACES[k].name, 'panel', WIDE, HIGH), outline: rect(0, 0, WIDE, HIGH), outdoors: true, place: { x: x(n), y: 0, z: UP, turnDeg: 0, tiltDeg: 90 } }));
  j.layers = SURFACE_IDS.map(k => ({ ...newField(`f-${k}`, SURFACES[k].name, k), material: `s-${k}`, joint: 3 }));
  if (lamp) Object.assign(j.lighting, { daylight: 25, whiteBalance: 3200, brightness: 3, lamps: SURFACE_IDS.map((k, n) => ({ id: `l-${k}`, name: 'Lamp', at: { x: x(n) + WIDE / 2, y: -700, z: 1600 }, size: [300, 120], turnDeg: 0, lumens: 500, kelvin: 3000 })) });
  else j.lighting.daylightFromDeg = -90;
  j.views = SURFACE_IDS.map((k, n) => ({ id: k, name: `See ${k}`, from: lamp ? { x: x(n) + WIDE / 2, y: -900, z: 400 } : { x: x(n) + WIDE / 2, y: -1100, z: 1230 }, to: { x: x(n) + WIDE / 2, y: 0, z: UP + HIGH / 2 }, fovDeg: lamp ? 21 : 20 }));
  return j;
}
