// The tile map: which color, and which way round, every single tile of a composed wall has. A wall whose colors follow no rule cannot be set from a sentence, so the installer gets a drawing with a letter
// in every tile, rows that count from the line he starts on, and each row in words to read out and tick off. Everything is read from the pieces the layout lays.
import type { FieldLayer, Job, Material, Surface } from '../core/job.ts';
import { bounds, poly, rotate, type Box, type Point } from '../core/geometry.ts';
import { contains, type LayerPieces, type Piece } from '../core/layout.ts';
import { HEX_FROM, hasFace, motifFills } from '../core/motifs.ts';
import { sheetLines } from '../core/sheets.ts';
import { handSheets, type HandSheet } from '../core/takeoff.ts';
import { formatLength } from '../core/units.ts';
import { plural } from '../core/words.ts';
import { escape as e, fixed as n, path } from '../make/cutfile.ts';
import { ringPath, shapePath, spotOn } from './drawn.ts';
import { setOut } from './setout.ts';
import { levelLines, type LevelLine } from './levelLine.ts';
import { faceSvg, short, spread } from './sheet.ts';
import type { Sheet } from './package.ts';

/** One tile of the map. `row` counts from the line the setter starts on, 1 on it and -1 just behind it; `number` counts along the row. */
export type Spot = { row: number; number: number; letter: string; material: Material; /** Which way its top points on the wall (degrees, counterclockwise from level); null where no tile of the layer is turned. */ top: number | null; tile: string; whole: Piece['whole']; pieces: Piece[]; /** What lies between it and the tile before it: an opening or other tile, or the upright red line. */ after: 'gap' | 'line' | null };
export type Row = { row: number; spots: Spot[] };
export type TileMap = { surface: Surface; /** The surface in the job, from 1. */ number: number; layer: FieldLayer; rows: Row[]; /** Tiles are counted this way (degrees). */ along: number; /** Rows run up or slope steeply, so they are columns. */ upright: boolean; /** Rows run with the red lines. */ onLine: boolean; first: Piece; turned: boolean; hand: HandSheet[] | null; laid: LayerPieces; units: Job['units']; /** The level line of the room, as on the sheet of the surface. */ level: LevelLine | null };
export type Letter = { letter: string; material: Material; count: number };

/** Without I and O, which read as 1 and 0. */
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const nth = (i: number): string => i < LETTERS.length ? LETTERS[i] : LETTERS[Math.floor(i / LETTERS.length) - 1] + LETTERS[i % LETTERS.length];
/** Patterns whose rows stay rows however the pattern is turned; turned by a quarter they are columns. The others are as good level as upright. */
const ROWS = ['running-bond', 'random-bond', 'courses', 'hexagon', 'picket', 'diamond', 'fish-scale', 'lantern', 'round', 'pebble', 'triangle', 'cubes', 'chevron'];
/** An angle as from -90 (not itself) to 90, or from -45 (not itself) to 45. */
const within = (deg: number, half: number): number => { const a = ((deg % (2 * half)) + 2 * half) % (2 * half); return a > half + 1e-6 ? a - 2 * half : a; };
/** Which way the rows of a layer run: along the pattern, along the legs of a herringbone (its tiles that lean the same way), and along the slant of a pinwheel. */
function runOf(l: FieldLayer, m: Material, find: (id: string) => Material): { deg: number; upright: boolean } {
  const p = l.pattern, more = p.type === 'herringbone' || p.type === 'double-herringbone' ? 45 : p.type === 'pinwheel' ? Math.atan2(find(p.others[0]).size[0] + l.joint, m.size[0] + l.joint) * 180 / Math.PI : 0;
  const deg = within(l.rotationDeg + more, ROWS.includes(p.type) || more === 45 ? 90 : 45), upright = Math.abs(deg) > 45 + 1e-6;
  return { deg: upright && deg < 0 ? deg + 180 : deg, upright };
}
/** Which way the top of a tile points that the pattern lays (degrees). For tile with a pattern on its face it is the way the pictures draw it (`frame` in motifs.ts): long tile with its long side level, a hexagon with a flat side up,
 *  as the small drawing in the list of letters shows it. */
function laidTop(p: Piece, l: FieldLayer): number {
  const r = p.whole, way = (a: Point, b: Point) => Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI, run = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (p.material.shape === 'hexagon' && r.length === 6) { const b = bounds([r]), a = (way([(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], r[0]) + HEX_FROM + 360) % 360; return 90 + (a > 359.99 ? 0 : a); }
  if (p.material.shape === 'rectangle' && r.length === 4) { const long = run(r[1], r[2]) > run(r[0], r[1]) + 0.5, even = !long && run(r[0], r[1]) <= run(r[1], r[2]) + 0.5, a = long ? way(r[1], r[2]) : way(r[0], r[1]); return 90 + (even ? a : a > 90.01 ? a - 180 : a <= -89.99 ? a + 180 : a); }
  return 90 + l.rotationDeg + laidTurned(p, l);
}
/** Turned half or a quarter round by the pattern itself, as its long tiles that stand and its triangles that point down are. */
function laidTurned(p: Piece, l: FieldLayer): number {
  if (p.tile.endsWith(':down')) return 180;
  const [w, h] = p.material.size, b = bounds([p.whole.map(q => rotate(q, -l.rotationDeg))]); return p.material.shape === 'rectangle' && Math.abs(w - h) > 1 && l.pattern.type !== 'chevron' && w > h !== b.x1 - b.x0 > b.y1 - b.y0 ? 90 : 0;
}
/** A layer needs a map when the tiles differ in a way no rule says: single tiles changed, turned, or mixed by chance. */
export const needsMap = ({ layer: l, pieces }: LayerPieces): boolean => l.type === 'field' && (l.swaps.length > 0 || !!l.turns?.length || l.mix?.type === 'scatter') && new Set(pieces.map(p => `${p.material.id}/${p.turn ?? 0}`)).size > 1;

const cache = new WeakMap<Sheet[], { maps: TileMap[]; letters: Letter[] }>();
/** The maps of a job. A tile has the same letter on every one of them, A for the one there is most of. */
export function tileMaps(job: Job, list: Sheet[]): { maps: TileMap[]; letters: Letter[] } {
  const had = cache.get(list); if (had) return had;
  const all = list.flatMap(s => (s.layout?.layers ?? []).filter(needsMap).map(laid => ({ s, laid, layer: laid.layer as FieldLayer }))), count = new Map<Material, number>(), order = job.materials;
  for (const { laid } of all) for (const [m, own] of Map.groupBy(laid.pieces, p => p.material)) count.set(m, (count.get(m) ?? 0) + new Set(own.map(p => p.tile)).size);
  const letters = [...count].sort((a, b) => b[1] - a[1] || order.indexOf(a[0]) - order.indexOf(b[0])).map(([material, count], i): Letter => ({ letter: nth(i), material, count })), of = new Map(letters.map(l => [l.material, l.letter]));
  const levels = all.length ? levelLines(job, list) : null, maps = all.map(({ s, laid, layer }) => mapOf(job, s, laid, layer, of, levels!.get(s.surface.id) ?? null)), out = { maps, letters }; cache.set(list, out); return out;
}

function mapOf(job: Job, { surface, number }: Sheet, laid: LayerPieces, layer: FieldLayer, letters: Map<Material, string>, level: LevelLine | null): TileMap {
  const find = (id: string) => job.materials.find(m => m.id === id)!, main = find(layer.material), { deg, upright } = runOf(layer, main, find), out = setOut(surface, laid)!, turned = laid.pieces.some(p => p.turn), figured = laid.pieces.some(p => hasFace(p.material));
  // Along the row to the right (or up), and from row to row up (or to the right).
  const flip = upright ? -1 : 1, seen = (p: Point): Point => { const [u, v] = rotate(p, -deg); return [u, v * flip]; }, box = (r: Point[]): Box => bounds([r.map(seen)]);
  const spots = [...Map.groupBy(laid.pieces, p => `${p.tile}/${p.whole[0].map(v => v.toFixed(1)).join()}`).values()].map(pieces => { const b = box(pieces[0].whole); return { pieces, b, u: (b.x0 + b.x1) / 2, v: layer.pattern.type === 'pebble' ? +pieces[0].tile.split(':')[0] * flip * 1000 : (b.y0 + b.y1) / 2, seen: bounds(pieces.map(p => p.shape.outer.map(seen))) }; }).sort((a, b) => a.v - b.v);
  // Tiles whose middles lie level are one row. A joint that is not quite even moves them a little.
  const near = Math.max(1, 0.12 * Math.min(...[...new Set(laid.pieces.map(p => p.material))].map(m => Math.min(...m.size)))), rows: (typeof spots)[] = [];
  for (const s of spots) { const last = rows.at(-1)?.at(-1); if (last && s.v - last.v <= near) rows.at(-1)!.push(s); else rows.push([s]); }
  const start = rows.findIndex(r => r.some(s => s.pieces.includes(out.first))), onLine = Math.abs(within(deg - layer.rotationDeg, 45)) < 0.01, cross = onLine && out.at ? seen(out.at)[0] : null, room = laid.grouted.flatMap(p => [p.outer, ...p.holes]);
  return { surface, number, layer, units: job.units, level, along: deg, upright, onLine: cross !== null, first: out.first, turned, laid, hand: handSheets(layer, main, laid.pieces), rows: rows.map((own, i): Row => {
    const row = i >= start ? i - start + 1 : i - start; own.sort((a, b) => a.u - b.u);
    return { row, spots: own.map((s, k): Spot => {
      const p = s.pieces[0], before = own[k - 1], from = before?.seen.x1 ?? 0, mid = rotate([(from + s.seen.x0) / 2, (s.seen.y0 + s.seen.y1) / 2 * flip], deg);
      const gap = !!before && s.seen.x0 - from > 2 * layer.joint + 2 && !contains(room, mid), line = cross !== null && !!before && before.u < cross - 0.5 && s.u >= cross - 0.5;
      return { row, number: k + 1, letter: letters.get(p.material)!, material: p.material, top: turned && (!figured || hasFace(p.material)) ? (((laidTop(p, layer) + (p.turn ?? 0)) % 360) + 360) % 360 : null, tile: p.tile, whole: p.whole, pieces: s.pieces, after: gap ? 'gap' : line ? 'line' : null };
    }) };
  }) };
}

const ARROWS = ['→', '↗', '↑', '↖', '←', '↙', '↓', '↘'];
/** The nearest of eight arrows. Turns of one tile are never so close that two share an arrow. */
export const arrowOf = (top: number): string => ARROWS[Math.round(top / 45) % 8];
export const rowName = (r: number): string => r < 0 ? `−${-r}` : String(r);
/** A row as one says it: so many of this, so many of that. | is the red line, … an opening or other tile. */
export function rowText({ spots }: Row): string {
  const out: string[] = []; let run = 0, now = '';
  const put = () => { if (run) out.push(`${run}${now}`); run = 0; };
  for (const s of spots) { const what = s.letter + (s.top === null ? '' : arrowOf(s.top)); if (s.after || what !== now) put(); if (s.after) out.push(s.after === 'gap' ? '…' : '|'); now = what; run++; }
  put(); return out.join(' ');
}
/** In the order they are set: from the line on, then what lies behind it. */
export const inOrder = (rows: Row[]): Row[] => [...rows.filter(r => r.row > 0), ...rows.filter(r => r.row < 0).reverse()];

/** Room on the page for a map with its row numbers (mm), alone or with the words beside it, the numbers themselves, and 7 point type. Letters are never smaller, whatever that takes in pages. */
const PAGE: Point = [250, 146], BESIDE: Point = [160, 165], SIDE = 13, REST = 4, LEAST = 2.47, MOST = 4.6;
/** Up to this many tiles the rows are also written out. With more it would fill pages that nobody reads; the letters in the drawing say the same. Our own choice. */
const WRITTEN = 1200;
/** How large a letter may be for the room round the middle of its tile, alone and with an arrow. */
const AIR = { plain: 1.5, turned: 0.95 };
const slanted = (m: TileMap): boolean => Math.abs(m.along % 90) > 0.01;
/** Rows that do not show by themselves, because they run at a slant or reach into each other: then every tile says its row. */
const coded = (m: TileMap): boolean => slanted(m) || ['herringbone', 'double-herringbone', 'basketweave', 'basketweave-dot', 'pinwheel', 'windmill', 'four-sizes', 'chevron'].includes(m.layer.pattern.type);
/** How far up the bottom edge of each row is (mm), over the lowest point of the surface, from which its sheet measures too. Only for level rows whose tiles all stand on one height; a row that begins below the surface has none. */
export function heightsOf(m: TileMap): Map<number, number> {
  const low = bounds([m.surface.outline]).y0; if (m.upright || coded(m)) return new Map();
  return new Map(m.rows.flatMap(({ row, spots }): [number, number][] => { const at = spots.map(s => bounds([s.whole]).y0), least = Math.min(...at); return Math.max(...at) - least > 0.5 || least < low - 0.01 ? [] : [[row, least - low]]; }));
}
/** How far the red upright line is from the left and the right end of the surface (mm), and where it stands. */
function uprightLine(m: TileMap): { x: number; left: number; right: number } | null {
  const b = bounds([m.surface.outline]), g = setOut(m.surface, m.laid)!.lines.find(g => g && Math.abs(g.a.at[0] - g.b.at[0]) < 0.01); return g ? { x: g.a.at[0], left: g.a.at[0] - b.x0, right: b.x1 - g.a.at[0] } : null;
}
/** How far up the level line is. */
const levelUp = (m: TileMap): number | null => m.level && m.level.line.a.at[1] - bounds([m.surface.outline]).y0;
/** The same heights in words, for whoever has no picture: “How far up the bottom edge of a row is …: 1 at 0 in, 2 at 3 1/4 in”. Empty where rows have none. */
export function rowHeights(m: TileMap, rows: Row[]): string[] {
  const up = heightsOf(m), own = rows.filter(r => up.has(r.row)); if (!own.length) return [];
  return [`How far up the bottom edge of each row is, from the lowest point of ${m.surface.name}: ${own.map(r => `row ${rowName(r.row)} at ${formatLength(up.get(r.row)!, m.units)}`).join(', ')}.${own.length < rows.length ? ' A row that is not named is cut at the bottom, or its tiles do not stand on one height.' : ''}`];
}
/** What is left free at the right of the drawing (mm): room for the heights where there are any. */
const rightOf = (m: TileMap): number => m.level || heightsOf(m).size ? 16 : REST;
/** Heights and row numbers closer than this (mm on paper) would touch: then only every fifth row has them. */
const APART = 2.6;
const everyRow = (m: TileMap, k: number): boolean => { const at = [...heightsOf(m).values()].sort((a, b) => a - b); return at.every((v, i) => !i || v - at[i - 1] >= APART * k); };
const isFifth = (row: number): boolean => row === 1 || row % NUMBERED === 0;
/** The room round the middle of each kind of whole tile. */
const rooms = (tiles: Spot[]): number[] => tiles.map(s => spotOn(poly(s.whole)).room);
type Plate = { name: string; spots: Spot[]; box: Box };
/** Real mm for one on paper, and the parts the map is divided in: every tile is in one part only. */
function plates(m: TileMap): { k: number; parts: Plate[]; /** One map, small enough for the words to stand beside it. */ beside: boolean } {
  const all = m.rows.flatMap(r => r.spots), rings = all.flatMap(s => s.pieces.map(p => p.shape.outer)), b = bounds(rings), w = b.x1 - b.x0, h = b.y1 - b.y0, sizes = [...new Map(all.filter(s => !s.pieces[0].cut).map(s => [`${s.material.id}/${s.material.size}`, s])).values()], tiles = sizes.length ? sizes : all.slice(0, 1);
  // The letter, and beside it the arrow, have to fit in the smallest whole tile.
  const inside = rooms(tiles), least = Math.min(Math.min(...inside) * (m.turned ? AIR.turned : AIR.plain) / LEAST, coded(m) ? Math.max(...inside) / 2.6 : Infinity), reach = Math.max(...tiles.map(s => { const t = bounds([s.whole]); return Math.max(t.x1 - t.x0, t.y1 - t.y0); }));
  const free = (p: Point): Point => [p[0] - SIDE - rightOf(m), p[1] - 9 - REST], room = free(PAGE);
  for (const beside of [true, false]) { const r = beside ? free(BESIDE) : room, fit = Math.max(w / r[0], h / r[1]); if (fit <= least) return { k: Math.max(fit, reach / 40), parts: [{ name: '', spots: all, box: b }], beside }; }
  const count = [w, h].map((d, i) => Math.max(1, Math.ceil(d / Math.max(least * room[i] - reach, reach)))), [columns, rows] = count, parts: Plate[] = [], wide = w / columns, high = h / rows;
  const where = (s: Spot): string => { const t = bounds([s.whole]), x = Math.min(columns - 1, Math.max(0, Math.floor(((t.x0 + t.x1) / 2 - b.x0) / wide))), y = Math.min(rows - 1, Math.max(0, Math.floor((b.y1 - (t.y0 + t.y1) / 2) / high))); return `${y}:${x}`; }, by = Map.groupBy(all, where);
  for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) { const spots = by.get(`${y}:${x}`); if (spots) parts.push({ name: `${rows > 1 ? y + 1 : ''}${rows > 1 && columns > 1 ? '.' : ''}${columns > 1 ? x + 1 : ''}`, spots, box: bounds(spots.flatMap(s => s.pieces.map(p => p.shape.outer))) }); }
  return { k: Math.min(least, Math.max(...parts.flatMap(p => [(p.box.x1 - p.box.x0) / room[0], (p.box.y1 - p.box.y0) / room[1]]))), parts, beside: false };
}

/** The color as it prints: half as strong, so that a black letter reads on every one. */
const pale = (hex: string, part = 0.5): string => `#${[1, 3, 5].map(i => Math.round(255 + (parseInt(hex.slice(i, i + 2), 16) - 255) * part).toString(16).padStart(2, '0')).join('')}`;
/** The color of the level line, as on the sheet of the surface. */
const LEVEL = '#7a3db8', NUMBERED = 5, SMALL_TYPE = 1.9, /** Room (mm on paper) in a piece so small that its letter would only cover others. */ SLIVER = 0.3;
/** Whether a number in small type fits under a letter in the middle of a piece. */
const hasRoom = (r: Point[], [x, y]: Point, size: number, words: string, k: number): boolean => { const w = 0.29 * SMALL_TYPE * words.length * k, mid = y - (size * 0.45 + 0.75) * k, h = 0.4 * SMALL_TYPE * k; return [-w, w].every(d => [-h, h].every(v => contains([r], [x + d, mid + v]))) && contains([r], [x, y + (0.8 + size * 0.36) * k]); };
/** Tiles too small for a number under the letter: every tenth has a thick edge instead. */
const isTight = (m: TileMap, k: number): boolean => { if (coded(m)) return false; const whole = m.rows.flatMap(r => r.spots).filter(s => !s.pieces[0].cut).reduce((a: Spot | null, s) => !a || Math.min(...s.material.size) > Math.min(...a.material.size) ? s : a, null); if (!whole) return false; const { at, room } = spotOn(poly(whole.whole)); return !hasRoom(whole.whole, at, Math.max(LEAST, Math.min(MOST, (m.turned ? AIR.turned : AIR.plain) * room / k)), '10', k); };
const hasSlivers = (m: TileMap, k: number): boolean => m.rows.some(r => r.spots.some(s => s.pieces.some(p => p.cut && spotOn(p.shape).room / k < SLIVER)));
function plateSvg(m: TileMap, part: Plate, k: number, id: string): string {
  const { box: b } = part, slant = slanted(m), left = m.upright && !slant ? REST : SIDE, below = m.upright || slant ? 9 : REST, W = b.x1 - b.x0 + (left + rightOf(m)) * k, H = b.y1 - b.y0 + (below + REST) * k, x0 = b.x0 - left * k, y1 = b.y1 + REST * k, own = new Set(part.spots), out: string[] = [], all = (p: Piece) => shapePath(p.shape);
  const text = (x: number, y: number, size: number, words: string, more = '') => `<text x="${n(x)}" y="${n(-y)}" font-size="${n(size * k)}" ${more}>${e(words)}</text>`, line = (a: Point, c: Point, color: string, width: number, more = '') => `<path fill="none" stroke="${color}" stroke-width="${n(width * k)}" ${more} d="${path([a, c], false)}"/>`, middle = 'text-anchor="middle" dominant-baseline="central"';
  const beside = m.rows.flatMap(r => r.spots).filter(s => !own.has(s) && (t => t.x1 > x0 && t.x0 < x0 + W && t.y1 > y1 - H && t.y0 < y1)(bounds([s.whole])));
  if (beside.length) out.push(`<path fill="none" stroke="#b9bfc1" stroke-width="${n(0.12 * k)}" d="${beside.flatMap(s => s.pieces.map(all)).join('')}"/>`);
  for (const [mat, spots] of Map.groupBy(part.spots, s => s.material)) out.push(`<path fill="${pale(mat.color)}" fill-rule="evenodd" stroke="#444" stroke-width="${n(0.15 * k)}" d="${spots.flatMap(s => s.pieces.map(all)).join('')}"/>`);
  // The pattern itself, as it lies on the wall, paler still, so that the letter on it reads.
  for (const [mat, spots] of Map.groupBy(part.spots, s => s.material)) { const own = spots.flatMap(s => s.pieces), fills = motifFills(mat, own); if (fills) out.push(...fills.map(([c, shapes]) => `<path data-motif="${mat.id}" fill="${pale(c, 0.4)}" fill-rule="evenodd" d="${shapes.flatMap(q => [q.outer, ...q.holes]).map(r => path(r)).join('')}"/>`), `<path fill="none" stroke="#444" stroke-width="${n(0.15 * k)}" d="${own.map(all).join('')}"/>`); }
  if (m.hand && !m.surface.movementJoints.length) out.push(`<path data-sheets="" fill="none" stroke="#1d2224" stroke-width="${n(0.5 * k)}" d="${sheetLines(m.hand.map(h => h.sheet), m.laid.room).map(p => [p.outer, ...p.holes].map(r => path(r)).join('')).join('')}"/>`);
  out.push(`<path fill="none" stroke="#000" stroke-width="${n(0.5 * k)}" d="${path(m.surface.outline)}"/>`);
  const at = setOut(m.surface, m.laid)!; for (const g of at.lines) if (g) out.push(line(g.a.at, g.b.at, '#c22a1b', 0.35, `stroke-dasharray="${n(2 * k)} ${n(1.2 * k)}"`));
  const low = bounds([m.surface.outline]).y0, lift = levelUp(m); if (m.level) out.push(line(m.level.line.a.at, m.level.line.b.at, LEVEL, 0.45, `data-level="${n(lift!)}" stroke-dasharray="${n(5 * k)} ${n(k)} ${n(k)} ${n(k)}"`));
  for (const o of m.surface.openings) { const q = bounds([o.outline]); out.push(`<path fill="#fff" stroke="#000" stroke-width="${n(0.3 * k)}" d="${path(o.outline)}"/>`); const size = Math.min(3, 1.6 * (q.x1 - q.x0) / k / Math.max(1, o.name.length)); if (size > 1.4) out.push(text((q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2, size, o.name, middle)); }
  if (part.spots.some(s => s.pieces.includes(at.first))) out.push(`<path fill="none" stroke="#c22a1b" stroke-width="${n(0.7 * k)}" d="${path(at.first.whole)}"/>`);
  const tight = isTight(m, k), code = coded(m), lines = [...at.lines, m.level?.line].flatMap(g => g ? [[g.a.at, g.b.at]] : []), off = ([x, y]: Point) => Math.min(Infinity, ...lines.map(([a, c]) => Math.abs((c[0] - a[0]) * (y - a[1]) - (c[1] - a[1]) * (x - a[0])) / Math.hypot(c[0] - a[0], c[1] - a[1])));
  for (const s of part.spots) s.pieces.forEach((p, i) => {
    const { at: c, room } = spotOn(p.shape), size = Math.max(LEAST, Math.min(MOST, (m.turned ? AIR.turned : AIR.plain) * room / k)), words = i ? '' : code ? `${rowName(s.row)}·${s.number}` : s.number % NUMBERED === 0 ? String(s.number) : '', fits = words !== '' && hasRoom(p.shape.outer, c, size, words, k), dir = s.top === null ? null : s.top * Math.PI / 180;
    if (room / k < SLIVER) return;
    // A line through the middle of the tile, or the pattern on it, makes way for what is written there.
    const faced = !!s.material.motif, clear = faced || off(c) < size * k ? `paint-order="stroke" stroke="${faced ? '#fff' : pale(s.material.color)}" stroke-width="${n(0.9 * k)}" stroke-linejoin="round"` : '';
    // The arrow stands beside the letter, and both together in the middle of the tile.
    const x = c[0] - (dir === null ? 0 : size * 0.44 * k), y = c[1] + (fits ? 0.8 * k : 0);
    out.push(text(x, y, size, s.letter, `${middle} font-weight="600" ${clear} data-spot="${s.row}/${s.number}"`));
    if (dir !== null) { const l = size * 0.4 * k, ax = c[0] + size * 0.5 * k, u: Point = [Math.cos(dir), Math.sin(dir)], tip: Point = [ax + u[0] * l, y + u[1] * l], wing = (t: number): Point => [tip[0] - (u[0] * 0.65 - u[1] * t) * l, tip[1] - (u[1] * 0.65 + u[0] * t) * l]; if (faced) out.push(`<path fill="none" stroke="#fff" stroke-width="${n(1.1 * k)}" stroke-linejoin="round" stroke-linecap="round" d="${path([[ax - u[0] * l, y - u[1] * l], tip], false)}${path([tip, wing(0.45), wing(-0.45)])}"/>`); out.push(line([ax - u[0] * l, y - u[1] * l], wing(0), '#000', 0.3), `<path fill="#000" d="${path([tip, wing(0.45), wing(-0.45)])}"/>`); }
    if (fits) out.push(text(c[0], c[1] - (size * 0.45 + 0.75) * k, SMALL_TYPE, words, `${middle} fill="#333" ${clear}`));
    else if (tight && s.number % (2 * NUMBERED) === 0) out.push(`<path data-ten="" fill="none" stroke="#000" stroke-width="${n(0.45 * k)}" d="${ringPath(p.shape.outer)}"/>`);
  });
  // The number of the row stands where the row begins in this part, with the number of its first tile when that is not 1.
  const dir = m.along * Math.PI / 180, u: Point = [Math.cos(dir), Math.sin(dir)];
  const close = !m.upright && !slant && !everyRow(m, k), beginnings = [...Map.groupBy(part.spots, s => s.row).values()].filter(([s]) => !close || isFifth(s.row)).map(spots => ({ s: spots[0], own: spots[0].pieces.map(p => p.shape.outer) })).sort((a, b) => a.s.row - b.s.row), level = !m.upright && !slant ? spread(beginnings.map(l => (t => (t.y0 + t.y1) / 2)(bounds(l.own))), 2.6 * k, b.y1 + 2 * k) : null;
  for (const [i, { s }] of beginnings.entries()) {
    const c = (t => [(t.x0 + t.x1) / 2, (t.y0 + t.y1) / 2] as Point)(bounds(slant ? [s.whole] : s.pieces.map(p => p.shape.outer))), out1 = Math.min(u[0] > 1e-6 ? (c[0] - b.x0) / u[0] : Infinity, u[1] > 1e-6 ? (c[1] - b.y0) / u[1] : u[1] < -1e-6 ? (b.y1 - c[1]) / -u[1] : Infinity), x = c[0] - u[0] * (out1 + 1.5 * k), y = level?.[i] ?? c[1] - u[1] * (out1 + 1.5 * k), under = m.upright || slant && Math.abs(y - b.y0) < 2 * k, more = s.number > 1 ? String(s.number) : '';
    const bold = `font-weight="700" fill="${s.row === 1 ? '#c22a1b' : '#1d2224'}" data-row="${s.row}"`;
    if (under) { out.push(text(x, y - 1.2 * k, 2.7, rowName(s.row), `${middle} ${bold}`)); if (more) out.push(text(x, y - 4 * k, 1.9, `${more}↑`, `${middle} fill="#444"`)); }
    else { out.push(text(x, y, 2.7, rowName(s.row), `text-anchor="end" dominant-baseline="central" ${bold}`)); if (more) out.push(text(x - (0.8 + 1.6 * rowName(s.row).length) * k, y, 1.9, `${more}→`, 'text-anchor="end" dominant-baseline="central" fill="#444"')); }
  }
  // At the right how far up each row begins, and the level line; over the drawing how far the red upright line is from both ends.
  const up = heightsOf(m), every = everyRow(m, k), here = new Set(part.spots.map(s => s.row)), shown = lift !== null && low + lift > b.y0 - k && low + lift < b.y1 + k, mark = (v: number, words: string, color: string, more: string) => out.push(line([b.x1 + 0.6 * k, low + v], [b.x1 + 1.8 * k, low + v], color, 0.2), text(b.x1 + 2.3 * k, low + v, 2.1, words, `dominant-baseline="central" fill="${color}" ${more}`));
  for (const [row, v] of up) if (here.has(row) && (every || isFifth(row)) && !(shown && Math.abs(v - lift!) < APART * k)) mark(v, short(v, m.units), '#2f5d62', `data-up="${row}"`);
  if (shown) mark(lift!, `${short(lift!, m.units)} level`, LEVEL, 'data-level-up=""');
  const red = uprightLine(m); if (red && red.x > b.x0 - k && red.x < b.x1 + k) out.push(text(red.x - 0.8 * k, b.y1 + 2 * k, 2.1, `← ${short(red.left, m.units)}`, 'text-anchor="end" dominant-baseline="central" fill="#c22a1b" data-from="left"'), text(red.x + 0.8 * k, b.y1 + 2 * k, 2.1, `${short(red.right, m.units)} →`, 'dominant-baseline="central" fill="#c22a1b" data-from="right"'));
  return `<svg xmlns="http://www.w3.org/2000/svg" class="surface" data-map="${id}" role="img" aria-label="${e(m.surface.name)}${part.name ? `, map part ${part.name}` : ''}" width="${n(W / k)}mm" height="${n(H / k)}mm" viewBox="${n(x0)} ${n(-y1)} ${n(W)} ${n(H)}" font-family="Arial, sans-serif">${out.join('')}</svg>`;
}
/** Which part is where, small. */
function overview(m: TileMap, parts: Plate[]): string {
  const b = bounds([m.surface.outline]), k = Math.max((b.x1 - b.x0) / 110, (b.y1 - b.y0) / 70), at = setOut(m.surface, m.laid)!;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="surface" data-overview="" role="img" aria-label="${e(m.surface.name)}" width="${n((b.x1 - b.x0) / k + 2)}mm" height="${n((b.y1 - b.y0) / k + 2)}mm" viewBox="${n(b.x0 - k)} ${n(-b.y1 - k)} ${n(b.x1 - b.x0 + 2 * k)} ${n(b.y1 - b.y0 + 2 * k)}" font-family="Arial, sans-serif">${[...Map.groupBy(parts.flatMap(p => p.spots), s => s.material)].map(([mat, own]) => `<path fill="${pale(mat.color)}" d="${own.flatMap(s => s.pieces.map(p => ringPath(p.shape.outer))).join('')}"/>`).join('')}<path fill="none" stroke="#000" stroke-width="${n(0.4 * k)}" d="${path(m.surface.outline)}"/>${at.lines.map(g => g ? `<path fill="none" stroke="#c22a1b" stroke-width="${n(0.35 * k)}" d="${path([g.a.at, g.b.at], false)}"/>` : '').join('')}${parts.map(({ name, box: q }) => `<path fill="none" stroke="#1d2224" stroke-width="${n(0.3 * k)}" d="${path([[q.x0, q.y0], [q.x1, q.y0], [q.x1, q.y1], [q.x0, q.y1]])}"/><rect x="${n((q.x0 + q.x1) / 2 - 6 * k)}" y="${n(-(q.y0 + q.y1) / 2 - 4 * k)}" width="${n(12 * k)}" height="${n(8 * k)}" fill="#fff"/><text x="${n((q.x0 + q.x1) / 2)}" y="${n(-(q.y0 + q.y1) / 2)}" font-size="${n(5 * k)}" font-weight="700" text-anchor="middle" dominant-baseline="central">${name}</text>`).join('')}</svg>`;
}

/** How the rows are counted, in sentences. */
export function howCounted(m: TileMap): string[] {
  const row = m.upright ? 'Column' : 'Row', slant = Math.abs(m.along % 90) > 0.01, legs = m.layer.pattern.type.endsWith('herringbone');
  return [m.onLine ? `${row} 1 is the one at the red line: it holds the tile outlined in red, which is laid first.` : `${row} 1 holds the tile outlined in red, which is laid first.`,
    m.upright ? 'The columns to the right are 2, 3 and on; those to the left are −1, −2 and on.' : 'The rows above are 2, 3 and on; those below are −1, −2 and on.',
    ...legs ? [`A ${row.toLowerCase()} here is a leg of the herringbone: tiles side by side that lean the same way.`] : [],
    ...slant ? [`The ${row.toLowerCase()}s run at a slant, as the pattern does.`] : [],
    m.upright ? 'Count the tiles of a column from its lowest piece up; a cut piece counts too.' : 'Count the tiles of a row from its first piece on the left; a cut piece counts too.'];
}
/** What the measures on the drawing are and where they are taken from, in sentences. */
export function measureWords(m: TileMap, k: number): string[] {
  const r = m.surface.outline, b = bounds([r]), foot = r.flatMap(([x, y], i) => y < b.y0 + 0.5 ? [{ x, i }] : []), flat = Math.max(...foot.map(f => f.x)) - Math.min(...foot.map(f => f.x)) > b.x1 - b.x0 - 1, up = heightsOf(m), lift = levelUp(m), unit = m.units === 'in' ? 'inches' : 'millimetres';
  const g = m.level?.line, named = foot.find(f => g && [g.a.from, g.b.from].includes(f.i + 1)) ?? foot[0], from = flat ? 'the bottom edge of this surface before tile' : `corner ${named.i + 1}, the lowest point of this surface before tile`;
  return [...up.size ? [`At the right of a row is how far up its bottom edge is, in ${unit}, measured from ${from}, as on its sheet.`, ...everyRow(m, k) ? [] : ['The rows lie close, so only row 1 and every fifth row have it, and their number at the left.'], ...up.size < m.rows.length && everyRow(m, k) ? ['A row without this measure is cut at the bottom of the surface, or its tiles do not stand on one height.'] : []] : [],
    ...lift !== null ? [`The purple line is the level line of the room, ${short(lift, m.units)} ${m.units} up from ${from}: mark it first, and check the rows from it.`] : [],
    ...uprightLine(m) ? [`The red numbers at the top are how far the upright red line is from the left end and from the right end of this surface, in ${unit}.`] : []];
}
/** What to know about mosaic on sheets of one color. */
export function handWords(hand: HandSheet[]): string[] {
  const of = (w: HandSheet['way']) => hand.filter(h => h.way === w), one = of('one'), mended = of('mended'), built = of('built'), chips = (l: HandSheet[]) => l.reduce((t, h) => t + h.chips, 0);
  return ['This mosaic comes on sheets of one color, so the sheets do not make this picture by themselves: chips have to be taken out and others put in by hand.',
    `Of ${plural(hand.length, 'sheet')}, ${one.length} ${one.length === 1 ? 'stays' : 'stay'} as ${one.length === 1 ? 'it comes' : 'they come'}, in one color.`,
    ...mended.length ? [`On ${plural(mended.length, 'sheet')}, ${plural(chips(mended), 'chip')} ${chips(mended) === 1 ? 'is' : 'are'} cut out and exchanged; do it on the bench, before the sheet goes up.`] : [],
    ...built.length ? [`The places of ${plural(built.length, 'sheet')} have too many colors for that: set their ${plural(chips(built), 'chip')} one by one, or put them together on mesh first.`] : [],
    'Keep the chips you take out and the ones trimmed off at the edges: the buying list counts on them.'];
}
const swatch = (color: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="9mm" height="5mm" viewBox="0 0 9 5"><rect x=".2" y=".2" width="8.6" height="4.6" fill="${color}" stroke="#333" stroke-width=".25"/></svg>`;

/** The pages of one map. */
export function mapHtml(m: TileMap, letters: Letter[], rows = true): string {
  const at = rows ? 0 : 1, had = pages.get(m) ?? []; if (!pages.has(m)) pages.set(m, had);
  return had[at] ??= writeMap(m, letters, rows);
}
/** The map stands in the package and in every copy of the book: it is drawn once, with the words of the rows and without. */
const pages = new WeakMap<TileMap, string[]>();
function writeMap(m: TileMap, letters: Letter[], rows: boolean): string {
  const { parts, k, beside } = plates(m), spots = m.rows.flatMap(r => r.spots), used = letters.filter(l => spots.some(s => s.material === l.material)), what = m.upright ? 'Column' : 'Row', id = `${m.number}-${m.layer.id}`, wrote = rows && spots.length <= WRITTEN, small = parts.length > 1;
  const measures = measureWords(m, k), tiles = (l: Letter) => new Set(spots.filter(s => s.material === l.material).map(s => s.tile)).size, title = `${m.number}. ${e(m.surface.name)}: tile map`;
  const key = `<table data-letters=""><tr><th>Letter</th><th>Color</th><th>Tile</th><th class="n">Here</th><th class="n">On all maps</th></tr>${used.map(l => `<tr><td><b>${l.letter}</b></td><td>${faceSvg(l.material, m.turned) ?? swatch(l.material.color)}</td><td>${e(l.material.name)}</td><td class="n">${tiles(l)}</td><td class="n">${l.count}</td></tr>`).join('')}</table>`;
  const how = `<p data-how="">${howCounted(m).map(e).join(' ')} ${m.turned ? used.some(l => l.material.motif) ? 'The arrow points to the side of the tile that is on top in the small drawing beside its letter.' : 'The arrow points to the side of the tile that is on top when it lies unturned.' : ''}</p><p class="soft">${coded(m) ? `Under each letter is the number of the ${what.toLowerCase()}, then the number of the tile in it.` : isTight(m, k) ? `Every tenth tile of a ${what.toLowerCase()} has a thick edge.` : `Every fifth tile of a ${what.toLowerCase()} has its number under the letter.`} ${parts.some(q => [...Map.groupBy(q.spots, s => s.row).values()].some(o => o[0].number > 1)) && !coded(m) ? `A small number with an arrow beside the number of a ${what.toLowerCase()} says which tile it begins with there. ` : ''}Colors are paler than the tile, so that the letters read.${hasSlivers(m, k) ? ` The smallest slivers have no letter: count them by the ${what.toLowerCase()}s in words.` : ''}</p>${measures.length ? `<p data-measures="">${measures.map(e).join(' ')}</p>` : ''}`;
  const hand = m.hand?.some(h => h.chips) ? `<p class="bad" data-by-hand="">${handWords(m.hand).map(e).join(' ')}</p><p class="soft">Thick black lines: the sheets.</p>` : '';
  const written = wrote ? `<h3>${title.replace(': tile map', '')}: every ${what.toLowerCase()} in words</h3><p class="soft">${m.onLine ? '| is where the red line crosses: begin there. ' : ''}${spots.some(s => s.after === 'gap') ? '… is an opening or other tile. ' : ''}${m.upright ? 'From the bottom up.' : 'From left to right.'} 3A is three tiles of A in a row.</p><div style="columns: ${spots.length / m.rows.length > 24 ? 1 : 2}; column-gap: 8mm" data-rows="">${inOrder(m.rows).map(r => `<p style="break-inside: avoid; margin: 0 0 1mm; border-bottom: 1px solid #d5dadb">☐ <b>${what} ${rowName(r.row)}</b> <span class="soft">(${r.spots.length})</span> <span data-said="${r.row}">${rowText(r)}</span></p>`).join('')}</div>` : '';
  return `<section data-tile-map="${e(m.surface.id)}"><h2>${title}</h2><p data-of-sheet="">This map belongs to the sheet “${m.number}. ${e(m.surface.name)}”, which has the sizes, the cuts and the setting out.</p>
${beside ? `<div style="display: flex; gap: 6mm; align-items: flex-start"><div style="flex: none">${plateSvg(m, parts[0], k, id)}</div><div style="flex: 1">${key}${how}${hand}</div></div>` : `<div class="columns"><div>${key}${hand}</div><div>${how}</div></div>
${small ? `<p>The letters would be too small on one page, so the map is in ${parts.length} parts.</p>${overview(m, parts)}` : ''}
${parts.map(p => `<div class="part"><h3>${title}${small ? `, part ${p.name}` : ''}</h3>${plateSvg(m, p, k, id)}</div>`).join('\n')}`}
${written}</section>`;
}
/** All maps of a job, for the installer's package. */
export const mapSections = (job: Job, list: Sheet[]): string[] => { const { maps, letters } = tileMaps(job, list); return maps.map(m => mapHtml(m, letters)); };
