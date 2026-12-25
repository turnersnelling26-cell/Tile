// What an older job has drawn worse than the app draws now, and one press for each: the wall beside a shower, the sill of a niche, the hole of a valve.
import test from 'node:test';
import assert from 'node:assert/strict';
import { findings } from '../src/core/findings.ts';
import { bounds } from '../src/core/geometry.ts';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { mended, mends } from '../src/core/mend.ts';
import { chooseFixtures, schedule, startWish } from '../src/core/fixtures.ts';
import { catalog } from '../server/catalog.ts';
import { circle, roundOf } from '../src/core/round.ts';
import { cornerProblems, edgeAt, sidesOf } from '../src/core/sides.ts';
import { thicken, thinWalls } from '../src/core/stand.ts';
import { inches } from '../src/core/units.ts';
import { packageHtml, ridge } from '../src/install/package.ts';
import { formatLength } from '../src/core/units.ts';
import { now, older } from './older.ts';

const find = (job: Job, id: string) => job.surfaces.find(s => s.id === id)!, wrong = (job: Job) => job.surfaces.flatMap(s => findings(job, s).wrong.map(t => `${s.name}: ${t}`)), whole = (job: Job) => assert.deepEqual(readJob(writeJob(job)), job);

test('a job made now has nothing to put right, and an older one has all three', () => {
  assert.deepEqual(mends(now()), []); assert.deepEqual(mends(older()).map(m => m.kind), ['side-walls', 'sills', 'valve-holes']);
  const { job } = mended(older(), ['side-walls', 'sills', 'valve-holes']); assert.deepEqual(mends(job), []); whole(job);
  for (const s of now().surfaces) { const a = [...find(job, s.id).outline].flat().sort(), b = [...s.outline].flat().sort(); assert.equal(a.length, b.length, s.name); a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 0.02, s.name)); }
  assert.deepEqual(mended(job, ['sills']), { job, notes: [] }, 'pressed again, nothing happens');
});

test('the floor beside the shower ends at the outer face of the wall, and its narrower cuts are the ones that fit', () => {
  const was = older(), floor = find(was, 'bathroom-floor'); assert.deepEqual(thinWalls(was).map(t => [t.wall.id, t.floor.id]), [['shower-right-wall', 'bathroom-floor']]);
  assert.ok(wrong(was).some(t => /Bathroom floor: Shower right wall has no thickness here/.test(t))); assert.ok(!wrong(now()).some(t => /no thickness/.test(t)));
  // The room is 10 ft wide and the shower 60 in: 60 in of floor beside it as drawn, 55 1/2 in with the wall. The tile there reached to 1/8 in from the face inside.
  const laid = (job: Job) => bounds(layoutSurface(job, 'bathroom-floor').layers.flatMap(l => l.pieces).map(p => p.shape.outer).filter(r => Math.min(...r.map(p => p[1])) > inches(70)));
  const next = thicken(was), [a, b] = [laid(was), laid(next)]; assert.ok(Math.abs(a.x0 - inches(60.125)) < 0.05, `${a.x0 / 25.4}`); assert.ok(Math.abs(b.x0 - inches(64.625)) < 0.05, `${b.x0 / 25.4}`);
  // What was settled along the sides goes along, and the new end of the wall gets the sealant of the floor.
  const sealed = (job: Job) => sidesOf(find(job, 'bathroom-floor')).filter(x => edgeAt(x).sealant).length; assert.equal(sealed(was), 5); assert.equal(sealed(next), 6); assert.ok(!wrong(next).some(t => /movement joint/.test(t)));
  assert.ok(Math.abs(Math.max(...find(thicken(was, inches(6.5)), 'bathroom-floor').outline.filter(p => p[1] > inches(100)).map(p => -p[0])) + inches(66.5)) < 0.05); assert.equal(find(thicken(was, 0), 'bathroom-floor'), floor);
});

test('the sill of a niche between its sides: the wall tile loses its notches and the sealant goes along', () => {
  const was = older(), next = mended(was, ['sills']).job, hole = (job: Job) => layoutSurface(job, 'shower-back-wall').layers[0].room[0].holes[0].length; whole(next);
  assert.ok(hole(was) > 4, 'a notch at both lower corners'); assert.equal(hole(next), 4);
  for (const id of ['shower-niche-sill', 'shower-niche-left', 'shower-niche-right']) assert.deepEqual(cornerProblems(next, find(next, id)), []);
  const sill = find(next, 'shower-niche-sill'), foot = (id: string) => edgeAt(sidesOf(find(next, id))[0]); assert.ok([1, 3].every(i => { const e = edgeAt(sidesOf(sill)[i]); return e.against && e.sealant; })); assert.ok(['shower-niche-left', 'shower-niche-right'].every(id => !foot(id).against && !foot(id).sealant));
  assert.equal(find(next, 'bathroom-floor'), find(was, 'bathroom-floor'), 'only what was asked for');
});

test('the hole of a valve with a square guard gets square at its place, in the size of the guard', () => {
  const was = older(), next = mended(was, ['valve-holes']).job, at = (job: Job) => roundOf(find(job, 'shower-left-wall').openings.find(o => o.name === 'Shower valve trim')!)!;
  assert.equal(at(was).square, undefined); assert.equal(at(next).square, true); assert.deepEqual(at(next).at.map(v => v.toFixed(1)), at(was).at.map(v => v.toFixed(1))); assert.ok(Math.abs(at(next).d - inches(4)) < 0.01); // Delta's guard is 4 x 4 in
});

test('a valve body whose sheet gives a hole for thin and one for thick walls gets the one for this wall', () => {
  const bath = now(), bare: Job = { ...bath, parts: bath.parts.filter(p => !p.fixture), things: bath.things.map(({ part: _, ...t }) => t as typeof bath.things[number]), surfaces: bath.surfaces.map(s => ({ ...s, openings: s.openings.filter(o => o.type !== 'pipe') })) };
  const by = (maker: string, job = bare) => chooseFixtures(job, catalog(), { ...startWish(job), finish: 'chrome', maker, holes: true }).job, hole = (job: Job) => { const o = job.surfaces.flatMap(s => s.openings).find(o => /valve/i.test(o.name))!, r = roundOf(o)!; assert.equal(r.square, undefined); return +(r.d / 25.4).toFixed(2); };
  // Board 1/2, mortar 1/8 and tile 3/8 in are 1 in of wall: over the 3/4 in at which Kohler goes from 4 to 5 in. American Standard's standard wall has 4 in, and Symmons takes 3 1/2 to 4.
  const kohler = by('Kohler'); assert.equal(hole(kohler), 5); assert.equal(hole(by('American Standard')), 4); assert.ok(hole(by('Symmons')) >= 3.5 && hole(by('Symmons')) <= 4); assert.deepEqual(mends(kohler), []);
  assert.equal(schedule(kohler).find(r => r.part.product === 'kohler-rite-temp-valve')!.hole, '5 in');
  // Glass mosaic 1/16 in thick makes a wall of 11/16 in.
  const thin = { ...bare, materials: bare.materials.map(m => m.type === 'tile' || m.size[0] > 200 && m.type !== 'strip' ? { ...m, thickness: inches(1 / 16) } : m) } as Job; assert.equal(hole(by('Kohler', thin)), 4);
  // A job from before has the 4 in hole: it is named, and one press cuts the right one at the same place.
  const was: Job = { ...kohler, surfaces: kohler.surfaces.map(s => ({ ...s, openings: s.openings.map(o => /valve/i.test(o.name) ? { ...o, outline: circle(roundOf(o)!.at, inches(4)) } : o) })) }; assert.ok(wrong(was).some(t => /its hole is drawn 4 in wide, and the maker’s sheet asks for 5 in/.test(t)));
  assert.deepEqual(mends(was).map(m => m.does), ['Cut the hole to the valve']); assert.equal(hole(mended(was, ['valve-holes']).job), 5);
});

test('the sheets say what a trowel leaves where that is more than drawn, and that a lapped edge needs no sealant', () => {
  const len = (mm: number) => formatLength(mm, 'in'), drawn = inches(1 / 8);
  // Half the notch, times the sine of 45 degrees: 1/2 in gives 0.177, 3/8 in 0.133 and 1/4 in 0.088 in.
  assert.match(ridge('1/2 x 1/2 in trowel, tile over KERDI', drawn, len), /1\/2 x 1\/2 in trowel usually leaves about 3\/16 in/); assert.equal(ridge('1/4 x 3/8 in trowel', drawn, len), ''); assert.equal(ridge('1/4 x 1/4 in trowel', drawn, len), ''); assert.equal(ridge('1/2 x 1/2 in trowel', inches(3 / 16), len), ''); assert.equal(ridge(undefined, drawn, len), '');
  const html = packageHtml(now(), 'today'); assert.match(html, /usually leaves about 3\/16 in/);
  // Every edge that is listed says what goes there: sealant, that none is needed, or that it is not decided.
  const rows = [...html.matchAll(/<h3>Along the edges<\/h3><table>(.*?)<\/table>/gs)].flatMap(m => [...m[1].matchAll(/<tr>(.*?)<\/tr>/gs)].map(r => r[1].replace(/<[^>]+>/g, ' '))); assert.ok(rows.length > 40); for (const r of rows) assert.match(r, /sealant|not decided/i);
});
