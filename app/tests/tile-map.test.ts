// The tile map of a composed wall (install/tileMap.ts): whoever has only the printed page finds exactly the tile the layout lays, whatever the pattern.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { FieldLayer, Job, Material, Pattern } from '../src/core/job.ts';
import type { Ring } from '../src/core/geometry.ts';
import { layoutSurface, type Piece } from '../src/core/layout.ts';
import { cover } from '../src/core/lay.ts';
import { idealSizes } from '../src/core/mix.ts';
import { priceOf, startLabor, noUsual, BY_HAND } from '../src/core/price.ts';
import { newOpening, newSurface, startedJob } from '../src/core/starter.ts';
import { handWork, jobTakeoff, takeoff } from '../src/core/takeoff.ts';
import { shapeFor } from '../src/core/tileShape.ts';
import { inches } from '../src/core/units.ts';
import { packageHtml, sheets } from '../src/install/package.ts';
import { setOut } from '../src/install/setout.ts';
import { speak } from '../src/install/spanish.ts';
import { arrowOf, tileMaps } from '../src/install/tileMap.ts';

const COLORS = ['#1f3b4d', '#4b7a8c', '#a8c4c4', '#ece7da'], DAY = 'December 26, 2026';
let seed = 11; const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
type Ask = { turned?: number; turns?: number[]; niche?: boolean; sheet?: Material['sheet']; color?: (p: Piece) => number; w?: number; h?: number };
/** A wall in four colors of one tile, every tile with a color, and a turn, of its own. */
function wall(type: Pattern['type'], size: [number, number], ask: Ask = {}): Job {
  const start = startedJob('t', 'T', 'in'), base = start.materials.find(m => m.id === 'sand-matte-12x12')!, grout = start.materials.find(m => m.type === 'grout')!.id, ideal = idealSizes(type, size.map(v => inches(v)) as [number, number], inches(1 / 8));
  const all = COLORS.map((color, i): Material => ({ ...base, id: `c${i}`, name: `Color ${'wxyz'[i]}`, color, shape: shapeFor(type), size: ideal.main, point: type === 'picket' ? ideal.main[0] / 2 : 0, sheet: ask.sheet ?? null })), others = type === 'cubes' ? all.slice(1, 3) : ideal.others.map((s, i): Material => ({ ...base, id: `o${i}`, name: `Other ${i}`, size: s, shape: shapeFor(type, i + 1) }));
  const surface = { ...newSurface('wall', 'Wall', 'wall', inches(ask.w ?? 50), inches(ask.h ?? 61)), openings: ask.niche ? [newOpening('n', 'Niche', 'niche', inches(20), inches(28), inches(13), inches(13))] : [] };
  let job: Job = { ...start, surfaces: [surface], layers: [], materials: [...start.materials, ...all, ...type === 'cubes' ? [] : others] }; job = cover(job, surface, all[0], { pattern: 'grid', grout } as never).job;
  const pattern = { type, ...others.length ? { others: others.map(o => o.id) } : {}, ...type === 'running-bond' ? { offset: 1 / 3 } : {}, ...type === 'chevron' ? { angleDeg: 45 } : {} } as Pattern;
  job = { ...job, layers: job.layers.map(l => ({ ...l, material: 'c0', pattern, joint: inches(1 / 8), rotationDeg: ask.turned ?? 0, origin: [inches(24.3), inches(3.1)] }) as FieldLayer) };
  const swaps: FieldLayer['swaps'] = [], turns: NonNullable<FieldLayer['turns']> = [], seen = new Set<string>();
  for (const p of layoutSurface(job, 'wall').layers[0].pieces) { if (seen.has(p.tile)) continue; seen.add(p.tile); if (p.material.id[0] === 'c') swaps.push({ tile: p.tile, material: `c${ask.color?.(p) ?? Math.floor(chance() * 4)}` }); if (ask.turns) { const turn = ask.turns[Math.floor(chance() * ask.turns.length)]; if (turn) turns.push({ tile: p.tile, turn }); } }
  return { ...job, layers: job.layers.map(l => ({ ...l, swaps, ...ask.turns ? { turns } : {} }) as FieldLayer) };
}

/** The page as somebody reads it: each row in words, spelled out tile by tile, and the letters with the names of their tiles. Nothing else is taken from the program. */
function read(html: string) {
  const plain = (s: string) => s.replace(/<[^>]*>/g, ''), letters = new Map([...html.matchAll(/<tr><td><b>([A-Z])<\/b><\/td><td>.*?<\/td><td>(.*?)<\/td><td class="n">(\d+)<\/td>/g)].map(m => [m[1], { name: plain(m[2]), count: +m[3] }]));
  const rows = new Map([...html.matchAll(/data-said="(-?\d+)">(.*?)<\/span>/g)].map(m => [+m[1], m[2].split(' ').flatMap(w => { const t = /^(\d+)([A-Z])(\D?)$/.exec(w); return t ? Array.from({ length: +t[1] }, () => ({ letter: t[2], arrow: t[3] })) : []; })]));
  const spots = new Map([...html.matchAll(/<text x="([-\d.]+)" y="([-\d.]+)"[^>]*data-spot="(-?\d+)\/(\d+)">([A-Z])<\/text>/g)].map(m => [`${m[3]}/${m[4]}`, { x: +m[1], y: -m[2], letter: m[5] }]));
  return { letters, rows, spots };
}
const inside = (r: Ring, x: number, y: number) => r.reduce((t, [ax, ay], i) => { const [bx, by] = r[(i + 1) % r.length]; return (ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax ? !t : t; }, false);
const SQUARE = [0, 90, 180, 270], CASES: [string, Pattern['type'], [number, number], Ask?][] = [
  ['stacked, turned, round a niche', 'grid', [6, 6], { turns: SQUARE, niche: true }], ['third bond', 'running-bond', [12, 3], { niche: true }], ['upright bond', 'running-bond', [12, 3], { turned: 90, niche: true }], ['on the diagonal', 'grid', [6, 6], { turned: 45 }], ['herringbone', 'herringbone', [9, 3]], ['herringbone, points up', 'herringbone', [9, 3], { turned: 45 }],
  ['hexagons, turned', 'hexagon', [6, 6.9], { turns: [0, 60, 120, 180, 240, 300] }], ['diamonds', 'diamond', [5, 8]], ['cubes', 'cubes', [4, 6.928]], ['scales', 'fish-scale', [5, 5]], ['pickets', 'picket', [3, 10]], ['stars and crosses', 'star-cross', [8, 8]], ['triangles', 'triangle', [6, 5.196]], ['chevron', 'chevron', [12, 3]], ['basketweave', 'basketweave', [9, 3]], ['pinwheel', 'pinwheel', [8, 8]], ['windmill', 'windmill', [8, 4]]];

for (const [name, type, size, ask] of CASES) test(`the page puts every tile where the layout has it: ${name}`, () => {
  const job = wall(type, size, ask), list = sheets(job), html = packageHtml(job, DAY, list), page = read(html), { maps: [map] } = tileMaps(job, list), laid = layoutSurface(job, 'wall').layers[0], tiles = new Map(laid.pieces.map(p => [p.tile, p]));
  assert.ok(html.includes('data-tile-map="wall"')); assert.equal([...page.rows.values()].reduce((n, r) => n + r.length, 0), tiles.size, 'every tile once, also one that an opening splits');
  for (const { name: called, count } of page.letters.values()) assert.equal(count, [...tiles.values()].filter(p => p.material.name === called).length, called);
  // Three marked spots: the piece under the letter on the drawing is the tile the words name at that row and number.
  const marked = [...page.spots.keys()].sort(() => chance() - 0.5).slice(0, 3); assert.equal(marked.length, 3);
  for (const key of [...marked, ...page.spots.keys()]) {
    const { x, y, letter } = page.spots.get(key)!, [row, number] = key.split('/').map(Number), said = page.rows.get(row)![number - 1], here = laid.pieces.filter(p => inside(p.shape.outer, x, y));
    assert.equal(said.letter, letter, key); if (here.length !== 1) continue; // the letter of a narrow strip runs past its edge
    assert.equal(page.letters.get(letter)!.name, here[0].material.name, key);
    if (type === 'grid' && ask?.turns) assert.equal(said.arrow, '↑←↓→'[(here[0].turn ?? 0) / 90], key); // counterclockwise: a quarter points the top to the left
    assert.equal(map.rows.find(r => r.row === row)!.spots[number - 1].tile, here[0].tile, key);
  }
  // Row 1 is the one of the tile that is laid first, as the sheet of the surface says.
  const first = setOut(job.surfaces[0], laid)!.first; assert.ok(map.rows.find(r => r.row === 1)!.spots.some(s => s.pieces.includes(first)));
  assert.deepEqual([...speak(html, job, 'es').left].filter(t => /row|column|tile map|letter|arrow|red line|chip/i.test(t)), []);
});

test('rows are counted as one counts them on the wall: up from the line, and from the left', () => {
  const job = wall('running-bond', [12, 3]), page = read(packageHtml(job, DAY)), laid = layoutSurface(job, 'wall').layers[0].pieces, tiles = [...new Map(laid.map(p => [p.tile, p])).values()], at = (p: Piece) => p.tile.split(':').map(Number), start = at(setOut(job.surfaces[0], layoutSurface(job, 'wall').layers[0])!.first)[0];
  for (let i = 0; i < 3; i++) { const p = tiles[Math.floor(chance() * tiles.length)], [r] = at(p), row = r >= start ? r - start + 1 : r - start, number = tiles.filter(q => at(q)[0] === r && at(q)[1] <= at(p)[1]).length; assert.equal(page.letters.get(page.rows.get(row)![number - 1].letter)!.name, p.material.name, `row ${row}, tile ${number}`); }
});
test('the arrow of a hexagon goes with the way it is turned, and no two turns share one', () => {
  const job = wall('hexagon', [6, 6.9], { turns: [0, 60, 120, 180, 240, 300] }), { maps: [m] } = tileMaps(job, sheets(job)), of = new Map<number, Set<string>>();
  for (const s of m.rows.flatMap(r => r.spots)) { const t = s.pieces[0].turn ?? 0; of.set(t, (of.get(t) ?? new Set()).add(arrowOf(s.top!))); }
  assert.equal(of.size, 6); for (const a of of.values()) assert.equal(a.size, 1); assert.equal(new Set([...of.values()].map(a => [...a][0])).size, 6);
});
test('plain tile, and tile that follows a rule, get no map', () => {
  const job = wall('grid', [6, 6]), layer = job.layers[0] as FieldLayer, has = (more: Partial<FieldLayer>) => tileMaps({ ...job, layers: [{ ...layer, swaps: [], ...more }] }, sheets({ ...job, layers: [{ ...layer, swaps: [], ...more }] })).maps.length;
  assert.equal(has({}), 0); assert.equal(has({ mix: { type: 'alternate', material: 'c1' } }), 0); assert.equal(has({ mix: { type: 'scatter', shares: [{ material: 'c1', percent: 30 }], seed: 1 } }), 1); assert.equal(has({ swaps: layer.swaps.map(s => ({ ...s, material: 'c1' })) }), 0, 'all changed into one color');
  assert.ok(!packageHtml({ ...job, layers: [{ ...layer, swaps: [] }] }, DAY).includes('data-tile-map'));
});
test('letters are at least 7 point, however small the tile, and a large map says where its parts are', () => {
  const sheet = { across: 12, up: 12, joint: inches(1 / 8), offset: 0 }, html = packageHtml(wall('grid', [1, 1], { sheet, w: 48, h: 60 }), DAY), maps = [...html.matchAll(/<svg [^>]*data-map="[^"]*"[^>]* width="([\d.]+)mm" height="([\d.]+)mm" viewBox="[-\d.]+ [-\d.]+ ([\d.]+) [\d.]+"[^>]*>(.*?)<\/svg>/g)];
  assert.ok(maps.length > 1); assert.ok(html.includes('data-overview'));
  for (const [, w, h, wide, body] of maps) { assert.ok(+w <= 251 && +h <= 150, `${w} x ${h}`); const k = +wide / +w; for (const m of body.matchAll(/font-size="([\d.]+)"[^>]*data-spot/g)) assert.ok(+m[1] / k > 2.46); }
  const n = maps.reduce((t, m) => t + (m[4].match(/data-spot/g)?.length ?? 0), 0), { pieces } = layoutSurface(wall('grid', [1, 1], { sheet, w: 48, h: 60 }), 'wall').layers[0]; assert.equal(n, pieces.length, 'each in one part only');
});

test('mosaic on sheets of one color: what is changed by hand, the sheets to buy, and a line without a price', () => {
  const sheet = { across: 10, up: 10, joint: inches(1 / 8), offset: 0 };
  // Two flat fields, with single chips of a third color in the lower one.
  const job = wall('grid', [1, 1], { sheet, w: 45, h: 45, color: p => { const [r, c] = p.tile.split(':').map(Number); return r >= 10 ? 1 : r === 3 && (c + 100) % 10 === 4 ? 2 : 0; } }), hand = handWork(job)!, tiles = new Map(layoutSurface(job, 'wall').layers[0].pieces.map(p => [p.tile, p]));
  const third = [...tiles.values()].filter(p => p.material.id === 'c2').length; assert.ok(third > 2); assert.deepEqual([hand.mended, hand.built, hand.chips], [third, 0, third]); assert.equal(hand.sheets, hand.one + third);
  const [t] = takeoff(job, 'wall'), kinds = new Map(t.kinds.map(k => [k.material.id, k])), sheetsOf = (id: string) => kinds.get(id)!.sheets!;
  const places = (from: number, to: number) => new Set([...tiles.keys()].map(k => k.split(':').map(Number)).filter(([r]) => r >= from && r < to).map(([r, c]) => `${Math.floor(r / 10)}:${Math.floor(c / 10)}`)).size;
  assert.equal(sheetsOf('c1').used, places(10, 99), 'a sheet that an edge cuts is bought whole'); assert.equal(sheetsOf('c0').used, places(-99, 10)); assert.equal(sheetsOf('c2').used, third / 100); assert.equal(sheetsOf('c2').order, 1);
  for (const id of ['c0', 'c1', 'c2']) assert.equal(jobTakeoff(job).items.find(i => i.material.id === id && i.unit === 'sheets')!.need, sheetsOf(id).order, id);
  const labor = startLabor(job, noUsual()), line = labor.find(l => l.text === BY_HAND)!; assert.equal(line.rate, null); const priced = priceOf({ ...job, offer: { ...job.offer, labor } }); assert.ok(priced.missing.includes(`${BY_HAND} (no rate)`)); assert.ok(!priced.lines.some(l => l.text === BY_HAND));
  assert.ok(priceOf({ ...job, offer: { ...job.offer, labor: labor.filter(l => l !== line) } }).gaps.some(g => g.includes(BY_HAND)));
  const loose = { ...job, materials: job.materials.map(m => ({ ...m, sheet: null })) }; assert.equal(handWork(loose), null); assert.ok(!startLabor(loose, noUsual()).some(l => l.text === BY_HAND));
  assert.match(packageHtml(job, DAY), /This mosaic comes on sheets of one color[^<]*chips? (?:is|are) cut out and exchanged/);
});
