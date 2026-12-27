// What a contractor orders, counted by hand beside the list: the edges of a patio, the nosing over its steps, stacked stone with its corner pieces, band from shared rolls, and a tray of the old size.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assemble, outOfDate, startBuild } from '../src/core/assembly.ts';
import { packsUsed } from '../src/core/amounts.ts';
import { readJob, type Build, type Job } from '../src/core/job.ts';
import { cover } from '../src/core/lay.ts';
import { asMaterial } from '../src/core/products.ts';
import { decideCorners, trimsOf } from '../src/core/sides.ts';
import { buildSpace, newShape, type Block, type Room, type Shape, type Steps, type WallName } from '../src/core/spaces.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { flightsOf, putNosing } from '../src/core/stairs.ts';
import { leadUp } from '../src/core/stand.ts';
import { startedJob } from '../src/core/starter.ts';
import { needsOf } from '../src/core/supply.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { bounds } from '../src/core/geometry.ts';
import { inches } from '../src/core/units.ts';
import { lateLines, lateNow } from '../src/install/late.ts';
import { buyingHtml, packageHtml } from '../src/install/package.ts';
import { speak } from '../src/install/spanish.ts';
import { catalog } from '../server/catalog.ts';

const c = catalog(), near = (a: number, b: number, by = 0.5, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`), DAY = 'December 27, 2026';
const space = (name: string, shape: Shape, place = { x: 0, y: 0, z: 0, turnDeg: 0 }) => { const b = buildSpace({ name, place, shape }); assert.deepEqual(b.problems, []); return b.surfaces; };
/** 20 x 14 ft. */
const patio = (more: Partial<Room> = {}): Job => ({ ...startedJob('t', 'T', 'in'), surfaces: space('Patio', { ...newShape('room', 'in') as Room, width: inches(240), depth: inches(168), outdoors: true, fall: 2, ...more }) });
const two = { ...newShape('steps', 'in') as Steps, width: inches(72), count: 2, rise: inches(6.5), tread: inches(14), fall: 2 };
const withSteps = (job: Job, wall: WallName): Job => { const { place, problem } = leadUp(job, { floor: 'patio-floor', wall, across: null }, two); assert.equal(problem, null); return { ...job, surfaces: [...job.surfaces, ...space('Steps', two, place!)] }; };
const laid = (job: Job, tile = 'sand-matte-12x12', joint = 3): Job => job.surfaces.reduce((j, s) => cover(j, s, j.materials.find(m => m.id === tile)!, { grout: 'grout-grey', joint }).job, job);
const inSpanish = (job: Job) => assert.deepEqual([...speak(buyingHtml(job, DAY, null), job, 'es').left].filter(x => /panel|roll|steps|edges|nosing|left over|the waste of the job/.test(x)), []);

test('nothing says that the open outer edges of a patio need a trim; a room and the treads of steps still ask', () => {
  assert.equal(jobTakeoff(laid(patio())).undecided, 'Nothing is drawn past these outer edges, so nothing is counted for them: Patio floor, front, right, back, left.');
  assert.match(jobTakeoff(laid(patio({ outdoors: false, fall: 0 }))).undecided, /^No trim or sealant chosen yet for edges of Patio floor, front, right, back, left\.$/);
  const said = jobTakeoff(laid(withSteps(patio(), 'front'))).undecided; assert.match(said, /No trim or sealant chosen yet for edges of [^.]*Steps tread 1, right, left/); assert.doesNotMatch(said.split('Nothing is drawn')[0], /Patio/); inSpanish(laid(withSteps(patio(), 'front')));
});

test('the nosing on the side of a patio is counted as wide as its steps', () => {
  for (const wall of ['front', 'right'] as const) {
    const { job } = putNosing(laid(withSteps(patio(), wall)), c), line = jobTakeoff(job).items.find(i => i.material.product === 'schluter-trep-e')!;
    // By hand: two nosings of 72 in, and not 72 in and the whole side of 240 (or 168) in. Each is cut from a piece of 8 ft 2 1/2 in.
    near(line.used, inches(144), 1, wall); assert.equal(line.need, 2); assert.equal(line.notes.some(n => /not in the drawing/.test(n)), wall === 'right'); inSpanish(job);
    const paper = packageHtml(job, DAY); assert.match(paper, /TREP-E[^<]*, only in front of the steps, (≈ )?72 in of it/, 'the installer reads the same'); assert.deepEqual([...speak(paper, job, 'es').left].filter(x => /front of the steps/.test(x)), []);
    if (wall === 'front') { const drawn = job.surfaces.flatMap(s => trimsOf(job, s)).filter(t => t.material === line.material.id).reduce((n, t) => { const b = bounds(t.shapes.map(p => p.outer)); return n + Math.max(b.x1 - b.x0, b.y1 - b.y0); }, 0); near(line.used, drawn, 1, 'drawn'); }
  }
  // Steps as wide as their landing: the whole front, as before.
  const porch = { ...startedJob('t', 'T', 'in'), surfaces: space('Porch', { ...newShape('steps', 'in') as Steps, width: inches(72), count: 3, landing: inches(48) }) }, { job } = putNosing(laid(porch), c); near(jobTakeoff(job).items.find(i => i.material.product === 'schluter-trep-e')!.used, inches(72 * flightsOf(job)[0].steps.length), 1);
});

/** A pier of stacked stone that stands free, 48 in high. */
const pier = (width: number, depth: number, sku: string): { job: Job; id: string } => {
  const p = c.products.find(p => p.items.some(i => i.sku === sku))!, job = startedJob('t', 'T', 'in'), m = asMaterial(c, p, p.items.find(i => i.sku === sku)!, 'stone'), faces = { front: true, back: true, left: true, right: true, top: false };
  const all = laid({ ...job, rules: { ...job.rules, wastePercent: 0 }, materials: [...job.materials, m], surfaces: space('Pier', { ...newShape('block', 'in') as Block, width: inches(width), depth: inches(depth), height: inches(48), faces }) }, 'stone', 0); return { job: { ...all, surfaces: decideCorners(all) }, id: 'stone' };
};
test('what the corner pieces of stacked stone cover is taken off its panels, by the size on the page of the maker', () => {
  // The size as the catalog has it: 18 in of leg for every number that ends in 618COR or 918COR, and none that the list would read wrongly.
  const corners = c.products.filter(p => /^msi-.*-corner$/.test(p.id) && /COR/.test(p.items[0].sku ?? '')).flatMap(p => p.items); assert.ok(corners.length > 70);
  for (const i of corners) { const at = /([69])18COR/.exec(i.sku!); if (at) assert.ok([`${at[1]} x 12 x 6`, `${at[1]} x 18`].includes(i.name), `${i.sku}: ${i.name}`); else assert.equal(i.name, '6 x 6'); }
  const list = ({ job, id }: { job: Job; id: string }) => { const t = jobTakeoff(job); return { panels: t.items.find(i => i.material.id === id)!, corner: t.parts.find(p => p.part.role === 'ledger-corner')! }; };
  // By hand: 48 x 48 x 48 in, four corners of 8 rows take 32 pieces. Each covers 18 x 6 in, three quarters of a panel of 24 x 6: 24 panels fewer.
  const big = list(pier(48, 48, 'LPNLQSIEBLU624')); assert.equal(big.corner.part.count, 32); assert.match(big.panels.notes.join(' '), /cover 18 in of its row, by the size its maker gives\. That is taken off the panels: 24 panels fewer\./);
  // The four faces hold 64 panels and a little for the thickness of the stone that laps over.
  assert.ok(big.panels.used >= 40 && big.panels.used <= 40 + 16, `${big.panels.used}`); inSpanish(pier(48, 48, 'LPNLQSIEBLU624').job);
  // On a pier of 8 x 8 in there is no room for the whole leg: never more is taken off than its faces hold.
  const thin = list(pier(8, 8, 'LPNLQSIEBLU624')); assert.ok(thin.panels.used >= 0); const off = Number(/(\d+) panels? fewer/.exec(thin.panels.notes.join(' '))![1]); assert.ok(off <= 4 * 8 * 48 / 144, `${off}`);
  // "6 x 6" does not say how long the legs are.
  const odd = list(pier(48, 48, 'LPNLQSEDGRY624')); assert.match(odd.panels.notes.join(' '), /not taken off the panels: the length of their legs is not known/);
});

const sample = (name: string): Job => ({ ...readJob(readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8')), notes: '' }), built = (job: Job, system: Build['system']) => assemble(job, c, { ...startBuild(job), system, picks: [], skip: [] }).job;
test('mesh that its maker sells in one long roll only: how much is left over is said', () => {
  const job = built(sample('marble-bathroom'), 'custom'), line = jobTakeoff(job).items.find(i => i.material.product === 'custom-membrane-mesh')!, feet = line.used * (1 + job.rules.wastePercent / 100) / 304.8;
  assert.equal(c.products.find(p => p.id === 'custom-membrane-mesh')!.items.length, 1, 'a shorter roll is in the catalog now: let the build-up choose it');
  const said = /About ([\d.]+) ft is left over/.exec(line.notes.join(' ')); assert.ok(said, line.notes.join(' ')); near(Number(said[1]), line.packs! * 150 - feet, 0.06); inSpanish(job);
});

test('band for corners and seams from the same rolls: the leftover is shared, and nothing is ordered twice', () => {
  /** Every line of 5 in KERDI-BAND: what it takes by itself (mm), its rolls (mm) and how many are bought. */
  const bands = (job: Job, wide = '5 in x ') => { const t = jobTakeoff(job), waste = 1 + job.rules.wastePercent / 100; return { t, lines: [
    ...t.items.filter(i => i.material.product === 'schluter-kerdi-band' && i.material.name.includes(`, ${wide}`)).map(i => ({ takes: i.used * waste, roll: i.material.size[0], buys: i.packs!, shared: i.shared, words: i.notes.join(' ') })),
    ...t.parts.filter(p => p.part.product === 'schluter-kerdi-band' && p.part.name.includes(`, ${wide}`)).map(({ part: p, shared }) => ({ takes: packsUsed(job, p.counts!) * p.counts!.per, roll: p.counts!.per, buys: p.count, shared, words: p.note }))] }; };
  const check = (job: Job, rolls: [number, number][], what: string) => {
    const { t, lines } = bands(job); assert.equal(lines.length, 2, what); assert.deepEqual(lines.filter(l => l.buys).map(l => [l.roll, l.buys]), rolls, what);
    const all = lines.reduce((n, l) => n + l.takes, 0); assert.ok(lines.reduce((n, l) => n + l.roll * l.buys, 0) >= all, `${what}: enough for ${all}`);
    assert.equal(needsOf(job, t).filter(n => /KERDI-BAND, 5 in/.test(n.name)).reduce((n, x) => n + x.count, 0), rolls.reduce((n, r) => n + r[1], 0)); inSpanish(job); return lines;
  };
  // 8.3 m of corners on a roll of 10 m and 33.9 m of seams on two rolls of 30 m: 26 m are left of those, so the roll for the corners is not bought.
  const lines = check(built(sample('marble-bathroom'), 'schluter'), [[30000, 2]], 'foam board'); near(lines[0].takes, 8300, 100); near(lines[1].takes, 33900, 200); assert.match(lines[0].shared!, /^0\.28 of a roll, from the rolls on the other line of this product$/); assert.match(lines[1].words, /These rolls are for 2 lines of this list together: 1\.41 rolls in all, before rounding up\. About [\d.]+ ft is left over/);
  // The same roll of 5 m for both: four hold the 13.7 m of corners in pieces of 8 ft and the 2.1 m of edges, and a fifth is not bought.
  const board = (name: string): Job => assemble(sample(name), c, { ...startBuild(sample(name)), system: 'schluter', wallBoard: 'usg-durock', picks: [], skip: [] }).job; check(board('marble-bathroom'), [[5000, 4]], 'cement board');
  // 6.6 m that asked for a roll of 10 m and 1.8 m that asked for one of 5 m: one of 10 m does.
  check(board('white-star-tub'), [[10000, 1]], 'tub, cement board');
  // 2.2 m and 17.9 m are just over two rolls of 10 m. Three of them would be more than two and a short one, so they stay apart.
  assert.ok(check(built(sample('white-star-tub'), 'schluter'), [[5000, 1], [10000, 2]], 'tub, foam board').every(l => !l.shared));
  // Band of another width comes from rolls of its own.
  assert.ok(bands(built(sample('marble-bathroom'), 'schluter'), '7-1/4 in x ').lines.every(l => l.buys > 0 && !l.shared));
});

test('a larger shower floor names the tray and the curb of the old size, until the build-up is worked out again', () => {
  const shower = (width: number, depth: number) => { const b = buildShower({ ...newShower('in', 2), width: inches(width), depth: inches(depth), drain: { type: 'point', fromLeft: inches(width / 2), fromBack: inches(depth / 2), size: inches(4) } }); assert.deepEqual(b.problems, []); return b.surfaces; }, job = (surfaces: Job['surfaces']): Job => laid({ ...startedJob('t', 'T', 'in'), surfaces });
  for (const system of ['schluter', 'laticrete'] as const) {
    const small = job(shower(48, 36)), old = assemble(small, c, { ...startBuild(small), system, pan: 'tray', picks: [], skip: [] }).job, large = shower(72, 60), tray = old.parts.find(p => p.role === 'tray')!, curb = old.parts.find(p => p.role === 'curb'); assert.ok(tray); assert.equal(outOfDate(old, c), null);
    const now: Job = { ...old, surfaces: old.surfaces.map(s => { const n = large.find(x => x.id === s.id)!; return { ...s, outline: n.outline, openings: n.openings, place: n.place }; }) }, late = outOfDate(now, c)!; assert.ok(late, system);
    assert.ok(late.lines.some(l => l.role === 'tray'), 'named'); assert.deepEqual(late.extra.filter(x => x.role === 'tray').map(x => [x.name, x.count]), [[tray.name, 1]]);
    const next = late.job.parts.find(p => p.role === 'tray')!; assert.notEqual(next.sku || next.name, tray.sku || tray.name); if (curb) assert.ok(late.extra.some(x => x.role === 'curb' && x.name === curb.name), 'the curb of 4 ft too');
    assert.ok(lateLines(lateNow(now, c)).join('\n').includes(tray.name)); assert.equal(outOfDate(late.job, c), null, 'right again after one press');
    // What was set by hand is not held against it: none of it, because it is on hand.
    const none = { ...now, parts: now.parts.map(p => p.role === 'tray' ? { ...p, count: 0 } : p) }; assert.ok(!outOfDate(none, c)?.lines.some(l => l.role === 'tray'));
    // A tray that was picked by hand stays picked, and the plan says that it is too small.
    const plan = assemble({ ...now, build: { ...now.build!, picks: [{ role: 'tray', product: tray.product!, item: tray.sku || c.products.find(p => p.id === tray.product)!.items.find(i => tray.name.includes(i.name))!.name }] } }, c, { ...now.build!, picks: [{ role: 'tray', product: tray.product!, item: tray.sku || c.products.find(p => p.id === tray.product)!.items.find(i => tray.name.includes(i.name))!.name }] });
    assert.match(plan.warnings.join(' '), /chosen by hand, does not cover the floor/);
  }
});
