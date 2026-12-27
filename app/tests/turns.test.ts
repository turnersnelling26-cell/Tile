// Tiles turned one by one (core/compose.ts): what the arrangements draw is looked up in the real motifs (core/motifs.ts), on tiles as they are laid.
import test from 'node:test';
import assert from 'node:assert/strict';
import { compose, WAYS, type Composition } from '../src/core/compose.ts';
import { describeChanges } from '../src/core/changes.ts';
import { changeParts } from '../src/core/changeWords.ts';
import type { FieldLayer, Job, Material } from '../src/core/job.ts';
import { readJob, writeJob } from '../src/core/job.ts';
import { cover } from '../src/core/lay.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { jobMarks, sceneMark } from '../src/core/marks.ts';
import { evenly, onlyFitting } from '../src/core/mix.ts';
import { motifOn } from '../src/core/motifs.ts';
import { tileMaps } from '../src/install/tileMap.ts';
import { sheets as laidOut } from '../src/install/package.ts';
import { newSurface, startedJob } from '../src/core/starter.ts';
import type { Point, Ring } from '../src/core/geometry.ts';

const DARK = '#000000', PALE = '#ffffff';
/** A wall of tile with this motif, 100 mm and no joint to speak of. */
function wall(kind: string | null, more: Partial<Material> = {}, pattern = 'grid'): Job {
  const job: Job = { ...startedJob('t', 'T', 'mm'), surfaces: [newSurface('wall', 'Wall', 'wall', 1200, 800)], layers: [] }, one = job.materials.find(m => m.id === 'sand-matte-12x12')!;
  const tile: Material = { ...one, id: 'tile', name: 'Tile', size: [100, 100], ...kind ? { motif: { kind, colors: [PALE, DARK] } } : {}, ...more } as Material, full = { ...job, materials: [...job.materials, tile] };
  const laid = cover(full, full.surfaces[0], tile, { pattern, joint: 0.5, grout: job.materials.find(m => m.type === 'grout')!.id } as never).job; return { ...laid, layers: laid.layers.map(l => ({ ...l, edgeJoint: 0, origin: [0, 0] }) as FieldLayer) };
}
const turn = (job: Job, turn: Composition['turn'], more: Partial<Composition> = {}) => compose(job, { surfaces: ['wall'], unit: 1, paint: [], turn, ...more });
const layer = (job: Job, id = 'wall') => job.layers.find(l => l.surface === id) as FieldLayer, turnsIn = (job: Job) => new Map(layer(job).turns?.map(t => [t.tile, t.turn]));
const inRing = (r: Ring, [x, y]: Point) => r.reduce((n, [ax, ay], i) => { const [bx, by] = r[(i + 1) % r.length]; return (ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax ? !n : n; }, false);
type Seen = { mid: Point; row: number; col: number; whole: Ring; dark: (p: Point) => boolean };
const seen = (job: Job): Seen[] => layoutSurface(job, 'wall').layers[0].pieces.filter(p => !p.cut).map(p => { const on = motifOn(p.material, p)!.filter(x => x.color === DARK), [row, col] = p.tile.split(':').map(Number), n = p.whole.length; return { row, col, whole: p.whole, mid: [p.whole.reduce((t, q) => t + q[0], 0) / n, p.whole.reduce((t, q) => t + q[1], 0) / n], dark: q => on.some(x => inRing(x.shape.outer, q) && !x.shape.holes.some(h => inRing(h, q))) }; });

test('circles, bubbles, zigzags, waves and diagonals meet their own color across every joint', () => {
  for (const kind of ['half', 'quarter']) for (const way of ['circles', 'diamonds', 'bubbles', 'waves', 'zigzag', 'diagonal']) {
    const tiles = seen(turn(wall(kind), [{ turn: way }]).job), by = new Map(tiles.map(t => [`${t.row}:${t.col}`, t])); let joints = 0; assert.ok(tiles.length > 60);
    for (const t of tiles) for (const [dr, dc] of [[0, 1], [1, 0]]) { const o = by.get(`${t.row + dr}:${t.col + dc}`); if (!o) continue; joints++;
      for (const s of [-35, 0, 35]) { const a: Point = dc ? [t.mid[0] + 49, t.mid[1] + s] : [t.mid[0] + s, t.mid[1] + 49], b: Point = dc ? [o.mid[0] - 49, o.mid[1] + s] : [o.mid[0] + s, o.mid[1] - 49]; assert.equal(t.dark(a), o.dark(b), `${kind}, ${way}: ${t.row}:${t.col} to ${o.row}:${o.col} at ${s}`); } }
    assert.ok(joints > 100);
  }
});
test('four quarter circles make a full one, four halves a diamond, and other rules what their name says', () => {
  /** Dark at a point given from the corner where the tiles 0:0 and 1:1 meet, over the block of four round it. */
  const block = (kind: string, way: string, r0 = 2, c0 = 2) => { const tiles = seen(turn(wall(kind), [{ turn: way }]).job).filter(t => t.row - r0 >= 0 && t.row - r0 < 2 && t.col - c0 >= 0 && t.col - c0 < 2), x = tiles.reduce((n, t) => n + t.mid[0], 0) / 4, y = tiles.reduce((n, t) => n + t.mid[1], 0) / 4; assert.equal(tiles.length, 4); return (dx: number, dy: number) => { const p: Point = [x + dx, y + dy]; return tiles.some(t => t.dark(p)); }; };
  const disc = block('quarter', 'circles'), diamond = block('half', 'diamonds'), sails = block('half', 'pinwheel');
  for (let a = 7; a < 360; a += 15) {
    const [c, s] = [Math.cos(a * Math.PI / 180), Math.sin(a * Math.PI / 180)]; assert.ok(disc(93 * c, 93 * s), `in the circle at ${a}`); if (Math.max(Math.abs(c), Math.abs(s)) < 0.93) assert.ok(!disc(105 * c, 105 * s), `out of it at ${a}`);
    const edge = 100 / (Math.abs(c) + Math.abs(s)); assert.ok(diamond(edge * 0.94 * c, edge * 0.94 * s)); assert.ok(!diamond(edge * 1.04 * c, edge * 1.04 * s));
    assert.equal(sails(40 * c, 40 * s), sails(-40 * s, 40 * c), 'a quarter turn round the middle changes nothing'); assert.notEqual(sails(40 * c, 40 * s), sails(40 * c, -40 * s), 'its mirror image is the other color');
  }
  const scales = seen(turn(wall('quarter'), [{ turn: 'scales' }]).job); for (const t of scales) { assert.ok(t.dark([t.mid[0], t.mid[1] - 45])); assert.ok(!t.dark([t.mid[0], t.mid[1] + 49])); }
  const zig = seen(turn(wall('half'), [{ turn: 'zigzag' }]).job), top = (t: Seen) => t.dark([t.mid[0], t.mid[1] + 45]); for (const t of zig) assert.equal(top(t), Math.abs(t.row) % 2 === 1, 'the bands run level');
});
test('hexagons: circles of three, and flowers of six that face their middle', () => {
  const size = { shape: 'hexagon', size: [100, 100] } as Partial<Material>, circles = seen(turn(wall('quarter', size, 'hexagon'), [{ turn: 'circles' }]).job), R = 100 / Math.sqrt(3), near = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]); let full = 0;
  for (const t of circles) { const low: Point = [t.mid[0], t.mid[1] - R], round = circles.filter(o => near(o.mid, low) < R + 3); if (round.length < 3 || !round.every(o => o.dark([o.mid[0] + (low[0] - o.mid[0]) * 0.8, o.mid[1] + (low[1] - o.mid[1]) * 0.8]))) continue; full++;
    for (let a = 5; a < 360; a += 20) assert.ok(round.some(o => o.dark([low[0] + 50 * Math.cos(a * Math.PI / 180), low[1] + 50 * Math.sin(a * Math.PI / 180)])), `${a}`); }
  assert.ok(full > 15 && full >= circles.length / 5, `${full} of ${circles.length}`);
  const flowers = seen(turn(wall('half', size, 'hexagon'), [{ turn: 'flowers' }]).job), faces = (o: Seen, m: Seen) => { const d = near(o.mid, m.mid), u = [(m.mid[0] - o.mid[0]) / d, (m.mid[1] - o.mid[1]) / d]; return o.dark([o.mid[0] + 30 * u[0], o.mid[1] + 30 * u[1]]) && !o.dark([o.mid[0] - 30 * u[0], o.mid[1] - 30 * u[1]]) && o.dark([o.mid[0] + 8 * u[0] - 40 * u[1], o.mid[1] + 8 * u[1] + 40 * u[0]]) && o.dark([o.mid[0] + 8 * u[0] + 40 * u[1], o.mid[1] + 8 * u[1] - 40 * u[0]]); };
  const inner = flowers.filter(t => flowers.filter(o => o !== t && near(o.mid, t.mid) < 105).length === 6), blooms = inner.filter(t => flowers.filter(o => o !== t && near(o.mid, t.mid) < 105).every(o => faces(o, t))); assert.ok(Math.abs(blooms.length / inner.length - 1 / 7) < 0.06, `${blooms.length} of ${inner.length}`);
});
test('a formula counts the smallest turns, by column and row, and where limits it', () => {
  const job = turn(wall('half'), [{ turn: 'col + 2 * row' }]).job, at = turnsIn(job); for (const t of seen(job)) assert.equal(at.get(`${t.row}:${t.col}`) ?? 0, (((t.col + 2 * t.row) % 4 + 4) % 4) * 90);
  const upper = turn(wall('half'), [{ turn: '1', where: 'y > 400' }]); for (const t of seen(upper.job)) assert.equal(turnsIn(upper.job).get(`${t.row}:${t.col}`) ?? 0, t.mid[1] > 400 ? 90 : 0); assert.equal(upper.turned, layer(upper.job).turns!.length);
  const over = turn(wall('quarter'), [{ turn: 'circles' }, { turn: 'random', where: 'y / h' }]).job, order = turnsIn(turn(wall('quarter'), [{ turn: 'circles' }]).job), off = (low: boolean) => { const s = seen(over).filter(t => t.mid[1] < 400 === low); return s.filter(t => (turnsIn(over).get(`${t.row}:${t.col}`) ?? 0) !== (order.get(`${t.row}:${t.col}`) ?? 0)).length / s.length; }; assert.ok(off(true) < off(false));
  const hex = turn(wall('half', { shape: 'hexagon', size: [100, 100] }, 'hexagon'), [{ turn: '-1' }]).job; assert.ok(layer(hex).turns!.every(t => t.turn === 300));
});
test('errors say what does work, and every arrangement has a tile it works with', () => {
  assert.throws(() => turn(wall('half'), [{ turn: 'spirals' }]), /no arrangement “spirals”. There is: circles, /); assert.throws(() => turn(wall('half'), [{ turn: 'colum * 2' }]), /there is no “colum”/);
  const long = wall('half', { size: [200, 100] }, 'running-bond'); assert.throws(() => turn(long, [{ turn: 'circles' }]), /“circles” is for square tile .*running-bond.*With it: alternate, rows, columns, random, one-way, or a formula from 0 to 1/);
  assert.ok(layer(turn(long, [{ turn: 'rows' }]).job).turns!.every(t => t.turn === 180)); assert.ok(layer(turn(wall('half', { size: [200, 100] }), [{ turn: 'diagonal' }]).job).turns!.length);
  assert.throws(() => turn(wall(null, { shape: 'fish-scale' }, 'fish-scale'), [{ turn: '1' }]), /only one way to lie/); assert.throws(() => compose(wall('half'), { surfaces: ['wall'], unit: 1, paint: [] }), /“paint”.*“turn”/);
  assert.match(turn(wall(null), [{ turn: 'weave' }]).said.join(), /None of these tiles has a pattern/);
  const jobs = [wall('half'), long, wall('half', { size: [200, 100] }), wall('half', { shape: 'hexagon', size: [100, 100] }, 'hexagon')]; for (const w of Object.keys(WAYS)) assert.ok(jobs.some(j => { try { const n = turn(j, [{ turn: w }]).turned; return w === 'one-way' ? n === 0 : n! > 0; } catch { return false; } }), w);
});
test('turns stay when only colors change, are saved, move with the tile, and go when the tile no longer turns so', () => {
  const plain = wall('quarter'), dots: Material = { ...plain.materials.find(m => m.id === 'sand-matte-12x12')!, id: 'dots', name: 'Dots', size: [100, 100], color: '#335577' }, base: Job = { ...plain, materials: [...plain.materials, dots] }, a = turn(base, [{ turn: 'circles' }]).job;
  const b = compose(a, { surfaces: ['wall'], unit: 1, paint: [{ tiles: ['tile'] }, { tiles: ['dots'], where: 'y > 500' }] }).job; assert.deepEqual(layer(b).turns, layer(a).turns); assert.ok(layer(b).swaps.length);
  const c = turn(b, [{ turn: 'pinwheel' }]).job; assert.deepEqual(layer(c).swaps, layer(b).swaps, 'and the other way round'); assert.notDeepEqual(layer(c).turns, layer(b).turns); assert.equal(layer(turn(c, [{ turn: 'one-way' }]).job).turns, undefined);
  assert.deepEqual(readJob(writeJob(c)), c); const moved = { ...layer(c), origin: [37, 12] as Point }; assert.equal(layoutSurface({ ...c, layers: [moved] }, 'wall').layers[0].pieces.find(p => p.tile === '2:3')!.turn, layoutSurface(c, 'wall').layers[0].pieces.find(p => p.tile === '2:3')!.turn);
  const long = { ...dots, id: 'long', size: [200, 100] as [number, number] }, find = (id: string) => [...c.materials, long].find(m => m.id === id)!; assert.ok(onlyFitting({ ...layer(c), material: 'long' }, find).turns!.every(t => t.turn === 180)); assert.deepEqual(onlyFitting(layer(c), find), layer(c));
  assert.notEqual(jobMarks(base).get('wall'), jobMarks(a).get('wall')); assert.notEqual(sceneMark(base), sceneMark(a)); assert.match(describeChanges(base, a).join(), /tiles that are turned/); assert.deepEqual(changeParts(base, a), ['Turned tiles on Wall']);
});
test('an arrangement goes on round the corner', () => {
  const one = wall('quarter'), s = { ...one.surfaces[0], outline: [[0, 0], [1150, 0], [1150, 800], [0, 800]] as Ring }, two: Job = { ...one, surfaces: [s, { ...s, id: 'next', name: 'Next' }], layers: [layer(one), { ...layer(one), id: 'n', surface: 'next', origin: [-50, 0] }] }; // the rest of the last tile begins the next wall
  const job = compose(two, { surfaces: ['wall', 'next'], unit: 1, paint: [], turn: [{ turn: 'circles' }] }).job, at = (id: string, tile: string) => layoutSurface(job, id).layers[0].pieces.find(p => p.tile === tile)!.turn ?? 0; for (const r of [1, 2, 3]) { assert.equal(at('wall', `${r}:11`), at('next', `${r}:0`), 'both parts of the cut tile lie alike'); assert.equal(at('wall', `${r}:10`), at('next', `${r}:1`)); }
});
test('beside patterned tile, plain tile is not turned and has no arrow on the map', () => {
  const job = wall('half-moon'), tile = job.materials.find(m => m.id === 'tile')!, both = { ...job, materials: [...job.materials, { ...tile, id: 'flat', name: 'Flat', motif: undefined }] } as Job;
  const done = turn(both, [{ turn: 'rows' }], { paint: [{ tiles: ['tile'] }, { tiles: ['flat'], where: 'y < 300' }] }).job, pieces = layoutSurface(done, 'wall').layers[0].pieces; assert.ok(pieces.some(p => p.turn) && pieces.some(p => p.material.id === 'flat'));
  assert.ok(pieces.every(p => p.material.id === 'tile' || !p.turn)); const { maps } = tileMaps(done, laidOut(done)), spots = maps[0].rows.flatMap(r => r.spots); assert.ok(spots.length > 50 && spots.every(s => (s.top === null) === (s.material.id === 'flat')));
  // Where no tile shows how it lies, all are turned as asked.
  assert.ok(turnsIn(turn(wall(null), [{ turn: 'rows' }]).job).size > 20);
});
test('a layer laid another way loses its turns and keeps no empty field for them', () => {
  const l = layer(turn(wall('half'), [{ turn: 'circles' }]).job); assert.ok(l.turns!.length); const plain = evenly(l); assert.ok(!('turns' in plain)); assert.deepEqual(plain.swaps, []); assert.deepEqual(plain, JSON.parse(JSON.stringify(plain)));
});
