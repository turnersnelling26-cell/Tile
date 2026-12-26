// How the test tiles came out of the user's own kiln: one entry for each color tried, as they typed it. Kept with the kiln, so for all jobs. What it means for a job is in fired.ts.
import { coneCelsius } from './kiln.ts';
import { METHOD_IDS } from './decorMethods.ts';
import { FormatError } from './schema.ts';

export type TestTile = {
  id: string; /** The color as it stands on the jar: name, maker and number. */ name: string; maker: string; number: string;
  /** The color it was meant to be, as shown on screen (#rrggbb). */ meant: string | null;
  /** How the tile was made (decorMethods.ts), the cone it was fired to and minutes held there. */ method: string | null; cone: string | null; hold: number | null;
  /** The clear glaze over it, as typed; empty when there was none or it was not said. */ glaze: string;
  /** What came out: a color, words, or both. */ out: string | null; words: string;
  /** Whether it may be used so. Null while nobody has said. */ good: boolean | null;
  /** 2026-12-26 */ date: string; note: string;
};
export const MOST_TESTS = 3000;
const HEX = /^#[0-9a-f]{6}$/, DAY = /^\d{4}-\d\d-\d\d$/;
/** A color as people type it, #1f7a3a, 1F7A3A or #fff; null when it is none. */
export function hexOf(text: string): string | null {
  const t = text.trim().toLowerCase().replace(/^#?/, '#'); return HEX.test(t) ? t : /^#[0-9a-f]{3}$/.test(t) ? `#${[...t.slice(1)].map(c => c + c).join('')}` : null;
}
/** What was typed for one test, checked. Fails in words. */
export function readTest(v: unknown, at = 'A test tile'): TestTile {
  if (typeof v !== 'object' || v === null) throw new FormatError(`${at} is not understood.`);
  const d = v as Record<string, unknown>, bad = (what: string): never => { throw new FormatError(`${at}: ${what}`); };
  const text = (k: string, most = 500): string => { const t = d[k]; if (t === undefined || t === null) return ''; if (typeof t !== 'string' || t.length > most) return bad(`“${k}” must be text of at most ${most} letters.`); return t.trim(); };
  const color = (k: string): string | null => { const t = d[k]; if (t === undefined || t === null || t === '') return null; return typeof t === 'string' && hexOf(t) || bad(`“${String(t)}” is no color such as #1f7a3a.`); };
  const id = text('id', 80), name = text('name', 200), cone = text('cone', 20).replace(/^(cone|\^|Δ)\s*/i, ''), method = text('method', 40), date = text('date', 10), hold = d.hold ?? null, good = d.good ?? null;
  if (!id) bad('its id is missing.'); if (!name) bad('the name of the color is missing.');
  if (cone && coneCelsius(cone) === null) bad(`“${cone}” is no cone of the Orton chart, such as 06 or 6.`);
  if (method && !(METHOD_IDS as readonly string[]).includes(method)) bad(`“${method}” is not a way of making it. There are: ${METHOD_IDS.join(', ')}.`);
  if (hold !== null && (typeof hold !== 'number' || !(hold >= 0 && hold <= 6000))) bad('the hold must be minutes.'); if (good !== null && typeof good !== 'boolean') bad('good must be yes, no or left out.');
  if (date && (!DAY.test(date) || Number.isNaN(Date.parse(date)))) bad(`“${date}” is no day such as 2026-12-26.`);
  return { id, name, maker: text('maker', 200), number: text('number', 100), meant: color('meant'), method: method || null, cone: cone || null, hold: hold as number | null, glaze: text('glaze', 200), out: color('out'), words: text('words', 1000), good: good as boolean | null, date, note: text('note', 2000) };
}
export function readTests(v: unknown): TestTile[] {
  if (v === undefined || v === null) return []; // a kiln kept before there were any
  if (!Array.isArray(v) || v.length > MOST_TESTS) throw new FormatError('The kiln: its test tiles are not understood.');
  const all = v.map((t, i) => readTest(t, `Test tile ${i + 1}`)); if (new Set(all.map(t => t.id)).size < all.length) throw new FormatError('The kiln: two test tiles have the same id.');
  return all;
}
/** "Cobalt, Mayco SC-76" */
export const colorName = (t: TestTile): string => [t.name, [t.maker, t.number].filter(Boolean).join(' ')].filter(Boolean).join(', ');
export const dayOfTest = (t: TestTile): string => t.date ? new Date(`${t.date}T00:00:00Z`).toLocaleDateString('en-US', { dateStyle: 'medium', timeZone: 'UTC' }) : 'a day not noted';
/** What came out, in words. */
export const cameOut = (t: TestTile): string => [t.out, t.words].filter(Boolean).join(', ') || 'nothing noted about its color';
export const goodWords = (t: TestTile): string => t.good === null ? 'not judged yet' : t.good ? 'good' : 'NOT good';
/** Cone, hold and clear glaze. */
export const firedAs = (t: TestTile): string => [t.cone ? `cone ${t.cone}` : 'cone not noted', t.hold !== null ? `held ${t.hold} min` : '', t.glaze ? `under ${t.glaze}` : ''].filter(Boolean).join(', ');
