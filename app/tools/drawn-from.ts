// Which drawing a small picture of the design library was made from: a sum over the drawing by rule and its stones, kept beside the pictures. tests/art-pictures.test.ts compares it with
// what the app draws today, so a picture that shows an older drawing is found. How a stone is painted is not in it.
import { createHash } from 'node:crypto';
import { lineOf, madeArt, MADE_ART } from '../src/core/artShelf.ts';
import { borderArt } from '../src/core/borderArt.ts';

export const DRAWN_FROM = new URL('../src/assets/designs/drawn-from.json', import.meta.url);
/** Rounded to a thousandth, so that the last digit of a sum of fractions, which may differ from one computer to the next, does not count. */
const sum = (drawing: unknown) => createHash('sha256').update(JSON.stringify(drawing, (_, v) => typeof v === 'number' ? Math.round(v * 1000) / 1000 || 0 : v)).digest('hex').slice(0, 16);
export const pictured: { id: string; drawing: () => string }[] = [...MADE_ART.filter(a => lineOf(a)).map(a => ({ id: a.id as string, drawing: () => sum(madeArt(a.id, 48, 48, 1)) })), ...borderArt().map(b => ({ id: `border-${b.id}`, drawing: () => sum(b) }))];
