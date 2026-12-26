// A patio with steps down to the lawn and a low wall with a cap: where they stand, how high the last step is where the patio falls along it, what may be laid on the cap, and the house behind it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { Box3, type Object3D } from 'three';
import { readCatalog } from '../src/core/catalog.ts';
import { bounds, ringArea } from '../src/core/geometry.ts';
import { HOUSE_WALLS, readJob, writeJob, type Job } from '../src/core/job.ts';
import { doorProblems } from '../src/core/doorways.ts';
import { cover } from '../src/core/lay.ts';
import { joinCatalog } from '../src/core/products.ts';
import { buildSpace, newShape, type Block, type Hole, type Room, type Steps, type WallName } from '../src/core/spaces.ts';
import { endsAtFloor, evenOut, flightProblems, flightsOf, risesOf } from '../src/core/stairs.ts';
import { floorsToStandOn, leadUp, placeIn, standIn, standsOut } from '../src/core/stand.ts';
import { startedJob } from '../src/core/starter.ts';
import { ideaLines, placesOf, suggest } from '../src/core/suggest.ts';
import { toRoom } from '../src/core/surface.ts';
import { inches } from '../src/core/units.ts';
import { buildScene } from '../src/view/scene.ts';
import { outdoors } from '../src/view/shell.ts';
import { yardOf } from '../src/view/yard.ts';

const near = (a: number, b: number, by = 0.5, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`), FALL = 0.02 * inches(168);
/** 20 x 14 ft, falling 2%, with its low edge at 0. */
const patio = (turnDeg = 0, more: Partial<Room> = {}): Job => ({ ...startedJob('t', 'T', 'in'), surfaces: buildSpace({ name: 'Patio', place: { x: 300, y: 200, z: 0, turnDeg }, shape: { ...newShape('room', 'in') as Room, width: inches(240), depth: inches(168), outdoors: true, fall: 2, ...more } }).surfaces });
const two = { ...newShape('steps', 'in') as Steps, width: inches(72), count: 2, rise: inches(6.5), tread: inches(14), fall: 2 }, wallShape = (width = 156): Block => ({ ...newShape('block', 'in') as Block, width: inches(width), depth: inches(12), height: inches(24), faces: { front: false, back: false, left: false, right: false, top: true } });
function withSteps(job: Job, wall: WallName, across: number | null = null, s = two): Job {
  const { place, problem } = leadUp(job, { floor: 'patio-floor', wall, across }, s); assert.equal(problem, null); return { ...job, surfaces: [...job.surfaces, ...buildSpace({ name: 'Steps', place: place!, shape: s }).surfaces] };
}
function withWall(job: Job, wall: WallName, s = wallShape()) {
  const stand = { floor: 'patio-floor', wall, across: null }, { place, problem } = placeIn(job, stand, s); assert.equal(problem, null);
  const r = standIn(job, stand, s, place!, buildSpace({ name: 'Seat wall', place: place!, shape: s }).surfaces, true); assert.deepEqual(r.problems, []); return { job: { ...job, surfaces: r.surfaces }, notes: r.notes.join(' ') };
}
const laid = (job: Job): Job => job.surfaces.reduce((j, s) => cover(j, s, j.materials.find(m => m.id === 'sand-matte-12x12')!, { grout: 'grout-grey', joint: 3 }).job, job);

test('steps lead up to the low side of a patio and make one flight with it, whichever way it is turned', () => {
  for (const turn of [0, 90, -37]) {
    const job = withSteps(patio(turn), 'front'), [f] = flightsOf(job); assert.equal(f.steps.length, 2); assert.equal(f.steps[1].tread?.surface.id, 'patio-floor'); assert.equal(endsAtFloor(f)?.id, 'patio-floor');
    for (const v of risesOf(job, f).bare) near(v, inches(6.5)); near(Math.min(...job.surfaces.flatMap(s => s.outline.map(p => toRoom(s, p)[2]))), -inches(13));
    // The tile of the patio counts for the last step: only the first one gets higher by it.
    const done = laid(job), r = risesOf(done, flightsOf(done)[0]); near(r.now[1], inches(6.5)); assert.ok(r.now[0] > inches(6.75)); assert.match(evenOut(done, flightsOf(done)[0]).join(), r.spread > inches(3 / 8) + 0.05 ? /foot/ : /^$/);
  }
});

test('steps at the side of a patio that falls: the last rise is not the same at both ends, and that is said', () => {
  const job = withSteps(patio(), 'right', inches(84)), up = leadUp(patio(), { floor: 'patio-floor', wall: 'right', across: inches(84) }, two), [f] = flightsOf(job); assert.match(up.notes.join(), /falls .* along these steps/); assert.equal(f.steps[1].tread?.surface.id, 'patio-floor');
  const done = laid(job), said = flightProblems(done, flightsOf(done)[0]).join(' '); assert.match(said, /high at one end and .* at the other, because Patio floor falls along it/); near(risesOf(done, flightsOf(done)[0]).now[1], inches(6.5));
  const level = laid(withSteps(patio(0, { fall: 0 }), 'right')); assert.doesNotMatch(flightProblems(level, flightsOf(level)[0]).join(), /at one end/);
  assert.match(leadUp(patio(), { floor: 'patio-floor', wall: 'right', across: null }, { ...two, landing: 900 }).problem!, /is the landing/); assert.match(leadUp(patio(), { floor: 'patio-floor', wall: 'right', across: null }, { ...two, width: inches(200) }).problem!, /do not fit/); assert.match(leadUp(patio(), { floor: 'x', wall: 'right', across: null }, two).problem!, /no floor/);
});

test('a low wall stands on a patio that falls, level on top, outdoors as the patio is, and the tile ends at it', () => {
  const { job, notes } = withWall(patio(), 'left'), top = job.surfaces.find(s => s.id === 'seat-wall-top')!, floor = job.surfaces.find(s => s.id === 'patio-floor')!; assert.equal(top.outdoors, true); assert.equal(top.place.tiltDeg, 0);
  const foot = 0.02 * inches(6); near(top.place.z, foot + inches(24), 1, 'measured from the lowest place under it'); assert.match(notes, /Its top is level, 24 in above the lowest place/);
  near(ringArea(floor.outline) / ringArea(patio().surfaces[0].outline), 1 - 156 * 12 / (240 * 168), 0.001); assert.deepEqual(readJob(writeJob(job)).surfaces.length, 2);
  // A tub or shower needs a level floor.
  assert.match(placeIn(patio(), { floor: 'patio-floor', wall: 'back', across: null }, { ...newShape('tub', 'in'), width: inches(60), depth: inches(32) } as never).problem!, /not level/);
  assert.equal(floorsToStandOn({ ...patio(), surfaces: patio().surfaces.map(s => ({ ...s, outdoors: false })) }).length, 0, 'indoors a floor that falls is a pan or a ramp');
});

test('what is put on a patio by hand is outdoors too, and does not bring the job into a room', () => {
  const job = patio(), at = (x: number) => buildSpace({ name: 'Wall', place: { x, y: -900, z: 0, turnDeg: 0 }, shape: { ...wallShape(48), faces: { front: true, back: true, left: true, right: true, top: true } } }).surfaces;
  assert.ok(at(1500).every(s => !s.outdoors)); assert.ok(standsOut(job, at(1500)).every(s => s.outdoors)); assert.ok(standsOut(job, at(30000)).every(s => !s.outdoors), 'not beside it');
  assert.equal(outdoors({ ...job, surfaces: [...job.surfaces, ...at(1500)] }), true); assert.equal(outdoors({ ...job, surfaces: [...job.surfaces, ...at(30000)] }), false);
  const far = at(30000); assert.equal(standsOut(job, far), far, 'nothing to say when nothing changed');
  const inside = { ...job, surfaces: job.surfaces.map(s => ({ ...s, outdoors: false })) }; assert.ok(standsOut(inside, at(1500)).every(s => !s.outdoors));
});

test('the house stands behind the patio, with its door where the doorway is drawn, and not at the top of the steps', () => {
  const door: Hole = { type: 'door', wall: 'back', across: inches(24), width: inches(36), next: 'wood', lower: -inches(2) } as Hole;
  for (const wall of ['front', 'right', 'left'] as const) {
    const y = yardOf(withSteps(patio(), wall))!; near(y.house.q, 200, 2, wall); assert.equal(y.turnDeg, 0); assert.equal(y.front, false); assert.ok(y.door && !y.door.entry); assert.equal(y.seen, wall === 'right' ? 1 : wall === 'left' ? -1 : 0); near(y.house.floor, FALL, 1);
  }
  const y = yardOf(withSteps(patio(0, { holes: [door] }), 'front'))!; near(y.door!.at, 300 + inches(24), 3); near(y.door!.width, inches(36)); assert.equal(y.door!.entry, true); near(y.house.floor, FALL + inches(2), 1, 'the floor inside is a step higher');
  const left = yardOf(patio(0, { fall: 0, holes: [{ ...door, wall: 'left' }] }))!; assert.equal(left.turnDeg, 90); assert.equal(yardOf({ ...withSteps(patio(), 'front'), surfaces: withSteps(patio(), 'front').surfaces.map(s => s.type === 'floor' ? { ...s, name: s.name.replace('Patio', 'Front porch') } : s) })!.front, true, 'a porch still has its front door');
});

test('siding, brick, stucco and stone, in a color of their own; an older job has siding', () => {
  const box = (o: Object3D) => { o.updateMatrixWorld(true); const b = new Box3().setFromObject(o); return { z0: b.min.y * 1000, z1: b.max.y * 1000, y0: -b.max.z * 1000 }; };
  for (const wall of HOUSE_WALLS) {
    const job: Job = { ...patio(), room: { paint: '#ebe8e1', floor: 'oak', ceiling: null, house: { wall, ...wall === 'stucco' ? { color: '#aabbcc' } : {} } } }, again = readJob(writeJob(job)); assert.deepEqual(again.room, job.room);
    const names = buildScene(again).scene.children.filter(o => o.name.startsWith('yard-house/')), own = names.filter(o => o.name.startsWith(`yard-house/${wall}`)); assert.ok(own.length, wall); assert.equal(names.some(o => /siding/.test(o.name)), wall === 'siding');
    for (const o of own) assert.ok(box(o).y0 > 200 - 20, 'nothing of it stands out over the patio'); if (wall === 'stucco') assert.equal(yardOf(again)!.skin.color, '#aabbcc');
  }
  assert.equal(yardOf(patio())!.skin.wall, 'siding'); assert.throws(() => readJob(writeJob({ ...patio(), room: { paint: '#ebe8e1', floor: 'oak', ceiling: null, house: { wall: 'straw' as never } } })));
});

test('a wall with only its cap tiled is drawn whole under it; a box tiled all round is not drawn twice', () => {
  const { job } = withWall(patio(), 'left'), y = yardOf(job)!; assert.equal(y.low.length, 1); near(y.low[0].top, job.surfaces.at(-1)!.place.z); const b = bounds(y.low.map(l => l.ring)); near(b.x1 - b.x0, inches(12)); assert.equal(buildScene(job).scene.children.filter(o => o.name.startsWith('yard-low/')).length, 1);
  const all = withWall(patio(), 'left', { ...wallShape(), faces: { front: true, back: true, left: true, right: true, top: true } }).job; assert.equal(yardOf(all)!.low.length, 0);
  assert.equal(yardOf(withSteps(patio(), 'front'))!.low.length, 0);
});

test('suggested designs for a patio with steps and a wall are for outdoors, cap included', () => {
  const at = (p: string) => new URL(p, import.meta.url), c = joinCatalog(readdirSync(at('../src/catalog')).map(f => readCatalog(JSON.parse(readFileSync(at(`../src/catalog/${f}`), 'utf8'))))), whole = withWall(withSteps(patio(), 'front'), 'left').job, plain = withWall(patio(), 'left').job;
  const p = placesOf(whole); assert.equal(p.setting, 'steps'); assert.deepEqual(p.places.floor?.map(s => s.id), ['patio-floor'], 'the patio is no tread'); assert.deepEqual(p.places.tread?.map(s => s.id).sort(), ['seat-wall-top', 'steps-tread-1']);
  assert.equal(placesOf(plain).setting, 'patio');
  for (const job of [whole, plain]) { const ideas = [...suggest(job, c, {})]; assert.ok(ideas.length >= 3); for (const i of ideas) { assert.ok(ideaLines(i).length); for (const x of i.chosen) { assert.equal(x.tile.exterior, 'yes', x.tile.name); } const done = new Set(i.job.layers.map(l => l.surface)); assert.ok(job.surfaces.every(s => done.has(s.id)), i.id); } }
});

test('where the floor of the house lies higher than the patio, the sill of its door is asked for and no reducer', () => {
  const door = { type: 'door', wall: 'back', across: inches(24), width: inches(36), next: 'wood', lower: -inches(2) } as Hole, out = laid(patio(0, { holes: [door] })), said = (job: Job) => doorProblems(job, job.surfaces[0]).join(' ');
  assert.match(said(out), /which sill or threshold it meets/); assert.doesNotMatch(said(out), /reducer|thicker build-up/); assert.match(said({ ...out, surfaces: out.surfaces.map(s => ({ ...s, outdoors: false })) }), /reducer/);
});
