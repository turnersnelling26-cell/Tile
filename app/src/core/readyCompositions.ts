// Compositions that are ready to use, for whoever designs by hand: each is made of a few sliders and writes the same recipe (compose.ts) an AI would, so it can be read, changed and worked out again by either.
import { ComposeError, compose, WAYS, type Composition } from './compose.ts';
import type { Item, Product } from './catalog.ts';
import { alsoOn, isWall } from './courses.ts';
import { bounds } from './geometry.ts';
import { newId, type FieldLayer, type Job, type Recipe } from './job.ts';
import { sameFace } from './mix.ts';
import { cover } from './lay.ts';
import { groutLineFor } from './grouts.ts';
import { newField } from './starter.ts';
import { largestCuts } from './largest.ts';
import { hasFace, turnsOf } from './motifs.ts';
import { materialType, useProduct, type Catalog } from './products.ts';
import { toRoom } from './surface.ts';
import { colorGap, lab } from './wear.ts';

export type Slider = { id: string; name: string; min: number; max: number; step: number; start: number; /** What is written at its two ends. */ ends?: [string, string]; /** Its steps have names: a choice, not a slider. */ steps?: string[]; /** Only another chance: a button, not a slider. */ dice?: true };
export type Values = Record<string, number>;
/** In units of the formulas (inches). */
export type Size = { w: number; h: number; floor: boolean; /** How high one tile stands as it is laid. */ tile: number; /** And how wide. */ wide: number };
/** What lies there: whether it bears a pattern, which other colors would break up, and the arrangements that show when it is turned (veined stone has some too). */
export type Laid = { faced: boolean; ways: string[]; floor: boolean };
export type Parts = Pick<Composition, 'paint' | 'shapes' | 'turn'>;
export type Ready = { id: string; name: string; says: string; /** 0: not with this tile; 1: works; 2: made for it. */ suits: (l: Laid) => 0 | 1 | 2; sliders: (l: Laid) => Slider[]; /** `tones`: names of the tiles, from dark to light; of tile with a pattern on it the laid one, and the plain one it can thin out into. */ make: (v: Values, size: Size, tones: string[], l: Laid) => Parts };

const dice: Slider = { id: 'dice', name: 'Mix it differently', min: 1, max: 60, step: 1, start: 1, dice: true }, percent = (id: string, name: string, start: number, ends?: [string, string], min = 0, max = 100): Slider => ({ id, name, min, max, step: 5, start, ends });
const lively = (start: number) => percent('lively', 'Liveliness', start, ['calm', 'lively']);
/** Numbers of a recipe stay short, and the same each time. */
const n = (v: number) => String(Math.round(v * 1000) / 1000), spreadOf = (v: Values) => 0.4 + v.lively * 0.016;
const plain = (l: Laid) => l.faced ? 0 : 1;
/** One step of paint over the whole wall. */
const all = (tones: string[], tone: string, v: Values, spread = spreadOf(v)): Parts => ({ paint: [{ tiles: tones, tone, spread: Math.round(spread * 100) / 100, seed: v.dice }] });

/** Tiles that make one figure go together: a half circle without its other half looks like a mistake. How many columns, how many rows, and the row counted from. */
const WHOLE: Record<string, [number, number, number]> = { rows: [1, 2, 1], circles: [2, 2, 0], diamonds: [2, 2, 0] };
const thinning = (v: Values, tile: number, way: string) => { const [c, r, from] = WHOLE[way] ?? [1, 1, 0]; return `noise(floor(col / ${c}) * 0.9, floor((row + ${from}) / ${r}) * 0.9, ${v.dice}) < ((y - mod(row + ${from}, ${r}) * ${n(tile)}) / h - ${n(1 - v.thin / 100)}) / 0.4`; };
/** Figures that show best come first. */
const BEST = { half: ['diamonds', 'rows', 'zigzag', 'pinwheel'], other: ['circles', 'rows', 'flowers', 'waves', 'pinwheel'] };
/** Veins have a direction and no more: every other tile across, or each by chance. */
const VEINED = ['weave', 'alternate', 'random'];
/** Each slider has numbers of its own in the formulas, not mixed with those of another: by them its place is found again (whichReady). */
export const READY: Ready[] = [
  { id: 'fade', name: 'Fade', says: 'Dark at one end, rising into light.', suits: plain,
    sliders: () => [percent('middle', 'Height', 50, ['low', 'high'], 15, 85), percent('soft', 'Softness', 80, ['short', 'long'], 20, 100), lively(45), dice],
    // The line where one tone passes into the next wanders, or the wall would be striped.
    make: (v, _, t) => all(t, `smooth(${n(-v.soft / 160)}, ${n(v.soft / 160)}, y / h - ${n(v.middle / 100)} + (cloud(x / 16, y / 40, ${v.dice}) - 0.5) * ${n(0.1 + v.lively * 0.005)})`, v) },
  { id: 'glow', name: 'Glow', says: 'Light gathers in one place and sinks into the dark round it.', suits: plain,
    sliders: () => [percent('across', 'Place, across', 50, ['left', 'right']), percent('up', 'Place, up', 55, ['low', 'high']), percent('size', 'Size', 55, ['small', 'large'], 20, 100), lively(45), dice],
    make: (v, { w, h }, t) => all(t, `smooth(${n(Math.max(w / 2, h * 0.75) * v.size / 60)}, 3, dist(w * ${n(v.across / 100)}, h * ${n(v.up / 100)}) + (cloud(x / 14, y / 14, ${v.dice}) - 0.5) * ${n(4 + v.lively * 0.2)})`, v) },
  { id: 'waves', name: 'Waves', says: 'Long swells that run on round the corners and grow quiet toward the top.', suits: plain,
    sliders: () => [percent('size', 'Size of the waves', 60, ['small', 'large'], 20, 100), percent('swing', 'Swing', 50, ['level', 'steep']), lively(25), dice],
    // Steep enough that no crest runs level: a level one shows the rows of the tile as steps. Tile that lies long gets waves drawn out like itself, because a crest that climbs several rows within one tile is torn into teeth;
    // tile that stands long gets fewer and taller ones. With both chance has less to say: one long tile out of its band is a hole in the wave.
    make: (v, { h, tile, wide }, t) => { const long = Math.max(1, wide / tile / 1.5), tall = Math.max(1, tile / wide / 1.5), rise = Math.sqrt(long), odd = long * tall;
      return all(t, `clamp(0.1 + 0.68 * y / h + 0.27 * (1 - 0.55 * y / h) * sin(6.283 * (y + ${n(h * (0.03 + v.swing * 0.0022) / rise * Math.min(1.6, Math.sqrt(tall)))} * sin(x / ${n(h * (0.07 + v.size * 0.0018) * long * Math.min(1.5, Math.sqrt(tall)))} + ${v.dice}) + ${n(0.22 / long)} * x + ${n(h * 0.12 / rise / tall)} * noise(x / ${n(h * 0.4 * long)}, y / ${n(h * 0.6)}, ${v.dice})) / ${n(h * (0.13 + v.size * 0.0045) + 1.2 * tile)}))`, v, spreadOf(v) * (odd > 1 ? 0.35 : 1)); } },
  { id: 'hills', name: 'Hills', says: 'Ridges one behind the other, each lighter, with open sky above.', suits: plain,
    sliders: () => [percent('height', 'Height', 60, ['low', 'high'], 25, 95), percent('swing', 'Rise and fall', 50, ['gentle', 'steep']), lively(15), dice],
    // Every ridge has its own line; each lies higher than the one before it.
    make: (v, { w, h }, t) => { const steps = t.length - 1, ridge = (i: number) => `h * ${n(v.height / 100 * (0.28 + 0.72 * (steps > 1 ? i / (steps - 1) : 1)))} + ${n(h * (0.06 + v.swing * 0.0035))} * (cloud(x / ${n(Math.max(18, w * (0.3 - 0.03 * i)))}, ${3 * i + 1}, ${v.dice + i}) - 0.5) * 2`;
      return all(t, steps ? `(${Array.from({ length: steps }, (_, i) => `smooth(-3, 3, y - (${ridge(i)}))`).join(' + ')}) / ${steps}` : '0', v, 0.15 + v.lively * 0.012); } },
  { id: 'drift', name: 'Drift', says: 'Large soft patches, like the shadow of clouds.', suits: plain,
    sliders: () => [percent('size', 'Size of the patches', 60, ['small', 'large'], 10, 100), percent('soft', 'Softness', 45, ['clear', 'soft']), percent('light', 'More of', 50, ['dark', 'light'], 20, 80), lively(15), dice],
    make: (v, { tile }, t) => { const wide = 6 + v.size * 0.4 + 1.5 * tile, half = 0.14 + v.soft * 0.0045, mid = 0.5 + (50 - v.light) * 0.005; return all(t, `smooth(${n(-half)}, ${n(half)}, cloud((x + 0.6 * y) / ${n(wide * 1.6)}, (y - 0.3 * x) / ${n(wide)}, ${v.dice}) - ${n(mid)} + 0.25 * (y / h - 0.5))`, v); } },
  { id: 'rays', name: 'Rays', says: 'Light falls from above in uneven beams and is lost on the way.', suits: plain,
    sliders: () => [percent('across', 'Where it comes from', 30, ['left', 'right']), percent('size', 'Width of the beams', 45, ['narrow', 'wide'], 10, 100), percent('reach', 'How far it reaches', 65, ['short', 'long'], 20, 100), lively(30), dice],
    make: (v, { h }, t) => { const px = `(x - w * ${n(v.across / 100)})`, far = `(h * 1.35 - y)`; return all(t, `clamp(smooth(0.25, 0.75, noise(atan2(${px}, ${far}) * ${n(16 - v.size * 0.11)}, 2, ${v.dice})) * smooth(${n(h * (0.35 + v.reach * 0.012))}, ${n(h * 0.1)}, h - y) + 0.55 * smooth(${n(h * 0.5)}, 0, h - y))`, v); } },
  { id: 'border', name: 'Border', says: 'A calm field with a darker frame that softens inward.', suits: l => l.faced ? 0 : l.floor ? 2 : 1,
    sliders: () => [percent('wide', 'Width', 30, ['narrow', 'wide'], 10, 100), percent('in', 'In from the edge', 0, ['at the edge', 'further in'], 0, 60), percent('soft', 'Softness', 35, ['clean', 'soft']), dice],
    make: (v, { w, h }, t) => { const short = Math.min(w, h), wide = short * v.wide / 250, from = short * v.in / 250, edge = 'min(min(x, w - x), min(y, h - y))'; return { paint: [{ tiles: t, tone: `${edge} < ${n(from || -99)} ? 1 : smooth(${n(1 - v.soft / 100)}, ${n(1 + v.soft / 50)}, (${edge} - ${n(from)}) / ${n(wide)})`, spread: Math.round(v.soft * 1.4) / 100, seed: v.dice }] }; } },
  { id: 'figures', name: 'Turned figures', says: 'The pattern on the tile makes larger figures when each tile is turned.', suits: l => l.ways.length ? l.faced ? 2 : 1 : 0,
    sliders: l => [{ id: 'way', name: 'Figure', min: 0, max: Math.max(0, l.ways.length - 1), step: 1, start: 0, steps: l.ways }, percent('thin', 'Thins out upward', 0, ['not at all', 'soon'], 0, 80), percent('loose', 'Loosened by chance', 0, ['strict', 'loose'], 0, 60), dice],
    make: (v, { tile }, t, l) => ({ paint: v.thin && t.length > 1 ? [{ tiles: [t[0]] }, { tiles: [t[1]], where: thinning(v, tile, l.ways[v.way]) }] : [], turn: [{ turn: l.ways[v.way] ?? l.ways[0] ?? 'random' }, ...v.loose ? [{ turn: 'random', where: n(v.loose / 100), seed: v.dice }] : []] }) },
];
export const startValues = (r: Ready, l: Laid): Values => Object.fromEntries(r.sliders(l).map(s => [s.id, s.start]));

// ---- The walls ----
const fieldOn = (job: Job, surface: string) => job.layers.filter((l): l is FieldLayer => l.type === 'field' && l.surface === surface);
/** Walls that stand side by side with this one and wear tile of the same face, from left to right as one sees them. Round a closed room the row starts at this wall. With `bare`, walls without any tile count too. */
export function wallsBeside(job: Job, id: string, bare = false): string[] {
  const tile = (s: string) => { const l = fieldOn(job, s).find(l => !l.region) ?? fieldOn(job, s)[0]; return l && job.materials.find(m => m.id === l.material); }, own = tile(id);
  const ends = job.surfaces.flatMap(s => { const m = tile(s.id); if (s.type !== 'wall' || !own || (m ? !sameFace(m, own) : !bare || job.layers.some(l => l.surface === s.id))) return []; const b = bounds([s.outline]), [a, z] = [[b.x0, b.y0], [b.x1, b.y0]].map(p => toRoom(s, p as [number, number])), up = toRoom(s, [b.x0, b.y1])[2] - a[2]; return up < 0.5 * (b.y1 - b.y0) ? [] : [{ id: s.id, a, z, up }]; });
  // A hand is about the most that thickness of tile and board put between two walls of one corner; what is lower than 1 ft is a curb or a sill.
  const touch = (p: number[], q: number[]) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 60, here = ends.find(e => e.id === id); if (!here) return [id];
  const row = [here], tall = ends.filter(e => e.up > 300 || e === here);
  for (;;) { const last = row.at(-1)!, next = tall.find(e => !row.includes(e) && touch(last.z, e.a)); if (!next) break; row.push(next); }
  for (;;) { const next = tall.find(e => !row.includes(e) && touch(e.z, row[0].a)); if (!next) break; row.unshift(next); }
  return row.map(e => e.id);
}
/** The walls that belong to one picture with this layer: those with the same tile, and those beside them that are still bare. The bare ones get the tile here, its rows running on. `on` says which are in the picture to
 *  begin with: a bare wall of a shower as a matter of course, one of a dry room only when it is asked for. */
export function wallsToCompose(start: Job, l: FieldLayer): { job: Job; row: string[]; fresh: string[]; on: string[] } {
  const row = wallsBeside(start, l.surface, true), bare = row.map(id => start.surfaces.find(s => s.id === id)!).filter(s => !start.layers.some(x => x.surface === s.id)), wet = start.surfaces.find(s => s.id === l.surface)!.wet;
  if (!bare.length || l.region) { const row = wallsBeside(start, l.surface); return { job: start, row, fresh: [], on: row }; }
  const fresh = bare.map(s => s.id), layers = alsoOn(start, { ...l, swaps: [] }, bare, taken => newId(l.id, taken));
  return { job: { ...start, layers: [...start.layers, ...layers] }, row, fresh, on: row.filter(id => !fresh.includes(id) || wet && start.surfaces.find(s => s.id === id)!.wet) };
}
/** Insides of niches and the like in these walls that pass `fits`. */
function within(job: Job, walls: string[], fits: (id: string) => boolean): string[] {
  const on = job.surfaces.filter(s => walls.includes(s.id));
  return job.surfaces.filter(s => { if (walls.includes(s.id) || !fits(s.id)) return false;
    const b = bounds([s.outline]), p = toRoom(s, [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]);
    return on.some(wall => { const o = toRoom(wall, [0, 0]), [u, v, out] = [toRoom(wall, [1, 0]), toRoom(wall, [0, 1]), toRoom(wall, [0, 0], 1)].map(q => q.reduce((t, c, k) => t + (c - o[k]) * (p[k] - o[k]), 0)); return out < 1 && out > -200 && wall.openings.some(op => { const r = bounds([op.outline]); return op.type === 'niche' && u > r.x0 - 20 && u < r.x1 + 20 && v > r.y0 - 20 && v < r.y1 + 20; }); });
  }).map(s => s.id);
}
/** Those which wear the same tile and take the color the picture has there. */
export function insidesOf(job: Job, walls: string[]): string[] {
  const own = fieldOn(job, walls[0])[0], tile = own && job.materials.find(m => m.id === own.material); return tile ? within(job, walls, id => fieldOn(job, id).some(l => sameFace(job.materials.find(m => m.id === l.material)!, tile))) : [];
}
const bareInsides = (job: Job, walls: string[]) => within(job, walls, id => !job.layers.some(l => l.surface === id));
export const sizeOf = (job: Job, walls: string[], unit: number, l: FieldLayer): Size => { const [tw, th] = job.materials.find(m => m.id === l.material)!.size, turn = l.rotationDeg * Math.PI / 180; const on = walls.map(id => job.surfaces.find(s => s.id === id)!), b = on.map(s => bounds([s.outline])); return { w: b.reduce((t, x) => t + x.x1 - x.x0, 0) / unit, h: Math.max(...b.map(x => x.y1 - x.y0)) / unit, floor: on.every(s => Math.abs(s.place.tiltDeg) < 45), tile: (Math.abs(tw * Math.sin(turn)) + Math.abs(th * Math.cos(turn))) / unit, wide: (Math.abs(tw * Math.cos(turn)) + Math.abs(th * Math.sin(turn))) / unit }; };
export function laidOf(job: Job, layer: FieldLayer): Laid {
  const m = job.materials.find(m => m.id === layer.material)!, n = turnsOf(m).length, faced = !!m.motif, floor = Math.abs(job.surfaces.find(s => s.id === layer.surface)!.place.tiltDeg) < 45, best = BEST[m.motif?.kind === 'half' ? 'half' : 'other'], seen = new Set<string>(); if (!hasFace(m) || n < 2) return { faced, floor, ways: [] };
  // Two names for one order, such as circles and diamonds, are one picture here.
  const lies = (k: string) => Array.from({ length: 64 }, (_, i) => WAYS[k].step({ c: i % 8, r: i >> 3, n, key: `${i}`, seed: 0, m, type: layer.pattern.type })).join(), order = (k: string) => best.indexOf(k) + 1 || 9;
  return { faced, floor, ways: Object.keys(WAYS).filter(k => (faced ? k !== 'one-way' : VEINED.includes(k)) && WAYS[k].step({ c: 0, r: 0, n, key: '', seed: 0, m, type: layer.pattern.type }) !== null).sort((a, b) => order(a) - order(b)).filter(k => { const l = lies(k); return !seen.has(l) && !!seen.add(l); }) };
}

// ---- Tile to begin with ----
/** One real series in a few tones that belong together, for whoever has no eye for color: chosen by picture, laid and composed at once. The colors stand here so that the pictures need no catalog; a test holds them against it.
 *  Sizes are such that the usual shower, 60 x 36 in, has no cut under 1 in: 2 x 2 in with its 1/8 in joint always leaves 13/16 in on the side walls, whatever the start. */
export type Family = { id: string; name: string; /** Series and size, as on the box. */ tile: string; product: string; /** Items from dark to light, with their colors. Of tile with a pattern on it only one. */ tones: [string, string][]; pattern: 'running-bond' | 'grid'; turned: 0 | 90; /** The composition it is opened with. */ ready: string };
export const TILE_FAMILIES: Family[] = [
  { id: 'water', name: 'River', tile: 'Daltile Color Wheel, 4 x 4', product: 'daltile-color-wheel-classic-glossy', tones: [['Galaxy, 4 x 4', '#13415c'], ['Sea Breeze, 4 x 4', '#20558b'], ['Waterfall, 4 x 4', '#8fafbd'], ['Spa, 4 x 4', '#abc2c0'], ['Arctic White, 4 x 4', '#f5f0ea']], pattern: 'grid', turned: 0, ready: 'waves' },
  { id: 'forest', name: 'Forest', tile: 'Daltile Remedy, 2 x 10', product: 'daltile-remedy-handcrafted-glossy', tones: [['Herbal, 2 x 10', '#395547'], ['Vitality, 2 x 10', '#78978b'], ['Tonic, 2 x 10', '#d5d0c4'], ['Elixir, 2 x 10', '#e7e8e2']], pattern: 'running-bond', turned: 90, ready: 'rays' },
  { id: 'desert', name: 'Desert', tile: 'Daltile Color Wheel, matte 4 x 4', product: 'daltile-color-wheel-classic-matte', tones: [['Matte Artisan Brown, 4 x 4', '#635245'], ['Matte Elemental Tan, 4 x 4', '#968269'], ['Matte Urban Putty, 4 x 4', '#c9bdab'], ['Matte Biscuit, 4 x 4', '#ede6d7']], pattern: 'grid', turned: 0, ready: 'hills' },
  { id: 'clay', name: 'Clay', tile: 'Marazzi Zellige Neo, 3 x 12', product: 'marazzi-zellige-neo-handcrafted-glossy', tones: [['Argilla, 3 x 12', '#ad9e90'], ['Lana, 3 x 12', '#c5b3a3'], ['Gesso, 3 x 12', '#eeebe2']], pattern: 'running-bond', turned: 90, ready: 'glow' },
  { id: 'moss', name: 'Moss', tile: 'Daltile Mythology, 4 x 12', product: 'daltile-mythology-undulated-glossy', tones: [['Cyclade, 4 x 12', '#37543b'], ['Chronos, 4 x 12', '#8e977e'], ['Harmonia, 4 x 12', '#b6b2ad'], ['Olympus, 4 x 12', '#ddd7ce']], pattern: 'running-bond', turned: 90, ready: 'hills' },
  { id: 'slate', name: 'Slate', tile: 'Daltile Color Wheel, matte 4 x 4', product: 'daltile-color-wheel-classic-matte', tones: [['Matte Chalkboard, 4 x 4', '#5a5b5d'], ['Matte Suede Gray, 4 x 4', '#8b898b'], ['Matte Desert Gray, 4 x 4', '#a8adaf'], ['Matte Arctic White, 4 x 4', '#f5f0ea']], pattern: 'grid', turned: 0, ready: 'border' },
  { id: 'lagoon', name: 'Lagoon', tile: 'Marazzi Zellige Neo, 4 x 4', product: 'marazzi-zellige-neo-undulated-glossy', tones: [['China, 4 x 4', '#36394b'], ['Petrolio, 4 x 4', '#3d656d'], ['Cielo, 4 x 4', '#7a8796'], ['Turchese, 4 x 4', '#adbcab'], ['Gesso, 4 x 4', '#eeebe2']], pattern: 'grid', turned: 0, ready: 'glow' },
  { id: 'moons', name: 'Moons', tile: 'Daltile Stencil, 4 x 12', product: 'daltile-stencil-half-moon-matte', tones: [['Indigo, 4 x 12', '#b6b8b9']], pattern: 'grid', turned: 0, ready: 'figures' },
];
export type Ware = { p: Product; i: Item };
/** The tiles of a family, as the catalog sells them; null when one is not in it any more. */
export function waresOf(catalog: Catalog, f: Family): Ware[] | null {
  const p = catalog.products.find(p => p.id === f.product), all = f.tones.map(([name]) => p?.items.find(i => i.name === name && materialType(p, i))); return p && all.every(i => !!i) ? all.map(i => ({ p, i: i! })) : null;
}
/** The wall that a picture over a bare space starts from: the one that is looked at, or else the widest, of a shower before others. Null when there is no upright wall. */
export function wallToStart(job: Job, looked: string | null): string | null {
  const w = (s: Job['surfaces'][number]) => { const b = bounds([s.outline]); return b.x1 - b.x0; }, tall = job.surfaces.filter(s => { const b = bounds([s.outline]); return isWall(s) && s.type === 'wall' && b.y1 - b.y0 > 300; }), at = tall.find(s => s.id === looked);
  return (at ?? tall.toSorted((a, b) => Number(b.wet) - Number(a.wet) || w(b) - w(a))[0])?.id ?? null;
}
/** The tile of a family on a wall, bare or not, and on what goes with it: walls in one row with it that wear the same tile now, and the insides of their niches. Bare walls beside it are for wallsToCompose. */
export function layFamily(start: Job, catalog: Catalog, f: Family, wall: string): { job: Job; layer: FieldLayer; tones: string[] } {
  const wares = waresOf(catalog, f); if (!wares) throw new ComposeError(`${f.name}: the catalog no longer has all of these tiles.`);
  const row = fieldOn(start, wall).length ? wallsBeside(start, wall) : [wall], beside = wallsBeside(start, wall, true), inside = [...insidesOf(start, row), ...bareInsides(start, [...row, ...beside])], on = [...new Set([...row, ...inside])];
  let job: Job = { ...start, ...start.composed ? { composed: start.composed.filter(r => ![...r.surfaces, ...r.along ?? []].some(s => on.includes(s))) } : {} }; const tones = wares.map(w => { const made = useProduct(job, catalog, w.p, w.i); job = made.job; return made.id; });
  const main = job.materials.find(m => m.id === tones[Math.floor(tones.length / 2)])!, near = <T extends { color: string }>(all: T[]) => all.toSorted((a, b) => colorGap(a.color, main.color) - colorGap(b.color, main.color))[0], had = start.materials.find(m => m.id === fieldOn(start, wall)[0]?.grout);
  // Grout one can buy, in the line the job uses, that blends in with the middle tone. A stand-in only where no line allows the joint.
  const line = groutLineFor(job, catalog, newField('x', 'x', wall).joint, had?.product ?? undefined), real = line && near(line.items.filter((i): i is Item & { color: string } => !!i.color)); let grout = real ? '' : near(job.materials.filter(m => m.type === 'grout'))?.id;
  if (real) { const made = useProduct(job, catalog, line, real); job = made.job; grout = made.id; } if (!grout) throw new ComposeError('The job has no grout yet. Add one under Materials.');
  for (const id of on) job = cover(job, job.surfaces.find(s => s.id === id)!, main, { grout, pattern: f.pattern, turned: f.turned }).job;
  return { job, layer: fieldOn(job, wall).find(l => !l.region)!, tones };
}
/** The cuts at the ends of these walls as they lie, and as they could: under a third of a tile, or 1 in where that is less than half of one, they are narrow. */
export type Cuts = { was: number; now: number; narrow: boolean; /** Where each layer would start. */ to: Record<string, [number, number]> };
export function cutsOf(job: Job, walls: string[]): Cuts | null {
  const on = walls.flatMap(w => fieldOn(job, w).filter(l => !l.region)); if (!on.length) return null;
  const best = largestCuts(job, on.map(l => l.id)), short = Math.min(...job.materials.find(m => m.id === on[0].material)!.size); if (!best || !Number.isFinite(best.was)) return null;
  return { was: best.was, now: best.now, narrow: best.was < Math.max(short / 3, Math.min(25.4, short / 2)) - 0.1, to: Object.fromEntries(best.job.layers.flatMap(l => l.type === 'field' && best.moved.includes(l.id) ? [[l.id, l.origin as [number, number]]] : [])) };
}
export const movedTo = (job: Job, to: Cuts['to']): Job => ({ ...job, layers: job.layers.map(l => l.type === 'field' && to[l.id] ? { ...l, origin: to[l.id] } : l) });

// ---- The tones ----
export const byLight = <T extends { color: string }>(m: T[]): T[] => m.toSorted((a, b) => lab(a.color)[0] - lab(b.color)[0]);
/** Colors that make one even passage with the laid tile: near in hue, about equally far apart, no jump. `from` are tiles of its face. As many as go together well, 3 to `most`. */
export function firstTones<T extends { color: string }>(own: T, from: T[], most = 5): T[] {
  const at = new Map([own, ...from].map(m => [m, lab(m.color)])), gap = (a: T, b: T) => Math.hypot(...at.get(a)!.map((v, i) => v - at.get(b)![i])), mine = at.get(own)!;
  // The nearest in hue and strength; a couple of dozen are plenty, and all sets of them are tried.
  const off = (m: T) => { const [l, a, b] = at.get(m)!; return Math.hypot(a - mine[1], b - mine[2]) + 0.1 * Math.abs(l - mine[0]); }, near = from.filter(m => m !== own && gap(m, own) > 4).toSorted((a, b) => off(a) - off(b)).slice(0, 22);
  /** How far a row of tones is from one even passage. */
  const bad = (row: T[]) => {
    const p = row.map(m => at.get(m)!), steps = p.slice(1).map((q, i) => Math.hypot(...q.map((v, k) => v - p[i][k]))), mean = steps.reduce((a, b) => a + b, 0) / steps.length, first = p[0], last = p.at(-1)!, long = last[0] - first[0] || 1;
    // Aside from the straight way between the two ends: that is where a beige between greens stands.
    const aside = p.reduce((most, q) => { const t = (q[0] - first[0]) / long; return Math.max(most, Math.hypot(q[1] - first[1] - t * (last[1] - first[1]), q[2] - first[2] - t * (last[2] - first[2]))); }, 0);
    const turn = (a: number[], b: number[]) => { const [s, t] = [Math.hypot(a[1], a[2]), Math.hypot(b[1], b[2])]; return Math.sqrt(s * t) * (1 - (a[1] * b[1] + a[2] * b[2]) / (s * t || 1)); };
    // About 15 from tone to tone is seen at once and still belongs together; less than 7 of light cannot be told apart across a room. A light end keeps a small room open, and black to white is loud.
    return 0.7 * Math.abs(mean - 15) + 0.2 * steps.reduce((t, s) => Math.max(t, Math.abs(s - mean)), 0) + 2.5 * aside + turn(first, last) + 0.35 * Math.max(0, 82 - last[0]) + 0.5 * (Math.max(0, long - 55) + Math.max(0, 38 - long)) + 3 * Math.max(0, 7 - Math.min(...p.slice(1).map((q, i) => q[0] - p[i][0]))) + (most - row.length) * 5;
  };
  let best: T[] = byLight([own, ...near.slice(0, 2)]), least = Infinity;
  const pick = (from: number, had: T[]) => { if (had.length > 2) { const row = byLight(had), b = bad(row); if (b < least) { least = b; best = row; } } if (had.length < most) for (let i = from; i < near.length; i++) pick(i + 1, [...had, near[i]]); };
  pick(0, [own]); return best;
}

// ---- The recipe ----
/** Names the tones have in the recipe, in order. */
export const toneNames = (count: number) => Array.from({ length: count }, (_, i) => `tone${i + 1}`);
export const UNIT = 25.4;
export type Asked = { ready: string; values: Values; walls: string[]; /** Ids, from dark to light. */ tones: string[] };
export function recipeOf(job: Job, layer: FieldLayer, a: Asked): Composition {
  const r = READY.find(r => r.id === a.ready); if (!r) throw new ComposeError('Choose one of the pictures first.');
  const names = toneNames(a.tones.length), parts = r.make(a.values, sizeOf(job, a.walls, UNIT, layer), names, laidOf(job, layer)), along = insidesOf(job, a.walls);
  return { surfaces: a.walls, ...along.length ? { along } : {}, ...parts.paint.length ? { tiles: Object.fromEntries(names.map((k, i) => [k, a.tones[i]])) } : {}, ...parts, unit: UNIT };
}
/** Tiles of the recipe in the order it names them. */
export const tonesOf = (r: Recipe): string[] => { const names = r.tiles as Record<string, string> | undefined; return [...new Set(r.paint.flatMap(p => p.tiles.map(t => names?.[t] ?? t)))]; };
/** The same recipe with another tile in the place of each of its own, for a picture that is not one of ours. */
export function retoned(r: Recipe, swap: (id: string) => string): Composition {
  const names = (r.tiles ?? {}) as Record<string, string>; return { ...r, tiles: Object.fromEntries(Object.entries(names).map(([k, id]) => [k, swap(id)])), paint: r.paint.map(p => ({ ...p, tiles: p.tiles.map(t => Object.hasOwn(names, t) ? t : swap(t)) })) } as Composition;
}
const words = (p: Pick<Recipe, 'paint' | 'turn'>) => JSON.stringify([p.paint, p.turn ?? null]).match(/-?\d+\.?\d*|[a-z_-]+|[^\w\s]/gi) ?? [];
/** Which ready composition a kept recipe came from, and where its sliders stood: they are not kept, but every value leaves its numbers in the formulas. Null for one that somebody wrote. */
export function whichReady(job: Job, layer: FieldLayer, recipe: Recipe): { ready: string; values: Values } | null {
  const size = sizeOf(job, recipe.surfaces, recipe.unit, layer), l = laidOf(job, layer), tones = toneNames(tonesOf(recipe).length), goal = words(recipe); if (recipe.unit !== UNIT || recipe.shapes) return null;
  for (const r of READY) {
    if (!r.suits(l)) continue; const sliders = r.sliders(l), values = startValues(r, l), miss = (v: Values) => { const w = words(r.make(v, size, tones, l)); return w.length === goal.length ? w.reduce((n, x, i) => n + +(x !== goal[i]), 0) : 1e6 + Math.abs(w.length - goal.length); };
    let now = miss(values); if (now > 200 && r.id !== 'figures') continue;
    for (let round = 0; round < 3 && now; round++) for (const s of sliders) for (let x = s.min; x <= s.max + 1e-9; x += s.step) { const v = miss({ ...values, [s.id]: x }); if (v < now) { now = v; values[s.id] = x; } }
    if (!now) return { ready: r.id, values };
  }
  return null;
}
/** The job with the picture on its walls. */
export const composeReady = (job: Job, layer: FieldLayer, a: Asked) => compose(job, recipeOf(job, layer, a));
