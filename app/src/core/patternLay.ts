// Lays one of our own patterns (tilePatterns.ts) on field tile: a decorated tile on every one, turned so that neighbors join, with a border and corners round it where one is wanted.
import { newId, type Artwork, type FieldLayer, type Job, type Print } from './job.ts';
import { layoutSurface } from './layout.ts';
import { artOf, newPrint, printsOn, readSvg, tidyPrints } from './prints.ts';
import { isBorder, patternSvg, TILE_PATTERNS, type TilePattern } from './tilePatterns.ts';
import { sketchOf, type Sketch } from './tileSketch.ts';

export type PatternAsk = { id: string; /** From 0. */ way: number; /** By the names of its colors. */ colors: Record<string, string> };
export const MANNERS: Record<TilePattern['manner'], string> = { majolica: 'Majolica and Talavera', 'blue-white': 'Blue on white', encaustic: 'Like cement tile', moorish: 'Moorish', 'arts-crafts': 'Arts and Crafts', botanical: 'Botanical', modern: 'Modern' };
/** By the grades of the last two fresh critics, best first (2026-12-26); those of one grade by how well they stand after they were drawn anew. */
const FRONT = ['lemon-grove', 'canal-carnation', 'sunflower-court', 'leaf-lens', 'palace-strap', 'star-and-cross', 'canal-posy', 'tulip-rounds', 'cloister-scroll', 'patio-rosette', 'fan-court', 'alcove-lantern', 'olive-trail', 'fern-lattice', 'veranda-rings', 'porch-star'];
/** Second choice: critics gave them under 7. They stand behind “More patterns”, at the end of every list, and can be laid like any other. */
const SECOND = ['medina-star', 'chapel-cross', 'mission-tulip', 'garden-walk', 'half-moon', 'ginkgo-fall', 'ribbon-run'];
export const secondChoice = (id: string): boolean => SECOND.includes(id);
const place = (id: string) => { const i = FRONT.indexOf(id); return i >= 0 ? i : FRONT.length + 1 + SECOND.indexOf(id); };
export const FIELDS_OF_OURS = TILE_PATTERNS.filter(t => !isBorder(t)).toSorted((a, b) => place(a.id) - place(b.id));
export const patternOf = (id: string): TilePattern | undefined => TILE_PATTERNS.find(t => t.id === id);

/** Only the colors this pattern has, and only those that differ from the library. */
const own = (t: TilePattern, colors: Record<string, string>) => Object.fromEntries(t.colors.flatMap(c => { const v = colors[c.key]?.toLowerCase(); return v && /^#[0-9a-f]{6}$/.test(v) && v !== c.hex.toLowerCase() ? [[c.key, v]] : []; }));
function artFor(job: Job, { id, way, colors }: PatternAsk, mate = 0): Artwork {
  const t = patternOf(id)!, mine = own(t, colors), turn = ((Math.trunc(way) % t.ways) + t.ways) % t.ways;
  return { id: newId(t.name, (job.artworks ?? []).map(a => a.id)), name: mate ? `${t.name}, drawing ${mate + 1}` : t.name, kind: 'svg', data: patternSvg(id, turn, mine, mate), size: [100, 100], source: 'Drawn by this app', spots: [], pattern: { id, way: turn, colors: mine } };
}
const square = (job: Job, l: FieldLayer): boolean => { const m = job.materials.find(m => m.id === l.material)!; return m.shape === 'rectangle' && Math.abs(m.size[0] - m.size[1]) < 1; };
/** Why this pattern cannot lie on that tile, or how it will not join; empty when all is well. */
export function patternTrouble(job: Job, l: FieldLayer, t: TilePattern): { stop: string; care: string } {
  if (!square(job, l)) return { stop: 'These patterns are drawn for square tile. Choose a square tile for this surface first.', care: '' };
  return { stop: '', care: l.pattern.type === 'grid' || t.turns.flat().every(v => v === 0) && t.turns.length * t.turns[0].length === 1 && t.manner === 'modern' ? '' : 'Its lines go on from tile to tile only where the tile is laid in a straight grid with all joints in line.' };
}
const spot = (tile: string): [number, number] | null => { const m = /^(-?\d+):(-?\d+)$/.exec(tile); return m ? [+m[1], +m[2]] : null; }, mod = (a: number, b: number) => (a % b + b) % b;

/** The ring of whole tiles just inside the cuts, with how each is turned. Null where the tile is no straight grid or too small for a ring. */
export function ringOf(job: Job, l: FieldLayer): { straight: Map<string, 0 | 1 | 2 | 3>; corners: Map<string, 0 | 1 | 2 | 3>; inside: string[]; rows: [number, number]; cols: [number, number] } | null {
  if (l.pattern.type !== 'grid') return null;
  const all = layoutSurface(job, l.surface).layers.find(x => x.layer.id === l.id)?.pieces ?? [], whole = all.filter(p => !p.cut).flatMap(p => { const s = spot(p.tile); return s ? [{ tile: p.tile, r: s[0], c: s[1] }] : []; }); if (!whole.length) return null;
  const rows: [number, number] = [Math.min(...whole.map(w => w.r)), Math.max(...whole.map(w => w.r))], cols: [number, number] = [Math.min(...whole.map(w => w.c)), Math.max(...whole.map(w => w.c))]; if (rows[1] - rows[0] < 3 || cols[1] - cols[0] < 3) return null;
  const straight = new Map<string, 0 | 1 | 2 | 3>(), corners = new Map<string, 0 | 1 | 2 | 3>(), inside: string[] = [];
  for (const p of all) {
    const s = spot(p.tile); if (!s) continue; const [r, c] = s; if (r < rows[0] || r > rows[1] || c < cols[0] || c > cols[1]) continue;
    const low = r === rows[0], high = r === rows[1], left = c === cols[0], right = c === cols[1];
    if (low && left) corners.set(p.tile, 0); else if (low && right) corners.set(p.tile, 1); else if (high && right) corners.set(p.tile, 2); else if (high && left) corners.set(p.tile, 3);
    else if (low) straight.set(p.tile, 0); else if (right) straight.set(p.tile, 1); else if (high) straight.set(p.tile, 2); else if (left) straight.set(p.tile, 3); else inside.push(p.tile);
  }
  return { straight, corners, inside, rows, cols };
}
/** A turn for every tile of the ring, as `Print.turns` wants it: counted from row and column 0, over and over. */
function turnsFor(ring: NonNullable<ReturnType<typeof ringOf>>, of: Map<string, 0 | 1 | 2 | 3>): Print['turns'] {
  const R = ring.rows[1] - ring.rows[0] + 1, C = ring.cols[1] - ring.cols[0] + 1, out = Array.from({ length: R }, () => Array<0 | 1 | 2 | 3>(C).fill(0)); for (const [tile, t] of of) { const [r, c] = spot(tile)!; out[mod(r, R)][mod(c, C)] = t; } return out;
}

/** The same table begun at the first tile inside the border, so that the field starts there with a whole flower and not with half of one. */
const begin = <T,>(table: T[][], [r0, c0]: [number, number]): T[][] => table.map((_, r) => table[r].map((_, c) => { const row = table[mod(r - r0, table.length)]; return row[mod(c - c0, row.length)]; }));

/** Puts a pattern on the tile of a layer, in place of the pattern that was there (its way of making stays). `said` tells what was left out. */
export function layPattern(job: Job, layer: string, ask: PatternAsk, border: boolean): { job: Job; ids: string[]; said: string[] } {
  const l = job.layers.find((l): l is FieldLayer => l.type === 'field' && l.id === layer), t = patternOf(ask.id); if (!l) throw new Error(`“${layer}” is not a layer of field tile.`); if (!t || isBorder(t)) throw new Error(`There is no tile pattern “${ask.id}”.`);
  const { stop, care } = patternTrouble(job, l, t), said = care ? [care] : []; if (stop) throw new Error(stop);
  const old = printsOn(job, l.id).filter(p => artOf(job, p).pattern), like = old[0]; let next = tidyPrints({ ...job, prints: (job.prints ?? []).filter(p => !old.includes(p)) }); const ids: string[] = [];
  const put = (a: PatternAsk, turns: Print['turns'], tiles: string[] | null, mate = 0) => { const art = artFor(next, a, mate); next = { ...next, artworks: [...next.artworks ?? [], art] }; const p: Print = { ...newPrint(next, art, [l.id], newId(art.name, (next.prints ?? []).map(p => p.id))), lies: 'each', turns, tiles, method: like?.method ?? null, ...like?.firings ? { firings: like.firings } : {} }; next = { ...next, prints: [...next.prints ?? [], p] }; ids.push(p.id); };
  const ring = border && t.border ? ringOf(job, l) : null;
  if (border && !t.border) said.push(`${t.name} has no border of its own.`); else if (border && !ring) said.push('No border was laid: it needs tile in a straight grid, at least 4 whole tiles each way.');
  const from: [number, number] = ring ? [ring.rows[0] + 1, ring.cols[0] + 1] : [0, 0], turns = ring ? begin(t.turns, from) : t.turns;
  if (!t.mix) put(ask, turns, ring ? ring.inside : null);
  else { // Several drawings: each lies on tiles of its own, named one by one.
    const mix = ring ? begin(t.mix, from) : t.mix, all = ring ? ring.inside : (layoutSurface(job, l.surface).layers.find(x => x.layer.id === l.id)?.pieces ?? []).map(p => p.tile), which = (tile: string) => { const s = spot(tile.replace(/^(-?\d+:-?\d+).*$/, '$1')), row = s && mix[mod(s[0], mix.length)]; return row ? row[mod(s![1], row.length)] : 0; };
    for (let m = 0; m <= t.mates!; m++) { const own = [...new Set(all.filter(tile => which(tile) === m))]; if (own.length || !m) put(ask, turns, own, m); }
    said.push(`${t.name} comes in ${t.mates! + 1} drawings that change places, and each is given to its tiles by name. If the tile is laid otherwise later, put the pattern on again.`);
  }
  if (ring && t.turns.length === 2) { const odd = ([[ring.cols, 'across'], [ring.rows, 'up']] as const).flatMap(([[a, b], word]) => (b - a - 1) % 2 ? [word] : []); if (odd.length) said.push(`Four tiles make one flower, and inside the border the number of tiles ${odd.join(' and ')} is odd, so the last ones show half a flower. An even number would show whole ones.`); }
  if (ring) { put({ ...ask, id: t.border!.id }, turnsFor(ring, ring.straight), [...ring.straight.keys()]); put({ ...ask, id: t.border!.corner }, turnsFor(ring, ring.corners), [...ring.corners.keys()]); said.push('The border runs in the outermost whole tiles. Cut tiles outside it stay plain.'); }
  return { job: next, ids, said };
}
/** The pattern of a layer as it was asked for, to change one thing about it. */
export function laidPattern(job: Job, layer: string): { ask: PatternAsk; border: boolean; print: Print } | null {
  const own = printsOn(job, layer).flatMap(p => { const a = artOf(job, p).pattern, t = a && patternOf(a.id); return a && t ? [{ p, a, t }] : []; }), field = own.find(o => !isBorder(o.t)); if (!field) return null;
  return { ask: { id: field.a.id, way: field.a.way, colors: field.a.colors }, border: own.some(o => isBorder(o.t)), print: field.p };
}
/** The tile the user drew for a layer, as it can be drawn on again; null where there is none. */
export function laidSketch(job: Job, layer: string): { sketch: Sketch; name: string; print: Print } | null {
  for (const print of printsOn(job, layer)) { const a = artOf(job, print), sketch = a.kind === 'svg' && !a.pattern && sketchOf(a.data); if (sketch) return { sketch, name: a.name, print }; } return null;
}
/** Puts a tile the user drew on every tile of a layer, in place of the pattern or the drawn tile that was there; the way it is made stays. Null when the drawing cannot be read. */
export function laySketch(job: Job, layer: string, svg: string, turns: number[][], name: string): { job: Job; id: string } | null {
  const read = readSvg(svg); if (!read) return null; const old = printsOn(job, layer).filter(p => { const a = artOf(job, p); return a.pattern || a.kind === 'svg' && sketchOf(a.data); }), like = old[0], base = tidyPrints({ ...job, prints: (job.prints ?? []).filter(p => !old.includes(p)) });
  const art: Artwork = { id: newId(name, (base.artworks ?? []).map(a => a.id)), name, ...read, source: 'Drawn in this app', spots: [] }, next = { ...base, artworks: [...base.artworks ?? [], art] }, id = newId(name, (next.prints ?? []).map(p => p.id));
  return { job: { ...next, prints: [...next.prints ?? [], { ...newPrint(next, art, [layer], id), lies: 'each', turns: turns as Print['turns'], method: like?.method ?? null, ...like?.firings ? { firings: like.firings } : {} }] }, id };
}
/** So many tiles of a pattern as one picture, for a card. */
export function patternCard(t: TilePattern, way = 0, colors: Record<string, string> = {}, n = 4): string {
  const drawings = Array.from({ length: 1 + (t.mates ?? 0) }, (_, m) => patternSvg(t.id, way, colors, m).replace(/^<svg[^>]*>|<\/svg>$/g, '')), turns = t.turns, mixed = (r: number, c: number) => { const row = t.mix?.[r % t.mix.length]; return row ? row[c % row.length] : 0; }, cells = Array.from({ length: n * n }, (_, i) => { const r = Math.floor(i / n), c = i % n, q = turns[r % turns.length][c % turns[r % turns.length].length]; return `<use href="#t${mixed(r, c)}" transform="translate(${c * 101} ${(n - 1 - r) * 101}) rotate(${-90 * q} 50 50)"/>`; });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n * 101 - 1} ${n * 101 - 1}" width="400" height="400"><defs><clipPath id="k"><rect width="100" height="100"/></clipPath>${drawings.map((d, m) => `<g id="t${m}" clip-path="url(#k)">${d}</g>`).join('')}</defs><rect width="${n * 101}" height="${n * 101}" fill="#cfcabd"/>${cells.join('')}</svg>`;
}
