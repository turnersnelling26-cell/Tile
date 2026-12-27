// The cover of a drain as it is bought: a plate in its metal with a slot round it, one with holes, or a tray with the tile of the floor in it, of which only a thin slot shows. Dark is only what
// one sees down into. Sizes are our own and only for the look: the job records the outline of the drain and which cover was chosen. No browser code.
import { coverColor } from '../core/fixtures.ts';
import { bounds, intersect, offset, poly, subtract, type Point, type Poly, type Ring } from '../core/geometry.ts';
import { cutFrom, type FieldLayer, type Job, type Opening, type Surface } from '../core/job.ts';
import { layoutSurface, type LayerPieces } from '../core/layout.ts';
import { toRoom } from '../core/surface.ts';

export type Cover = { kind: 'tile' | 'plate' | 'holes'; color: string };
/** Brushed steel, where no cover is chosen or its name says no finish. */
const STEEL = '#aaa59b';
/** A drain more than this many times as long as wide is a slot. */
const LONG = 3;
/** The frame of a plate, the slot round it, the slot round a tray with tile, and the holes and what is left between them (mm). */
const FRAME = 2, SLOT = 5, ROUND_TILE = 3.5, HOLE = 6, WEB = 6.5;
/** With more holes than this they are drawn further apart. */
const HOLES = 260;

const slotted = (o: Opening): boolean => { const b = bounds([o.outline]), [w, h] = [b.x1 - b.x0, b.y1 - b.y0]; return Math.max(w, h) > LONG * Math.min(w, h); };
/** What lies in a drain, by the name of the cover on the buying list. */
export function coverOf(job: Job, o: Opening): Cover {
  const name = job.parts.find(p => (p.role === 'grate' || p.role === 'floor-grate') && p.count > 0)?.name ?? '';
  if (/\bTILE\b|^Tile-in/.test(name)) return { kind: 'tile', color: STEEL };
  return { kind: /\bSOLID\b/.test(name) || !name && slotted(o) ? 'plate' : 'holes', color: coverColor(job) ?? STEEL };
}

const inside = ([x, y]: Point, r: Ring): boolean => r.reduce((yes, p, i) => { const q = r[(i + 1) % r.length]; return p[1] > y !== q[1] > y && x < (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]) + p[0] ? !yes : yes; }, false);
/** The metal of a cover, seen from above. */
export function plateOf(ring: Ring, kind: Cover['kind']): Poly[] {
  const whole = [poly(ring)]; if (kind === 'tile') return [];
  if (kind === 'plate') return [...subtract(whole, offset(whole, -FRAME)), ...offset(whole, -FRAME - SLOT)];
  const rim = offset(whole, -FRAME - WEB)[0], plate = offset(whole, -0.5)[0]; if (!rim || !plate) return whole;
  const b = bounds([rim.outer]), [w, h] = [b.x1 - b.x0, b.y1 - b.y0], step = Math.max(HOLE + WEB, Math.sqrt(w * h / HOLES)), [n, m] = [w, h].map(v => Math.max(1, Math.floor((v - HOLE) / step) + 1));
  const at = (i: number, count: number, from: number, long: number) => from + long / 2 + (i - (count - 1) / 2) * step, half = HOLE / 2;
  const holes = Array.from({ length: n * m }, (_, i): Ring => { const x = at(i % n, n, b.x0, w), y = at(Math.floor(i / n), m, b.y0, h); return [[x - half, y - half], [x + half, y - half], [x + half, y + half], [x - half, y + half]]; }).filter(r => r.every(p => inside(p, rim.outer)));
  return subtract([plate], holes.map(r => poly(r)));
}

/** The field tile a drain lies in: that of its own surface, or, where a drain between slopes is a surface by itself, that of the wet floor beside it. */
export function floorBeside(job: Job, s: Surface): FieldLayer | null {
  const field = (x: Surface) => job.layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === x.id && !l.region), own = field(s); if (own) return own;
  const b = s.outline.map(p => toRoom(s, p)), near = (x: Surface) => x.outline.some(p => { const q = toRoom(x, p); return b.some(c => Math.hypot(...c.map((v, i) => v - q[i])) < 3); });
  for (const x of job.surfaces) if (x !== s && x.type === 'floor' && near(x)) { const l = field(x); if (l) return l; }
  return null;
}
/** How high the face of the tile stands round a drain that is a surface by itself. */
export const levelBeside = (job: Job, l: FieldLayer): number => l.bed + Math.max(0, ...cutFrom(l).map(id => job.materials.find(m => m.id === id)?.thickness ?? 0));

/** The tile in the tray of such a cover, laid on in the pattern of the floor as a setter cuts it. Null where it cannot be laid. */
export function inTray(job: Job, s: Surface, o: Opening): LayerPieces | null {
  const l = floorBeside(job, s), tray = offset([poly(o.outline)], -ROUND_TILE); if (!l || !tray.length) return null;
  try {
    const shut: Job = { ...job, surfaces: job.surfaces.map(x => x.id === s.id ? { ...x, openings: x.openings.filter(y => y.id !== o.id) } : x), layers: l.surface === s.id ? job.layers : [...job.layers, { ...l, surface: s.id }] };
    const laid = layoutSurface(shut, s.id).layers.find(x => x.layer.id === l.id); if (!laid) return null;
    const box = bounds([o.outline]), pieces = laid.pieces.flatMap(p => { const b = bounds([p.shape.outer]); return b.x0 < box.x1 && b.x1 > box.x0 && b.y0 < box.y1 && b.y1 > box.y0 ? intersect([p.shape], tray).map(shape => ({ ...p, shape, cut: true })) : []; });
    return pieces.length ? { ...laid, pieces, grouted: tray } : null;
  } catch { return null; }
}
