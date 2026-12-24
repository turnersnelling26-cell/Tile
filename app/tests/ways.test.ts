// "My usual": learned from one job, put into another with other sizes, colors and tile.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assemble, startBuild } from '../src/core/assembly.ts';
import { readJob, SCHEMA_VERSION, writeJob, type Build, type Job } from '../src/core/job.ts';
import { noUsual } from '../src/core/price.ts';
import { openProblems } from '../src/core/checks.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { putSpacing, spacingOf } from '../src/core/spacing.ts';
import { newField, newSurface, startedJob } from '../src/core/starter.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { inches } from '../src/core/units.ts';
import { applyWay, keepWay, kindOf, learnWay, readWays, wayFor, wayLines, writeWays, type Way } from '../src/core/ways.ts';
import { catalog } from '../server/catalog.ts';
import { layTile } from '../server/tools.ts';

const all = catalog(), item = (id: string, words: RegExp) => { const p = all.products.find(x => x.id === id)!, i = p.items.find(x => words.test(x.name))!; assert.ok(i, `${id} has no ${words}`); return { product: id, item: i.sku ?? i.name }; };
const one = (type: 'floor' | 'wall', w: number, h: number, more: object = {}): Job => { const job = startedJob('t', 'T', 'in'); return { ...job, surfaces: [{ ...newSurface('s', 'Here', type, inches(w), inches(h)), ...more }], layers: [newField('f', 'Field', 's')] }; };
const NICHE = { wall: 'back' as const, across: inches(20), up: inches(44), width: inches(14), height: inches(24), depth: inches(3.5) };
const shower = (niches = 0): Job => { const job = startedJob('t', 'T', 'in'); return layTile({ ...job, surfaces: buildShower({ ...newShower('in', 2), niches: niches ? [NICHE] : [] }).surfaces }, { surfaces: 'all', tile: 'white-gloss-3x6' }).job; };
const built = (job: Job, build: Partial<Build>): Job => assemble(job, all, { ...startBuild(job), ...build }).job;
const as = { id: 'way', name: 'Mine', note: '', for: [] as Way['for'] };
const plain: Way = { ...as, build: null, trim: null, spacing: null, waste: null };
const again = (job: Job) => { assert.deepEqual(readJob(writeJob(job)), job); return job; };

test('any grout of the catalog, and the setter’s own trowels, in the build-up', () => {
  const job = one('floor', 120, 120), at = (build: Partial<Build>) => { const p = assemble(job, all, { ...startBuild(job), floor: 'concrete', ...build }); again(p.job); return p; };
  for (const [line, sealant] of [['laticrete-spectralock-pro', /LATASIL/i], ['mapei-flexcolor-cq', /Mapesil/i], ['ardex-fl', /./], ['bostik-trucolor', /./]] as const) {
    const p = at({ groutLine: line }), g = p.lines.find(l => l.role === 'grout')!, s = p.lines.find(l => l.role === 'sealant')!;
    assert.equal(g.product!.id, line); assert.equal(p.job.materials.find(m => m.id === g.id)!.product, line); assert.match(s.product!.name, sealant);
  }
  // 100 sq ft: a bag of the same mortar does less with a larger notch.
  const mortar = (p: ReturnType<typeof at>) => { const l = p.lines.find(x => x.role.startsWith('tile-mortar'))!; return { l, how: p.job.materials.find(m => m.id === l.id)!.packFor }; };
  const own = mortar(at({ system: 'mapei' })), mine = mortar(at({ system: 'mapei', trowels: ['1/2 x 1/2', '1/2 x 1/2', '1/2 x 1/2'] })), u = mortar(at({ system: 'custom', trowels: ['3/4', '3/4', '3/4'] }));
  assert.match(own.l.why, /our starting value/); assert.match(mine.l.why, /1\/2 x 1\/2 in trowel, your own choice/); assert.match(mine.how!, /1\/2 x 1\/2/); assert.match(u.how!, /3\/4 x 9\/16/);
  // A sheet without that trowel is said, not passed over.
  const none = mortar(at({ system: 'schluter', trowels: ['3/4', '3/4', '3/4'], picks: [{ role: own.l.role, ...item('mapei-ultraflex-lft', /./) }] }));
  assert.ok(/3\/4/.test(none.how!) || /gives no amount for a 3\/4/.test(none.l.check));
});

test('a way learned from one shower builds a floor and another shower, with sizes and colors chosen again', () => {
  const first = shower(1), swap = [{ role: 'tile-mortar-0-white', ...item('laticrete-253-gold', /white/i) }, { role: 'grout', ...item('laticrete-spectralock-1', /./) }];
  const start = built({ ...first, rules: { ...first.rules, wastePercent: 15 } }, { system: 'laticrete', wallBoard: 'hardie-backer', floor: 'concrete', studs: inches(24), groutLine: 'laticrete-spectralock-pro', trowels: ['1/4 x 3/8', '1/2 x 1/2', '1/2 x 1/2'], picks: swap, skip: ['wall-tape'] });
  const way = learnWay(putSpacing(start, all, { system: 'lash', from: inches(12) }), all, as);
  assert.deepEqual(readWays(writeWays([way])), [way]);
  assert.equal(way.build!.grout, 'laticrete-spectralock-1', 'the grout that was used counts, not the one it was swapped for'); assert.deepEqual(way.build!.picks.map(p => p.role), ['tile-mortar-0-white'], 'a grout color belongs to one job'); assert.deepEqual([way.waste![0], way.spacing], [15, { system: 'lash', from: inches(12) }]);
  assert.match(wayLines(way, all, 'in').map(l => l.text).join('\n'), /LATICRETE[^]*HardieBacker on walls[^]*SPECTRALOCK 1[^]*1\/4 x 3\/8 in square to 8 in tile[^]*253 Gold[^]*QEP LASH clips for tile from 12"?[^]*15%/i);

  // A dark tile, no niche, other walls: the same system, white mortar becomes gray, and the grout takes this job's color.
  const other = shower(), dark: Job = { ...other, materials: other.materials.map(m => m.type === 'tile' ? { ...m, color: '#3a3c40' } : m.type === 'grout' ? { ...m, color: '#4a4b4d' } : m) }, a = applyWay(dark, all, way), line = (role: RegExp) => a.plan!.lines.find(l => role.test(l.role));
  again(a.job);
  assert.equal(line(/^wall-board/)!.product!.id, 'hardie-backer'); assert.equal(line(/^tile-mortar/)!.product!.id, 'laticrete-253-gold'); assert.doesNotMatch(line(/^tile-mortar/)!.item!.name, /white/i); assert.equal(line(/^wall-tape/)!.skipped, true);
  const was = start.materials.find(m => m.id === start.layers[0].grout)!, now = a.job.materials.find(m => m.id === a.job.layers[0].grout)!; assert.equal(now.product, was.product); assert.notEqual(now.name, was.name);
  assert.equal(a.job.rules.wastePercent, 15); assert.equal(spacingOf(a.job)!.system, 'lash'); assert.match(a.open.join('\n'), /Taken as usual, so check on site: bare studs behind wet walls, concrete under the floor/);
  assert.deepEqual(applyWay(a.job, all, way).job, a.job, 'twice is the same as once');

  // What is known about this job's walls is not overwritten.
  const known = applyWay(built(shower(), { walls: 'cement-board', floor: 'wood', studs: inches(16) }), all, way); assert.deepEqual([known.job.build!.walls, known.job.build!.floor, known.job.build!.studs], ['cement-board', 'wood', inches(16)]); assert.doesNotMatch(known.open.join(), /check on site/);
  const floor = applyWay(one('floor', 120, 96), all, way); assert.equal(floor.plan!.lines.find(l => l.role === 'floor-mat')!.product!.id, 'laticrete-strata-mat'); again(floor.job);
  assert.deepEqual(jobTakeoff(floor.job).failed, []);
  // Only what was asked for.
  const some = applyWay(shower(), all, way, ['waste']); assert.equal(some.plan, null); assert.equal(some.job.build, undefined); assert.equal(some.job.rules.wastePercent, 15);
  assert.match(applyWay({ ...one('floor', 60, 60), layers: [] }, all, way).open.join(), /Nothing is laid yet/);
  // A product that left the catalog is said, and the rest still goes in.
  const gone = applyWay(shower(), all, { ...way, build: { ...way.build!, grout: 'no-such-grout', picks: [{ role: 'wall-board', product: 'no-board', item: 'x' }] } }); assert.match(gone.open.join('\n'), /no-board is not in the catalog any more[^]*no-such-grout is not in the catalog/); assert.ok(gone.plan!.lines.length > 5);
});

test('the usual trim goes on corners that lap, in the height of the tile, and edges that have one keep it', () => {
  const trim = { product: 'schluter-jolly-anodized', finish: 'Satin nickel anodized aluminum' }, job = shower(1), a = applyWay(job, all, { ...plain, trim });
  again(a.job);
  const on = a.job.surfaces.flatMap(s => s.edges.filter(e => typeof e.laps === 'number')); assert.ok(on.length > 3); assert.ok(on.every(e => e.strips.length === 1));
  const strips = [...new Set(on.flatMap(e => e.strips))].map(id => a.job.materials.find(m => m.id === id)!), tile = job.materials.find(m => m.id === 'white-gloss-3x6')!;
  assert.ok(strips.every(m => m.product === trim.product && m.name.includes(trim.finish) && m.thickness >= tile.thickness - 0.3 && m.thickness <= tile.thickness + 3.2));
  assert.doesNotMatch(a.job.surfaces.flatMap(s => openProblems(a.job, s, null, [])).join('\n'), /stand out above/);
  assert.deepEqual(learnWay(a.job, all, as).trim, trim); assert.deepEqual(applyWay(a.job, all, { ...plain, trim: { ...trim, product: 'schluter-rondec-anodized' } }).job, a.job);
  // Tile too thick for any height is said once, and nothing is forced on.
  const thick = applyWay({ ...job, materials: job.materials.map(m => m.type === 'tile' ? { ...m, thickness: 40 } : m) }, all, { ...plain, trim }); assert.equal(thick.open.length, 1); assert.match(thick.open[0], /no height for tile/);
  // Tile that stops half way up a wall gets it along its top.
  const half = one('wall', 60, 96); half.layers = half.layers.map(l => ({ ...l, region: [[0, 0], [inches(60), 0], [inches(60), inches(48)], [0, inches(48)]] }) as typeof l);
  const top = applyWay(half, all, { ...plain, trim }).job.layers[0]; assert.ok(top.type === 'field' && top.trim && top.trim.shows > 1);
});

test('the right way is offered for a job, and keeping one again replaces it', () => {
  const w = (name: string, ...kinds: Way['for']): Way => ({ ...plain, id: name.toLowerCase(), name, for: kinds }), ways = [w('Any'), w('Floors', 'floors'), w('Wet', 'wet')];
  assert.deepEqual([shower(), one('floor', 60, 60), one('wall', 60, 20), one('floor', 60, 60, { outdoors: true, wet: true })].map(kindOf), ['wet', 'floors', 'walls', 'outdoors']);
  assert.deepEqual([shower(), one('floor', 60, 60), one('wall', 60, 20)].map(j => wayFor(j, ways)!.name), ['Wet', 'Floors', 'Any']); assert.equal(wayFor(one('wall', 60, 20), ways.slice(1)), null);
  const more = keepWay(ways, { ...plain, name: ' any ', note: 'new' }); assert.deepEqual([more.length, more[0].id, more[0].note], [3, 'any', 'new']); assert.deepEqual(keepWay(ways, { ...plain, name: 'Any two' }).map(x => x.id), ['any', 'floors', 'wet', 'any-two']);
  assert.throws(() => readWays('{'), /not valid JSON/); assert.throws(() => readWays(writeWays([ways[0], ways[0]])), /same id/); assert.throws(() => readWays('{"kind":"tile-ways","ways":[{"id":"a"}]}'), /missing/);
  const rates = { ...noUsual(), taxPercent: 8, labor: [{ text: 'Set wall tile', of: 'walls' as const, count: 1, per: 'sqft' as const, rate: 20, optional: false }] }, o = applyWay(one('wall', 60, 20), all, plain, ['rates'], rates).job.offer; assert.equal(o.taxPercent, 8); assert.equal(o.labor.find(l => l.of === 'walls')!.rate, 20);
});

test('a job of version 29 opens as it was', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v29.json', import.meta.url), 'utf8')); assert.equal(old.schemaVersion, 29); assert.deepEqual(readJob(JSON.stringify(old)), { ...old, schemaVersion: SCHEMA_VERSION });
});
