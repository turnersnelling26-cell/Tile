// What a border or strip leaves of the tile beside it: the narrow cuts it brings, and for a straight strip the nearest place that brings fewer.
import { narrowPieces } from './checks.ts';
import { bounds } from './geometry.ts';
import type { BorderLayer, Job } from './job.ts';
import { layoutSurface } from './layout.ts';
import { changeBorder } from './restart.ts';
import { inches, tidy } from './units.ts';

export type BandCuts = { /** Narrow cuts that would not be there without it. */ more: number; /** The nearest better place of a strip (its lower or left edge, mm), and how many of them are left there. Null: none within `REACH` steps, or it is no strip. */ better: { at: number; left: number } | null };
/** Looked for so many steps each way, 6 in or 15 cm. */
export const REACH = 24;

/** Each `yield` is one layout of the surface done, so that a screen can take a breath between them, with the narrow cuts it brings as far as they are known. Null: it brings none. */
export function* bandSearch(job: Job, l: BorderLayer): Generator<number, BandCuts | null> {
  // Which tiles are cut depends on the band and not on what is in it, so a band of plain tile stands in for the drawing.
  const field = job.layers.find(x => x.surface === l.surface && x.type === 'field'); if (field?.type !== 'field') return null;
  const surface = job.surfaces.find(s => s.id === l.surface)!, fill = { type: 'tile', material: field.material, corner: null } as BorderLayer['fill'];
  const count = (at: number | 'none' | 'here') => {
    // Tile that starts again past a strip goes along with it.
    const layers = at === 'none' ? job.layers.filter(x => x !== l) : at === 'here' ? job.layers : changeBorder(job, l, { strip: { ...l.strip!, at } });
    const now = { ...job, layers: layers.map(x => x.id === l.id && x.type === 'border' ? { ...x, fill } : x) };
    try { const laid = layoutSurface(now, l.surface); return narrowPieces(now, { ...laid, layers: laid.layers.filter(x => x.layer.type === 'field') }).length; } catch { return null; } // a band too wide for its place: the surface says so itself
  };
  const here = count('here'); yield 0; if (!here) return null;
  const without = count('none'); if (without === null) return null; const more = here - without; yield more; if (more <= 0) return null;
  const strip = l.strip; if (!strip) return { more, better: null };
  const box = bounds([surface.outline]), [low, high] = strip.upright ? [box.x0, box.x1] : [box.y0, box.y1], step = job.units === 'in' ? inches(1 / 4) : 6;
  let best: { at: number; n: number } | null = null;
  for (let k = 1; k <= REACH; k++) for (const by of [k, -k]) {
    const at = tidy(strip.at + by * step); if (at < low || at + l.width > high) continue; // still whole on the surface
    const n = count(at); if (n === null) continue; if (n < (best?.n ?? here)) best = { at, n }; yield more; if (n <= without) return { more, better: { at, left: 0 } };
  }
  return { more, better: best && { at: best.at, left: best.n - without } };
}
export function bandCuts(job: Job, l: BorderLayer): BandCuts | null { const s = bandSearch(job, l); for (;;) { const n = s.next(); if (n.done) return n.value; } }
