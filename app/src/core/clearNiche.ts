// A niche in tile without straight joints to end at, such as star and cross, fish scale, picket or hexagon. No size gives whole tile round it there, but most places leave slivers and some do not:
// with its middle on the middle of a tile the cuts are alike on both sides, and then a size is looked for that leaves nothing narrow. toWhole (fitted.ts) does the same for tile in straight rows.
import { NEARBY, resize, tileAt, whyNot } from './fitted.ts';
import { narrowPieces } from './checks.ts';
import { bounds, rect, type Box, type Point } from './geometry.ts';
import type { Job } from './job.ts';
import { layoutSurface } from './layout.ts';
import { findSurface } from './surface.ts';
import { inches } from './units.ts';

/** mm: sizes are tried in steps of half an inch, and no niche is made smaller than this. Our own choice. */
const STEP = 12.7, LEAST = 150;
const middle = (b: Box): Point => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
export type Cleared = { box: Box; /** Pieces with a part that is too narrow, on the whole wall, before and after. */ was: number; now: number };

/** The place and size nearest to what a niche has that leaves the fewest narrow pieces on its wall. Null when there is nothing narrow, or nothing better near it. `may`: as in fitted.ts, how far it goes by itself. */
export function clearNiche(job: Job, wall: string, id: string, may: { share: number; shift: [number, number] } = NEARBY, /** Places and sizes tried at most: about 10 ms each on a tub wall. */ most = 400): Cleared | null {
  const s = findSurface(job, wall), o = s.openings.find(x => x.id === id); if (!o || o.ready) return null;
  const b = bounds([o.outline]), at = middle(b), size: Point = [b.x1 - b.x0, b.y1 - b.y0], l = tileAt(job, s, at); if (!l) return null;
  // Tile that the niche swallows is laid again without it, so that its middles are known there too.
  const bare: Job = { ...job, surfaces: job.surfaces.map(x => x === s ? { ...s, openings: s.openings.filter(x => x !== o) } : x) };
  const count = (box: Box): number => { try { return narrowPieces(job, layoutSurface(resize(job, wall, id, box).job, wall)).length; } catch { return Infinity; } };
  // To compare places only the tile near the niche is laid: what is cut at the edge of that part is the same for all of them. The whole wall is counted for the best ones.
  const edge = bounds([s.outline]), square = s.outline.length === 4 && s.outline.every(([x, y]) => (Math.abs(x - edge.x0) < 0.01 || Math.abs(x - edge.x1) < 0.01) && (Math.abs(y - edge.y0) < 0.01 || Math.abs(y - edge.y1) < 0.01)), room = (k: 0 | 1) => may.shift[k] + size[k] * (1 + may.share) / 2 + 2 * Math.max(...(job.materials.find(m => m.id === l.material)?.size ?? [100, 100]));
  const part = square && Number.isFinite(room(0) + room(1)) ? rect(Math.max(edge.x0, at[0] - room(0)), Math.max(edge.y0, at[1] - room(1)), Math.min(edge.x1, at[0] + room(0)) - Math.max(edge.x0, at[0] - room(0)), Math.min(edge.y1, at[1] + room(1)) - Math.max(edge.y0, at[1] - room(1))) : null;
  const near = (box: Box): number => { if (!part) return count(box); try { const to = resize(job, wall, id, box).job, small = { ...to, surfaces: to.surfaces.map(x => x.id === wall ? { ...x, outline: part } : x) }; return narrowPieces(small, layoutSurface(small, wall)).length; } catch { return Infinity; } };
  const was = narrowPieces(job, layoutSurface(job, wall)).length; if (!was) return null;
  if (narrowPieces(bare, layoutSurface(bare, wall)).length >= was) return null; // what is narrow does not come from the niche
  const middles = layoutSurface(bare, wall).layers.filter(x => x.layer.id === l.id).flatMap(x => x.pieces).map(p => middle(bounds([p.whole]))).filter(([x, y]) => Math.abs(x - at[0]) <= may.shift[0] && Math.abs(y - at[1]) <= may.shift[1]);
  const sizes = (of: number) => { const out: number[] = []; for (let n = -Math.floor(of * may.share / STEP); n * STEP <= of * may.share; n++) { const to = n ? Math.round((of + n * STEP) / STEP) * STEP : of; if (to >= Math.min(LEAST, of) && !out.includes(to)) out.push(to); } return out; };
  const clear = (job.build?.studs ?? inches(16)) - inches(1.5) + 0.5, most0 = size[0] <= clear ? clear : Infinity; // one that fits between two studs goes on fitting there
  const tries = middles.flatMap(m => sizes(size[0]).filter(w => w <= most0).flatMap(w => sizes(size[1]).map(h => ({ box: { x0: m[0] - w / 2, x1: m[0] + w / 2, y0: m[1] - h / 2, y1: m[1] + h / 2 }, far: Math.hypot(m[0] - at[0], m[1] - at[1]) + Math.abs(w - size[0]) + Math.abs(h - size[1]) }))))
    .filter(t => whyNot(s, rect(t.box.x0, t.box.y0, t.box.x1 - t.box.x0, t.box.y1 - t.box.y0), id) === null).sort((x, y) => x.far - y.far).slice(0, most);
  const old = near(b), better: { box: Box; n: number }[] = []; let least = old;
  for (const { box } of tries) { const n = near(box); if (n < least) { least = n; better.push({ box, n }); if (old - n >= was) break; } }
  for (const { box } of better.toReversed().slice(0, 3)) { const now = count(box); if (now < was) return { box, was, now }; }
  return null;
}
