// The floor under the tile: how far joists bend agrees with the code's own span table, flatness and self-leveler with sums done by hand, and bags, primer and lath follow the heights.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { liveParts } from '../src/core/amounts.ts';
import { describeChanges } from '../src/core/changes.ts';
import { newPlan, planDays, withTime } from '../src/core/days.ts';
import { findings } from '../src/core/findings.ts';
import type { Point } from '../src/core/geometry.ts';
import { readJob, SCHEMA_VERSION, writeJob, type Job, type Prep } from '../src/core/job.ts';
import { assembliesFor, bagFills, bend, codeSpan, gridOf, levelersOf, LEVELERS, pourOf, pourOn, prepable, prepSum, prepSums, primerDoes, startPrep, STIFF, withoutPour, withoutPrep, withPrep, withReading } from '../src/core/prep.ts';
import { noUsual, startLabor, workIn } from '../src/core/price.ts';
import { newField, newSurface, startedJob } from '../src/core/starter.ts';
import { inches, SQFT_MM2 } from '../src/core/units.ts';
import { packageHtml, prepHtml } from '../src/install/package.ts';
import { prepFacts } from '../src/install/prepSheet.ts';
import { catalog } from '../server/catalog.ts';

const all = catalog(), near = (a: number, b: number, by: number, words = '') => assert.ok(Math.abs(a - b) <= by, `${words} ${a} is not ${b}`);
const floor = (ring: [number, number][]): Job => { const job = startedJob('t', 'T', 'in'), s = { ...newSurface('s', 'Kitchen floor', 'floor', 1000, 1000), outline: ring.map(([x, y]): Point => [inches(x), inches(y)]) }; return { ...job, surfaces: [s], layers: [newField('f', 'Field', 's')] }; };
const box = (w: number, h: number) => floor([[0, 0], [w, 0], [w, h], [0, h]]);
/** With heights: how far down (in) from the line at a point (in). */
const measured = (job: Job, down: (x: number, y: number) => number, more: Partial<Prep> = {}): Job => { const s = job.surfaces[0]; let p: Prep = { ...startPrep(job, s), step: inches(24), ...more }; const g = gridOf(s, p); g.ys.forEach((y, r) => g.xs.forEach((x, c) => { if (g.there[r][c]) p = withReading(p, [x, y], inches(down(Math.round(x / 25.4), Math.round(y / 25.4)))); })); return withPrep(job, p); };
const kept = (job: Job) => { assert.deepEqual(readJob(writeJob(job)), job); return job; };
const check = (job: Job, id: string) => prepSums(job)[0].checks.find(c => c.id === id);

test('the stiffness used gives back the spans of the code that stiffness decides', () => {
  // Table R502.3.1(2) is made for L/360 under 40 lb per sq ft of live load. Where it is shorter than that, strength decides, never the other way round.
  const alone = [['df', '2x8', 12, '14-2'], ['df', '2x6', 16, '9-9'], ['spf', '2x10', 12, '17-3'], ['spf', '2x6', 16, '9-4'], ['sp', '2x6', 12, '10-3'], ['hf', '2x10', 12, '16-10'], ['hf', '2x6', 16, '9-1']] as const;
  for (const [wood, size, at, span] of alone) { const [ft, more] = span.split('-').map(Number), L = inches(ft * 12 + more); assert.equal(codeSpan(size, wood, inches(at), 10), L); near(L / bend(size, wood, inches(at), L, 40), 360, 6, `${wood} ${size}`); }
  for (const wood of Object.keys(STIFF) as (keyof typeof STIFF)[]) for (const size of ['2x6', '2x8', '2x10', '2x12'] as const) for (const at of [12, 16, 19.2, 24]) { const a = codeSpan(size, wood, inches(at), 10)!, b = codeSpan(size, wood, inches(at), 20)!; assert.ok(b <= a); assert.ok(a / bend(size, wood, inches(at), a, 40) > 350, `${wood} ${size} ${at}: a table span bends more than the code allows`); assert.ok(codeSpan(size, 'unknown', inches(at), 20)! <= b); }
  assert.equal(codeSpan('2x10', 'df', inches(16), 21), null); assert.equal(codeSpan('2x10', 'df', inches(32), 10), null);
});

test('a joist bends as worked out by hand, and stone asks for twice the stiffness', () => {
  // 2x10 SPF 16 in apart over 13 ft with 56 lb: w = 56 x 16 / 144 = 6.222 lb/in, I = 98.93 in4, 5wL4 / 384EI = 0.3464 in: L/450.
  near(bend('2x10', 'spf', inches(16), inches(156), 56) / 25.4, 0.3464, 0.0005); near(bend('2x10', 'spf', inches(16), inches(156), 56, true) / 25.4, 0.1732, 0.0005);
  const job = box(120, 96), p = { ...startPrep(job, job.surfaces[0]), joists: { size: '2x10', wood: 'spf', spacing: inches(16), span: inches(156), doubled: false } } as Prep, one = prepSum(job, { prep: p, surface: job.surfaces[0] });
  assert.equal(one.joists!.need, 360); assert.equal(one.checks.find(c => c.id === 'joists')!.state, 'ok');
  // At the reach the ratio is exactly what is asked.
  const j = one.joists!; near(j.reach / bend('2x10', 'spf', inches(16), j.reach, one.load), 360, 0.01);
  const slate = job.materials.map(m => m.id === (job.layers[0] as any).material || m.type === 'tile' ? { ...m, type: 'stone' as const } : m), stone = prepSum({ ...job, materials: slate }, { prep: p, surface: job.surfaces[0] });
  assert.equal(stone.joists!.need, 720); const bad = stone.checks.find(c => c.id === 'joists')!; assert.equal(bad.state, 'fix'); assert.match(bad.says, /second joist along each/);
  const open = prepSum(job, { prep: { ...p, joists: { ...p.joists, span: null } }, surface: job.surfaces[0] }); assert.equal(open.joists, null); assert.equal(open.checks.find(c => c.id === 'joists')!.state, 'ask', 'nothing is said about a span nobody measured');
  assert.equal(prepSum(job, { prep: { ...p, joists: { ...p.joists, size: 'other' } }, surface: job.surfaces[0] }).joists, null);
});

test('a floor that only slopes is flat, and a dip is found where it is', () => {
  const slope = measured(box(120, 96), x => x / 120); // 1 in over 10 ft, straight
  const s = prepSums(slope)[0]; near(s.worst!.off, 0, 0.001); near(s.fall, 25.4, 0.001); assert.match(check(slope, 'flat')!.title, /^Flat enough/); assert.match(check(slope, 'flat')!.says, /out of level by 1 in/);
  const dip = measured(box(120, 96), (x, y) => x === 48 && y === 48 ? 0.5 : 0), w = prepSums(dip)[0].worst!;
  near(w.off, -12.7, 0.001); assert.deepEqual(w.at.map(v => Math.round(v / 25.4)), [48, 48]); assert.equal(check(dip, 'flat')!.state, 'fix'); assert.ok(findings(dip, dip.surfaces[0]).wrong.some(t => /Not flat enough/.test(t)), 'it is among the problems of the job');
  const bump = measured(box(120, 96), (x, y) => x === 48 && y === 48 ? 0 : 0.5); near(prepSums(bump)[0].worst!.off, 12.7, 0.001); assert.match(check(bump, 'flat')!.says, /Grind/);
  assert.equal(check(withPrep(box(120, 96), startPrep(box(120, 96), box(120, 96).surfaces[0])), 'flat')!.state, 'ask');
});

test('self-leveler is counted from the heights, as by hand', () => {
  // Falls 1 in from left to right over 10 x 8 ft: 1/2 in on average over the high side, and 3/8 in more everywhere. 80 sq ft x 7/8 in = 5.833 cu ft.
  const job = kept(pourOn(measured(box(120, 96), x => x / 120), all, 's', { least: inches(0.375) })), pour = pourOf(job, 's')!;
  near(pour.mean / 25.4, 0.875, 0.001); near(pour.deepest / 25.4, 1.375, 0.001); near(pour.volume / 304.8 ** 3, 5.8333, 0.01);
  // LevelQuik RS: 5.75 sq ft at 1 in from one bag, and 3.8 at 1-1/2 in, the lowest, 0.475 cu ft. 10% waste: 6.4167 / 0.475 = 13.5, so 14.
  assert.equal(job.rules.wastePercent, 10); const on = (by: string) => liveParts(job).find(p => p.counts?.by === by)!; assert.equal(on('leveler').product, 'custom-levelquik-rs'); assert.equal(on('leveler').sku, 'LQ50'); assert.equal(on('leveler').count, 14);
  // 88 sq ft of primer as it is on wood: 1 gal does 600 / 4 = 150 sq ft. Lath in sheets of 18 sq ft: 4.9, so 5.
  assert.equal(on('leveler-primer').sku, 'CP1'); assert.equal(on('leveler-primer').count, 1); assert.equal(on('leveler-lath').count, 5); assert.equal(on('leveler-lath').sku, '');
  assert.equal(check(job, 'flat')!.state, 'ok'); near(workIn(job).leveling / SQFT_MM2, 80, 0.01); assert.ok(startLabor(job, noUsual()).some(l => l.of === 'leveling'));
  // A wider floor takes more by itself; the marks that are not read yet are filled from those near them.
  const wide = { ...job, surfaces: [{ ...job.surfaces[0], outline: job.surfaces[0].outline.map(([x, y]): Point => [x * 1.5, y]) }] }; assert.ok(liveParts(wide).find(p => p.counts?.by === 'leveler')!.count > 14);
  const off = kept(withoutPour(job, 's')); assert.equal(off.parts.length, 0); assert.equal(off.prep![0].pour, null); assert.equal(off.prep![0].readings.length, job.prep![0].readings.length); assert.equal(withoutPrep(job, 's').prep, undefined); assert.equal(withoutPrep(job, 's').parts.length, 0);
});

test('on a slab the primer is thinned, no lath is bought, and holes and corners that are not there take none', () => {
  const ell = floor([[0, 0], [120, 0], [120, 48], [48, 48], [48, 96], [0, 96]]), job = kept(pourOn(measured(ell, () => 0, { base: 'slab' }), all, 's', { least: inches(0.25) })), pour = pourOf(job, 's')!;
  near(pour.area / SQFT_MM2, 40 + 16, 0.001); near(pour.mean / 25.4, 0.25, 1e-6); const parts = liveParts(job); assert.deepEqual(parts.map(p => p.counts!.by), ['leveler', 'leveler-primer']); assert.equal(parts[1].sku, 'CPQT'); assert.equal(parts[1].count, 1);
  assert.equal(gridOf(job.surfaces[0], job.prep![0]).there.flat().filter(v => !v).length, 2 * 3, 'marks in the missing corner are not asked for');
});

test('a subfloor is held against the assemblies of the handbook', () => {
  const names = (f: Partial<Parameters<typeof assembliesFor>[0]>) => assembliesFor({ tile: 'ceramic', apart: inches(16), deck: inches(0.75), second: 0, osb: false, over: [], ...f });
  assert.deepEqual(names({ over: ['mat'] }).fits.map(a => a.name), ['F148']); assert.deepEqual(names({ over: ['mat'], apart: inches(24) }).fits, [], 'the mat stops at 19.2 in'); assert.deepEqual(names({ apart: inches(24), second: inches(3 / 8) }).fits.map(a => a.name), ['F147', 'F152']);
  assert.deepEqual(names({ osb: true, second: inches(19 / 32), apart: inches(24) }).fits.map(a => a.name), ['F155']); assert.deepEqual(names({ tile: 'glass', over: ['leveler'], apart: inches(19.2) }).fits.map(a => a.name), ['F185']);
  const stone = names({ tile: 'stone', over: ['mat'] }); assert.deepEqual(stone.fits, []); assert.deepEqual(stone.with.map(x => [x.a.name, x.more]), [['F250', '15/32 in of plywood and backer board']]); assert.deepEqual(names({ tile: 'stone', over: ['board'], second: inches(15 / 32) }).fits.map(a => a.name), ['F250']);
  const job = measured(box(120, 96), () => 0, { deck: 'plywood', deckThick: inches(23 / 32) }), at = check(job, 'deck')!; assert.equal(at.state, 'ask'); assert.match(at.says, /an uncoupling mat \(F148\)/); assert.match(at.says, /backer board \(F144, F146, F170, F175\)/);
  assert.equal(check({ ...job, prep: [{ ...job.prep![0], second: inches(15 / 32) }] }, 'deck')!.title, 'Built like TCNA F143, F147, F150, F152');
});

test('what the sheets forbid is said', () => {
  const deep = pourOn(measured(box(120, 96), x => x / 60), all, 's'); assert.match(check(deep, 'deep')!.says, /stops at 1[ -]1\/2/);
  const nxt = pourOn(measured(box(120, 96), () => 0, { deck: 'osb', deckThick: inches(0.75) }), all, 's', { product: 'laticrete-nxt-level', least: inches(0.25), lath: false }); for (const id of ['thin', 'lath', 'osb']) assert.equal(check(nxt, id)!.state, 'fix', id);
  const plus = pourOn(nxt, all, 's', { product: 'laticrete-nxt-level-plus' }); for (const id of ['thin', 'lath', 'osb', 'primer']) assert.equal(check(plus, id), undefined, id); assert.equal(plus.prep![0].pour!.least, inches(0.25)); assert.equal(plus.prep![0].pour!.primer, 'laticrete-prime-n-bond');
  assert.throws(() => pourOn(nxt, all, 's', { product: 'custom-speedslope' }), /not a self-leveler/); assert.throws(() => pourOn(nxt, all, 's', { primer: 'custom-mbp' }), /does not name/);
  const thin = measured(box(120, 96), () => 0, { deck: 'plywood', deckThick: inches(0.5) }); assert.equal(check(thin, 'deck')!.state, 'fix'); assert.equal(check(measured(box(120, 96), () => 0, { base: 'slab', cracks: 'step' }), 'cracks')!.state, 'fix');
});

test('every leveler with rules is in the catalog with bags and a primer that can be counted', () => {
  assert.deepEqual(levelersOf(all).map(x => x.p.id), Object.keys(LEVELERS));
  for (const { p, i } of levelersOf(all)) { const l = bagFills(p, i)! / 1e6; assert.ok(l > 10 && l < 16, `${p.id} fills ${l} litres`); for (const id of LEVELERS[p.id].primers) { const pp = all.products.find(x => x.id === id)!; for (const x of pp.items) assert.ok(primerDoes(pp, x, true)! > 30 * SQFT_MM2, `${id} ${x.name}`); } }
});

test('it reaches the plan, the papers and the history, and a job of the version before still opens', () => {
  const plain = measured(box(120, 96), x => x / 120), job = pourOn(plain, all, 's');
  const days = planDays(job, withTime(withTime({ ...newPlan() }, 'level', 80 * SQFT_MM2), 'floors', 80 * SQFT_MM2)), steps = days.steps.map(s => s.task); assert.ok(steps.indexOf('level') < steps.indexOf('floors')); assert.ok(days.steps.find(s => s.task === 'level')!.bring.some(b => /LevelQuik RS/.test(b.name))); assert.ok(days.steps.find(s => s.task === 'floors')!.after.some(w => w.hours === 4 && /self-leveler/i.test(w.what)));
  assert.ok(describeChanges(plain, job).some(t => /Kitchen floor: self-leveler/.test(t)));
  const html = prepHtml(job, 'today'); assert.match(html, /data-prep="s"/); assert.match(html, /not an approval/); assert.match(packageHtml(job, 'today'), /data-prep-sheet="s"/); assert.ok(prepFacts(job, prepSums(job)[0]).some(([a, b]) => a === 'On the list' && /bags of LevelQuik RS/.test(b)));
  const pan = { ...job.surfaces[0], id: 'pan', wet: true }; assert.deepEqual(prepable({ ...job, surfaces: [...job.surfaces, pan] }).map(s => s.id), ['s'], 'a shower floor falls to its drain');
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v38.json', import.meta.url), 'utf8')); assert.equal(old.schemaVersion, 38); assert.deepEqual(readJob(JSON.stringify(old)), { ...old, schemaVersion: SCHEMA_VERSION });
});
