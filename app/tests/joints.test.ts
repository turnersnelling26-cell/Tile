// Movement joints: as wide as the sources ask, at the rows of the tile, over the joints of the slab, with real profiles. Sizes are worked out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { movementProblems } from '../src/core/edges.ts';
import { bounds } from '../src/core/geometry.ts';
import { readJob, SCHEMA_VERSION, writeJob, type FieldLayer, type Job, type Material } from '../src/core/job.ts';
import { cutBy, jointed, jointLine, jointProfiles, putJoints } from '../src/core/joints.ts';
import { largestCuts } from '../src/core/largest.ts';
import { layerAreas, layoutSurface } from '../src/core/layout.ts';
import { baysOf, closedUp, jointsAlong, longest, openJoints, seated, WIDTHS, widthFor } from '../src/core/movement.ts';
import { cutAt, edgeCuts, repeatOf, roomBox, startFor } from '../src/core/place.ts';
import { newField, newJob, newMaterial, newSurface } from '../src/core/starter.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { packageHtml } from '../src/install/package.ts';
import { speak } from '../src/install/spanish.ts';
import { catalog } from '../server/catalog.ts';

const catalogs = catalog();
const near = (a: number, b: number, by = 0.02, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`);
/** An outdoor floor of 300 mm tile, 8 thick, with 5 mm joints and a 5 mm gap round it; the first tile in the corner. */
function patio(w = 6000, d = 3000, more: Partial<FieldLayer> = {}, outdoors = true): Job {
  const j = newJob('p', 'Patio', 'mm'), sealant: Material = { ...newMaterial('sealant'), id: 'sealant', name: 'Sealant' };
  Object.assign(j.materials[0], { size: [300, 300], thickness: 8 }); j.materials.push(sealant);
  j.surfaces = [{ ...newSurface('floor', 'Floor', 'floor', w, d), outdoors }];
  j.layers = [{ ...newField('f', 'Field', 'floor'), pattern: { type: 'grid' }, joint: 5, edgeJoint: 5, origin: [5, 5], ...more }];
  return j;
}
const pieces = (j: Job) => layoutSurface(j, 'floor').layers[0].pieces, field = (j: Job) => j.layers[0] as FieldLayer, floor = (j: Job) => j.surfaces[0];

test('widths follow the spacing and the swing of temperature', () => {
  const s = floor(patio()), indoors = { ...s, outdoors: false };
  near(widthFor(s, 2438), 9.525); near(widthFor(s, 3000), 12.7); near(widthFor(indoors, 7000), 6.35);
  // The example of the source: 12 ft apart, a swing of 115 °F: 1/2 and 1/16 is 9/16 in. A part of 15 °F counts whole.
  near(widthFor(s, 3657.6, 115), 14.2875); near(widthFor(s, 3657.6, 116), 15.875); near(widthFor(s, 3657.6, 100), 12.7);
});

test('at a joint wider than the grout the tile moves apart, and no tile is cut for it', () => {
  // Tile ends at 305 k. 6000 / 3657.6 asks for one joint. In the middle: k = 10 ends at 3050, so the strip runs from 3050 to 3062.7 and its middle is 3056.35.
  const { job } = putJoints(patio(), null, null, {}), [j, ...rest] = floor(job).movementJoints;
  assert.equal(rest.length, 0); assert.equal(j.runs, 'up'); assert.equal(j.sealant, 'sealant');
  // Parts of 3045 and less are up to 8 ft? No: 10 ft, so 1/2 in.
  near(j.width, 12.7); const ends = [2745, 3050].map(e => e + 12.7 / 2); assert.ok(ends.some(e => Math.abs(e - j.at) < 0.02), `${j.at}`);
  assert.equal(openJoints(job, floor(job)).size, 1);
  const before = pieces(patio()), after = pieces(job), edge = j.at - 6.35, right = after.filter(p => bounds([p.shape.outer]).x0 > edge);
  near(Math.min(...right.map(p => bounds([p.shape.outer]).x0)), edge + 12.7); assert.ok(right.filter(p => bounds([p.shape.outer]).x0 < edge + 13).every(p => p.area > 299.9 * 295 || p.cut));
  assert.ok(after.filter(p => Math.abs(bounds([p.shape.outer]).x1 - edge) < 0.02 || Math.abs(bounds([p.shape.outer]).x0 - edge - 12.7) < 0.02).every(p => { const b = bounds([p.shape.outer]); return Math.abs(b.x1 - b.x0 - 300) < 0.02; }), 'whole tile on both sides of the joint');
  // Only the last column gives way: 7.7 mm less. 19 columns of 305 reach 5795, the 20th had 5995 - 5800 = 195.
  const last = (list: typeof after) => { const x = Math.max(...list.map(p => bounds([p.shape.outer]).x1)), b = bounds([list.find(p => bounds([p.shape.outer]).x1 === x)!.shape.outer]); return b.x1 - b.x0; };
  near(last(before), 195); near(last(after), 187.3); assert.equal(cutBy(job, floor(job)), 0);
  assert.equal(new Set(after.map(p => p.tile)).size, after.length, 'no tile is counted twice'); assert.match(jointLine(job, floor(job)), /^one movement joint \(1 up\), 12\.7 mm wide; .*at the edges of the tile/);
  // The size of the cut at the right is told by the bar too, and asking for a balanced start gives alike cuts at both ends.
  const l = field(job), room = layerAreas(job, 'floor').get(l)!.room, box = closedUp(job, l, roomBox(room)!), r = repeatOf(job, l)!; near(cutAt(r, box, 'right'), 187.3); near(cutAt(r, box, 'left'), 300);
  const middle = jointsAlong(job, { ...job, layers: [{ ...l, origin: startFor(l, r, box, 0, 'joint') }] }), cuts = edgeCuts(middle, field(middle), layerAreas(middle, 'floor').get(field(middle))!.room, pieces(middle)).filter(c => !c.opening), size = (e: string) => cuts.find(c => c.end === e && (e === 'left' ? c.from[0] < 6 : c.from[0] > 5990))!.sizes[0];
  near(size('left'), size('right'), 0.1); assert.equal(openJoints(middle, floor(middle)).size, 1, 'the joint went along with the tile'); assert.notEqual(floor(middle).movementJoints[0].at, j.at);
});

test('joints on both sides of the start, and turned tile, stay whole at every joint', () => {
  for (const rotationDeg of [0, 90, 180, 270]) for (const origin of [[5, 5], [5000, 4000], [2300, 6500]] as [number, number][]) {
    const start = patio(10000, 8000, { rotationDeg, origin }); Object.assign(start.materials[0], { size: [400, 200] });
    const { job } = putJoints(start, null, null, {}), s = floor(job); assert.equal(s.movementJoints.length, openJoints(job, s).size, `${rotationDeg} ${origin}`);
    assert.ok(longest(s).every(n => n <= 3658.7)); assert.equal(movementProblems(job, s, null).filter(p => /runs|wide/.test(p)).length, 0);
    const list = pieces(job).map(p => ({ p, b: bounds([p.shape.outer]) }));
    for (const j of s.movementJoints) { const k = j.runs === 'up' ? ['x0', 'x1'] as const : ['y0', 'y1'] as const, beside = list.filter(({ b }) => Math.abs(b[k[1]] - j.at + j.width / 2) < 0.03 || Math.abs(b[k[0]] - j.at - j.width / 2) < 0.03);
      assert.ok(beside.length > 20); for (const { p, b } of beside) { const w = bounds([p.whole]); near(b[k[1]] - b[k[0]], w[k[1]] - w[k[0]], 0.03, `${rotationDeg} ${j.id}`); } }
    // Nothing overlaps or is lost: tile and joints fill the room.
    const { room } = layoutSurface(job, 'floor').layers[0]; assert.ok(list.reduce((n, x) => n + x.p.area, 0) < room.reduce((n, p) => n + (bounds([p.outer]).x1 - bounds([p.outer]).x0) * (bounds([p.outer]).y1 - bounds([p.outer]).y0), 0));
  }
});

test('half bond is cut in every other row only, herringbone straight through', () => {
  const bond = putJoints(patio(6000, 3000, { pattern: { type: 'running-bond', offset: 0.5 } }), null, null, {}).job; assert.equal(openJoints(bond, floor(bond)).size, 1); assert.equal(baysOf(bond, field(bond))![0].length, 2);
  // 10 rows: 5 meet the joint with halves. A half tile loses half a joint, so (300 - 5) / 2 is left on each side.
  const j = floor(bond).movementJoints[0], halves = pieces(bond).filter(p => { const b = bounds([p.shape.outer]); return p.cut && (Math.abs(b.x1 - j.at + 6.35) < 0.02 || Math.abs(b.x0 - j.at - 6.35) < 0.02) && b.y1 < 2990; });
  assert.ok(halves.length >= 8); for (const p of halves) { const b = bounds([p.shape.outer]); near(b.x1 - b.x0, 147.5); }
  const start = patio(6000, 3000, { pattern: { type: 'herringbone' } }); Object.assign(start.materials[0], { size: [100, 300] }); const bone = putJoints(start, null, null, {}).job; assert.equal(openJoints(bone, floor(bone)).size, 0); near(floor(bone).movementJoints[0].at, 3000); assert.match(jointLine(bone, floor(bone)), /cut through the tile, \d+ more cuts/);
});

test('a joint of the slab comes up through the tile, or moves to the nearest row with a warning', () => {
  const slab = { floor: [{ runs: 'up' as const, at: 2500, moves: false }] };
  const over = putJoints(patio(), null, null, { slab }).job, at = floor(over).movementJoints; assert.deepEqual(at.map(j => [j.id, j.slab?.at ?? null]), [['up-slab-1', 2500]]); assert.equal(at[0].at, 2500); assert.equal(openJoints(over, floor(over)).size, 0); assert.ok(cutBy(over, floor(over)) > 0);
  // The tile started at it: a row ends at 2500 - 6.35. Nothing is cut there any more.
  const started = putJoints(patio(), null, null, { slab, start: true }).job; assert.equal(floor(started).movementJoints[0].at, 2500); assert.equal(openJoints(started, floor(started)).size, 1); near(((field(started).origin[0] - 5) % 305 + 305) % 305, ((2500 - 6.35 - 305) % 305 + 305) % 305);
  // To the nearest row: 2440 ends the 8th tile, so the middle is 2446.35 and lies 53.65 beside the cut.
  const next = putJoints(patio(), null, null, { slab, saw: 'nearest' }); near(floor(next.job).movementJoints[0].at, 2446.35); assert.match(next.open.join(' '), /crack isolation membrane/);
  // A joint that moves is never put beside itself; moved by hand it is a problem.
  const moves = putJoints(patio(), null, null, { slab: { floor: [{ ...slab.floor[0], moves: true }] }, saw: 'nearest' }).job; assert.equal(floor(moves).movementJoints[0].at, 2500);
  const off = { ...moves, surfaces: [{ ...floor(moves), movementJoints: seated(moves, floor(moves), floor(moves).movementJoints) }] }; assert.match(movementProblems(off, floor(off), null).join(' '), /right over it/);
  // It stays when the tile moves, and short floors carry it too.
  const dragged = jointsAlong(started, { ...started, layers: [{ ...field(started), origin: [50, 50] }] }); assert.equal(floor(dragged).movementJoints[0].at, 2500);
  const small = putJoints(patio(2000, 2000), null, null, { slab: { floor: [{ runs: 'across', at: 900, moves: false }] } }).job; assert.equal(floor(small).movementJoints.length, 1); assert.deepEqual(jointed(small).map(s => s.id), ['floor']);
  assert.match(putJoints(patio(), null, null, { slab: { floor: [{ runs: 'up', at: 7000, moves: false }] } }).open.join(' '), /outside the floor/);
});

test('a joint that is too narrow is told, and one with a real profile is bought by length', () => {
  const thin = patio(); thin.surfaces[0].movementJoints = [{ id: 'a', runs: 'up', at: 3052.5, width: 5, sealant: 'sealant' }];
  assert.match(movementProblems(thin, floor(thin), null).join(' '), /5 mm wide\. Outdoors at least ≈ 9\.5 mm/); assert.doesNotMatch(movementProblems({ ...thin, surfaces: [{ ...floor(thin), outdoors: false }] }, { ...floor(thin), outdoors: false }, null).join(' '), /wide/);
  const c = catalogs, inside = patio(10000, 3000, {}, false), made = putJoints(inside, c, null, { profile: { product: 'schluter-dilex-bwb', finish: 'grey' } }), j = floor(made.job).movementJoints, m = made.job.materials.find(x => x.id === j[0].profile)!;
  assert.equal(j.length, 1); assert.equal(j[0].sealant, null); near(j[0].width, 9.525); assert.equal(m.product, 'schluter-dilex-bwb'); assert.ok(m.sku && m.thickness >= 7.7 && m.thickness <= 11.2, `${m.thickness}`); assert.match(made.said.join(' '), new RegExp(m.sku!));
  // 3000 mm across the floor, in pieces of 2500: two.
  const line = jobTakeoff(made.job).items.find(i => i.material.id === m.id)!; near(line.used, 3000, 1); assert.equal(line.packs, 2); assert.equal(jobTakeoff(made.job).gaps.filter(g => /sealant/i.test(g)).length, 0);
  // Another tile makes its height wrong; sealant again takes it off the list.
  const thick = { ...made.job, materials: made.job.materials.map((x, i) => i ? x : { ...x, thickness: 20 }) }; assert.match(movementProblems(thick, floor(thick), null).join(' '), /Choose the height/);
  const back = putJoints(made.job, c, null, { sealant: 'sealant' }).job; assert.ok(!back.materials.some(x => x.id === m.id)); assert.equal(floor(back).movementJoints[0].profile, undefined); near(floor(back).movementJoints[0].width, WIDTHS.indoors);
  for (const p of jointProfiles(c)) assert.ok(p.items.every(i => i.size?.[1] && i.thickness), p.id); assert.throws(() => putJoints(inside, c, null, { profile: { product: 'nothing' } }), /There is:/);
});

test('the largest cuts are found with joints in the floor, and running it again changes nothing', () => {
  const job = putJoints(patio(6000, 3000, { origin: [70, 40] }), null, null, {}).job, best = largestCuts(job, ['f'])!, next = jointsAlong(job, best.job), l = field(next), box = closedUp(next, l, roomBox(layerAreas(next, 'floor').get(l)!.room)!), r = repeatOf(next, l)!;
  near(cutAt(r, box, 'left'), cutAt(r, box, 'right'), 0.3); assert.ok(best.now >= best.was); assert.ok(best.now >= 95, `${best.now}`);
  const again = putJoints(next, null, null, {}).job; assert.deepEqual(putJoints(again, null, null, {}).job, again);
});

test('sheets say how to keep a joint, in Spanish too, and older files still open', () => {
  const slab = { floor: [{ runs: 'up' as const, at: 2500, moves: false }] };
  for (const wish of [{ slab }, { profile: { product: 'schluter-dilex-bwb' } }]) { const { job } = putJoints(patio(), catalogs, null, { ...wish, edges: true }), html = packageHtml(job, 'January 5, 2027'); assert.match(html, /Keep a movement joint|Set the profile/); assert.deepEqual(speak(html, job, 'es').left, []); assert.deepEqual(readJob(writeJob(job)), job); }
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v47.json', import.meta.url), 'utf8')); assert.equal(old.schemaVersion, 47); assert.ok(old.surfaces[0].movementJoints.length); assert.deepEqual(readJob(JSON.stringify(old)), { ...old, schemaVersion: SCHEMA_VERSION });
});
