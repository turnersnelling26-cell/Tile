// What makes a design of the first round look like a finished room (core/firstRound.ts): the metal one asked for, to be seen as fittings and trim, and the cabinets a backsplash stands between.
// Customers who were shown bare walls said that nobody had listened to their “brass” or their “oak kitchen”.
import type { Catalog } from './products.ts';
import { chooseFixtures, FAMILY_COLORS, type Family } from './fixtures.ts';
import { bounds } from './geometry.ts';
import type { Job, Thing } from './job.ts';
import { toRoom } from './surface.ts';
import { PRESETS, withThings, type Preset } from './things.ts';
import { inches, tidy } from './units.ts';
import { applyWay, type Way } from './ways.ts';
import { woodColor } from './woods.ts';

/** Square edge trim in the finish nearest to each metal. White fittings get none: the tile or its glazed edge does it. */
const EDGE: Partial<Record<Family, string>> = { brass: 'Satin brass anodized aluminum', nickel: 'Satin nickel anodized aluminum', chrome: 'Polished chrome anodized aluminum', bronze: 'Brushed antique bronze anodized aluminum', black: 'Bright black anodized aluminum' };
const EDGE_PRODUCT = 'schluter-jolly-anodized';

/** The wood of the kitchen, when the customer named one; wood of a floor or shelf is no cabinet. */
export function kitchenWood(words: string): string | null {
  const m = /\b((?:white |red |light |dark |natural )?(?:oak|walnut|maple|cherry|birch|ash|hickory))\b(?! (?:wood )?(?:floors?|flooring|shel(?:f|ves)|beams?|table))/.exec(words.toLowerCase());
  return m && woodColor(m[1]) ? m[1] : null;
}
/** Cabinets and counter round a strip above a counter, as the pictures draw them anyway, but in the wood that was named and with handles in the metal. Nothing where anything is drawn already. */
export function withKitchen(job: Job, walls: string[], words: string, family: Family): Job {
  if (job.things.length || job.surfaces.some(s => s.wet || s.type === 'countertop')) return job;
  const wood = kitchenWood(words), made: Thing[] = [];
  for (const s of job.surfaces.filter(s => walls.includes(s.id))) {
    const b = bounds([s.outline]), low = s.place.z + b.y0, high = b.y1 - b.y0; if (low < 800 || low > 1000 || high > 620) continue;
    const thick = inches(PRESETS.counter.size[2]), one = (preset: Preset, up: number, deep: number, tall: number, color?: string): Thing => { const p = PRESETS[preset], [x, y] = toRoom(s, [b.x0, 0]), cabinet = preset !== 'counter';
      return { id: preset, name: cabinet && wood ? `${p.words}, ${wood}` : p.words, kind: p.kind, at: { x: tidy(x), y: tidy(y), z: tidy(up) }, size: [tidy(b.x1 - b.x0), tidy(inches(deep)), tidy(tall)], turnDeg: s.place.turnDeg, color: color ?? (cabinet && wood ? woodColor(wood)! : p.color), finish: p.finish, ...cabinet ? { metal: FAMILY_COLORS[family] } : {} }; };
    made.push(one('base-cabinets', 0, 24, low - thick), one('counter', low - thick, 25.5, thick, '#ece7dc'));
    if (s.outline.length === 4 && high > 380 && !s.openings.some(o => o.type === 'window')) made.push(one('wall-cabinets', low + high, 13, inches(30)));
  }
  return made.length ? { ...job, things: withThings(job.things, made) } : job;
}
/** Edge trim in this metal wherever tile ends by itself, in the height that goes with the tile. Tile thicker than any of it keeps its own edge. */
export const withTrim = (job: Job, c: Catalog, family: Family): Job => EDGE[family] && c.products.some(p => p.id === EDGE_PRODUCT) ? applyWay(job, c, { trim: { product: EDGE_PRODUCT, finish: EDGE[family] } } as Way, ['trim']).job : job;
/** Shower or tub fittings and the edge trim, all in one metal, from the catalog. What cannot be had stays out: this is a start, and choose_fixtures says all about it later. */
export function withMetal(job: Job, c: Catalog, family: Family): Job {
  const now = withTrim(job, c, family);
  if (job.surfaces.some(s => s.wet) && !job.parts.some(p => p.fixture)) return chooseFixtures(now, c, { finish: family, maker: '', like: '', add: [], without: [], picks: [], wall: '', holes: true }).job;
  return now;
}
