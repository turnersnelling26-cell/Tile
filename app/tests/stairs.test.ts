// Steps: heights with the tile on worked out by hand, the nosing on the treads, tile whole at the front, and the sheet for the setter.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assemble, startBuild } from '../src/core/assembly.ts';
import { bounds, area } from '../src/core/geometry.ts';
import { readJob, SCHEMA_VERSION, writeJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { findings } from '../src/core/findings.ts';
import { narrowPieces } from '../src/core/checks.ts';
import { lengthMm } from '../src/core/catalog.ts';
import { cover } from '../src/core/lay.ts';
import { edgeAt, outsides } from '../src/core/sides.ts';
import { buildSpace, newShape, type Steps } from '../src/core/spaces.ts';
import { evenOut, faceOf, fitting, flightLine, flightProblems, flightsOf, nosingOf, nosings, putNosing, risesOf, showsOnTop, startStairs, STAIR_SPREAD, wholeAtNosing } from '../src/core/stairs.ts';
import { startedJob } from '../src/core/starter.ts';
import { surfaceProblems } from '../src/core/surface.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { inches } from '../src/core/units.ts';
import { packageHtml } from '../src/install/package.ts';
import { speak } from '../src/install/spanish.ts';
import { stairSection, stairSvg } from '../src/install/stairSheet.ts';
import { catalog } from '../server/catalog.ts';

const all = catalog(), near = (a: number, b: number, by = 0.05, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} for ${b}`);
/** Steps with 12 x 24 on every face, unless told otherwise. */
function stairs(patch: Partial<Steps> = {}, tiled: (name: string) => boolean = () => true): Job {
  const start = startedJob('t', 'T', 'in'), shape = { ...newShape('steps', 'in') as Steps, width: inches(48), count: 4, rise: inches(7), tread: inches(11), ...patch };
  const { surfaces, problems } = buildSpace({ name: 'S', place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape }); assert.deepEqual(problems, []);
  let job: Job = { ...start, surfaces };
  for (const s of surfaces) if (tiled(s.name)) job = cover(job, s, job.materials.find(m => m.id === 'charcoal-matte-12x24')!, { grout: 'grout-grey' }).job;
  return readJob(writeJob(job));
}
const thick = (job: Job) => { const l = job.layers[0] as FieldLayer; return l.bed + job.materials.find(m => m.id === l.material)!.thickness; };
const wanted = (list: number[], got: number[]) => { assert.equal(got.length, list.length); list.forEach((v, i) => near(got[i], v, 0.05, `step ${i + 1}`)); };

test('the first step grows by the tile and the last one shrinks by it when the floor on top stays', () => {
  const job = stairs(), T = thick(job), [f, ...more] = flightsOf(job); assert.equal(more.length, 0); assert.equal(f.steps.length, 4); assert.equal(f.steps[3].tread, null);
  const r = risesOf(job, f), R = inches(7);
  wanted([R, R, R, R], r.bare); wanted([R + T, R, R, R - T], r.now); near(r.spread, 2 * T); assert.deepEqual(r.treads.map(Math.round), [279, 279, 279]);
  // Three eighths are 9.525 mm, and twice tile and mortar is more.
  assert.ok(2 * T > STAIR_SPREAD); assert.match(flightProblems(job, f).join(' '), /not even: .* at step 1, .* at step 4\. They may differ by 3\/8 in/); assert.equal(evenOut(job, f).length, 2);
  assert.match(findings(job, job.surfaces[0]).wrong.join(' '), /steps are not even/); assert.doesNotMatch(findings(job, job.surfaces[1]).wrong.join(' '), /not even/);
  // Tile of the same thickness on the floors at both ends settles it.
  const even: Job = { ...job, stairs: { use: 'home', foot: T, top: T, under: 0 } }; wanted([R, R, R, R], risesOf(even, f).now); assert.deepEqual(flightProblems(even, f), []); assert.deepEqual(evenOut(even, f), []); assert.match(flightLine(even, f), /^4 steps, each 7 in high with the tile on, treads 11 in deep/);
  // A mat under the treads counts like tile.
  const mat: Job = { ...job, stairs: { use: 'home', foot: 0, top: 0, under: 3 } }; wanted([R + T + 3, R, R, R - T - 3], risesOf(mat, f).now);
});

test('the limits for a home and for the public differ, and nothing is judged before tile lies', () => {
  const bare = stairs({ rise: inches(8) }, () => false); assert.deepEqual(flightProblems(bare, flightsOf(bare)[0]), []);
  const job = stairs({ rise: inches(7.5), tread: inches(10) }), T = thick(job), even = (use: 'home' | 'public'): Job => ({ ...job, stairs: { use, foot: T, top: T, under: 0 } }), f = flightsOf(job)[0];
  assert.deepEqual(flightProblems(even('home'), f), []);
  assert.match(flightProblems(even('public'), f).join(' '), /rises 7 1\/2 in .* The most is 7 in\. A tread is 10 in deep .* The least is 11 in/);
  assert.equal(startStairs(job).use, 'home');
});

test('rises as measured, treads that fall and a tiled landing', () => {
  const rises = [7, 7.25, 6.5].map(inches), job = stairs({ rises, landing: inches(40), fall: 2 }), [f] = flightsOf(job), T = thick(job), r = risesOf(job, f);
  assert.equal(f.steps.length, 3); assert.equal(f.steps[2].tread!.surface.name, 'S landing'); wanted(rises, r.bare); wanted([rises[0] + T, rises[1], rises[2]], r.now);
  assert.match(buildSpace({ name: 'S', place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: { ...newShape('steps', 'in') as Steps, rises: [100, 0] } }).problems.join(), /more than zero/);
});

test('a floor of the job at the foot counts with its own tile, and curbs and hearths are no steps', () => {
  const job = stairs({}, n => !/riser/.test(n)), T = thick(job), floor = { ...job.surfaces[1], id: 'walk', name: 'Walk', edges: [], outline: [[0, 0], [inches(48), 0], [inches(48), inches(36)], [0, inches(36)]] as Job['surfaces'][0]['outline'], place: { x: 0, y: -inches(36), z: 0, turnDeg: 0, tiltDeg: 0 } };
  const with_: Job = { ...job, surfaces: [...job.surfaces, floor] }, laid = cover(with_, floor, job.materials.find(m => m.id === 'charcoal-matte-12x24')!, { grout: 'grout-grey' }).job;
  near(risesOf(with_, flightsOf(with_)[0]).now[0], inches(7) + T); near(risesOf(laid, flightsOf(laid)[0]).now[0], inches(7));
  for (const name of ['hill-country-shower', 'marble-bathroom', 'walk-in-shower', 'kitchen-backsplash']) assert.deepEqual(flightsOf(readJob(readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8'))), [], name);
  const fire = buildSpace({ name: 'F', place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: { ...newShape('fireplace', 'in') as Extract<ReturnType<typeof newShape>, { kind: 'fireplace' }>, hearth: { width: 1500, depth: 500, height: 200 } } }); assert.deepEqual(flightsOf({ ...job, layers: [], surfaces: fire.surfaces }), []);
});

test('open sides are one stepped face each, the size worked out by hand', () => {
  const job = stairs({ landing: inches(30), sides: { left: true, right: true } }, () => false), side = (n: string) => job.surfaces.find(s => s.name === `S ${n} side`)!;
  // Three treads of 11 in at 7, 14 and 21, and 30 in of landing at 28.
  for (const n of ['left', 'right']) { near(area([{ outer: side(n).outline, holes: [] }]) / 645.16, 11 * (7 + 14 + 21) + 30 * 28, 0.01); assert.deepEqual(surfaceProblems(side(n)), []); assert.ok(!outsides(job).length, 'nothing is laid'); }
  // Seen from outside, the front is on the right of the left side and on the left of the right side.
  const low = (n: string, x: number) => Math.max(...side(n).outline.filter(p => Math.abs(p[0] - x) < 0.1).map(p => p[1])), D = inches(63);
  near(low('left', D), inches(7)); near(low('left', 0), inches(28)); near(low('right', 0), inches(7)); near(low('right', D), inches(28));
  assert.equal(job.surfaces.length, 4 + 4 + 2);
});

test('a real nosing goes on every tread in the height of the tile, and the tile starts whole behind it', () => {
  const job = stairs({ landing: inches(40), sides: { left: true, right: true } }), put = putNosing(job, all), done = wholeAtNosing(put.job).job; assert.deepEqual(readJob(writeJob(done)), done);
  const n = nosingOf(done, all)!; assert.equal(n.product.id, 'schluter-trep-e', 'outdoors'); assert.equal(n.missing, 0); assert.equal(n.item!.sku, 'TE 80', '8 mm for tile of 5/16 in');
  const wide = showsOnTop(n.product, n.item!); near(wide, 30, 0.3);
  for (const f of flightsOf(done)) for (const s of f.steps) {
    const t = s.tread!, e = edgeAt(t.front); assert.equal(e.laps, wide); assert.equal(e.strips.length, 1);
    const l = layoutSurface(done, t.surface.id).layers[0], field = l.layer as FieldLayer, size = done.materials.find(m => m.id === field.material)!.size, ys = l.pieces.map(p => bounds([p.whole]));
    // The nosing stands over the face of the riser tile: the first row begins its width behind that, with the edge gap, and begins with a whole tile.
    const front = Math.min(...l.pieces.map(p => bounds([p.shape.outer]).y0)); near(front, wide - thick(done) + field.edgeJoint, 0.1, t.surface.name); assert.ok(ys.some(b => Math.abs(b.y0 - front) < 0.1 && Math.abs(b.y1 - front - size[1]) < 0.1), 'whole at the front');
    assert.deepEqual(narrowPieces(done, layoutSurface(done, t.surface.id)), [], 'no tongue beside the end of the nosing');
    // The riser: whole under the nosing, cut at the foot, and its joints where those of the tread are.
    const r = layoutSurface(done, s.riser.id).layers[0], top = Math.max(...r.pieces.map(p => bounds([p.shape.outer]).y1)); assert.ok(r.pieces.some(p => Math.abs(bounds([p.whole]).y1 - top) < 0.1), 'whole at the top');
    const first = l.pieces.filter(p => Math.abs(bounds([p.whole]).y0 - front) < 0.1).map(p => Math.round(bounds([p.whole]).x0 * 10)).sort((a, b) => a - b), over = r.pieces.map(p => Math.round(bounds([p.whole]).x0 * 10)).sort((a, b) => a - b); assert.deepEqual(over, first, 'joints run on');
  }
  // 4 runs of 1219 mm: two fit in a length of 2500 mm, and with 10% waste 5364 mm are asked, so 3 lengths.
  const m = done.materials.find(x => x.product === 'schluter-trep-e')!, line = jobTakeoff(done).items.find(l => l.material.id === m.id)!; assert.equal(line.need, 3); near(line.used, 4 * 1219.2, 0.5); near(m.size[0], 2500, 1);
  assert.doesNotMatch(done.surfaces.flatMap(s => findings(done, s).wrong).join(' '), /rows do not meet/);
});

test('another nosing takes the place of the first, by color, and what does not fit is refused', () => {
  const job = stairs({ outdoors: false }), one = putNosing(job, all).job; assert.equal(nosingOf(one, all)!.product.id, 'schluter-schiene-step-anodized', 'indoors');
  const two = putNosing(one, all, { product: 'schluter-trep-s', finish: 'black' }), n = nosingOf(two.job, all)!; assert.equal(n.product.id, 'schluter-trep-s'); assert.match(n.item!.name, /black/i);
  assert.equal(two.job.materials.filter(m => m.product?.startsWith('schluter-')).length, 1, 'the first one is gone'); assert.match(two.open.join(' '), /end caps/);
  assert.match(putNosing(job, all, { product: 'schluter-trep-s', finish: 'plaid' }).open.join(' '), /no height in “plaid”.*It has: /); assert.equal(putNosing(job, all, { product: 'nothing' }).job, job);
  assert.match(putNosing(stairs({}, () => false), all).open.join(), /Lay the tile/);
  for (const p of nosings(all)) for (const i of fitting(p, 9)) { const h = lengthMm(i.thickness!); assert.ok(h >= 8.7 && h <= 12.2, `${p.id} ${i.name}`); assert.ok(showsOnTop(p, i) > 0 && faceOf(p, i) >= 0); }
});

test('the sheet for the setter, in English and whole in Spanish', () => {
  const job = wholeAtNosing(putNosing(stairs({ sides: { left: true, right: false } }), all).job).job, built = assemble(job, all, startBuild(job)).job, html = packageHtml(built, 'December 25, 2026');
  assert.match(html, /data-stair-sheet="s-riser-1"/); assert.match(stairSection(job), /1011\.5\.4/); assert.equal((stairSvg(job, flightsOf(job)[0]).match(/data-rise="off"/g) ?? []).length, 2, 'the first and the last');
  assert.equal((stairSvg(job, flightsOf(job)[0]).match(/data-nosing/g) ?? []).length, 3); assert.deepEqual(speak(html, built, 'es').left, []);
  for (const units of ['in', 'mm'] as const) for (const more of [{ rises: [7, 7.25, 6].map(inches), landing: 900 }, { rise: inches(8), tread: inches(9.5) }]) { const j = { ...stairs(more), units }; assert.deepEqual(speak(stairSection(j), j, 'es').left, []); }
});

test('files of version 45 still open', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v45.json', import.meta.url), 'utf8')); assert.equal(old.schemaVersion, 45); assert.deepEqual(readJob(JSON.stringify(old)), { ...old, schemaVersion: SCHEMA_VERSION });
});
