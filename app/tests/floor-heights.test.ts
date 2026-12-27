// How high a new floor comes over the old one: in doorways, in `floor_ready` and on the installer's sheets, with mat, self-leveler and a sloped bed counted. The room is a mudroom of 7 ft 2 in by 10 ft 6 in on a slab, with 12 x 24 porcelain.
import test from 'node:test';
import assert from 'node:assert/strict';
import { assemble, startBuild } from '../src/core/assembly.ts';
import { doorProblems, doorsOf, keepDoors, lowerBy, needOf, setTransitions } from '../src/core/doorways.ts';
import { drainNotes } from '../src/core/floorDrain.ts';
import { findings } from '../src/core/findings.ts';
import { rect } from '../src/core/geometry.ts';
import { readJob, writeJob, type Job, type Opening, type Prep } from '../src/core/job.ts';
import { gridOf, layerWords, lowSpotOf, pourOn, prepLine, prepSteps, prepSums, riseOf, spotBags, startPrep, withLowSpot, withPrep, withReading } from '../src/core/prep.ts';
import { buildSpace, newShape, type Hole, type Room } from '../src/core/spaces.ts';
import { startedJob } from '../src/core/starter.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { formatCut, inches, SQFT_MM2 } from '../src/core/units.ts';
import { packageHtml } from '../src/install/package.ts';
import { speak } from '../src/install/spanish.ts';
import { footed } from '../server/say.ts';
import { layTile, setDoors } from '../server/tools.ts';
import { catalog } from '../server/catalog.ts';

const all = catalog(), cut = (mm: number) => formatCut(mm, 'in'), kept = (job: Job) => { assert.deepEqual(readJob(writeJob(job)), job); return job; };
const door = (wall: Hole['wall'], across: number, width: number, more: Partial<Hole>): Hole => ({ type: 'door', wall, across: inches(across), up: 0, width: inches(width), height: inches(80), depth: 0, ...more });
/** Tile 3/8 in thick in 1/8 in of mortar, a door to the garage in front and one to the kitchen at the left. */
function bare(): Job {
  const { surfaces, problems } = buildSpace({ name: 'Mudroom', place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: { ...newShape('room', 'in') as Room, width: inches(86), depth: inches(126), holes: [door('front', 25, 36, { next: 'concrete' }), door('left', 47, 32, { next: 'wood' })] } }); assert.deepEqual(problems, []);
  const start = startedJob('t', 'T', 'in'), tile = start.materials.find(m => m.name.includes('12 x 24'))!;
  return layTile({ ...start, surfaces, materials: start.materials.map(m => m === tile ? { ...m, thickness: inches(3 / 8) } : m) }, { surfaces: 'all', tile: tile.id }).job;
}
const built = (job: Job) => assemble(job, all, { ...startBuild(job), system: 'schluter', floor: 'concrete' }).job;
const floor = (job: Job) => job.surfaces[0], by = (job: Job, i: number) => doorsOf(floor(job))[i], KITCHEN = (job: Job) => doorsOf(floor(job)).findIndex(x => x.door.next === 'wood'), GARAGE = (job: Job) => doorsOf(floor(job)).findIndex(x => x.door.next === 'concrete');
const say = (job: Job, i: number, more: object) => setDoors(job, [{ surface: floor(job).id, door: by(job, i).door.id, ...more }]);
/** The drain of the trial: 44 in from the left and 111 in up, 2% from the walls on a bed 1 1/4 in thick at the drain. */
const drained = (job: Job): Job => { const drain: Opening = { id: 'drain', name: 'Floor drain', type: 'drain', outline: rect(inches(42), inches(109), inches(4), inches(4)), falls: { percent: 2, reach: null, made: 'bed', low: inches(1.25) } }; return { ...job, surfaces: job.surfaces.map((s, i) => i ? s : { ...s, openings: [drain] }) }; };
const slab = (job: Job, more: Partial<Prep> = {}): Job => withPrep(job, { ...startPrep(job, floor(job)), base: 'slab', ...more });
/** Heights with a dip of 3/8 in in the middle and level along the walls. */
const read = (job: Job): Job => { let p = job.prep![0]; const g = gridOf(floor(job), p); g.ys.forEach((y, r) => g.xs.forEach((x, c) => { p = withReading(p, [x, y], inches(36 + (r === 2 && c === 2 ? 3 / 8 : 0))); })); return withPrep(job, p); };
const wrong = (job: Job) => findings(job, floor(job)).wrong, check = (job: Job, id: string) => prepSums(job)[0].checks.find(c => c.id === id);

test('the mat and its mortar count at a door: 3/8 + 1/8 + 1/8 + 1/16 is 11/16 in', () => {
  const job = built(bare()), r = riseOf(job, floor(job))!; assert.equal(cut(riseOf(bare(), floor(bare()))!.over), '1/2 in');
  assert.equal(cut(r.over), '11/16 in'); assert.equal(layerWords(job, r.layers), 'tile 3/8 in, mortar 1/8 in, mat 1/8 in, mortar under it about 1/16 in');
  const next = kept(setTransitions(say(job, GARAGE(job), { lower: '11/16 in' }).job, all).job), d = by(next, GARAGE(next)).door;
  assert.ok(d.profile, 'bare concrete at the foot of the new floor takes a profile'); assert.doesNotMatch(doorProblems(next, floor(next)).join(), /step down/);
  const deep = say(job, GARAGE(job), { lower: '4 in' }).job; assert.match(doorProblems(deep, floor(deep)).join(), /4 in lower, more than the 11\/16 in that tile, mortar and mat take up, so it is a step down/);
});

test('a floor past the door may be given by its height over the bare slab', () => {
  const job = built(bare()), { job: next, said } = say(job, KITCHEN(job), { over_slab: '3/4 in' }), d = by(next, KITCHEN(next)).door; assert.equal(cut(-d.lower!), '1/16 in'); assert.equal(needOf(d), 'level');
  assert.match(said.join(), /the face of the new tile stands 11\/16 in over the bare floor \(tile 3\/8 in, .*\), and the next floor 3\/4 in, so that floor is 1\/16 in higher/);
  assert.equal(by(say(job, GARAGE(job), { over_slab: 0 }).job, GARAGE(job)).door.lower, inches(11 / 16)); assert.match(say(bare(), 0, { next: 'wood', over_slab: '3/4 in' }).said.join(), /again after build_up/);
  assert.throws(() => say(job, 0, { over_slab: '3/4 in', lower: 0 }), /not both/); assert.throws(() => say(job, 0, { next: 'outside', over_slab: '3/4 in' }), /not for a door to the outside/);
  assert.throws(() => say({ ...job, layers: [] }, 0, { over_slab: '3/4 in' }), /Lay the tile first/); assert.equal(lowerBy({ ...job, layers: [] }, floor(job), by(job, 0), 10), null);
});

test('a sloped bed lifts the floor: the doors follow, are a problem with their numbers, and come back without it', () => {
  const flat = setTransitions(say(built(bare()), 0, {}).job, all).job, said = setTransitions(say(say(flat, KITCHEN(flat), { over_slab: '3/4 in' }).job, GARAGE(flat), { over_slab: 0 }).job, all).job; assert.ok(by(said, KITCHEN(said)).door.profile);
  // Farthest corner: (44, 111) in = 119.4 in, 2% of it 2.388 in; with 1 1/4 in that is 3 5/8 in at the walls, and 4 5/16 in with the 11/16 in above.
  const up = drained(said), moved = keepDoors(said, up), job = kept(moved.job), k = by(job, KITCHEN(job)).door; assert.equal(cut(riseOf(job, floor(job))!.over), '4 5/16 in'); assert.equal(cut(k.lower!), '3 9/16 in'); assert.equal(k.profile, null);
  assert.match(moved.said.join('\n'), /now stands 4 5\/16 in over the bare floor, before it was 11\/16 in\. The next floor was wood, 1\/16 in higher; it is now wood, 3 9\/16 in lower\. Its transition no longer fits/);
  const text = wrong(job).join('\n'); assert.match(text, /3 9\/16 in lower, more than the 11\/16 in that tile, mortar and mat take up, .*The new tile stands 4 5\/16 in over the bare floor there, 3 5\/8 in of it sloped mortar bed/); assert.match(text, /4 5\/16 in lower, more than/); assert.match(jobTakeoff(job).gaps.join(), /No transition chosen for/);
  assert.equal(keepDoors(job, job).said.length, 0); const back = keepDoors(job, { ...job, surfaces: job.surfaces.map((s, i) => i ? s : { ...s, openings: [] }) }).job; assert.equal(cut(-by(back, KITCHEN(back)).door.lower!), '1/16 in');
  // Drawn in the app, where nothing moves the doors: the numbers to compare are said.
  assert.match(drainNotes(up, floor(up), null).unsure.join(), /4 5\/16 in over the bare floor\. The next floor is down as wood, 1\/16 in higher, which puts it 4 3\/8 in over the bare floor/); assert.doesNotMatch(drainNotes(job, floor(job), null).unsure.join(), /Measure whether/);
});

test('a decision that no strip is needed does not outlive the height it was made for, and a first build-up only points at it', () => {
  const start = built(bare()), plain = say(start, KITCHEN(start), { over_slab: '3/4 in', transition: 'none' }).job, job = keepDoors(plain, drained(plain)).job; assert.equal(by(job, KITCHEN(job)).door.plain, false);
  const early = say(bare(), KITCHEN(bare()), { lower: '-1/4 in' }).job, after = keepDoors(early, built(early)); assert.equal(by(after.job, KITCHEN(early)).door.lower, -inches(1 / 4)); assert.match(after.said.join(), /lifts it by 3\/16 in, to 11\/16 in over the bare floor/);
});

test('floor_ready states the raised height, and leveler under a sloped bed is a thing to settle', () => {
  const poured = pourOn(read(slab(built(bare()))), all, floor(bare()).id), job = kept(drained(poured)), id = floor(job).id;
  assert.match(check(poured, 'higher')!.says, /^By 11\/16 in at its highest spot and up to 1 1\/16 in at its lowest, all layers counted/); assert.equal(check(poured, 'needless'), undefined); assert.equal(cut(riseOf(poured, floor(poured), [0, 0])!.over), '11/16 in');
  assert.match(check(job, 'higher')!.says, /^By 4 5\/16 in at the edge and 1 15\/16 in at the drain/); assert.equal(cut(riseOf(job, floor(job))!.over), '4 5/16 in', 'leveler is not counted on top of the bed');
  assert.equal(check(job, 'needless')!.state, 'fix'); assert.match(wrong(job).join(), /not for sloped surfaces that require drainage/); assert.match(jobTakeoff(job).gaps.join(), /Self-leveler and a sloped mortar bed are both counted/); assert.ok(id);
  assert.deepEqual(all.products.find(p => p.id === 'custom-levelquik-rs')!.facts.find(f => f.label === 'Not for')!.value, 'sloped surfaces that require drainage'); assert.doesNotMatch(prepSteps(job, prepSums(job)[0]).join(), /LevelQuik/);
});

test('one low spot as said is held against the limit at once, with bags only as a range for a known area', () => {
  const start = slab(built(bare()), { cracks: 'still' }), job = kept(withLowSpot(start, floor(start), { deep: inches(3 / 8), over: 3048, area: null })), flat = check(job, 'flat')!;
  assert.equal(flat.state, 'fix'); assert.match(flat.says, /^A low spot of 3\/8 in over 120 in was named; your limit there is 1\/8 in\. .*ANSI A108\.02.* measure how long and wide/); assert.match(wrong(job).join(), /Not flat enough/); assert.doesNotMatch(footed(job), /Leveler for that spot/);
  assert.equal(job.parts.filter(p => p.counts?.by === 'leveler').length, 0, 'nothing is bought on a word');
  // 40 sq ft x 3/8 in = 1.25 cu ft, with 10% waste 1.375; one bag fills 0.475 cu ft: 2.9, so 3, and a third of it 0.96, so 1.
  const wide = withLowSpot(job, floor(job), { deep: inches(3 / 8), over: 3048, area: 40 * SQFT_MM2 }), n = spotBags(wide, all, lowSpotOf(wide, floor(wide))!)!; assert.deepEqual([n.least, n.most], [1, 3]); assert.match(footed(wide), /1 to 3 bags of LevelQuik RS/); assert.equal(wide.notes.split('\n').length, 1);
  assert.equal(withLowSpot(wide, floor(wide), null).notes, ''); assert.equal(check(withLowSpot(job, floor(job), { deep: inches(1 / 16), over: 3048, area: null }), 'flat')!.state, 'ask'); assert.match(check(read(job), 'flat')!.says, /dip along/, 'heights take its place');
});

test('what is open comes first, and a slab hears nothing of joists or of a room below', () => {
  const job = slab(built(bare()), { cracks: 'still' }), x = prepSums(job)[0]; assert.equal(prepLine(x), 'Not ready yet; still to look at: the crack in the slab; heights not taken; moisture test not done; 1 more point'); assert.deepEqual(x.checks.slice(0, 3).map(c => c.id), ['cracks', 'flat', 'moisture']);
  const text = footed(pourOn(read(job), all, floor(job).id)); assert.doesNotMatch(text, /joist|lumber|Subfloors|room below|\?\./i); assert.match(text, /Flatness: your own limits/); assert.match(text, /or it runs out of the room/);
  const wood = withPrep(built(bare()), { ...startPrep(bare(), floor(bare())), base: 'wood' }); assert.match(footed(wood), /Table R502/); assert.match(prepSteps(pourOn(read(wood), all, floor(wood).id), prepSums(pourOn(read(wood), all, floor(wood).id))[0]).join(), /room below/);
});

test('the installer reads the same heights, in English and in Spanish', () => {
  const base = slab(built(bare()), { cracks: 'still' }), said = say(base, KITCHEN(base), { over_slab: '3/4 in' }).job, spot = withLowSpot(said, floor(said), { deep: inches(3 / 8), over: 3048, area: null }), poured = pourOn(read(said), all, floor(said).id), bed = keepDoors(poured, drained(poured)).job;
  assert.match(packageHtml(said, 'December 27, 2026'), /New floor over the bare one<\/td><td>11\/16 in: tile 3\/8 in, mortar 1\/8 in, mat 1\/8 in/);
  for (const job of [said, spot, poured, bed]) { const { html, left } = speak(packageHtml(job, 'December 27, 2026'), job, 'es'); assert.deepEqual(left, []); if (job === poured) assert.doesNotMatch(html, /al cuarto de abajo/); }
});
