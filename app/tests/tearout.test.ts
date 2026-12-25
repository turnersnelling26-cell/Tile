// Taking out the old: areas, weights and bags worked out by hand, the lines of the estimate, and a video's sizes that follow the tape.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { describeChanges } from '../src/core/changes.ts';
import { newPlan, planDays, taskName, tasksOf } from '../src/core/days.ts';
import { findings } from '../src/core/findings.ts';
import { bounds } from '../src/core/geometry.ts';
import { newId, readJob, SCHEMA_VERSION, writeJob, type Job } from '../src/core/job.ts';
import { noUsual, priceOf, startLabor, workIn } from '../src/core/price.ts';
import { buildScan, startScanPlan, type Scanned, type ScanPlan } from '../src/core/scanned.ts';
import { meetings } from '../src/core/sides.ts';
import { newField, newOpening, newSurface, startedJob } from '../src/core/starter.ts';
import { scanRecord, looseSizes, tapeFirst } from '../src/core/taped.ts';
import { BAG, changeFace, startTearout, tearoutOf, tearoutSteps, typedFace, weightWords } from '../src/core/tearout.ts';
import { inches, SQFT_MM2 } from '../src/core/units.ts';
import { buyingHtml, packageHtml, tearoutHtml } from '../src/install/package.ts';
import { tape } from '../src/install/tape.ts';

const near = (a: number, b: number, off = 0.01) => assert.ok(Math.abs(a - b) <= off, `${a} is not ${b}`), LB = 0.45359237;
/** A wall of 10 x 8 ft with a window of 2 x 3 ft, and a floor of 10 x 5 ft. */
function room(): Job {
  const job = startedJob('t', 'T', 'in'), wall = newSurface('wall', 'Wall', 'wall', inches(120), inches(96)), floor = newSurface('floor', 'Floor', 'floor', inches(120), inches(60)); floor.place.y = -inches(60);
  wall.openings = [newOpening('w', 'Window', 'window', inches(40), inches(40), inches(24), inches(36)), newOpening('o', 'Outlet', 'outlet', inches(10), inches(10), inches(3), inches(5))];
  return { ...job, surfaces: [wall, floor], layers: [newField('fw', 'Wall tile', 'wall'), newField('ff', 'Floor tile', 'floor')] };
}

test('areas, weight and bags are those worked out by hand', () => {
  const job = room(), t = startTearout(job), s = tearoutOf({ ...job, tearout: t })!;
  assert.deepEqual(t.faces.map(f => [f.id, f.kind, f.cover, f.behind]), [['wall', 'wall', 'tile', 'drywall'], ['floor', 'floor', 'tile', 'cement-board']]);
  near(s.walls / SQFT_MM2, 80 - 6); near(s.floors / SQFT_MM2, 50); // the window is no old tile, the outlet is not worth leaving out
  // Tile 3/8 in: 4.7 lb a sq ft; drywall 1/2 in: 2.2; cement board 1/2 in: 3.
  const lb = 74 * (4.7 + 2.2) + 50 * (4.7 + 3); near(s.kg / LB, lb, 0.1); assert.equal(s.bags, Math.ceil(lb / 40)); assert.equal(weightWords(s.kg, 'in'), '900 lb');
  assert.deepEqual(s.unweighed, []);
  // An old mortar bed, 1 1/2 in thick, instead of the drywall: 18 lb.
  const mud = changeFace(changeFace(t, 'wall', { behind: 'mortar' }), 'wall', { behindThick: inches(1.5) }), m = tearoutOf({ ...job, tearout: mud })!; near(m.kg / LB, 74 * 22.7 + 50 * 7.7, 0.1);
  assert.equal(changeFace(t, 'wall', { behind: 'mortar' }).faces[0].behindThick, 25.4);
  // Only the tile comes off a slab.
  near(tearoutOf({ ...job, tearout: changeFace(t, 'floor', { behind: 'stays' }) })!.rows[1].deep, inches(0.375));
});

test('what cannot be weighed is said, and never guessed', () => {
  const job = room(), t = changeFace(startTearout(job), 'wall', { cover: 'panel' }), s = tearoutOf({ ...job, tearout: { ...t, things: [{ id: 'tub', name: 'Tub', count: 1, keep: false, weight: null }, { id: 'toilet', name: 'Toilet', count: 1, keep: true, weight: null }] } })!;
  assert.deepEqual(s.unweighed, ['acrylic or fiberglass panels of Wall', 'Tub']); near(s.kg / LB, 74 * 2.2 + 50 * 7.7, 0.1); assert.deepEqual([s.out.length, s.kept.length], [1, 1]);
});

test('an area follows the drawing until it is typed, and stays when the surface is gone', () => {
  const job = room(), t = startTearout(job), wide = { ...job, tearout: t, surfaces: job.surfaces.map(s => s.id === 'floor' ? { ...s, outline: s.outline.map(([x, y]): [number, number] => [x * 2, y]) } : s) };
  near(tearoutOf(wide)!.floors / SQFT_MM2, 100);
  const typed = { ...wide, tearout: changeFace(t, 'floor', { area: 40 * SQFT_MM2 }) }; near(tearoutOf(typed)!.floors / SQFT_MM2, 40); assert.equal(typed.tearout.faces[1].surface, null);
  const gone = { ...job, tearout: t, surfaces: [job.surfaces[0]], layers: [job.layers[0]] }; near(tearoutOf(gone)!.floors / SQFT_MM2, 50); assert.deepEqual(readJob(writeJob(gone)), gone);
  const more = { ...t, faces: [...t.faces, typedFace(t, 'wall')] }; assert.equal(tearoutOf({ ...job, tearout: more })!.walls, tearoutOf({ ...job, tearout: t })!.walls);
});

test('the estimate counts it at the contractor’s rates, and does not charge it twice', () => {
  const job = { ...room(), tearout: { ...startTearout(room()), things: [{ id: 'toilet', name: 'Toilet', count: 1, keep: true, weight: null }] } }, plain = startLabor(room(), noUsual());
  assert.ok(plain.some(l => l.text === 'Tear out and haul away')); assert.ok(!plain.some(l => l.of.startsWith('old')));
  const labor = startLabor(job, noUsual()), of = (k: string) => labor.find(l => l.of === k); assert.ok(!labor.some(l => l.text === 'Tear out and haul away')); assert.ok(of('old-walls') && of('old-floors') && of('old-things') && of('debris') && labor.some(l => l.text === 'Put back what was set aside') && !labor.some(l => /Dumpster/.test(l.text)));
  assert.ok(labor.every(l => l.rate === null), 'no rate is made up');
  const rated = { ...job, offer: { ...job.offer, materials: false, labor: labor.filter(l => l.of === 'old-walls' || l.of === 'old-floors').map(l => ({ ...l, rate: l.of === 'old-walls' ? 5 : 6 })) } };
  assert.equal(priceOf(rated).total, 74 * 5 + 50 * 6); assert.deepEqual(priceOf(rated).gaps, []);
  const twice = { ...rated, offer: { ...rated.offer, labor: [...rated.offer.labor, plain.find(l => l.text === 'Tear out and haul away')!] } }; assert.match(priceOf(twice).gaps.join(), /pays twice/);
  assert.ok(startLabor({ ...job, tearout: { ...job.tearout, haul: 'dumpster' } }, noUsual()).some(l => l.text === 'Dumpster and dump fees')); assert.equal(workIn({ ...job, tearout: { ...job.tearout, haul: 'dumpster' } }).debris, 0);
  // Rates the contractor kept for the old line do not come back beside the new ones.
  assert.ok(!startLabor(job, { ...noUsual(), labor: [{ text: 'Tear out and haul away', of: 'typed', count: 1, per: 'job', rate: 900, optional: false }] }).some(l => l.rate === 900));
});

test('the work plan begins with it', () => {
  const job = { ...room(), tearout: startTearout(room()) }, tasks = tasksOf(job); assert.equal([...tasks.keys()][0], 'demo'); near(tasks.get('demo')! / SQFT_MM2, 124); assert.equal(taskName('prep', tasks), 'Prepare walls and floors'); assert.equal(taskName('prep', tasksOf(room())), 'Tear out and prepare');
  const p = planDays(job, { ...newPlan(), times: [{ task: 'demo', value: 62 * SQFT_MM2 }] }); assert.equal(p.steps[0].hours, 16); assert.ok(p.steps[0].bring.some(b => b.name === 'Bags for debris' && b.amount === '23'));
  assert.equal(planDays(room()).steps[0].name, 'Tear out and prepare');
});

test('the dangers are named with their source, and the older the house the more', () => {
  const job = room(), t = startTearout(job), w = (x: typeof t) => tearoutOf({ ...job, tearout: x })!.warnings; assert.equal(w(t).length, 3); assert.match(w(t)[0].text, /Find out whether/); assert.match(w({ ...t, before1978: 'yes' })[0].text, /^The house is from before 1978/);
  assert.equal(w({ ...t, before1978: 'no' }).length, 1); assert.ok(w(t).every(x => x.source.startsWith('https://')));
  assert.match(tearoutSteps(t, tearoutOf({ ...job, tearout: t })!).join(' '), /no more than 40 lb \(18 kg\)/); near(BAG, 18.14, 0.01);
});

// ---- Sizes from a video ----
const corners: Scanned['corners'] = {}, W = 1500, D = 900, H = 2100;
for (const [a, y] of [['back', 0], ['front', -D]] as const) for (const [b, x] of [['left', 0], ['right', W]] as const) for (const [c, z] of [['floor', 0], ['ceiling', H]] as const) corners[`${a} ${b} ${c}`] = [x, y, z];
const found: Scanned = { mm: 1, sizedBy: 'tile', about: 0.02, warnings: [], corners, walls: ['back', 'floor', 'left', 'right'], sizes: { width: { mm: W, between: 'walls' }, depth: { mm: D, between: 'walls' }, height: { mm: H, between: 'walls' } } };
/** A job from a scan, with one niche in the back wall and tile everywhere. */
function scanned(kind: ScanPlan['kind'], more: Partial<ScanPlan> = {}): Job {
  const job = startedJob('t', 'T', 'mm'), plan: ScanPlan = { ...startScanPlan(found, kind, 'mm'), marks: kind === 'room' ? [] : [{ type: 'niche', wall: 'back', across: 1000, up: 1100, width: 350, height: 300, depth: 90 }], ...more }, made = buildScan(found, plan, job); assert.deepEqual(made.problems, []);
  const next = { ...job, surfaces: made.surfaces, things: made.things }; const all = { ...next, layers: made.surfaces.filter(s => s.type !== 'other').map(s => newField(`f-${s.id}`, 'Tile', s.id)) };
  return readJob(writeJob({ ...all, scans: [scanRecord(job, made, { name: plan.name, file: 'a.mp4', on: '2026-12-24', measured: null })] }));
}
const size = (job: Job, name: string) => { const b = bounds([job.surfaces.find(s => s.name.toLowerCase().endsWith(name))!.outline]); return [b.x1 - b.x0, b.y1 - b.y0]; };
const corner = (job: Job) => meetings(job).map(m => [m.one.surface.id, m.other.surface.id, m.corner].join()).sort();

test('sizes of a video are held back until the tape has been there', () => {
  const job = scanned('shower'); assert.deepEqual(looseSizes(job).map(l => [l.size, l.mm]), [['width', 1500], ['depth', 900], ['height', 2100]]);
  assert.match(tapeFirst(job), /width 1500 mm \(may be off by 30 mm\)/); assert.match(packageHtml(job, 'today'), /Check by tape before/); assert.match(buyingHtml(job, 'today'), /Check by tape before/);
  assert.match(findings(job, job.surfaces.find(s => s.name.endsWith('back wall'))!).unsure.join(), /Not checked by tape: width, depth, height/);
  const done = tape(tape(tape(job, job.scans![0].id, 'width', 1500), job.scans![0].id, 'height', 2100), job.scans![0].id, 'depth', 900);
  assert.deepEqual(done.surfaces, job.surfaces); assert.equal(tapeFirst(done), ''); assert.doesNotMatch(packageHtml(done, 'today'), /Check by tape before/); assert.deepEqual(readJob(writeJob(done)), done);
  assert.match(describeChanges(job, done).join(), /width by tape/);
});

for (const kind of ['shower', 'tub', 'room'] as const) test(`a taped size stretches a ${kind}, and every corner still meets`, () => {
  const job = scanned(kind), id = job.scans![0].id, was = corner(job); let next = tape(job, id, 'width', 1522); assert.deepEqual(corner(next), was);
  near(size(next, 'back wall')[0], 1522); near(size(next, 'left wall')[0], size(job, 'left wall')[0]);
  next = tape(next, id, 'height', 2060); assert.deepEqual(corner(next), was); near(size(job, 'back wall')[1] - size(next, 'back wall')[1], 40); near(size(job, 'left wall')[1] - size(next, 'left wall')[1], 40);
  next = tape(next, id, 'depth', 921); assert.deepEqual(corner(next), was); near(size(next, 'left wall')[0] - size(job, 'left wall')[0], 21); near(size(next, 'back wall')[0], 1522);
  if (kind !== 'room') { const o = (j: Job) => j.surfaces.find(s => s.name.toLowerCase().endsWith('back wall'))!.openings.find(o => o.type === 'niche')!.outline; assert.deepEqual(o(next), o(job)); }
  assert.deepEqual(readJob(writeJob(next)), next); assert.deepEqual(next.scans![0].taped, ['width', 'depth', 'height']);
});

test('a taped size that cannot be right is refused', () => {
  const job = scanned('shower'), id = job.scans![0].id; assert.throws(() => tape(job, id, 'width', 60), /number and its unit/); assert.throws(() => tape(job, id, 'width', 2400), /very far/); assert.throws(() => tape(job, 'x', 'width', 1500), /no scanned space/);
  const moved = { ...job, surfaces: job.surfaces.map(s => ({ ...s, place: { ...s.place, x: s.place.x + 300 } })) }; assert.throws(() => tape(moved, id, 'width', 1510), /changed in the drawing/);
});

test('without the old tile the room is wider, by what comes off both walls', () => {
  const job = scanned('shower'), made = { ...job, tearout: startTearout(job) }, s = tearoutOf(made)!, across = s.gains.find(g => g.now !== null)!; near(across.now!, 1500);
  // 9.525 of tile and 12.7 of board on each side; the new board is as thick, and in front of it come mortar and tile.
  near(across.open, 1500 + 2 * 22.225); const f = job.layers[0], thick = job.materials.find(m => m.id === (f as { material: string }).material)!.thickness + f.bed; near(across.done!, across.open - 2 * (12.7 + thick)); assert.ok(s.gains.some(g => g.now === null && /back wall/i.test(g.name)));
  assert.deepEqual(tearoutOf({ ...room(), tearout: startTearout(room()) })!.gains, [], 'a room that was not measured to the old tile says nothing');
  assert.ok(!made.tearout.faces.some(f => /curb|niche/i.test(f.name)), 'new work is not torn out');
});

test('the sheet says it all, and older files still open', () => {
  const job = { ...room(), tearout: startTearout(room()) }, html = tearoutHtml(job, 'today'); for (const w of ['Taking out the old', '900 lb', 'EPA', 'silica', 'Boise Cascade', 'starting values']) assert.ok(html.includes(w), w); assert.ok(packageHtml(job, 'today').includes('data-tearout')); assert.ok(!packageHtml(room(), 'today').includes('data-tearout'));
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v34.json', import.meta.url), 'utf8')); assert.equal(old.schemaVersion, 34); assert.deepEqual(readJob(JSON.stringify(old)), { ...old, schemaVersion: SCHEMA_VERSION }); assert.equal(newId('x', []), 'x');
});
