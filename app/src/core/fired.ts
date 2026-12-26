// What the test tiles of the user's own kiln mean for one job: which of its colors are proven, which came out badly, which still need a test, and the print as it came out of the kiln.
//
// A color of the drawing and a test belong together when the test was made the same way and to the cone of one of the planned firings, and its "meant" color is within `NEAR` of the color drawn.
// A test without a "meant" color is matched by name instead, only with a color that has a name of its own (our patterns). Nothing here changes a job: `firedJob` gives a copy to look at.
import { coneCelsius } from './kiln.ts';
import type { Artwork, Job, Print } from './job.ts';
import { methodOf } from './decorPlace.ts';
import { colorsOf, inOwnKiln, type MyKiln } from './myKiln.ts';
import { patternOf } from './patternLay.ts';
import { artOf, layersOf, together } from './prints.ts';
import { cameOut, colorName, dayOfTest, firedAs, type TestTile } from './testTiles.ts';
import { plural } from './words.ts';

/** As far as two colors may lie apart and still count as one: the distance in CIE Lab (ΔE 1976), where about 2 is the least one sees side by side. Our own choice, and strict: a neighbor shade is not proven by this one. */
export const NEAR = 4;
export const NEAR_SAYS = `A test counts for a color of the drawing when it was made the same way, to the same cone, and the color it was meant to be is the same or hardly to be told apart (a distance of ${NEAR} at most in Lab color; our own limit). Hold, clear glaze, blank and place in the kiln are shown, but not compared.`;
/** A color in CIE Lab, for daylight (D65). */
export function labOf(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), f = (t: number) => t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116;
  const x = f((0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047), y = f(0.2126729 * r + 0.7151522 * g + 0.072175 * b), z = f((0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
export const colorsApart = (a: string, b: string): number => { const p = labOf(a), q = labOf(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };

/** Cones are compared by their heat on the chart, so that "cone 06" and "06" are one. Null where it is not known. */
const heatOf = (cone: string | null): number | null => cone ? coneCelsius(cone) : null;
const firingCones = (p: Print): Set<number | null> => new Set((p.firings ?? []).flatMap(f => heatOf(f.cone) ?? []));

export type ColorState = {
  hex: string; /** Only a color of our own patterns has one. */ name: string | null;
  /** good: proven. bad: came out badly. open: tested, but nobody has said whether it is good. other: tested only at another cone or in another way. none: not tested. */ state: 'good' | 'bad' | 'open' | 'other' | 'none';
  test: TestTile | null; /** How the test was found, and how far its color lies from the one drawn. */ by: 'color' | 'name'; apart: number;
};
/** The colors of a print with its border, most used first; empty for a photo or printed stone, which have no separate ones. */
export function colorsIn(job: Job, p: Print): { hex: string; name: string | null }[] {
  const names = new Map<string, string>(), all = new Set<string>();
  for (const q of together(job, p)) {
    const a = artOf(job, q); if (a.from?.look === 'stone') continue; for (const c of colorsOf(a)) all.add(c);
    if (a.pattern) for (const c of patternOf(a.pattern.id)?.colors ?? []) if (!a.pattern.colors[c.key]) names.set(c.hex.toLowerCase(), c.name);
  }
  return [...all].map(hex => ({ hex, name: names.get(hex) ?? null }));
}
/** Of one product (name, maker and number) made and fired alike, only the last test counts: a color can fail first and come out well later, or the other way round. */
function lastOfEach(tests: TestTile[]): TestTile[] {
  const last = new Map<string, TestTile>();
  for (const t of tests) { const key = [t.name, t.maker, t.number, t.meant ?? '', t.method, heatOf(t.cone)].join('/').toLowerCase(), had = last.get(key); if (!had || t.date >= had.date) last.set(key, t); }
  return [...last.values()];
}
const RANK = { good: 0, bad: 1, open: 2 } as const, stateOf = (t: TestTile) => t.good === null ? 'open' as const : t.good ? 'good' as const : 'bad' as const;
/** Where every color of a print stands. Of several tests that fit, a good one goes before a bad one, then the nearest color, then the latest. */
export function colorStates(job: Job, p: Print, my: MyKiln): ColorState[] {
  const cones = firingCones(together(job, p)[0]), tests = lastOfEach(my.tests);
  return colorsIn(job, p).map(({ hex, name }): ColorState => {
    const near = tests.flatMap((t): (Pick<ColorState, 'by' | 'apart'> & { t: TestTile })[] => { if (t.meant) { const apart = colorsApart(hex, t.meant); return apart <= NEAR ? [{ t, by: 'color', apart }] : []; } return name && t.name.trim().toLowerCase() === name.toLowerCase() ? [{ t, by: 'name', apart: 0 }] : []; })
      .sort((a, b) => a.apart - b.apart || (a.t.date < b.t.date ? 1 : a.t.date > b.t.date ? -1 : 0));
    const fits = near.filter(({ t }) => t.method === p.method && cones.has(heatOf(t.cone))).sort((a, b) => RANK[stateOf(a.t)] - RANK[stateOf(b.t)]), hit = fits[0] ?? near[0];
    return hit ? { hex, name, state: fits.length ? stateOf(hit.t) : 'other', test: hit.t, by: hit.by, apart: hit.apart } : { hex, name, state: 'none', test: null, by: 'color', apart: 0 };
  });
}
const coneWords = (p: Print): string => { const all = [...new Set((p.firings ?? []).flatMap(f => f.cone ?? []))]; return all.length ? `at cone ${all.join(' or ')}` : ''; };
/** One color in words: tested when and how it came out, or not tested yet. */
export function stateWords(job: Job, p: Print, s: ColorState): string {
  const at = coneWords(together(job, p)[0]); if (!s.test) return `Not tested yet${at && ` ${at}`}.`;
  const t = s.test, match = s.by === 'name' ? ' Found by its name; the test does not say what color it was meant to be.' : s.apart > 0.5 ? ` The test was for ${t.meant}, not quite this color.` : '';
  if (s.state === 'other') return `Not tested yet ${at || 'for this firing, whose cone is not typed'}${methodOf(p) ? ', made this way' : ''}. There is a test of ${colorName(t)} (${[t.method === p.method ? '' : t.method ? 'made another way' : 'how it was made not noted', firedAs(t)].filter(Boolean).join(', ')}), ${t.good === false ? 'not good' : 'which does not prove it here'}.${match}`;
  return `Tested on ${dayOfTest(t)} with ${colorName(t)}, ${firedAs(t)}: came out ${cameOut(t)}. ${s.state === 'good' ? 'Good.' : s.state === 'bad' ? 'NOT good.' : 'Not judged yet.'}${match}`;
}
export type TestPlan = { states: ColorState[]; /** Left out of the next test tile. */ proven: ColorState[]; /** To be tried: never tested, tested otherwise, came out badly, or not judged. */ todo: ColorState[]; /** What is wrong, for the screen and the paper. */ warnings: string[]; /** The plan in a sentence or two. */ line: string };
/** Which colors the next test tile needs. */
export function testPlan(job: Job, p: Print, my: MyKiln): TestPlan {
  const states = colorStates(job, p, my), proven = states.filter(s => s.state === 'good'), todo = states.filter(s => s.state !== 'good'), head = together(job, p)[0], tiles = head.work?.tests ?? null;
  const warnings = states.filter(s => s.state === 'bad').map(s => `${s.name ? `${s.name} (${s.hex})` : s.hex} did not come out well: ${colorName(s.test!)}, ${firedAs(s.test!)}, ${dayOfTest(s.test!)}: ${cameOut(s.test!)}. Do not fire the job with it: try another color, cone or glaze on a test tile first.`);
  const line = !states.length ? 'A photo or printed stone has no separate colors, so tests cannot be matched to it. Fire one whole tile of it first.'
    : !firingCones(head).size ? 'Type the cone of the firing first: a test counts only for the cone it was fired to.'
    : !todo.length ? `All ${plural(states.length, 'color')} have come out well before at this cone. No color needs a test${tiles ? `, and ${plural(tiles, 'tile')} for tests ${tiles === 1 ? 'is' : 'are'} planned: keep one to try the blank, the cut and the grout` : '; still fire one tile first to try the blank, the cut and the grout'}.`
    : `${proven.length ? `${proven.length} of ${plural(states.length, 'color')} ${proven.length === 1 ? 'is' : 'are'} proven and need${proven.length === 1 ? 's' : ''} no test. ` : ''}${todo.length === 1 ? 'One color still needs' : `${todo.length} colors still need`} a good test${tiles === 0 ? ', and no tile for tests is planned' : ''}.`;
  return { states, proven, todo, warnings, line };
}

// ---- As it came out of the kiln ----
/** The colors that a good test of this kiln changes: drawn to fired. */
export function firedColors(job: Job, p: Print, my: MyKiln): Map<string, string> {
  return inOwnKiln(p) ? new Map(colorStates(job, p, my).flatMap(s => s.state === 'good' && s.test!.out ? [[s.hex, s.test!.out] as const] : [])) : new Map();
}
const made = new WeakMap<Artwork, Map<string, Artwork>>();
/** A copy of a drawing in other colors; the drawing itself stays. The same colors give the same copy, so that what was painted of it can be kept. */
export function recolored(a: Artwork, colors: Map<string, string>): Artwork {
  const wanted = a.kind === 'svg' && a.from?.look !== 'stone' ? [...colors].filter(([from, to]) => from !== to) : []; if (!wanted.length) return a;
  const key = wanted.map(c => c.join('>')).sort().join(), all = made.get(a) ?? new Map<string, Artwork>(), had = all.get(key); made.set(a, all); if (had) return had;
  const to = new Map(wanted), long = (c: string) => { const h = c.toLowerCase(); return h.length === 4 ? `#${[...h.slice(1)].map(x => x + x).join('')}` : h.slice(0, 7); };
  // The same places where colorsOf finds them; what stands after six digits is how much shows through.
  const copy: Artwork = { ...a, data: a.data.replace(/((?:fill|stroke|stop-color)\s*[=:]\s*["']?\s*)(#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3})\b)/gi, (whole, before: string, c: string) => { const now = to.get(long(c)); return now ? `${before}${now}${c.length === 9 ? c.slice(7) : ''}` : whole; }) };
  all.set(key, copy); return copy;
}
/** A copy of the job to look at, its prints in the colors that came out of the kiln where a good test says so. The same job when there is none. Never to be saved. */
export function firedJob(job: Job, my: MyKiln): Job {
  let artworks = job.artworks ?? []; const taken = new Set(artworks.map(a => a.id)), prints = (job.prints ?? []).map(p => {
    if (!layersOf(job, p).length) return p; const a = artOf(job, p), now = recolored(a, firedColors(job, p, my)); if (now === a) return p;
    // The same picture made in two ways comes out in two ways.
    const alone = job.prints!.every(q => q.art !== p.art || q === p); if (alone) { artworks = artworks.map(x => x === a ? now : x); return p; }
    let id = `${a.id.slice(0, 40)}-fired-${p.id}`.slice(0, 60); while (taken.has(id)) id = `${id.slice(0, 56)}-${taken.size}`; taken.add(id); artworks = [...artworks, { ...now, id }]; return { ...p, art: id };
  });
  return artworks === job.artworks || artworks.every((a, i) => a === job.artworks?.[i]) && artworks.length === job.artworks?.length ? job : { ...job, artworks, prints };
}
/** What a picture in the fired colors shows, to be said wherever it stands. */
export function firedWords(job: Job, my: MyKiln): string {
  const all = (job.prints ?? []).filter(p => inOwnKiln(p) && layersOf(job, p).length && together(job, p)[0] === p).flatMap(p => colorStates(job, p, my)), good = all.filter(s => s.state === 'good' && s.test!.out).length;
  return good ? `${good} of ${plural(all.length, 'color')} ${good === 1 ? 'is' : 'are'} shown as ${good === 1 ? 'it' : 'they'} came out of your kiln${good < all.length ? ', the rest as drawn' : ''}.` : 'No color of this job has a good test with the color that came out, so all are as drawn.';
}
