// A corner seat or footrest put into a shower that is drawn already, and taken out again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { liveParts, measure, workGroups } from '../src/core/amounts.ts';
import { assemble, behind, startBuild } from '../src/core/assembly.ts';
import { area, bounds, poly } from '../src/core/geometry.ts';
import { courses } from '../src/core/courses.ts';
import { fitIn, resize } from '../src/core/fitted.ts';
import { readJob, SCHEMA_VERSION, writeJob, type Job, type Surface } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { openSides } from '../src/core/edges.ts';
import { readCatalog } from '../src/core/catalog.ts';
import { joinCatalog } from '../src/core/products.ts';
import { addShelf, shelfChoices, shelvesIn, takeShelf } from '../src/core/shelves.ts';
import { onSurface } from '../src/core/things.ts';
import { addReadySeat, addSeat, nookAt, readSeat, resizeSeat, seatChoices, seatsIn, setSeat, takeSeat, type End } from '../src/core/seats.ts';
import { buildShower, newShower, type Shower } from '../src/core/shower.ts';
import { cornerProblems, meetings } from '../src/core/sides.ts';
import { newJob } from '../src/core/starter.ts';
import { toRoom } from '../src/core/surface.ts';
import { inches } from '../src/core/units.ts';
import { wetPlan } from '../src/core/wet.ts';
import { wetSteps } from '../src/install/wetSheet.ts';

const sample = (name: string): Job => readJob(readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8'));
const shower = (patch: Partial<Shower> = {}): Job => ({ ...newJob('a', 'A', 'in'), surfaces: buildShower({ ...newShower('in', 2), depth: inches(48), drain: { type: 'point', fromLeft: inches(30), fromBack: inches(24), size: inches(4.25) }, ...patch }).surfaces });
const find = (job: Job, end: string): Surface => job.surfaces.find(s => s.name.endsWith(end))!;
const near = (a: number, b: number, by = 0.5) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);
const size = (s: Surface) => area([poly(s.outline)]);
/** How long the sides of made surfaces are, and how much of them touches another surface. */
const closed = (job: Job, ids: string[]) => { for (const id of ids) { const s = job.surfaces.find(x => x.id === id)!, round = s.outline.reduce((n, p, i) => { const q = s.outline[(i + 1) % s.outline.length]; return n + Math.hypot(p[0] - q[0], p[1] - q[1]); }, 0), met = meetings(job).filter(m => m.one.surface === s || m.other.surface === s).reduce((n, m) => n + m.length, 0); near(met, round, 4); } };

test('a seat to the floor closes the corner on every side, and takes its own area from floor and walls', () => {
  for (const [wall, end] of [['back wall', 'left'], ['back wall', 'right'], ['left wall', 'right'], ['right wall', 'left']] as [string, End][]) for (const turnDeg of [0, 30]) {
    const start = shower({ place: { x: 100, y: 50, z: 20, turnDeg } }), leg = inches(16), made = addSeat(start, find(start, wall).id, end, 'seat', { leg, up: inches(18) });
    assert.equal(made.made.length, 2); closed(made.job, made.made);
    const floor = (j: Job) => j.surfaces.filter(s => s.type === 'floor').reduce((n, s) => n + size(s) * Math.cos(s.place.tiltDeg * Math.PI / 180), 0); near(floor(start) - floor(made.job), leg * leg / 2, 20);
    const top = made.job.surfaces.find(s => s.id === made.made[0])!, z = top.outline.map(p => toRoom(top, p)[2]).sort((a, b) => a - b); near(z[0], 20 + inches(18), 0.1); near(z[1], z[0], 0.1); near(z[2] - z[0], 0.02 * leg / Math.SQRT2, 0.1);
    assert.equal(workGroups(made.job).groups.get('seats')!.length, 2); readJob(writeJob(made.job));
  }
});

test('one that hangs leaves the floor alone and has an underside', () => {
  const start = shower({ drain: { type: 'linear', along: 'back', length: inches(60), width: inches(2.5) } }), back = find(start, 'back wall');
  assert.throws(() => addSeat(start, back.id, 'left', 'seat'), /would stand on Linear drain/);
  const made = addSeat(start, back.id, 'left', 'footrest', { leg: inches(10), up: inches(14), thick: inches(3) });
  assert.equal(made.made.length, 3); closed(made.job, made.made);
  assert.deepEqual(find(made.job, 'floor'), find(start, 'floor')); near(size(back) - size(find(made.job, 'back wall')), inches(10) * (inches(3) + 0.01 * inches(10) / Math.SQRT2), 5);
  assert.equal(find(made.job, 'back wall').outline.length, 8);
  // Not mistaken for a curb.
  assert.equal(workGroups(made.job).groups.get('seats')!.length, 3); assert.equal(workGroups(made.job).groups.get('curb')!.length, workGroups(start).groups.get('curb')!.length);
});

test('taken out, everything is as it was; another size is the same as putting in that size', () => {
  for (const thick of [0, inches(4)]) for (const drain of [{ type: 'point', fromLeft: inches(25), fromBack: inches(20), size: inches(4.25) }, { type: 'linear', along: 'front', length: inches(60), width: inches(2.5) }] as Shower['drain'][]) {
    const start = shower({ drain }), id = find(start, 'back wall').id, made = addSeat(start, id, 'right', 'seat', { leg: inches(15), up: inches(18), thick }), is = readSeat(made.job, made.made[1])!;
    near(is.size.leg, inches(15), 0.1); near(is.size.up, inches(18), 0.1); near(is.size.thick, thick, 0.1); assert.equal(seatsIn(made.job).length, 1);
    const gone = takeSeat(made.job, made.made[0]); assert.equal(gone.surfaces.length, start.surfaces.length); assert.equal(meetings(gone).length, meetings(start).length);
    for (const s of start.surfaces) { const now = gone.surfaces.find(x => x.id === s.id)!; assert.equal(now.outline.length, s.outline.length, s.name); s.outline.forEach((p, i) => { near(now.outline[i][0], p[0], 0.2); near(now.outline[i][1], p[1], 0.2); }); }
    const other = resizeSeat(made.job, made.made[0], { leg: inches(17) }), fresh = addSeat(start, id, 'right', 'seat', { leg: inches(17), up: inches(18), thick });
    for (const m of fresh.made) near(size(other.job.surfaces.find(s => s.id === m)!), size(fresh.job.surfaces.find(s => s.id === m)!), 60);
  }
});

test('the tile of the wall runs on over it, corners are decided and sealed, and what was decided on the walls stays', () => {
  const start = sample('marble-bathroom'), wall = start.surfaces.find(s => s.name.endsWith('back wall') && s.wet)!;
  const made = addSeat(start, wall.id, 'left', 'seat', { leg: inches(14), thick: inches(4) }), { job } = made;
  for (const id of made.made) { const s = job.surfaces.find(x => x.id === id)!; assert.ok(layoutSurface(job, id).layers[0].pieces.length, s.name); assert.deepEqual(cornerProblems(job, s).filter(p => !p.startsWith('Far from square')), []); assert.deepEqual(openSides(job, s).map(x => x.name), []); }
  for (const s of start.surfaces) { const now = job.surfaces.find(x => x.id === s.id)!; assert.deepEqual(cornerProblems(job, now), cornerProblems(start, s), s.name); assert.deepEqual(new Set(now.edges.flatMap(e => e.strips)), new Set(s.edges.flatMap(e => e.strips))); assert.deepEqual(openSides(job, now).length, openSides(start, s).length, s.name); }
  assert.deepEqual(job.layers.slice(0, start.layers.length), start.layers); readJob(writeJob(job));
});

test('it says why it cannot be there', () => {
  const start = shower(), back = find(start, 'back wall'), b = bounds([back.outline]);
  assert.throws(() => addSeat(start, find(start, 'left wall').id, 'left', 'seat'), /no plumb wall meets it/);
  assert.throws(() => addSeat(start, back.id, 'left', 'seat', { leg: inches(50) }), /no floor under all of it/);
  assert.throws(() => addSeat(start, back.id, 'left', 'seat', { leg: inches(90), thick: 50 }), /not long or high enough/);
  const niche = fitIn(start, back.id, 'niche', [b.x0 + inches(12), inches(24)], { height: inches(12) }).job;
  assert.throws(() => addSeat(niche, back.id, 'left', 'seat', { leg: inches(16) }), /would cover Niche 1/);
  assert.throws(() => takeSeat(start, back.id), /no corner seat/);
});

const catalog = joinCatalog([readCatalog(JSON.parse(readFileSync(new URL('../src/catalog/schluter-systems.json', import.meta.url), 'utf8')))]);
/** What is sold for behind the tile, of every maker. */
const everything = joinCatalog(['schluter-systems', 'behind-the-tile'].map(n => readCatalog(JSON.parse(readFileSync(new URL(`../src/catalog/${n}.json`, import.meta.url), 'utf8')))));
const shelf = (where: 'corner' | 'niche', sku: string) => shelfChoices(catalog, where).find(x => x.i.sku === sku)!;

test('a corner shelf lies in a joint of the tile, and as many are bought as are drawn', () => {
  const start = sample('marble-bathroom'), wall = start.surfaces.find(s => s.name.endsWith('back wall') && s.wet)!, x = shelf('corner', 'SES1 D6 MGS'); assert.ok(x);
  const one = addShelf(start, catalog, { surface: wall.id, at: 'left', up: inches(40) }, x), t = one.job.things.at(-1)!, l = start.layers.find(l => l.surface === wall.id)!, row = courses(start, l)!;
  const off = (t.at.z + t.size[2] / 2 - row.z) / row.pitch; near(off, Math.round(off), 0.001); near(t.size[0], 209.55, 0.1); assert.equal(t.end, 0);
  const two = addShelf(one.job, catalog, { surface: wall.id, at: 'left', up: inches(60) }, x).job, part = two.parts.find(p => p.sku === 'SES1 D6 MGS')!; assert.equal(part.count, 2); assert.match(part.note, /Corner shelf, .* above the lowest floor; /);
  // From the other wall of the same corner it is the same shelf.
  const next = nookAt(start, wall, 'left')!.left; assert.deepEqual(addShelf(start, catalog, { surface: next.id, at: 'right', up: inches(40) }, x).job.things.at(-1)!.at.x, t.at.x);
  const none = shelvesIn(two).reduce((j, s) => takeShelf(j, s.id), two); assert.deepEqual(none.parts, start.parts); assert.deepEqual(none.things, start.things); readJob(writeJob(two));
  assert.throws(() => addShelf(start, catalog, { surface: wall.id, at: 'left' }, shelf('niche', 'SNS1 D6 MGS')), /made for a niche/);
});

test('a niche shelf fits a niche of 12 in only', () => {
  const start = sample('marble-bathroom'), wall = start.surfaces.find(s => s.openings.some(o => o.type === 'niche'))!, o = wall.openings.find(o => o.type === 'niche')!, b = bounds([o.outline]), x = shelf('niche', 'SNS1 D3 EB');
  const fits = resize(start, wall.id, o.id, { ...b, x1: b.x0 + inches(12) }).job, done = addShelf(fits, catalog, { surface: wall.id, at: { opening: o.id } }, x), t = done.job.things.at(-1)!;
  assert.equal(t.kind, 'shelf'); const [u, v, out] = onSurface(wall, [t.at.x, t.at.y, t.at.z]); assert.ok(u > b.x0 && u < b.x0 + 10 && v > b.y0 && v < b.y1 && out < 0, `${u} ${v} ${out}`);
  assert.throws(() => addShelf(resize(start, wall.id, o.id, { ...b, x1: b.x0 + inches(14) }).job, catalog, { surface: wall.id, at: { opening: o.id } }, x), /made for a niche of 12 in/);
});

test('a job file from before corner seats opens unchanged', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v44.json', import.meta.url), 'utf8')); assert.equal(old.schemaVersion, 44); assert.deepEqual(readJob(JSON.stringify(old)), { ...old, schemaVersion: SCHEMA_VERSION });
});

test('a ready-made corner seat has its maker’s size, needs no membrane, and is counted once with band round it', () => {
  const c = everything, all = seatChoices(c); assert.deepEqual(all.map(x => `${x.p.maker} ${Math.round(x.leg / 25.4)} ${x.up === null ? 'hangs' : 'stands'}`), ['LATICRETE 16 stands', 'LATICRETE 23 stands', 'Schluter 16 stands', 'Schluter 24 stands', 'wedi 19 hangs', 'wedi 23 stands', 'wedi 24 hangs']);
  const plain = assemble(shower(), c, startBuild(shower())).job, back = find(plain, 'back wall').id, band = (j: Job) => assemble(j, c, startBuild(j)).lines.find(l => l.role === 'corner-band')!;
  for (const x of all) {
    const made = addReadySeat(plain, c, back, 'left', x, inches(17)), is = readSeat(made.job, made.made[0])!; assert.deepEqual(is.ready, x.ready); near(is.size.leg, x.leg, 0.1); near(is.size.up, x.up ?? inches(17), 0.1); near(is.size.thick, x.thick, 0.1); closed(made.job, made.made);
    const part = made.job.parts.filter(p => p.counts?.by === 'ready-seats'); assert.equal(part.length, 1); assert.equal(liveParts(made.job).find(p => p.id === part[0].id)!.count, 1); assert.equal(part[0].product, x.p.id); assert.equal(part[0].sku, x.i.sku ?? '');
    assert.equal(workGroups(made.job).groups.get('ready-seats')!.length, x.thick ? 3 : 2); assert.equal(workGroups(made.job).groups.has('seats'), false);
    // Every face of it is kept dry by the seat, and the sheet has band to the walls but none over its own front edge.
    const built = assemble(made.job, c, startBuild(made.job)).job, plan = wetPlan(built), mine = plan.faces.filter(f => f.face.group === 'ready-seats'); assert.ok(mine.length && mine.every(f => f.how === 'ready'), x.i.name); assert.deepEqual(plan.problems, wetPlan(plain).problems);
    assert.ok(plan.runs.some(r => r.kind === 'inside' && r.on.some(o => o.face.group === 'ready-seats'))); assert.ok(!plan.runs.some(r => r.on.every(o => o.face.group === 'ready-seats')));
    assert.equal(built.parts.filter(p => p.counts?.by === 'ready-seats').length, 1); assert.ok(built.surfaces.filter(s => s.ready).every(s => s.waterproofing === null)); assert.ok(wetSteps(built, plan).some(s => s.startsWith('Ready-made seat: ')));
    assert.ok(measure(workGroups(built), { by: 'corner-lengths', on: band(built).on, step: [0, 0] }) > measure(workGroups(plain), { by: 'corner-lengths', on: band(plain).on, step: [0, 0] }));
    assert.equal(readJob(writeJob(built)).surfaces.filter(s => s.ready).length, x.thick ? 3 : 2);
    // Taken out, it leaves the list; built instead, it does too and wants a membrane again.
    assert.ok(!takeSeat(built, made.made[0]).parts.some(p => p.counts?.by === 'ready-seats'));
    const own = setSeat(built, c, made.made[0], null).job; assert.ok(!own.parts.some(p => p.counts?.by === 'ready-seats') && !own.surfaces.some(s => s.ready)); assert.ok(behind(own, c)!.lines.length > 0);
  }
});

test('a ready-made seat keeps its line when only its height changes, and is no longer ready-made with another size', () => {
  const c = everything, start = shower(), [stands] = seatChoices(c), hangs = seatChoices(c).find(x => x.up === null)!, back = find(start, 'back wall').id;
  const a = addReadySeat(start, c, back, 'right', hangs), id = a.made[0], priced = { ...a.job, parts: a.job.parts.map(p => ({ ...p, price: 123 })) }, up = resizeSeat(priced, id, { up: inches(16) }).job;
  assert.deepEqual(up.parts, priced.parts); near(readSeat(up, id)!.size.up, inches(16), 0.1); assert.ok(readSeat(up, id)!.ready);
  const other = resizeSeat(priced, id, { leg: inches(15) }).job; assert.equal(readSeat(other, id)!.ready, null); assert.equal(other.parts.length, 0);
  const b = addReadySeat(start, c, back, 'right', stands); assert.equal(resizeSeat(b.job, b.made[0], { up: inches(18) }).job.parts.length, 0);
  // Two of one kind are one line of two.
  const two = addReadySeat(b.job, c, back, 'left', stands).job; assert.deepEqual(liveParts(two).map(p => p.count), [2]); assert.deepEqual(liveParts(takeSeat(two, b.made[0])).map(p => p.count), [1]);
});
