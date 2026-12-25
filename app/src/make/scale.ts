// The scale of a drawing on paper: always one that a scale rule has, and said beside the drawing with a line to check it by.
import type { Units } from '../core/units.ts';
import { fixed } from './cutfile.ts';

/** How many times smaller than the real thing. The inch ones are what architects use, and 1:36, 1:60, 1:72: an inch for 3, 5 and 6 feet. */
const SCALES: Record<Units, number[]> = { in: [1, 2, 4, 8, 12, 16, 24, 32, 36, 48, 60, 72, 96, 120, 144, 192, 240, 384], mm: [1, 2, 5, 10, 15, 20, 25, 30, 40, 50, 75, 100, 125, 150, 200, 250, 400, 500] };
/** The largest usual scale at which a drawing that needs at least `k` (mm of the real thing for one on paper) still fits. */
export const scaleFrom = (k: number, units: Units): number => SCALES[units].find(s => s >= k - 1e-9) ?? Math.ceil(k / 100) * 100;

/** The usual scales, the largest drawing first. */
export const usualScales = (units: Units): readonly number[] => SCALES[units];

const PARTS: Record<number, string> = { 1: '12', 2: '6', 4: '3', 8: '1 1/2', 12: '1', 16: '3/4', 24: '1/2', 32: '3/8', 48: '1/4', 96: '1/8', 192: '1/16' };
/** “1:24, 1/2 in for 1 ft”. */
export function scaleWords(k: number, units: Units): string {
  if (k === 1) return 'full size';
  return `1:${k}${units === 'mm' ? '' : PARTS[k] ? `, ${PARTS[k]} in for 1 ft` : k % 12 ? '' : `, 1 in for ${k / 12} ft`}`;
}
/** Real lengths a line may stand for: inches and feet, or mm and m. */
const LONG: Record<Units, [number, string][]> = {
  in: [[25.4, '1 in'], [76.2, '3 in'], [152.4, '6 in'], ...[1, 2, 3, 4, 5, 6, 8, 10, 15, 20, 30, 40, 50].map((n): [number, string] => [n * 304.8, `${n} ft`])],
  mm: [[20, '20 mm'], [50, '50 mm'], [100, '100 mm'], [200, '200 mm'], [500, '500 mm'], ...[1, 2, 3, 4, 5, 10, 15, 20].map((n): [number, string] => [n * 1000, `${n} m`])],
};
/** What stands under a drawing: its scale, and a line of a known length. */
export function scaleNote(k: number, units: Units): string {
  const [long, words] = LONG[units].findLast(([l]) => l / k <= 62) ?? LONG[units][0], w = long / k;
  // A browser rounds a drawing to whole pixels of 1/96 in, which on a line this short could be measured. So it is made that size.
  const dots = Math.ceil((w + 0.3) * 96 / 25.4), wide = dots * 25.4 / 96, high = 12 * 25.4 / 96;
  return `<p class="soft scale" data-scale="${k}"><span>Scale ${scaleWords(k, units)}, printed at actual size.</span> <span class="bar"><svg xmlns="http://www.w3.org/2000/svg" data-ruler="${fixed(long)}" width="${dots}" height="12" viewBox="0 0 ${fixed(wide)} ${fixed(high)}"><path d="M.15 0v3M${fixed(w + 0.15)} 0v3M.15 1.5h${fixed(w)}" fill="none" stroke="#1d2224" stroke-width=".3"/></svg> <span>${words}</span></span></p>`;
}
