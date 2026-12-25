// Ready-made niches: size from the catalog, drawing and buying list together, board and membrane left off, and a build-up that says what was drawn after it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { liveParts, workGroups } from '../src/core/amounts.ts';
import { assemble, behind, startBuild } from '../src/core/assembly.ts';
import { boardPlans } from '../src/core/boards.ts';
import { lengthMm } from '../src/core/catalog.ts';
import { fillIn, fitIn, readInside, resize, setReady } from '../src/core/fitted.ts';
import { area, bounds } from '../src/core/geometry.ts';
import { readJob, SCHEMA_VERSION, writeJob, type Job } from '../src/core/job.ts';
import { flangeSize, READY_NICHES, readyChoices, readyIn } from '../src/core/niches.ts';
import { tileable } from '../src/core/surface.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { inches } from '../src/core/units.ts';
import { wetPlan } from '../src/core/wet.ts';
import { packageHtml } from '../src/install/package.ts';
import { speak } from '../src/install/spanish.ts';
import { wetSteps } from '../src/install/wetSheet.ts';
import { catalog } from '../server/catalog.ts';

const c = catalog(), sample = (): Job => readJob(readFileSync(new URL('../samples/marble-bathroom.json', import.meta.url), 'utf8'));
const near = (a: number, b: number, off = 0.1) => assert.ok(Math.abs(a - b) <= off, `${a} is not ${b}`);
const choice = (sku: string) => readyChoices(c).find(x => x.ready.item === sku)!, WALL = 'shower-right-wall';
const bare = (): Job => { let job = sample(); for (const s of job.surfaces) for (const o of s.openings) if (o.type === 'niche') job = fillIn(job, s.id, o.id); return job; };
const late = (job: Job) => fitIn(job, WALL, 'niche', [inches(18), inches(52)]);
/** What there is to buy, without the names the app gives to lines. */
const list = (job: Job) => { const t = jobTakeoff(job); return [...t.parts.filter(p => p.part.count > 0).map(p => `${p.part.product} ${p.part.sku} ${p.part.count}`), ...t.items.map(i => `${i.material.product} ${i.material.sku} ${i.packs} ${i.need.toFixed(3)}`)].sort(); };

test('sizes are the makers’ own, with item numbers, and each says how it is fixed and sealed', () => {
  const all = readyChoices(c); assert.ok(all.length >= 12); assert.deepEqual([...new Set(all.map(x => x.p.maker))], ['LATICRETE', 'Schluter', 'wedi']);
  for (const x of all) { assert.ok(x.i.sku); const r = READY_NICHES[x.p.id]; assert.ok(r.fix && r.board && r.membrane && /page/.test(r.source)); }
  // From LATICRETE's dimensioned drawings: inside and outside.
  const mega = choice('9314-1220-M').ready; near(mega.size[0], 12.25 * 25.4); near(mega.size[1], 20.5 * 25.4); near(flangeSize(mega)[0], 15.75 * 25.4); near(flangeSize(mega)[1], 23.75 * 25.4);
  near(flangeSize(choice('9315-0808-S').ready)[0], 10.75 * 25.4); near(flangeSize(choice('9311-1212-S').ready)[1], 15.75 * 25.4);
  // wedi: 4 in more than the inside. Schluter: 20 in high, 12 in wide.
  assert.deepEqual(flangeSize(choice('US3000007').ready).map(n => Math.round(n / 25.4)), [16, 22]); assert.deepEqual(choice('KB 12 SN 305 508 A1').ready.size.map(n => Math.round(n / 25.4)), [12, 20]);
  assert.ok(!all.some(x => /peaked|Combo/.test(x.i.name)), 'only plain openings');
  assert.equal(lengthMm(c.products.find(p => p.id === 'laticrete-hydro-ban-niche')!.facts.find(f => f.label === 'Inside depth')!.value.replace('"', ' in')), inches(3.5));
});

test('picking the 12 x 20 in changes drawing and buying list together, and its inside takes no board and no membrane', () => {
  const start = late(bare()), before = start.job, x = choice('KB 12 SN 305 508 A1'), job = setReady(before, c, WALL, start.opening, x), wall = job.surfaces.find(s => s.id === WALL)!, o = wall.openings[0], b = bounds([o.outline]), was = bounds([before.surfaces.find(s => s.id === WALL)!.openings[0].outline]);
  near(b.x1 - b.x0, inches(12)); near(b.y1 - b.y0, inches(20)); near(b.y0, was.y0); near((b.x0 + b.x1) / 2, (was.x0 + was.x1) / 2);
  const is = readInside(job, wall, o); assert.ok(is && is !== 'other'); near(is.depth, inches(3.5));
  assert.deepEqual(liveParts(job).filter(p => p.role === 'ready-niche').map(p => [p.sku, p.count]), [['KB 12 SN 305 508 A1', 1]]);
  const w = workGroups(job); assert.equal(w.groups.get('ready-niches')!.length, 5); assert.equal(w.groups.get('niches'), undefined);
  for (const s of w.groups.get('ready-niches')!) assert.equal(s.waterproofing, null);
  // The board on the wall is cut for the flange: 16 x 24 in.
  const [plan] = boardPlans(assemble(job, c, startBuild(job)).job, w).filter(p => p.surfaces.some(s => s.surface.id === WALL)), on = plan.surfaces.find(s => s.surface.id === WALL)!;
  near(on.pieces.reduce((t, p) => t + area([p.shape]), 0), area(tileable({ ...wall, outline: on.outline })) + inches(12) * inches(20) - inches(16) * inches(24), 50); assert.ok(!plan.surfaces.some(s => is.ids.has('back') && s.surface.id === is.ids.get('back')));
  assert.deepEqual(readJob(writeJob(job)), job);
  // Two of them are two; one taken out leaves one, and with the last one its line goes.
  const two = fitIn(job, 'shower-back-wall', 'niche', [inches(18), inches(52)]), both = setReady(two.job, c, 'shower-back-wall', two.opening, x); assert.deepEqual(liveParts(both).filter(p => p.role === 'ready-niche').map(p => p.count), [2]);
  const one = fillIn(both, WALL, start.opening); assert.deepEqual(liveParts(one).filter(p => p.role === 'ready-niche').map(p => p.count), [1]);
  assert.equal(fillIn(one, 'shower-back-wall', two.opening).parts.filter(p => p.role === 'ready-niche').length, 0);
});

test('another size makes it a niche built on site again, moving it does not', () => {
  const start = late(bare()), job = setReady(start.job, c, WALL, start.opening, choice('KB 12 SN 305 305 A')), b = bounds([job.surfaces.find(s => s.id === WALL)!.openings[0].outline]);
  const moved = resize(job, WALL, start.opening, { x0: b.x0 + 20, x1: b.x1 + 20, y0: b.y0, y1: b.y1 }); assert.equal(moved.unready, false); assert.equal(readyIn(moved.job).length, 1);
  const larger = resize(job, WALL, start.opening, { ...b, y1: b.y1 + 50 }); assert.equal(larger.unready, true); assert.equal(readyIn(larger.job).length, 0); assert.equal(larger.job.parts.filter(p => p.role === 'ready-niche').length, 0);
  const wall = larger.job.surfaces.find(s => s.id === WALL)!; for (const s of workGroups(larger.job).groups.get('niches')!) assert.equal(s.waterproofing, wall.waterproofing);
  // Its flange has to fit on the wall too, and that is said in words.
  const edge = bounds([job.surfaces.find(s => s.id === WALL)!.outline]), tight = fitIn(fillIn(job, WALL, start.opening), WALL, 'niche', [edge.x0 + inches(7), inches(52)]);
  assert.throws(() => setReady(tight.job, c, WALL, tight.opening, choice('KB 12 SN 305 508 A1')), /With its flange it is 16 in x 24 in.*past the edge/);
});

test('a niche drawn after the build-up: what is missing is named, and bringing it up to date gives the list worked out anew', () => {
  for (const system of ['schluter', 'laticrete', 'custom', 'mapei'] as const) {
    const plain = bare(), build = { ...startBuild(plain), system, picks: [], skip: [] }, built = assemble(plain, c, build).job;
    assert.equal(behind(built, c), null, `${system}: nothing is missing right after it`); assert.equal(behind({ ...built, build: undefined }, c), null);
    const job = late(built).job, gap = behind(job, c)!; assert.ok(gap, system); assert.ok(gap.lines.some(l => /board/.test(l.role) && l.on.includes('niches')), `${system}: ${gap.lines.map(l => l.role)}`);
    assert.deepEqual(list(gap.job), list(assemble(late(plain).job, c, build).job), system); assert.equal(behind(gap.job, c), null);
    // A ready one needs none of that. The list of the job is then the one worked out anew, but for what glues it in.
    const made = late(built), ready = setReady(made.job, c, WALL, made.opening, choice(system === 'laticrete' ? '9314-1220-M' : 'KB 12 SN 305 508 A1')), left = behind(ready, c);
    assert.deepEqual(left?.lines.filter(l => l.part).map(l => l.role) ?? [], system === 'laticrete' ? ['niche-sealant'] : [], system);
    assert.deepEqual(list(left?.job ?? ready), list(assemble(ready, c, build).job));
  }
});

test('a first valve is named too, and a line left out stays out', () => {
  let plain = bare(); plain = { ...plain, surfaces: plain.surfaces.map(s => ({ ...s, openings: s.openings.filter(o => o.type !== 'pipe') })) };
  const built = assemble(plain, c, { ...startBuild(plain), system: 'laticrete', picks: [], skip: [] }).job, job = fitIn(built, WALL, 'valve', [inches(18), inches(40)]).job, gap = behind(job, c)!;
  assert.deepEqual(gap.lines.map(l => l.role), ['valve-seals']); assert.equal(behind({ ...job, build: { ...job.build!, skip: ['valve-seals'] } }, c), null);
});

test('the waterproofing sheet says how the ready one is fixed and sealed, on foam board and under a membrane', () => {
  for (const [wallBoard, says] of [[undefined, /KERDI-BAND frame from its box/], ['usg-durock', /KERDI on the wall runs over the flange/]] as const) {
    const start = late(bare()), ready = setReady(start.job, c, WALL, start.opening, choice('KB 12 SN 305 508 A1')), { wallBoard: _, ...build } = startBuild(ready), job = assemble(ready, c, { ...build, system: 'schluter', walls: 'studs', picks: [], skip: [], ...wallBoard ? { wallBoard } : {} }).job, p = wetPlan(job);
    assert.equal(p.faces.filter(f => f.face.group === 'ready-niches' && f.how === 'ready').length, 5); assert.ok(!p.runs.some(r => r.on.some(x => x.face.group === 'ready-niches')));
    const steps = wetSteps(job, p).filter(t => /ready-made/.test(t)); assert.equal(steps.length, 1); assert.match(steps[0], says); assert.match(steps[0], /page 23/); assert.deepEqual(p.problems.filter(x => /niche/i.test(x)), []);
  }
});

test('the sheets with a ready niche of each maker are in Spanish too', () => {
  for (const [sku, system] of [['KB 12 SN 305 508 A1', 'schluter'], ['9314-1220-M', 'laticrete'], ['US3000007', 'custom']] as const) {
    const start = late({ ...bare(), notes: '' }), ready = setReady(start.job, c, WALL, start.opening, choice(sku)), job = assemble(ready, c, { ...startBuild(ready), system, picks: [], skip: [] }).job, { html, left } = speak(packageHtml(job, 'x'), job, 'es');
    assert.deepEqual([...left], [], sku); assert.match(html, /prefabricado/);
  }
});

test('a job of version 43 opens as it was', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v43.json', import.meta.url), 'utf8')); assert.equal(old.schemaVersion, 43); assert.deepEqual(readJob(JSON.stringify(old)), { ...old, schemaVersion: SCHEMA_VERSION });
});
