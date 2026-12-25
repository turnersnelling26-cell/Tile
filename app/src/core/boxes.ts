// Outlets and switches: the tile is cut to the box in the wall, and the cover plate hides the cut. An outlet that is drawn as large as its plate gets tile that ends where the plate ends,
// and a gap all round it that nothing hides.
//
// Read on 2026-12-25: Leviton's standard plates are 2 3/4 x 4 1/2 in for one device and 4 9/16 x 4 1/2 in for two (sizes in distributors' pages of Leviton 88001 and 88016); a common box
// for one device (Carlon B114R) is 2 1/4 in wide and goes through a hole of 2 3/8 x 3 3/4 in by a seller's page. National Electrical Code, by what Electrical Construction & Maintenance
// (ecmweb.com) and the IAEI magazine say about it, the Code itself was not read: 314.20, the front of the box no more than 1/4 in behind a finished surface that does not burn; 314.21, no gap
// over 1/8 in beside the box, whatever plate covers it.
import { bounds, type Box, type Point } from './geometry.ts';
import type { Job, Opening, Surface } from './job.ts';
import { formatLength, inches } from './units.ts';

/** How much further a standard plate reaches than the box, on each side: across and up (mm). */
const LAP: Point = [inches(1 / 4), inches(3 / 8)];
/** The box for one device: what an outlet is drawn as to start with. In millimetres the same box, rounded. */
export const boxSize = (units: Job['units']): Point => units === 'in' ? [inches(2.25), inches(3.75)] : [57, 95];
/** A standard plate for one device, how much wider it is for each more, and the most devices looked for (mm). */
const PLATE: Point = [inches(2.75), inches(4.5)], MORE = inches(1.8125), MOST = 4;
/** mm: a size this close is that of a plate. Covers 70 x 115, the plate in round millimetres. */
const NEAR = 1.5;

/** The cover plate over an outlet as it is drawn. */
export const plateOver = (o: Pick<Opening, 'outline'>): Box => { const b = bounds([o.outline]); return { x0: b.x0 - LAP[0], x1: b.x1 + LAP[0], y0: b.y0 - LAP[1], y1: b.y1 + LAP[1] }; };
const isPlate = (o: Opening): boolean => {
  const b = bounds([o.outline]), [w, h] = [b.x1 - b.x0, b.y1 - b.y0];
  return o.type === 'outlet' && o.outline.length === 4 && [[w, h], [h, w]].some(([a, c]) => Math.abs(c - PLATE[1]) < NEAR && Array.from({ length: MOST }, (_, i) => PLATE[0] + i * MORE).some(x => Math.abs(a - x) < NEAR));
};
const rect = ({ x0, y0, x1, y1 }: Box): Point[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
/** The outlets that are drawn as large as a standard cover plate, with the outline of the box behind it: the same middle, smaller by what the plate laps over. */
export const plateSized = (job: Job): { surface: Surface; opening: Opening; outline: Point[] }[] => job.surfaces.flatMap(surface => surface.openings.filter(isPlate).map(opening => {
  const b = bounds([opening.outline]), [x, y] = b.x1 - b.x0 > PLATE[1] - NEAR && b.y1 - b.y0 < PLATE[1] - NEAR ? [LAP[1], LAP[0]] : LAP; // one that lies on its side
  return { surface, opening, outline: rect({ x0: b.x0 + x, x1: b.x1 - x, y0: b.y0 + y, y1: b.y1 - y }) };
}));
/** What a setter has to know at a wall with outlets. */
export const boxNote = (units: Job['units']): string => `Outlets and switches are drawn as the box in the wall, without its cover plate. Measure the real box before cutting. Leave no more than ${formatLength(inches(1 / 8), units)} beside it, so that the plate covers the cut. Where the box lies more than ${formatLength(inches(1 / 4), units)} behind the face of the tile, it needs a box extender: ask the electrician.`;
