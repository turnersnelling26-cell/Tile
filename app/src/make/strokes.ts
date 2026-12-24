// Letters made of lines, for numbers that are printed on a cutter or engraved in clay. On a grid 4 wide and 6 high. The digits are those of
// fabrication/src/opus_sectile/font.py. S is drawn round, so that it does not read as 5.
import { bounds, type Point, type Ring } from '../core/geometry.ts';

const box = '00 40 46 06 00';
const GLYPHS: Record<string, string> = {
  '0': `${box}|00 46`, '1': '15 26 20|10 30', '2': '06 46 43 03 00 40', '3': '06 46 40 00|13 43', '4': '06 03 43|36 30', '5': '46 06 03 43 40 00', '6': '46 06 00 40 43 03', '7': '06 46 10', '8': `${box}|03 43`, '9': '00 40 46 06 03 43',
  A: '00 04 26 44 40|03 43', B: '00 06 36 45 44 33 03|33 42 41 30 00', C: '45 36 16 05 01 10 30 41', D: '00 06 26 44 42 20 00', E: '46 06 00 40|03 33', F: '46 06 00|03 33', G: '45 36 16 05 01 10 30 41 43 23', H: '00 06|40 46|03 43', I: '16 36|26 20|10 30',
  J: '46 41 30 10 01', K: '00 06|46 03 40', L: '06 00 40', M: '00 06 23 46 40', N: '00 06 40 46', O: '10 01 05 16 36 45 41 30 10', P: '00 06 46 43 03', Q: '10 01 05 16 36 45 41 30 10|22 40', R: '00 06 46 43 03 40', S: '45 36 16 05 04 13 33 42 41 30 10 01',
  T: '06 46|26 20', U: '06 01 10 30 41 46', V: '06 20 46', W: '06 10 23 30 46', X: '00 46|06 40', Y: '06 23 46|23 20', Z: '06 46 00 40', '-': '03 43', '.': '20 21',
};
const LINES = Object.fromEntries(Object.entries(GLYPHS).map(([k, t]) => [k, t.split('|').map(l => l.split(' ').map((p): Point => [+p[0], +p[1]]))]));
const ADVANCE = 5.5;

/** The lines of a text of this height, with its middle at (0, 0). Capitals only. */
export function strokes(text: string, height: number): Ring[] {
  const k = height / 6, lines = [...text.toUpperCase()].flatMap((c, i) => (LINES[c] ?? LINES['-']).map(l => l.map(([x, y]): Point => [(x + i * ADVANCE) * k, y * k])));
  const b = bounds(lines), at: Point = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
  return lines.map(l => l.map(([x, y]) => [x - at[0], y - at[1]]));
}
/** An arrow with a head at both ends, along x, with its middle at (0, 0). */
export const arrow = (length: number, head: number): Ring[] => { const a = length / 2, h = head / 2; return [[[-a, 0], [a, 0]], [[-a + h, h], [-a, 0], [-a + h, -h]], [[a - h, h], [a, 0], [a - h, -h]]]; };
