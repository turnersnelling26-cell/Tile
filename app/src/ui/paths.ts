// Outlines as the words of an SVG path, y down. Apart from the screens, so that a worker can draw with them too.
import type { Poly, Ring } from '../core/geometry.ts';

export const path = (rings: Ring[]) => rings.map(r => 'M' + r.map(p => `${+p[0].toFixed(3)} ${+(-p[1]).toFixed(3)}`).join('L') + 'Z').join('');
export const shapes = (polys: Poly[]) => path(polys.flatMap(p => [p.outer, ...p.holes]));
