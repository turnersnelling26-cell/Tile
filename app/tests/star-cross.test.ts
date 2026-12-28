// Star and cross, and the other arrangements the catalog names: what is laid, in which colors, and how many products still cannot be.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { area, bounds, intersect, offset, poly, union } from '../src/core/geometry.ts';
import { checkJob, readJob, writeJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { cutToArea, layoutSurface } from '../src/core/layout.ts';
import { joinCatalog, materialType, useProduct } from '../src/core/products.ts';
import { layingOf, mateOf, whyNotLaid } from '../src/core/sheeted.ts';
import { newJob, newSurface } from '../src/core/starter.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { inches } from '../src/core/units.ts';
import { colorGap, wear, wearFirst } from '../src/core/wear.ts';
import { buildScene } from '../src/view/scene.ts';
import { changeLook } from '../server/tools.ts';

const near = (a: number, b: number, off = 0.01, what = '') => assert.ok(Math.abs(a - b) <= off, `${what} ${a} is not ${b}`);
const dir = new URL('../src/catalog/', import.meta.url), c = joinCatalog(readdirSync(dir).map(f => JSON.parse(readFileSync(new URL(f, dir), 'utf8'))).filter(f => f.products)), FOOT = 304.8;
const named = (name: string) => { const p = c.products.find(p => p.name === name); assert.ok(p, name); return p; };
const wall = (w: number, h: number): Job => { const job = newJob('t', 'T', 'in'); job.surfaces = [newSurface('f', 'Wall', 'wall', w * FOOT, h * FOOT)]; job.layers = []; return job; };
const lay = (job: Job, name: string, item = 0) => { const p = named(name), used = useProduct(job, c, p, p.items[item]), m = used.job.materials.find(m => m.id === used.id)!, worn = wearFirst(used.job, 'f', m, used.job.materials.find(m => m.type === 'grout')!, false); return { m, worn, job: checkJob(worn.job) }; };
const field = (job: Job) => job.layers.find(l => l.type === 'field') as FieldLayer, crossOf = (job: Job) => { const l = field(job); assert.ok(l.pattern.type === 'star-cross'); const id = l.pattern.others[0]; return job.materials.find(m => m.id === id)!; };
const STAR = 'Constellaire, matte, star handcrafted', CROSS = 'Constellaire, matte, cross handcrafted';

test('a star brings a real cross of its series in another color, and a cross its star', () => {
  assert.equal(mateOf(c.products, named(STAR)), named(CROSS)); assert.equal(mateOf(c.products, named(CROSS)), named(STAR));
  for (const name of [STAR, CROSS, 'Constellaire, glossy, star handcrafted', 'Constellaire, glossy, cross handcrafted']) for (let i = 0; i < named(name).items.length; i++) {
    const { m, worn, job } = lay(wall(4, 4), name, i), cross = crossOf(job); assert.equal(m.shape, 'star'); assert.equal(cross.shape, 'cross'); assert.equal(worn.added.length, 0, 'no stand-in');
    assert.ok(colorGap(m.color, cross.color) > 10, `${m.name} and ${cross.name}`); assert.equal(cross.name.split(', ')[0], 'Constellaire'); assert.equal((/cross/.test(name) ? cross : m).name.split(', ')[3], named(name).items[i].name.split(', ')[0], 'the one that was asked for');
    assert.deepEqual(m.size, [inches(8), inches(8)]); assert.deepEqual(cross.size, m.size); assert.equal(m.bumps, undefined, 'the word star is its outline, not a relief'); assert.deepEqual(readJob(writeJob(job)), job);
  }
});

test('they fill the wall with the same joint all round, and both are cut, counted and seen in their own color', () => {
  const { m, job } = lay(wall(5, 4), STAR), l = field(job), cross = crossOf(job), room = [poly(job.surfaces[0].outline)], tile = (id: string) => job.materials.find(x => x.id === id)!, cells = cutToArea({ ...l, edgeJoint: 0 }, tile(l.material), room, true, job).pieces, { pieces } = layoutSurface(job, 'f').layers[0];
  near(cells.reduce((t, p) => t + p.area, 0), 20 * FOOT ** 2, 5); assert.deepEqual(new Set(pieces.map(p => p.material.id)), new Set([m.id, cross.id]));
  // Grown by half the joint less a hair no two touch, and by a hair more each touches all its neighbors: even joints.
  const one = [...new Map(pieces.map(p => [p.tile, p])).values()], some = one.filter(p => { const b = bounds([p.whole]); return b.x0 > 300 && b.x1 < 1100 && b.y0 > 200 && b.y1 < 1000; }), grown = (by: number) => some.map(p => offset([poly(p.whole)], by)), less = grown(l.joint / 2 - 0.02), more = grown(l.joint / 2 + 0.05); assert.ok(some.length > 6);
  near(area(union(less.flat())), less.reduce((t, p) => t + area(p), 0), 0.5);
  const star = some.findIndex(p => p.material.id === m.id && some.filter(x => x.material.id === cross.id && Math.hypot(bounds([x.whole]).x0 - bounds([p.whole]).x0, bounds([x.whole]).y0 - bounds([p.whole]).y0) < 160).length === 4); assert.ok(star >= 0); assert.ok(some.filter((_, i) => i !== star && area(intersect(more[star], more[i])) > 0).length >= 4);
  const list = jobTakeoff(job).items, line = (id: string) => list.find(x => x.material.id === id)!; assert.ok(line(m.id).used > 20 && line(cross.id).used > 20);
  const seen = buildScene(job); assert.deepEqual(seen.failed, []); assert.deepEqual(new Set([...seen.layouts.values()].flatMap(x => x.layers[0].pieces.map(p => p.material.id))), new Set([m.id, cross.id])); seen.dispose();
});

test('over MCP another cross takes the place of the cross, and another star that of the star', () => {
  const { m, job } = lay(wall(4, 4), STAR), was = crossOf(job), p = named(CROSS), i = p.items.find(i => ![m, was].some(x => x.name.includes(i.name.split(', ')[0])))!;
  const next = changeLook(job, { surface: 'f', tile: { product: p.id, item: i.name.split(', ')[0] }, everywhere: true }).job; assert.equal(field(next).material, m.id); assert.ok(crossOf(checkJob(next)).name.includes(i.name.split(', ')[0]));
  const s = named(STAR), j = s.items.find(j => ![m.name, crossOf(next).name].some(x => x.includes(j.name.split(', ')[0])))!, last = changeLook(next, { surface: 'f', tile: { product: s.id, item: j.name.split(', ')[0] }, everywhere: true }).job; assert.notEqual(field(last).material, m.id); assert.equal(crossOf(checkJob(last)).id, crossOf(next).id);
});

test('star and cross on one sheet is bought by the sheet, and says what its page leaves open', () => {
  const { m, job } = lay(wall(4, 4), 'Clay And Cross, matte, star mosaic, 6'), l = field(job), cross = crossOf(job); assert.match(cross.name, /, cross$/); assert.match(m.source, /does not name the color of the cross/); assert.equal(job.materials.find(x => x.id === l.soldAs)!.sku, 'SMOT-PT-CLAY-STACROM'); assert.deepEqual(jobTakeoff(job).items.filter(x => [m.id, cross.id].includes(x.material.id) && x.used), []);
});

test('sizes and arrangements that stand in names, titles and item numbers', () => {
  const how = (name: string) => { const p = named(name); return layingOf(p, p.items[0])!; }, IN = (...n: number[]) => n.map(inches);
  for (const [name, pattern, size] of [['Synchronic, matte, straight joint liner', 'grid', [6, 1]], ['Illusionist, matte, stacked', 'grid', [24, 1]], ['Bamboo Ridge Beige, matte, stacked mosaic', 'grid', [6, 0.5]], ['Retro, matte, pattern mosaic', 'running-bond', [6, 2]]] as const) { const l = how(name); assert.equal(l.laidAs!.pattern, pattern, name); assert.deepEqual(l.size, IN(...size), name); assert.equal(field(lay(wall(2, 2), name).job).pattern.type, pattern); }
  const dot = how('Greecian, polished, octagon mosaic'); assert.deepEqual(dot.laidAs, { pattern: 'octagon-dot', other: { size: 15.875, color: '#1f1f20' } }); assert.deepEqual(dot.said, []);
  assert.match(how('Bamboo Ridge Beige, matte, stacked mosaic').said[0], /read from the item number/); assert.equal(how('Azula, polished, pattern mosaic, 1 Hexagon').shape, 'hexagon');
  const long = how('Marble Attache, matte, linear hexagon'); assert.equal(long.shape, 'picket'); near(Math.atan2(long.size[0] / 2, long.point) * 180 / Math.PI, 60, 0.001); assert.match(long.said[0], /120°/);
  for (const name of ['Zest, satin, star mosaic, 4 x 4', 'White & Black, matte, hive mosaic', 'Arctic White Pebble, tumbled, stacked mosaic', 'Bianco Dolomite Sazi, polished, pattern mosaic']) assert.equal(how(name), null, `${name} is not guessed`);
});

test('no more products than before cannot be laid, and each says why', () => {
  const none = c.products.filter(p => (p.kind === 'tile' || p.kind === 'mosaic') && p.items.some(i => p.shape === 'other' && !materialType(p, i))), items = none.reduce((t, p) => t + p.items.filter(i => !materialType(p, i)).length, 0);
  // SpearTek's own: stone sheets whose arrangement its catalog names but does not show (Diamondback, Wickerworks), sets of sizes, and the herringbone blocks of Hera. Read 2026-12-28.
  const of = (maker: string) => none.filter(p => p.maker === maker), count = (l: typeof none) => l.reduce((t, p) => t + p.items.filter(i => !materialType(p, i)).length, 0), own = of('SpearTek'), ownItems = count(own);
  // Happy Floors names its mosaics (hexagon, rope, muretto) without the size of a piece; Emser's are mostly patterns with names of their own. Read 2026-12-28.
  const happy = of('Happy Floors'), emser = of('Emser'), old = none.length - own.length - happy.length - emser.length, more = count(happy) + count(emser);
  assert.ok(happy.length <= 122 && count(happy) <= 372, `${happy.length} of Happy Floors with ${count(happy)}`); assert.ok(emser.length <= 74 && count(emser) <= 163, `${emser.length} of Emser with ${count(emser)}`);
  assert.ok(old <= 259, `${old} products`); assert.ok(items - ownItems - more <= 454, `${items - ownItems - more} items`); assert.ok(own.length <= 31, `${own.length} of SpearTek`); assert.ok(ownItems <= 47, `${ownItems} items of SpearTek`);
  const why = Map.groupBy(none, p => whyNotLaid(p, p.items[0]).replace(/\(.*?\)|calls it \w+|lay it as .*/g, '…')); console.log([...why].map(([k, v]) => `${v.length} ${k}`).sort((a, b) => parseInt(b) - parseInt(a)).join('\n'));
  assert.match(whyNotLaid(named('Greecian, polished, herringbone mosaic'), named('Greecian, polished, herringbone mosaic').items[0]), /names the arrangement \(herringbone\) but not the size/);
});

test('a cross of the job that is chosen as the tile, as on screen, is laid with its stars', () => {
  const { job } = lay(wall(4, 4), STAR), cross = crossOf(job), l = field(job), bare = { ...job, layers: [] };
  const first = wearFirst(bare, 'f', cross, job.materials.find(m => m.id === l.grout)!).job; assert.equal(crossOf(first).id, cross.id); assert.equal(first.materials.find(m => m.id === field(first).material)!.shape, 'star');
  const again = wear(job, [l.id], { tile: cross }).job; assert.equal(crossOf(checkJob(again)).id, cross.id);
});
