// Is a floor ready for tile? How far its joists bend, what lies on them, how flat it was found by heights taken from one level line, and what self-leveler makes it
// flat: how deep, how many bags, which primer. It shows what the makers' sheets and the code's table say. It is never an approval: a professional decides.
import { areaMm2, lengthMm, type Item, type Product } from './catalog.ts';
import { flatLimit } from './flat.ts';
import { bedAt, floorBeds } from './floorDrain.ts';
import { area, bounds, type Point, type Ring } from './geometry.ts';
import { cutFrom, newId, type Job, type JOISTS, type Part, type Prep, type Surface, type WOODS } from './job.ts';
import { asPart, coverageOf, itemName, listPartPrice, type Catalog } from './products.ts';
import { crossed, tileable } from './surface.ts';
import { BEHIND_WORDS, COVER_WORDS } from './tearout.ts';
import { formatCut, formatLength, inches, SQFT_MM2, tidy } from './units.ts';
import { plural, WEIGHT_SOURCE } from './words.ts';

export type Reading = Prep['readings'][number];
type Wood = Exclude<typeof WOODS[number], 'unknown'>;
type Joist = Exclude<typeof JOISTS[number], 'other'>;

const BOISE = 'Boise Cascade, U.S. Technical Note GE-06, Designing for Ceramic or Stone Tile Floor Finishes (Rev 11-26), which sums up the 2023 TCNA Handbook';
const CODE = 'https://www.seattle.gov/documents/Departments/SDCI/Codes/SeattleResidentialCode/2021SRCChapter5.pdf';
const RS = 'https://www.custombuildingproducts.com/product-pdf?id=533', PNB = 'https://cdnmdm.laticrete.com/Datasheet/NA/154/Datasheet_NA_en_154.pdf';
export const PREP_SOURCES = [
  `Stiffness: ${BOISE}: under all the load, usually L/360 for ceramic or glass and L/720 for natural stone. Custom’s sheet of LevelQuik RS says the same (${RS}); LATICRETE’s sheets say L/480 for stone (${PNB}).`,
  'Subfloors: Table A of the same note. It leaves out much that the handbook says about each assembly.',
  `Spans: Table R502.3.1(2) as printed in the 2021 Seattle Residential Code (${CODE}), for No. 2 lumber, 40 lb per sq ft of people and furniture. How stiff each wood is was worked back from the spans there that stiffness decides. Your local code may differ.`,
  `Weights: ${WEIGHT_SOURCE}. Self-leveler is counted as heavy as mortar.`,
  'Flatness: your own limits under Setting. A bump and a dip count alike: how far the floor is from a straight line between two points up to 10 ft apart.',
];

/** Only what speaks of the floors that are shown: a slab has no joists and no lumber. */
export const prepSources = (all: PrepSum[]): string[] => all.some(x => x.prep.base === 'wood') ? PREP_SOURCES : all.length ? PREP_SOURCES.filter(t => /^(Weights|Flatness):/.test(t)) : [];

/** Real width and depth (in). */
const SIZE: Record<Joist, [number, number]> = { '2x6': [1.5, 5.5], '2x8': [1.5, 7.25], '2x10': [1.5, 9.25], '2x12': [1.5, 11.25] };
export const JOIST_WORDS: Record<typeof JOISTS[number], string> = { '2x6': '2 x 6', '2x8': '2 x 8', '2x10': '2 x 10', '2x12': '2 x 12', other: 'I-joists, trusses or other' };
export const WOOD_WORDS: Record<typeof WOODS[number], string> = { df: 'Douglas fir-larch', spf: 'Spruce-pine-fir', sp: 'Southern pine', hf: 'Hem-fir', unknown: 'Not known' };
/** psi, for No. 2, worked back from the code's table: `tests/prep.test.ts` gets its stiffness-limited spans out again. */
export const STIFF: Record<Wood, number> = { df: 1.6e6, spf: 1.4e6, sp: 1.4e6, hf: 1.3e6 };
/** Longest spans, feet and inches, of 2x6, 2x8, 2x10 and 2x12, with 10 and with 20 lb per sq ft of dead load. */
const SPANS: Record<string, Record<Wood, [string, string]>> = {
  12: { df: ['10-9 14-2 18-0 20-11', '10-8 13-6 16-5 19-1'], hf: ['10-0 13-2 16-10 20-4', '10-0 13-1 16-0 18-6'], sp: ['10-3 13-6 16-2 19-1', '9-10 12-6 14-9 17-5'], spf: ['10-3 13-6 17-3 20-7', '10-3 13-3 16-3 18-10'] },
  16: { df: ['9-9 12-9 15-7 18-1', '9-3 11-8 14-3 16-6'], hf: ['9-1 12-0 15-2 17-7', '8-11 11-4 13-10 16-1'], sp: ['9-4 11-10 14-0 16-6', '8-6 10-10 12-10 15-1'], spf: ['9-4 12-3 15-5 17-10', '9-1 11-6 14-1 16-3'] },
  19.2: { df: ['9-2 11-8 14-3 16-6', '8-5 10-8 13-0 15-1'], hf: ['8-7 11-3 13-10 16-1', '8-2 10-4 12-8 14-8'], sp: ['8-6 10-10 12-10 15-1', '7-9 9-10 11-8 13-9'], spf: ['8-9 11-6 14-1 16-3', '8-3 10-6 12-10 14-10'] },
  24: { df: ['8-3 10-5 12-9 14-9', '7-6 9-6 11-8 13-6'], hf: ['7-11 10-2 12-5 14-4', '7-4 9-3 11-4 13-1'], sp: ['7-7 9-8 11-5 13-6', '7-0 8-10 10-5 12-4'], spf: ['8-1 10-3 12-7 14-7', '7-5 9-5 11-6 13-4'] },
};
const ROWS = [12, 16, 19.2, 24];
/** The code's longest span (mm), or null where its table ends. `dead`: lb per sq ft. For a wood nobody knows, the shortest of the four. */
export function codeSpan(size: Joist, wood: Prep['joists']['wood'], spacing: number, dead: number): number | null {
  const row = ROWS.find(r => spacing <= inches(r) + 1), col = dead <= 10.05 ? 0 : dead <= 20.05 ? 1 : null; if (row === undefined || col === null) return null;
  const of = (w: Wood) => { const [ft, more] = SPANS[row][w][col].split(' ')[(['2x6', '2x8', '2x10', '2x12'] as const).indexOf(size)].split('-').map(Number); return inches(ft * 12 + more); };
  return wood === 'unknown' ? Math.min(...(Object.keys(STIFF) as Wood[]).map(of)) : of(wood);
}
/** How far an evenly loaded joist on two supports bends in its middle (mm). `load`: lb per sq ft. */
export function bend(size: Joist, wood: Prep['joists']['wood'], spacing: number, span: number, load: number, doubled = false): number {
  const [b, d] = SIZE[size], E = STIFF[wood === 'unknown' ? 'hf' : wood], I = b * d ** 3 / 12 * (doubled ? 2 : 1), w = load * (spacing / 25.4) / 144, L = span / 25.4;
  return 5 * w * L ** 4 / (384 * E * I) * 25.4;
}

export type Over = 'mat' | 'board' | 'leveler';
export type Assembly = { name: string; tile: ('ceramic' | 'glass' | 'stone')[]; /** Joists up to this far apart, and the least subfloor and second layer of plywood (in). */ apart: number; deck: number; second: number; over: Over | null; osb?: boolean };
const C: Assembly['tile'] = ['ceramic'], CG: Assembly['tile'] = ['ceramic', 'glass'];
/** Wood floors of the 2023 TCNA Handbook, as Table A of Boise Cascade's note lists them, without those on a mortar bed, poured gypsum or birch panels and those with heating pipes. */
export const ASSEMBLIES: Assembly[] = [
  { name: 'F142', tile: C, apart: 16, deck: 19 / 32, second: 19 / 32, over: null }, { name: 'F143', tile: C, apart: 16, deck: 19 / 32, second: 15 / 32, over: null }, { name: 'F144', tile: CG, apart: 16, deck: 19 / 32, second: 0, over: 'board' },
  { name: 'F146', tile: CG, apart: 16, deck: 19 / 32, second: 0, over: 'board' }, { name: 'F147', tile: C, apart: 24, deck: 23 / 32, second: 3 / 8, over: null }, { name: 'F148', tile: C, apart: 19.2, deck: 23 / 32, second: 0, over: 'mat' },
  { name: 'F149', tile: C, apart: 24, deck: 23 / 32, second: 19 / 32, over: null }, { name: 'F150', tile: C, apart: 16, deck: 19 / 32, second: 15 / 32, over: null }, { name: 'F151', tile: C, apart: 24, deck: 7 / 8, second: 0, over: 'board' },
  { name: 'F152', tile: C, apart: 24, deck: 23 / 32, second: 3 / 8, over: null }, { name: 'F155', tile: C, apart: 24, deck: 23 / 32, second: 19 / 32, over: null, osb: true }, { name: 'F170', tile: CG, apart: 16, deck: 19 / 32, second: 0, over: 'board' },
  { name: 'F175', tile: C, apart: 16, deck: 19 / 32, second: 0, over: 'board' }, { name: 'F185', tile: CG, apart: 19.2, deck: 23 / 32, second: 0, over: 'leveler' }, { name: 'F250', tile: ['stone'], apart: 16, deck: 19 / 32, second: 15 / 32, over: 'board' },
];
const OVER_WORDS: Record<Over, string> = { mat: 'an uncoupling mat', board: 'backer board', leveler: 'cement self-leveler' };
export type Under = { tile: Assembly['tile'][number]; /** mm */ apart: number; deck: number; second: number; osb: boolean; over: Over[] };
/** Assemblies this floor makes as it is, and those it would make with something more on it, with that in words. */
export function assembliesFor(f: Under): { fits: Assembly[]; with: { a: Assembly; more: string }[] } {
  const could = ASSEMBLIES.filter(a => a.tile.includes(f.tile) && f.apart <= inches(a.apart) + 1 && f.deck >= inches(a.deck) - 0.8 && (!f.osb || a.osb)), lacks = (a: Assembly) => [f.second < inches(a.second) - 0.8 ? 'plywood' : '', a.over && !f.over.includes(a.over) ? 'over' : ''].filter(Boolean);
  return { fits: could.filter(a => !lacks(a).length), with: could.flatMap(a => { const l = lacks(a); return l.length ? [{ a, more: [l.includes('plywood') ? `${formatLength(inches(a.second), 'in')} of plywood` : '', l.includes('over') ? OVER_WORDS[a.over!] : ''].filter(Boolean).join(' and ') }] : []; }) };
}

export type LevelerRule = { /** Deepest in one pour, and least over concrete and over wood (mm); null where its sheet names none. */ most: number; slab: number; wood: number | null; /** Lath on wood; whether it may go on OSB. */ lath: string; osb: boolean; /** Over a mat for tile. */ mat: number | null; primers: string[]; says: string; url: string; /** What the catalog quotes its maker as ruling out. */ notFor?: string };
const lathSays = 'metal lath of 2.5 lb per sq yd, fastened every 6 to 8 in over the primer';
/** Read in the makers' sheets on 2026-12-24. */
export const LEVELERS: Record<string, LevelerRule> = {
  'custom-levelquik-rs': { most: inches(1.5), slab: 0, wood: null, lath: lathSays, osb: true, mat: null, primers: ['custom-levelquik-primer', 'custom-mbp'], says: 'From a feather edge to 1-1/2 in at once. Tile after 4 hours.', url: RS, notFor: 'sloped surfaces that require drainage' },
  'custom-levelquik-es': { most: inches(1.5), slab: 0, wood: null, lath: lathSays, osb: true, mat: null, primers: ['custom-levelquik-primer', 'custom-mbp'], says: 'From a feather edge to 1-1/2 in at once. Tile after 12 hours.', url: 'https://www.custombuildingproducts.com/product-pdf?id=652' },
  'custom-levellite': { most: inches(2), slab: 0, wood: null, lath: lathSays, osb: true, mat: null, primers: ['custom-levelquik-primer', 'custom-mbp'], says: 'From a feather edge to 2 in at once.', url: 'https://www.custombuildingproducts.com/product-pdf?id=536' },
  'laticrete-nxt-level': { most: inches(3), slab: inches(0.125), wood: inches(0.5), lath: 'diamond lath', osb: false, mat: null, primers: ['laticrete-prime-n-bond'], says: '1/8 to 3 in, tapered to zero at edges; on wood at least 1/2 in, over diamond lath. Tile after 2 to 3 hours.', url: 'https://cdnmdm.laticrete.com/Datasheet/NA/140/Datasheet_NA_en_140.pdf' },
  'laticrete-nxt-level-plus': { most: inches(2), slab: inches(0.125), wood: inches(0.25), lath: '', osb: true, mat: inches(0.5), primers: ['laticrete-prime-n-bond'], says: '1/8 to 2 in on concrete, 1/4 to 2 in on wood, without lath; at least 1/2 in over STRATA_MAT or STRATA_HEAT.', url: 'https://cdnmdm.laticrete.com/Datasheet/NA/144/Datasheet_NA_en_144.pdf' },
};
/** Our own starting value where a sheet names no least thickness on wood: enough to flow over the lath. */
const OVER_LATH = inches(0.375), LATH_SHEET = 18 * SQFT_MM2;

/** Floors that this can be asked of: dry ones indoors. A shower floor falls to its drain, so nothing is leveled there. */
export const prepable = (job: Job): Surface[] => job.surfaces.filter(s => s.type === 'floor' && !s.wet && !s.outdoors && Math.abs(s.place.tiltDeg) < 45 && !crossed(job, s));
const box = (s: Surface) => bounds([s.outline]);
export function startPrep(job: Job, s: Surface): Prep {
  const b = box(s), most = Math.max(b.x1 - b.x0, b.y1 - b.y0) / 304.8, step = inches(12 * Math.max(2, Math.ceil(most / 8)));
  return { surface: s.id, base: job.build ? job.build.floor === 'concrete' ? 'slab' : 'wood' : /\bslab\b|^concrete\b(?! board)/i.test(s.substrate) ? 'slab' : 'wood', joists: { size: '2x10', wood: 'unknown', spacing: job.build?.floor === 'wood' ? job.build.studs : inches(16), span: null, doubled: false }, deck: 'unknown', deckThick: null, second: 0, cracks: 'unknown', moisture: 'not-tested', dead: 10, live: 40, step, readings: [], pour: null };
}
export const prepsOf = (job: Job): { prep: Prep; surface: Surface }[] => (job.prep ?? []).flatMap(prep => { const surface = prepable(job).find(s => s.id === prep.surface); return surface ? [{ prep, surface }] : []; });
export const withPrep = (job: Job, next: Prep): Job => ({ ...job, prep: job.prep?.some(p => p.surface === next.surface) ? job.prep.map(p => p.surface === next.surface ? next : p) : [...job.prep ?? [], next] });
/** Forgets all of a floor, and takes its leveler off the list. */
export function withoutPrep(job: Job, surface: string): Job {
  const { prep = [], ...rest } = job, left = prep.filter(p => p.surface !== surface);
  return { ...rest, parts: job.parts.filter(p => p.counts?.floor !== surface), ...left.length ? { prep: left } : {} };
}

// ---- Heights ----
const SAME = 2;
function inRing([x, y]: Point, r: Ring): boolean {
  let hit = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [ax, ay] = r[j], [bx, by] = r[i], l = Math.hypot(bx - ax, by - ay) || 1, t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l ** 2));
    if (Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)) < SAME) return true;
    if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) hit = !hit;
  }
  return hit;
}
/** Marks from one wall to the other, `step` apart; the last space is what is left, and a small rest joins the one before. */
function marks(a: number, b: number, step: number): number[] {
  const out = [a]; for (let v = a + step; v < b - step * 0.35; v += step) out.push(v); return [...out, b];
}
export type Grid = { xs: number[]; ys: number[]; /** Height of each point (mm, up from the lowest reading), row by row from the front; null where none was taken, or no floor is. */ at: (number | null)[][]; /** Whether there is floor. */ there: boolean[][] };
export function gridOf(s: Surface, p: Pick<Prep, 'step' | 'readings'>): Grid {
  const b = box(s), xs = marks(b.x0, b.x1, p.step), ys = marks(b.y0, b.y1, p.step), low = Math.max(...p.readings.map(r => r.down), -Infinity);
  const there = ys.map(y => xs.map(x => inRing([x, y], s.outline)));
  return { xs, ys, there, at: ys.map((y, r) => xs.map((x, c) => { const hit = there[r][c] ? p.readings.find(q => Math.hypot(q.at[0] - x, q.at[1] - y) < SAME) : undefined; return hit ? low - hit.down : null; })) };
}
/** With one height typed, changed, or taken away (null). */
export const withReading = (p: Prep, at: Point, down: number | null): Prep => { const rest = p.readings.filter(r => Math.hypot(r.at[0] - at[0], r.at[1] - at[1]) >= SAME); return { ...p, readings: down === null ? rest : [...rest, { at, down }] }; };

/** Height at any point of the floor, straight from mark to mark. Where a mark was not read, those near it speak for it. */
export function heightAt(g: Grid): (x: number, y: number) => number {
  const known = g.at.flatMap((row, r) => row.flatMap((h, c) => h === null ? [] : [{ x: g.xs[c], y: g.ys[r], h }]));
  const full = g.at.map((row, r) => row.map((h, c) => { if (h !== null) return h; let n = 0, t = 0; for (const k of known) { const w = 1 / ((k.x - g.xs[c]) ** 2 + (k.y - g.ys[r]) ** 2); n += w * k.h; t += w; } return n / t; }));
  const cell = (list: number[], v: number) => { let i = 0; while (i < list.length - 2 && v > list[i + 1]) i++; return [i, Math.min(1, Math.max(0, (v - list[i]) / (list[i + 1] - list[i] || 1)))]; };
  return (x, y) => { const [c, u] = cell(g.xs, x), [r, v] = cell(g.ys, y); return (full[r][c] * (1 - u) + full[r][c + 1] * u) * (1 - v) + (full[r + 1][c] * (1 - u) + full[r + 1][c + 1] * u) * v; };
}
export type Off = { a: Point; b: Point; /** Where it is furthest from the line between a and b. */ at: Point; /** mm, up for a bump and negative for a dip. */ off: number; limit: number; length: number };
/** Where the floor is worst against its limit, of all straight lines through at least three heights, up to 10 ft. Null with too few heights. */
export function worstLine(job: Job, s: Surface, g: Grid): Off | null {
  let worst: Off | null = null; const R = g.ys.length, C = g.xs.length;
  for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
    const run: { p: Point; h: number }[] = [];
    for (let i = 0; r + i * dr >= 0 && r + i * dr < R && c + i * dc < C; i++) {
      const h = g.at[r + i * dr][c + i * dc], p: Point = [g.xs[c + i * dc], g.ys[r + i * dr]]; if (h === null) break;
      const [first, second] = [run[0]?.p, run[1]?.p]; if (second && Math.abs((second[0] - first[0]) * (p[1] - first[1]) - (second[1] - first[1]) * (p[0] - first[0])) > 10 * Math.hypot(second[0] - first[0], second[1] - first[1])) break;
      run.push({ p, h }); const [a, b] = [run[0], run[i]], length = Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1]); if (length > 3048 + 5) break;
      for (const m of run.slice(1, -1)) { const t = Math.hypot(m.p[0] - a.p[0], m.p[1] - a.p[1]) / length, off = m.h - (a.h + (b.h - a.h) * t), limit = flatLimit(job, s.id, length); if (!worst || Math.abs(off) / limit > Math.abs(worst.off) / worst.limit + 1e-9) worst = { a: a.p, b: b.p, at: m.p, off, limit, length }; }
    }
  }
  return worst;
}

export type Pour = { /** mm³, mm², without waste. */ volume: number; area: number; mean: number; deepest: number; /** Height of its face over the lowest reading (mm). */ top: number };
const ENOUGH = 3;
function pourFrom(s: Surface, p: Prep, g = gridOf(s, p)): Pour | null {
  const heights = g.at.flat().filter(h => h !== null); if (!p.pour || heights.length < ENOUGH) return null;
  const at = heightAt(g), top = Math.max(...heights) + p.pour.least, faces = tileable(s), b = box(s), all = area(faces), N = 72, dx = (b.x1 - b.x0) / N, dy = (b.y1 - b.y0) / N; let sum = 0, n = 0;
  const on = (q: Point) => faces.some(f => inRing(q, f.outer) && !f.holes.some(h => inRing(q, h)));
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const q: Point = [b.x0 + (i + 0.5) * dx, b.y0 + (j + 0.5) * dy]; if (on(q)) { sum += top - at(...q); n++; } }
  const mean = n ? sum / n : 0; return { volume: mean * all, area: all, mean, deepest: top - Math.min(...heights), top };
}
/** What is poured on a floor, by the drawing and heights as they are now. */
export const pourOf = (job: Job, surface: string): Pour | null => { const hit = prepsOf(job).find(p => p.surface.id === surface); return hit ? pourFrom(hit.surface, hit.prep) : null; };
/** mm² of all floors that are leveled. */
export const poured = (job: Job): number => prepsOf(job).reduce((t, x) => t + (pourFrom(x.surface, x.prep)?.area ?? 0), 0);

// ---- How high the new floor stands over the old one ----
/** mm: mortar combed under a mat or board, once that is pressed into it: about 1/16 in. Our own estimate; the sheets give the trowel, not this. */
const UNDER = inches(1 / 16);
export type Rise = { /** All that lies on the bare floor for good, from the tile down, in words and mm. */ layers: { what: string; thick: number }[]; /** Tile, mortar, mat and board: what a profile in a doorway can cover. */ cover: number; /** Sloped mortar bed or self-leveler under them. */ raised: number; /** The face of the tile over the bare floor. */ over: number };
/** The one sum of it, for doorways, `floor_ready` and the installer's sheets: at a place, or where it is highest over the bare floor. Null while no tile is laid. A sloped bed takes the place of leveler. */
export function riseOf(job: Job, s: Surface, at?: Point): Rise | null {
  const fields = job.layers.filter(l => l.surface === s.id && l.type === 'field'), own = fields.length ? fields : job.layers.filter(l => l.surface === s.id); if (!own.length) return null;
  const tiles = own.map(l => ({ bed: l.bed, thick: Math.max(...cutFrom(l).map(id => job.materials.find(m => m.id === id)!.thickness)) })), top = tiles.reduce((a, b) => b.bed + b.thick > a.bed + a.thick ? b : a);
  const mat = job.materials.find(m => m.id === s.waterproofing), dry = s.type === 'floor' && !s.wet && !s.outdoors, board = dry ? job.parts.find(p => p.counts?.by === 'boards' && p.counts.on.includes('floors')) : undefined, thick = board && /(\d+\/\d+ in)\b/.exec(board.name)?.[1];
  const layers = [{ what: 'tile', thick: top.thick }, { what: 'mortar', thick: top.bed }, ...mat && mat.thickness > 0 ? [{ what: MATS.test(mat.product ?? '') ? 'mat' : 'membrane', thick: mat.thickness }, ...MATS.test(mat.product ?? '') ? [{ what: 'mortar under it', thick: UNDER }] : []] : [], ...board ? [{ what: 'backer board', thick: thick ? lengthMm(thick) : inches(0.5) }, { what: 'mortar under it', thick: UNDER }] : []];
  const cover = layers.reduce((n, l) => n + l.thick, 0), bed = bedAt(job, s.id, at), hit = bed ? undefined : prepsOf(job).find(p => p.surface.id === s.id), pour = hit && pourFrom(hit.surface, hit.prep), deep = pour ? at ? Math.max(0, pour.top - heightAt(gridOf(hit.surface, hit.prep))(...at)) : pour.deepest : 0;
  return { layers: [...layers, ...bed ? [{ what: 'sloped mortar bed', thick: bed }] : [], ...deep > 0.4 ? [{ what: 'self-leveler', thick: deep }] : []], cover, raised: bed + deep, over: cover + bed + deep };
}
/** “tile 3/8 in, mortar 1/8 in, mat 1/8 in, mortar under it about 1/16 in”. */
export const layerWords = (job: Job, layers: Rise['layers']): string => layers.map(l => `${l.what} ${l.thick === UNDER ? 'about ' : ''}${formatCut(l.thick, job.units)}`).join(', ');

// ---- A low spot as somebody says it, without heights ----
export type LowSpot = { /** mm */ deep: number; over: number; /** mm², null while nobody has said. */ area: number | null };
const spotLine = (s: Surface) => `Low spot in ${s.name}: `;
/** It is kept as a line in the notes of the job, where it can be read and changed. */
export function lowSpotOf(job: Job, s: Surface): LowSpot | null {
  const line = job.notes.split('\n').map(l => l.trim()).findLast(l => l.startsWith(spotLine(s))), m = line && /^(.+?) deep over (.+?)(?:, about ([\d.]+) (sq ft|m²))?\.?$/.exec(line.slice(spotLine(s).length)); if (!m) return null;
  try { const deep = lengthMm(m[1]), over = lengthMm(m[2]); return deep > 0 && over > 0 ? { deep, over, area: m[3] ? Number(m[3]) * (m[4] === 'm²' ? 1e6 : SQFT_MM2) : null } : null; } catch { return null; }
}
export function withLowSpot(job: Job, s: Surface, spot: LowSpot | null): Job {
  const len = (mm: number) => formatLength(mm, job.units).replace('≈ ', ''), rest = job.notes.split('\n').filter(l => !l.trim().startsWith(spotLine(s)));
  while (rest.length && !rest.at(-1)!.trim()) rest.pop();
  return { ...job, notes: [...rest, ...spot ? [`${spotLine(s)}${len(spot.deep)} deep over ${len(spot.over)}${spot.area ? `, about ${tidy(spot.area / (job.units === 'mm' ? 1e6 : SQFT_MM2))} ${job.units === 'mm' ? 'm²' : 'sq ft'}` : ''}`] : []].join('\n') };
}
/** Bags for a low spot of a known area, as a range: a third of area times depth when it falls evenly to one point, all of it when it is flat at the bottom. */
export function spotBags(job: Job, c: Catalog, spot: LowSpot, id = 'custom-levelquik-rs'): { least: number; most: number; name: string } | null {
  const bag = levelersOf(c).find(x => x.p.id === id); if (!bag || !spot.area) return null;
  const all = spot.area * spot.deep * (1 + job.rules.wastePercent / 100) / bagFills(bag.p, bag.i)!; return { least: Math.ceil(all / 3 - 1e-9), most: Math.ceil(all - 1e-9), name: itemName(bag.p, bag.i) };
}

// ---- The answer ----
export type Check = { id: string; /** ok: as the sheets ask; fix: not; ask: to be found out or judged. */ state: 'ok' | 'fix' | 'ask'; title: string; says: string };
export type PrepSum = { prep: Prep; surface: Surface; grid: Grid; worst: Off | null; /** Highest less lowest (mm). */ fall: number; read: number; marks: number; pour: Pour | null; stone: boolean; /** What the new work weighs, and what the sum counts in all (lb per sq ft). */ added: number; load: number;
  /** The joists: how far they bend (mm), as L over a number, and the number asked for. */ joists: { bend: number; ratio: number; need: number; /** Longest span that is stiff enough (mm). */ reach: number; code: number | null } | null; checks: Check[] };

/** Mats of the catalog that uncouple the tile from the floor. */
const MATS = /ditra|strata-mat|strata-heat|uncoupling/;
const psf = (mm: number, perInch: number) => mm / 25.4 * perInch;
/** "56 lb per sq ft", or in a metric job "273 kg per m²". */
export const loadWords = (psf: number, units: Job['units'], exact = false): string => units === 'mm' ? `${Math.round(psf * PSF)} kg per m²` : `${exact ? psf.toFixed(1) : Math.round(psf)} lb per sq ft`;
/** kg per m² in one lb per sq ft. */
export const PSF = 0.45359237 / 0.09290304;
/** lb per sq ft of all that is laid on the floor. */
function newWeight(job: Job, s: Surface, pour: Pour | null): number {
  const tile = Math.max(0, ...job.layers.filter(l => l.surface === s.id).map(l => psf(l.bed, BEHIND_WORDS.mortar.psf!) + Math.max(...cutFrom(l).map(id => { const m = job.materials.find(x => x.id === id)!; return psf(m.thickness, COVER_WORDS[m.type === 'stone' ? 'stone' : 'tile'].psf!); }))));
  const board = job.parts.some(p => p.counts?.by === 'boards' && p.counts.on.includes('floors')) ? psf(inches(0.5), BEHIND_WORDS['cement-board'].psf!) : 0;
  const bed = floorBeds(job).find(b => b.surface.id === s.id), under = bed && bed.area > 0 ? bed.volume / bed.area : pour?.mean ?? 0;
  return tile + board + (under ? psf(under, BEHIND_WORDS.mortar.psf!) : 0);
}

export function prepSum(job: Job, { prep: p, surface: s }: { prep: Prep; surface: Surface }): PrepSum {
  const u = job.units, len = (mm: number) => formatLength(mm, u), near = (mm: number) => formatCut(mm, u), checks: Check[] = [], put = (id: string, state: Check['state'], title: string, says: string) => checks.push({ id, state, title, says });
  const grid = gridOf(s, p), heights = grid.at.flat().filter(h => h !== null), worst = worstLine(job, s, grid), pour = pourFrom(s, p, grid), fall = heights.length ? Math.max(...heights) - Math.min(...heights) : 0, spots = grid.there.flat().filter(Boolean).length;
  const stone = job.layers.some(l => l.surface === s.id && cutFrom(l).some(id => job.materials.find(m => m.id === id)!.type === 'stone')), added = newWeight(job, s, pour), dead = p.dead + added, load = dead + p.live, need = stone ? 720 : 360, what = stone ? 'natural stone' : 'ceramic, porcelain or glass';
  let joists: PrepSum['joists'] = null;
  if (p.base === 'wood') {
    const j = p.joists;
    if (j.size === 'other') put('joists', 'ask', 'Ask for the stiffness of the joists', `I-joists and trusses are not worked out here. Ask their maker or the engineer whether they stay within L/${need} under ${loadWords(load, u)} in all.`);
    else if (j.span === null) put('joists', 'ask', 'Measure the free span of the joists', 'From the face of one support to the face of the next, below the floor. Without it nobody can say how far they bend.');
    else {
      const d = bend(j.size, j.wood, j.spacing, j.span, load, j.doubled), ratio = j.span / d, reach = j.span * Math.cbrt(ratio / need), code = j.doubled || p.live > 40 ? null : codeSpan(j.size, j.wood, j.spacing, dead);
      joists = { bend: d, ratio, need, reach, code };
      const now = `${JOIST_WORDS[j.size]}${j.doubled ? ', doubled,' : ''} at ${len(j.spacing)} over ${len(j.span)} bend about ${near(Math.max(d, 1.6))} at mid-span: L/${Math.floor(ratio)}. For ${what}, L/${need} is asked.`;
      if (ratio >= need) put('joists', 'ok', `Stiff enough: L/${Math.floor(ratio)}`, now);
      else put('joists', 'fix', `The joists bend too much: L/${Math.floor(ratio)}`, `${now} They would do up to ${near(reach)}. ${[j.doubled ? '' : `a second joist along each makes it L/${Math.floor(ratio * 2)}`, `a beam or wall under the middle about L/${Math.floor(ratio * 8)}`].filter(Boolean).join(', ').replace(/^./, c => c.toUpperCase())}. Have it designed by someone qualified.${stone && ratio >= 480 ? ' LATICRETE’s sheets are content with L/480 for stone.' : stone && ratio >= 360 ? ' For ceramic or porcelain it would do.' : ''}`);
      if (j.wood === 'unknown') put('wood', 'ask', 'Which wood the joists are', 'Reckoned as the softest of the four common ones. The stamp on the joist names it, and its grade: this counts on No. 2 or better.');
      if (code !== null && j.span > code + 1) put('code', 'fix', 'Longer than the table of the code', `For No. 2 joists of this size and spacing the table ends at ${len(code)} with this weight. An engineer has to look at it.`);
      else if (code === null && !j.doubled) put('code', 'ask', 'Outside the table of the code', `${p.live > 40 ? `It is made for ${loadWords(40, u)} of people and furniture.` : j.spacing > inches(24) + 1 ? 'It ends at joists 24 in apart.' : `It ends at ${loadWords(20, u)} of dead load, and this is ${loadWords(dead, u, true)}.`} An engineer has to look at it.`);
      if (stone && j.span > inches(168) && d > inches(7 / 32)) put('long', 'ask', 'A long span under stone', 'The Natural Stone Institute used to recommend no more than 7/32 in of bend in all for spans over 14 ft.');
    }
    const mat = job.materials.find(m => m.id === s.waterproofing), apart = j.spacing;
    if (p.deck === 'boards' && p.second <= 0) put('deck', 'fix', 'Tile cannot go on boards', 'Old boards move, each by itself. Every floor listed by the TCNA has tongue and groove plywood or OSB for exterior glue on the joists.');
    else if (p.deck === 'unknown' || p.deckThick === null && p.deck !== 'boards') put('deck', 'ask', 'What lies on the joists', 'Look at it from below, at a register or in a drilled hole: plywood or OSB, how thick, and tongue and groove or not.');
    else if (p.deck !== 'boards' && p.deckThick! < inches(19 / 32) - 0.8) put('deck', 'fix', 'The subfloor is thin', `The thinnest subfloor in the assemblies of the TCNA is 19/32 in, most with a second layer on it. This one has ${len(p.deckThick!)}.`);
    else {
      const over: Over[] = [...mat && MATS.test(mat.product ?? '') ? ['mat' as const] : [], ...job.parts.some(x => x.counts?.by === 'boards' && x.counts.on.includes('floors')) ? ['board' as const] : [], ...p.pour ? ['leveler' as const] : []], glass = !stone && job.layers.some(l => l.surface === s.id && cutFrom(l).some(id => job.materials.find(m => m.id === id)!.type === 'glass')), tile = stone ? 'stone' : glass ? 'glass' : 'ceramic';
      const now = p.deck === 'boards' ? { deck: p.second, second: 0 } : { deck: p.deckThick!, second: p.second }, { fits, with: more } = assembliesFor({ tile, apart, ...now, osb: p.deck === 'osb', over }), kind = { stone: 'natural stone', glass: 'glass tile', ceramic: 'ceramic and porcelain' }[tile];
      const here = `${p.deck === 'boards' ? `${len(p.second)} of plywood on old boards` : `${len(p.deckThick!)} ${p.deck === 'osb' ? 'OSB' : 'plywood'}`}${p.deck !== 'boards' && p.second > 0 ? ` with ${len(p.second)} of plywood on it` : ''}${over.length ? `, then ${over.map(o => OVER_WORDS[o]).join(' and ')}` : ''}, joists ${len(apart)} apart`, ways = [...Map.groupBy(more, x => x.more)].map(([words, all]) => `${words} (${all.map(x => x.a.name).join(', ')})`);
      if (fits.length) put('deck', 'ok', `Built like TCNA ${fits.map(a => a.name).join(', ')}`, `${here}: for ${kind}. The handbook says more about each, such as gaps, screws and tongue and groove for exterior glue.`);
      else put('deck', 'ask', `No listed floor for ${kind} is built like this`, `${here}. ${ways.length ? `It would be with ${ways.join('; or with ')}.` : tile === 'stone' ? 'For stone the list has only joists up to 16 in apart, plywood of 19/32 in and more, and on it 15/32 in of plywood and backer board (F250), or a mortar bed (F141).' : p.deck === 'osb' ? 'OSB is named only in F155: 23/32 in and more, with 19/32 in of plywood on it.' : 'The joists are too far apart for this subfloor.'} The maker of a mat or board may allow more: go by its sheet.`);
    }
    const limit = /^schluter-ditra-xl$/.test(mat?.product ?? '') ? 24 : /^schluter-ditra$/.test(mat?.product ?? '') ? 19.2 : null;
    if (limit && apart > inches(limit) + 1) put('mat', 'fix', `${mat!.name} is not for joists this far apart`, `Schluter’s list allows up to ${limit} in over a single layer of plywood or OSB.${limit < 24 ? ' DITRA-XL goes to 24 in.' : ''}`);
  } else {
    if (p.cracks === 'step') put('cracks', 'fix', 'A crack with one side higher', 'The slab is moving up or down there. No membrane holds that: find out why before any tile is set.');
    else if (p.cracks === 'still') put('cracks', 'ask', 'Cracks in the slab', 'Fill those that do not move, and put a crack isolation membrane or uncoupling mat over them. Joints of the slab carry through to the face of the tile.');
    else if (p.cracks === 'unknown') put('cracks', 'ask', 'Look for cracks in the slab', 'Take the old floor off and look, also for a crack with one side higher than the other.');
    else put('cracks', 'ok', 'No cracks found', 'Joints of the slab still carry through to the face of the tile.');
    if (p.moisture === 'not-tested') put('moisture', 'ask', 'Moisture not tested', 'LATICRETE’s sheets of its self-levelers ask for a moisture test of the concrete (ASTM F2170 or F1869 are named by Custom), and a leveler does not stop vapor.');
    else put('moisture', 'ok', 'Moisture tested', 'Keep the reading with the job, and compare it with the sheets of membrane, mortar and tile.');
    put('bond', 'ask', 'Will mortar hold on it?', 'Put a few drops of water on it: where they stay on top, something seals it. Paint, curing compound, old glue and polish have to come off, or need a primer made for them.');
  }
  // A straight line of 10 ft with no mark between its ends says nothing of what lies between them.
  const spot = lowSpotOf(job, s), bed = floorBeds(job).find(b => b.surface.id === s.id), said = spot && (heights.length < ENOUGH || !worst) ? spot : null;
  const wide = !pour && 2 * p.step > inches(120) + 1 && heights.length >= ENOUGH && !(worst && Math.abs(worst.off) > worst.limit + 0.01);
  if (bed) put('flat', 'ok', 'The sloped mortar bed makes the face', `It lies over the whole floor, ${near(bed.low)} thick at the drain and ${near(bed.high)} at the edge. Low spots of the slab take more of it.`);
  else if (said) {
    const limit = flatLimit(job, s.id, said.over), over = said.deep > limit + 0.01, line = `A low spot of ${len(said.deep)} over ${len(said.over)} was named; your limit there is ${len(Math.round(limit / 25.4 * 32) / 32 * 25.4)}.`;
    put('flat', over ? 'fix' : 'ask', over ? 'Not flat enough' : 'Flat enough there, by what was said', `${line} ${over ? `Trade articles quote ANSI A108.02 for that limit; the standard itself was not checked. Fill it with a patch or self-leveler. Mortar is not made to fill low spots. ` : ''}${said.area ? 'Heights at marks give the amount to buy.' : 'For the amount to buy, measure how long and wide the spot is, or take heights at marks.'}`);
  }
  else if (wide) put('flat', 'ask', 'The marks are too far apart to say', `They are ${len(p.step)} apart, and flatness is judged along 10 ft: a bump or dip between two marks does not show. Read them at most ${len(inches(60))} apart, better every ${len(inches(24))}, or go over the floor with a 10 ft straightedge.${fall > 0.8 ? ` Between the highest and the lowest mark there are ${near(fall)}.` : ''}`);
  else if (heights.length < ENOUGH || !worst) put('flat', 'ask', 'Measure how flat it is', `Set a laser or a stretched line level over the floor and write down how far it is to the floor at every mark. ${heights.length ? `${plural(heights.length, 'height')} so far; three in a row are the least.` : ''}`.trim());
  else {
    const line = `${Math.abs(worst.off) < 0.4 ? 'nothing to measure' : `${near(Math.max(Math.abs(worst.off), 0.8))} ${worst.off > 0 ? 'bump' : 'dip'}`} along ${near(worst.length)}; your limit there is ${len(Math.round(worst.limit / 25.4 * 32) / 32 * 25.4)}`, over = Math.abs(worst.off) > worst.limit + 0.01, some = heights.length < spots ? ` ${heights.length} of ${spots} marks are read.` : '';
    if (!over) put('flat', heights.length < spots ? 'ask' : 'ok', heights.length < spots ? 'Flat so far' : 'Flat enough', `Worst: ${line}.${some}${fall > 3 ? ` It is out of level by ${near(fall)} from its highest to its lowest mark, which tile does not mind; a tub, cabinets and doors may.` : ''}`);
    else if (pour) put('flat', 'ok', 'Flat once the leveler is poured', `Now: ${line}.${some}`);
    else put('flat', 'fix', 'Not flat enough', `Worst: ${line}.${some} ${worst.off > 0 ? 'Grind or plane the bump down, or pour self-leveler round it.' : 'Fill it with a patch or self-leveler.'} Mortar is not made to fill low spots.`);
  }
  const rise = riseOf(job, s), think = 'Think of doors, the toilet flange, the dishwasher and the step to the next room.';
  if (p.pour && bed) { const rule = LEVELERS[p.pour.product]; put('needless', 'fix', 'Self-leveler under a sloped mortar bed', `Both are on the buying list. The bed covers the whole floor and evens it out, so the leveler is not needed.${rule?.notFor ? ` Its catalog entry says it is not for ${rule.notFor}.` : ''} Take the leveler off, or ask its maker.`); }
  else if (p.pour) checks.push(...pourChecks(job, p, s, pour, len, near));
  if (rise && (bed || pour)) put('higher', 'ask', 'The floor gets higher', `${bed ? `By ${near(rise.cover + bed.high)} at the edge and ${near(rise.cover + bed.low)} at the drain` : `By ${near(rise.cover + p.pour!.least)} at its highest spot and up to ${near(rise.over)} at its lowest`}, all layers counted. ${think}`);
  checks.sort((a, b) => rankOf(a) - rankOf(b));
  return { prep: p, surface: s, grid, worst, fall, read: heights.length, marks: spots, pour, stone, added, load, joists, checks };
}
/** What is to put right comes first, then what is open and decides most. */
const FIRST = ['cracks', 'flat', 'joists', 'deck', 'moisture'];
const rankOf = (c: Check): number => c.state === 'fix' ? 0 : c.state === 'ok' ? 9 : FIRST.includes(c.id) ? 1 + FIRST.indexOf(c.id) : 8;
function pourChecks(job: Job, p: Prep, s: Surface, pour: Pour | null, len: (n: number) => string, near: (n: number) => string): Check[] {
  const rule = LEVELERS[p.pour!.product], out: Check[] = [], put = (id: string, state: Check['state'], title: string, says: string) => out.push({ id, state, title, says }), name = job.parts.find(x => x.counts?.by === 'leveler' && x.counts.floor === s.id)?.name ?? 'The self-leveler';
  if (!pour) { put('pour', 'ask', 'How much leveler', 'It is counted from the heights: enter at least three.'); return out; }
  if (!rule) return out;
  const wood = p.base === 'wood', least = wood ? rule.wood ?? 0 : rule.slab;
  if (pour.deepest > rule.most + 0.5) put('deep', 'fix', 'Too deep for one pour', `${near(pour.deepest)} at the lowest mark, and its sheet stops at ${len(rule.most)}. Fill the low part first, or take another product.`);
  if (p.pour!.least < least - 0.1) put('thin', wood ? 'fix' : 'ask', 'Thin over the highest spot', `Its sheet asks for ${len(least)}${wood ? ' on wood' : ', and lets it run out to nothing only at the edges'}. Here it is ${len(p.pour!.least)}.`);
  if (wood && rule.lath && !p.pour!.lath) put('lath', 'fix', 'Lath is missing', `On wood its sheet asks for ${rule.lath}.`);
  if (wood && p.deck === 'osb' && !rule.osb) put('osb', 'fix', 'Not named for OSB', 'Its sheet names plywood for exterior glue, not OSB. NXT Level Plus and the Custom levelers name both.');
  if (!rule.primers.includes(p.pour!.primer)) put('primer', 'fix', 'Another primer', `Its sheet asks for a primer of its own maker.`);
  if (!out.length) put('pour', 'ok', name, rule.says);
  return out;
}
export const prepSums = (job: Job): PrepSum[] => prepsOf(job).map(x => prepSum(job, x));
/** Floors that have self-leveler and a sloped mortar bed on the buying list. */
export const levelerUnderBed = (job: Job): string[] => prepsOf(job).filter(x => x.prep.pour && bedAt(job, x.surface.id)).map(x => x.surface.name);
/** What stands in the way of tile on this floor, for the list of problems. */
export const prepProblems = (job: Job, surface: string): string[] => { const hit = prepsOf(job).find(x => x.surface.id === surface); return hit ? prepSum(job, hit).checks.filter(c => c.state === 'fix').map(c => `Floor under the tile: ${c.title.replace(/\.$/, '')}. ${c.says}`) : []; };
const OPEN_WORDS: Record<string, (s: PrepSum) => string> = { cracks: s => s.prep.cracks === 'still' ? 'the crack in the slab' : 'whether the slab has cracks', flat: s => s.read < ENOUGH ? 'heights not taken' : 'how flat it is', joists: () => 'the joists', deck: () => 'the subfloor', moisture: () => 'moisture test not done' };
/** What stands open is named first; only a floor without such a gap is said to have nothing wrong. */
export const prepLine = (s: PrepSum): string => {
  const bad = s.checks.filter(c => c.state === 'fix').length, open = s.checks.filter(c => c.state === 'ask'), main = open.filter(c => c.id in OPEN_WORDS), more = open.length - main.length;
  const names = main.length ? `still to look at: ${main.map(c => OPEN_WORDS[c.id](s)).join('; ')}${more ? `; ${plural(more, 'more point')}` : ''}` : '';
  return bad ? `${plural(bad, 'thing')} to put right before tile${names ? `; ${names}` : ''}` : names ? `Not ready yet; ${names}` : open.length ? `Nothing found wrong, ${plural(open.length, 'point')} still to look at` : 'Nothing found that speaks against tile';
};

// ---- What is poured ----
/** mm³ one bag fills, by the lowest line of its coverage table. */
export function bagFills(p: Product, i: Item): number | null {
  const all = coverageOf(p, i).flatMap(c => { const m = /^([\d /]+ in) thick$/.exec(c.how); return m ? [areaMm2(c.least) * lengthMm(m[1])] : []; });
  return all.length ? Math.min(...all) : null;
}
/** mm² one pack of primer does, by the low end. LevelQuik primer is thinned with 3 parts of water on concrete, and used as it is on wood. */
export function primerDoes(p: Product, i: Item, wood: boolean): number | null {
  const line = coverageOf(p, i).find(c => c.least) ?? p.coverage.map(c => ({ ...c, litres: /^([\d.]+) gal/.exec(c.how) })).flatMap(c => c.litres && i.pack.litres ? [{ least: `${areaMm2(c.least) / SQFT_MM2 * i.pack.litres / (Number(c.litres[1]) * 3.785)} sqft` }] : [])[0]; if (!line) return null;
  return areaMm2(line.least) / (wood && /diluted 1:3/.test(p.coverage[0]?.how ?? '') ? 4 : 1);
}
/** The self-levelers of the catalog that this app has read the rules of, with their packs. */
export const levelersOf = (c: Catalog): { p: Product; i: Item }[] => Object.keys(LEVELERS).flatMap(id => { const p = c.products.find(x => x.id === id), i = p?.items[0]; return p && i && bagFills(p, i) ? [{ p, i }] : []; });
export type PourWish = { product?: string; least?: number; lath?: boolean; primer?: string };
/** Puts self-leveler, primer and lath on the list for a floor, in amounts that follow its heights; without a wish, whatever suits the system of the job. */
export function pourOn(job: Job, c: Catalog, surface: string, wish: PourWish = {}): Job {
  const hit = prepsOf(job).find(x => x.surface.id === surface); if (!hit) throw new Error('Look at this floor first: say what carries it.');
  const { prep: p, surface: s } = hit, wood = p.base === 'wood', was = p.pour, id = wish.product ?? was?.product ?? (job.build?.system === 'laticrete' ? wood ? 'laticrete-nxt-level-plus' : 'laticrete-nxt-level' : 'custom-levelquik-rs'), rule = LEVELERS[id], bag = levelersOf(c).find(x => x.p.id === id);
  if (!rule || !bag) throw new Error(`“${id}” is not a self-leveler whose sheet was read. There is: ${levelersOf(c).map(x => x.p.id).join(', ')}.`);
  if (wish.primer && !rule.primers.includes(wish.primer)) throw new Error(`Its sheet does not name “${wish.primer}”. It names: ${rule.primers.join(', ')}.`);
  const same = was?.product === id, least = wish.least ?? (same ? was!.least : wood ? rule.wood ?? OVER_LATH : rule.slab), withLath = wish.lath ?? (same ? was!.lath : wood && !!rule.lath), primer = wish.primer ?? (was && rule.primers.includes(was.primer) ? was.primer : rule.primers[0]), pp = c.products.find(x => x.id === primer);
  // Few packs, but no pail for what a bottle does: each further pack counts as a fifth more.
  const size = (x: { i: Item; n: number }) => x.n * (x.i.pack.litres ?? 1) * (1 + 0.2 * (x.n - 1));
  const need = area(tileable(s)) * (1 + job.rules.wastePercent / 100), packs = (pp?.items ?? []).flatMap(i => { const does = primerDoes(pp!, i, wood); return does ? [{ i, does, n: Math.ceil(need / does - 1e-9) }] : []; }).sort((a, b) => size(a) - size(b)), pack = packs[0];
  const next: Prep = { ...p, pour: { product: id, item: bag.i.sku ?? bag.i.name, primer, primerItem: pack ? pack.i.sku ?? pack.i.name : '', least, lath: withLath } }, had = job.parts.filter(x => x.counts?.floor === s.id), rest = job.parts.filter(x => x.counts?.floor !== s.id), out: Part[] = [];
  const add = (made: Part, by: 'leveler' | 'leveler-primer' | 'leveler-lath', per: number) => { const old = had.find(x => x.product === made.product && x.sku === made.sku && x.name === made.name); out.push({ ...made, price: old?.price ?? made.price, verified: old?.verified ?? false, counts: { by, on: ['floors'], per: Math.round(per), step: [0, 0], less: 0, floor: s.id } }); }, name = (role: string) => newId(`${role} ${s.id}`, [...rest, ...out].map(x => x.id));
  add(asPart(c, bag.p, bag.i, name('leveler'), 0, `Poured over ${s.name}, at least ${formatLength(least, job.units)} over the highest spot`), 'leveler', bagFills(bag.p, bag.i)!);
  if (pp && pack) add({ ...asPart(c, pp, pack.i, name('leveler primer'), 0, `Under the self-leveler of ${s.name}${/diluted/.test(pp.coverage[0]?.how ?? '') ? wood ? ', not thinned' : ', with 3 parts of water' : ''}`), price: listPartPrice(c, pp, pack.i) }, 'leveler-primer', pack.does);
  if (withLath) add({ id: name('leveler lath'), name: 'Metal lath, 2.5 lb per sq yd', maker: '', sku: '', product: '', count: 0, unit: 'sheet', note: `Under the self-leveler of ${s.name}. Counted in sheets of 27 x 96 in, a size of our own to start with`, price: null, source: rule.url, verified: false }, 'leveler-lath', LATH_SHEET);
  return withPrep({ ...job, parts: [...rest, ...out] }, next);
}
export const withoutPour = (job: Job, surface: string): Job => ({ ...job, parts: job.parts.filter(p => p.counts?.floor !== surface), prep: job.prep?.map(p => p.surface === surface ? { ...p, pour: null } : p) });

/** The order of work, for whoever does it. */
export function prepSteps(job: Job, s: PrepSum): string[] {
  const p = s.prep, rule = p.pour ? LEVELERS[p.pour.product] : null, wood = p.base === 'wood', of = (by: string) => job.parts.find(x => x.counts?.by === by && x.counts.floor === s.surface.id)?.name.split(', ')[0], near = (mm: number) => formatCut(mm, job.units);
  return [
    ...s.checks.filter(c => c.state === 'fix' && ['joists', 'code', 'deck', 'mat', 'cracks', 'osb'].includes(c.id)).map(c => `Settle first: ${c.title.replace(/\.$/, '')}.`),
    wood ? 'Screw loose plywood or OSB down to the joists until nothing squeaks or gives. Sand off paint and glue, and vacuum.' : 'Take off paint, glue, curing compound and dust, and vacuum. Fill cracks that do not move.',
    ...bedAt(job, s.surface.id) ? ['Make the sloped mortar bed by the page for the fall to the drain.'] : !rule || !s.pour ? ['Go over the floor again with a straightedge, and grind or patch what is over the limit.'] : [
      wood ? 'Close every hole, gap and pipe with foam or patch, and dam the door openings, or it runs into the room below.' : 'Close every hole, gap and pipe with foam or patch, and dam the door openings, or it runs out of the room.',
      ...wood ? ['Leave a gap to walls and pipes, so that wood and leveler can move, and carry movement joints through.'] : ['Carry the joints of the slab through.'],
      `Prime with ${of('leveler-primer') ?? 'the primer its maker names'}${/levelquik-primer/.test(p.pour!.primer) ? wood ? ', undiluted' : ', thinned with 3 parts of water' : ''}. Pour only when it is dry as its sheet says.`,
      ...p.pour!.lath ? ['Fasten metal lath over the primed wood every 6 to 8 in, with fasteners that do not rust.'] : [],
      `Set height pins from the same level line: ${near(p.pour!.least)} over the highest spot, ${near(s.pour.deepest)} at the lowest.`,
      `Have all bags, water and helpers ready before the first is mixed, with the amount of water on the bag. Pour ${of('leveler') ?? 'the self-leveler'} without a break.`,
      `Keep off, and shut out sun and draft, until it can be walked on. ${rule.says}`,
    ], 'Check it with a straightedge and write the result under On site.',
  ];
}
