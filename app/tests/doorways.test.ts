// Doorways of a floor: where they lie, which profile goes with the floors on both sides, what is bought and written for the setter, and that they stay put when the floor changes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { materialWarnings, openProblems } from '../src/core/checks.ts';
import { doorProblems, doorsOf, isOpen, needOf, newDoorway, offersFor, putDoor, setTransition, setTransitions } from '../src/core/doorways.ts';
import { allDoors, needsJoint, sealantAt } from '../src/core/edges.ts';
import { readJob, writeJob, type Doorway, type Job } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { newPlanRoom, planSurfaces } from '../src/core/plan.ts';
import { workIn } from '../src/core/price.ts';
import { edgeAt, meetings, reshape, sidesOf, withEdge } from '../src/core/sides.ts';
import { buildSpace, newShape, type Hole, type Room } from '../src/core/spaces.ts';
import { newMaterial, startedJob } from '../src/core/starter.ts';
import { surfaceMark } from '../src/core/marks.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { inches } from '../src/core/units.ts';
import { packageHtml } from '../src/install/package.ts';
import { speak } from '../src/install/spanish.ts';
import { area, bounds } from '../src/core/geometry.ts';
import { buildScene } from '../src/view/scene.ts';
import { shellOf } from '../src/view/shell.ts';
import { layTile, setBehind, setDoors } from '../server/tools.ts';
import { catalog } from '../server/catalog.ts';

const all = catalog(), near = (a: number, b: number, by = 0.05, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} for ${b}`);
const door = (wall: Hole['wall'], across: number, width: number, more: Partial<Hole> = {}): Hole => ({ type: 'door', wall, across: inches(across), up: 0, width: inches(width), height: inches(80), depth: 0, ...more });
/** A laundry floor of 8 by 10 ft: a door to wood that is 1/4 in lower, and one to a hall where the tile goes on. */
const TWO = [door('front', 12, 36, { next: 'wood', lower: inches(1 / 4) }), door('back', 24, 32, { next: 'tile' })];
function room(holes: Hole[] = TWO, { thick = 3 / 8, laid = true, patch = {} as Partial<Room> } = {}): Job {
  const { surfaces, problems } = buildSpace({ name: 'Laundry', place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: { ...newShape('room', 'in') as Room, width: inches(96), depth: inches(120), holes, ...patch } }); assert.deepEqual(problems, []);
  const start = startedJob('t', 'T', 'in'), tile = start.materials.find(m => m.name.includes('12 x 24'))!, job: Job = { ...start, surfaces, materials: start.materials.map(m => m === tile ? { ...m, thickness: inches(thick) } : m) };
  return laid ? layTile(job, { surfaces: 'all', tile: tile.id }).job : job;
}
const only = (job: Job, i = 0) => doorsOf(job.surfaces[0])[i].door, change = (job: Job, patch: Partial<Doorway>, i = 0): Job => { const x = doorsOf(job.surfaces[0])[i]; return { ...job, surfaces: [putDoor(job.surfaces[0], x, { side: x.side.side, door: { ...x.door, ...patch } }), ...job.surfaces.slice(1)] }; };
const strips = (job: Job) => jobTakeoff(job).items.filter(p => p.unit === 'length');

test('a door of a room without tiled walls lies in its floor, measured from the left seen from inside', () => {
  const job = room(), [a, b] = doorsOf(job.surfaces[0]);
  assert.equal(job.surfaces.length, 1); assert.deepEqual(job.surfaces[0].openings, []);
  // The front side runs from the left front corner to the right one, 96 in; from inside its left end is the right front corner: 96 - 12 - 36 = 48.
  assert.equal(a.side.side, 0); near(a.door.from, inches(48)); near(a.door.width, inches(36)); assert.equal(a.door.next, 'wood');
  assert.equal(b.side.side, 2); near(b.door.from, inches(96 - 24 - 32)); assert.equal(needOf(b.door), 'none');
  assert.deepEqual(readJob(writeJob(job)).surfaces, job.surfaces);
  const far = buildSpace({ name: 'L', place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: { ...newShape('room', 'in') as Room, width: inches(96), depth: inches(120), holes: [door('front', 70, 36)] } }); assert.match(far.problems.join(), /Door runs past the end of the front wall/);
});

test('a door in a tiled wall is a hole in that wall and a way out of the floor', () => {
  const job = room([door('back', 24, 32)], { laid: false, patch: { walls: { back: true, left: false, right: false, front: false }, height: inches(96) } }), wall = job.surfaces.find(s => s.type === 'wall')!;
  assert.equal(wall.openings.length, 1); const [x] = doorsOf(job.surfaces[0]), y = wall.openings[0].outline.map(p => p[0]);
  // The same place from both: the wall starts at the left end of the floor's back side.
  near(x.side.length - x.door.from - x.door.width, Math.min(...y)); near(x.side.length - x.door.from, Math.max(...y));
});

test('tile 3/8 in thick beside wood 1/4 in lower takes RENO-U 10 mm high, one stick, cut 36 in', () => {
  const start = room(), open = doorProblems(start, start.surfaces[0]);
  assert.equal(open.length, 1); assert.match(open[0], /^Door 1 \(side 1 to 2\): no transition chosen where the tile meets wood, 1\/4 in lower/); assert.ok(openProblems(start, start.surfaces[0], null, []).includes(open[0])); assert.match(jobTakeoff(start).gaps.join(' '), /No transition chosen for Laundry floor, Door 1\./);
  const { job, said, open: left } = setTransitions(start, all); assert.equal(said.length, 1); assert.deepEqual(left, []);
  const [p] = strips(job); assert.equal(strips(job).length, 1); assert.equal(p.material.sku, 'AEU 100'); assert.equal(p.material.thickness, 10); near(p.used, 914.4); assert.equal(p.need, 1); near(p.material.size[0], 2500);
  assert.deepEqual(p.layers, ['Laundry floor, Door 1']); assert.deepEqual(doorProblems(job, job.surfaces[0]), []); assert.deepEqual(jobTakeoff(job).gaps.filter(g => /transition/.test(g)), []);
  near(workIn(job).trim - workIn(start).trim, 914.4, 0.05, 'trim that is paid for');
  assert.equal(setTransitions(job, all).job, job, 'nothing left to do');
});

test('sticks are counted whole: three doors of 36 in take two of 8 ft 2 in', () => {
  const w = { next: 'wood', lower: inches(1 / 4) } as const, { job } = setTransitions(room([door('front', 12, 36, w), door('left', 12, 36, w), door('right', 12, 36, w)]), all), [p] = strips(job);
  near(p.used, 3 * 914.4); assert.equal(p.need, 2); assert.equal(p.layers.length, 3); // two of 914.4 leave 671 of the first stick
});

test('each floor past the door gets the profile its maker made for it, in the height of the tile', () => {
  const item = (next: Doorway['next'], lower: number, thick = 3 / 8) => { const job = room([door('front', 12, 36, { next, lower: inches(lower) })], { thick }), o = offersFor(job, all, job.surfaces[0], only(job))[0]; return o ? `${o.product.id} ${o.item.sku}` : null; };
  assert.equal(item('carpet', 1 / 4), 'schluter-reno-tk-anodized AETK 100'); assert.equal(item('concrete', 1 / 2), 'schluter-reno-u-anodized AEU 100'); assert.equal(item('wood', 0), 'schluter-deco-anodized AE 100 D');
  assert.equal(item('vinyl', 1 / 4, 1 / 2), 'schluter-reno-u-anodized AEU 125'); // 1/2 in is 12.7 mm, and up to 0.3 under the tile is let through, as for other trim
  assert.equal(item('wood', -1 / 4), null); assert.equal(item('wood', 1), null, '1 in is more than 3/8 in tile and 1/8 in mortar'); assert.equal(item('tile', 0), null); assert.equal(item('tile', 1 / 4), 'schluter-reno-u-anodized AEU 100');
});

test('what is not known or cannot be covered is said, and what the user decides stays', () => {
  const say = (more: Partial<Hole>) => { const job = room([door('front', 12, 36, more)]); return doorProblems(job, job.surfaces[0]).join('|'); };
  assert.match(say({}), /nobody has said what floor is on the other side/); assert.match(say({ next: 'wood' }), /nobody has said how much higher or lower/);
  assert.match(say({ next: 'wood', lower: -inches(1 / 4) }), /1\/4 in higher than the tile, and no profile of the catalog is made to go up from tile/); assert.match(say({ next: 'concrete', lower: inches(1) }), /1 in lower, more than the 1\/2 in that tile and mortar take up/);
  const plain = change(room(), { plain: true }); assert.deepEqual(doorProblems(plain, plain.surfaces[0]), []); assert.equal(strips(setTransitions(plain, all).job).length, 0);
  assert.deepEqual(doorProblems(room([door('front', 12, 36)], { laid: false }), room().surfaces[0]).length, 0, 'nothing is asked while no tile is laid');
});

test('another finish can be chosen, and a profile follows tile of another thickness', () => {
  const brushed = setTransition(room(), all, 'laundry-floor', 'door-1', { product: 'schluter-reno-u-metal', finish: 'Brushed stainless steel 304' }).job; assert.equal(strips(brushed)[0].material.sku, 'EBU 100');
  const other = setTransition(brushed, all, 'laundry-floor', 'door-1', { product: 'schluter-reno-ramp' }).job; assert.equal(strips(other).length, 1); assert.equal(other.materials.filter(m => m.type === 'strip').length, 1, 'the first one left the job');
  const id = brushed.layers[0].type === 'field' ? brushed.layers[0].material : '', thick = { ...brushed, materials: brushed.materials.map(m => m.id === id ? { ...m, thickness: inches(5 / 8) } : m) };
  assert.match(doorProblems(thick, thick.surfaces[0]).join(), /is ≈ 13\/32 in high and the tile is 5\/8 in thick/);
  assert.equal(strips(setTransitions(thick, all).job)[0].material.sku, 'EBU 175'); // 15.875 mm: 15 is under it, 17.5 is the next
  const carpet = change(brushed, { next: 'carpet' }); assert.deepEqual(doorProblems(carpet, carpet.surfaces[0]), [], 'RENO-U may go to carpet too');
  const level = change(brushed, { lower: 0 }); assert.match(doorProblems(level, level.surfaces[0]).join(), /is not the profile for wood, level with the tile/);
});

test('sealant stops at a transition, and a side that is all doorway has no joint and no open edge', () => {
  const start = room(), sealed: Job = { ...start, materials: [...start.materials, { ...newMaterial('sealant'), id: 'seal' }] }, side = (j: Job) => sidesOf(j.surfaces[0])[0], put = (j: Job): Job => ({ ...j, surfaces: [{ ...j.surfaces[0], edges: withEdge(side(j), { sealant: 'seal' }) }] });
  const bare = put(sealed), done = setTransitions(bare, all).job, at = (j: Job) => sealantAt(j, side(j), layoutSurface(j, 'laundry-floor')); assert.equal(edgeAt(side(bare)).doors!.length, 1, 'the doorway stays with its side');
  near(at(done) / at(bare), (96 - 36) / 96, 0.02);
  const wide = room([door('front', 0, 96, { next: 'wood', lower: inches(1 / 4) })]); assert.ok(allDoors(side(wide))); assert.equal(needsJoint(wide, side(wide), meetings(wide)), false); assert.equal(needsJoint(start, side(start), meetings(start)), true);
});

test('a doorway stays where it is when the floor changes round it', () => {
  const s = room().surfaces[0], W = inches(96), D = inches(120), c = inches(24), at = (x: typeof s) => doorsOf(x).map(y => [y.side.side, Math.round(y.door.from / 2.54) / 10]);
  assert.deepEqual(at(s), [[0, 48], [2, 40]]);
  assert.deepEqual(at(reshape(s, { outline: [[0, 0], [W + c, 0], [W + c, D], [0, D]] })), [[0, 48], [2, 64]]); // the back side starts 24 in further away
  // A shower in the left back corner, 24 by 24: the back side is shorter, and the door in it still 40 in from the right corner.
  assert.deepEqual(at(reshape(s, { outline: [[0, 0], [W, 0], [W, D], [c, D], [c, D - c], [0, D - c]] })), [[0, 48], [2, 40]]);
  // One in the left front corner that is 60 in wide stands before nothing but the start of the front side: the door is 48 to 84 in, its middle at 66.
  assert.deepEqual(at(reshape(s, { outline: [[0, c], [inches(60), c], [inches(60), 0], [W, 0], [W, D], [0, D]] })).filter(x => x[0] === 2), [[2, 0]]);
  assert.equal(newDoorway(s, sidesOf(s)[1], 'in').name, 'Door 3'); assert.equal(doorsOf(putDoor(s, doorsOf(s)[0], null)).length, 1);
});

test('the setter reads what goes where, in English and in Spanish', () => {
  const start = room([...TWO, door('left', 24, 30, { next: 'carpet', lower: inches(1 / 8) }), door('left', 70, 30, { next: 'vinyl', lower: 0 }), door('right', 10, 30), door('right', 60, 30, { next: 'wood', lower: -inches(1 / 4) })]), job = change(setTransitions(start, all).job, { plain: true, profile: null }, 2), html = packageHtml(job, 'December 25, 2026');
  assert.match(html, /<tr data-door="door-1"><td>Door 1, in side 1 to 2<\/td><td class="n">36 in<\/td><td>RENO-U, [^<]*; cut it 36 in long; starts 48 in from corner 1; next floor: wood, 1\/4 in lower<\/td>/);
  assert.match(html, /the tile goes on, no transition; starts 40 in from corner 3/); assert.equal(html.match(/<g data-door=/g)!.length, 6);
  const { html: es, left } = speak(html, job, 'es'); assert.deepEqual(left, []);
  assert.match(es, /córtelo a 36 pulg de largo; empieza a 48 pulg de la esquina 1; piso siguiente: madera, 1\/4 pulg más bajo/);
});

test('the painted room has its doors where the floor has them', () => {
  const walls = shellOf(room())!.walls, of = (n: string) => walls.find(w => w.name === n)!, across = (n: string) => of(n).door!.map(p => p[0]);
  // Seen from inside, from the left: as they were given.
  near(Math.min(...across('front')), inches(12), 1); near(Math.max(...across('front')), inches(48), 1); near(Math.min(...across('back')), inches(24), 1); assert.equal(of('left').door, null); assert.equal(of('right').door, null);
});

test('through the tools: added, moved, made another floor, taken out', () => {
  const start = room([]), { job } = setDoors(start, [{ surface: 'laundry-floor', side: 'front', across: 12, width: '36 in', next: 'wood', lower: '1/4 in' }, { surface: 'laundry-floor', side: 3, next: 'tile' }]);
  near(only(job).from, inches(48)); near(only(job, 1).from, inches(32)); near(only(job, 1).width, inches(32)); // 32 in when nothing is said, in the middle of 96
  const done = setTransitions(setBehind(job, {}), all).job, moved = setDoors(done, [{ surface: 'laundry-floor', door: 'door-1', across: '2 ft' }]).job; near(only(moved).from, inches(36)); assert.equal(only(moved).profile, only(done).profile, 'the profile stays');
  const other = setDoors(done, [{ surface: 'laundry-floor', door: 'door-1', next: 'carpet', lower: '1/4 in' }]).job; assert.equal(only(other).profile, null); assert.equal(strips(setTransitions(other, all).job)[0].material.sku, 'AETK 100');
  assert.equal(doorsOf(setDoors(done, [{ surface: 'laundry-floor', door: 'door-2', remove: true }]).job.surfaces[0]).length, 1); near(only(setDoors(done, [{ surface: 'laundry-floor', door: 'door-1', lower: '-1/4 in' }]).job).lower!, -inches(1 / 4));
  assert.throws(() => setDoors(start, [{ surface: 'laundry-floor', side: 'front', across: 70, width: 36 }]), /runs past the end of side 1, which is 96 in long/); assert.throws(() => setDoors(start, [{ surface: 'x', side: 1 }]), /no floor “x”/); assert.throws(() => setDoors(start, [{ surface: 'laundry-floor' }]), /say which side/);
});

test('old jobs open as they were, and a doorway belongs to a floor', () => {
  const job = room([]); assert.ok(!writeJob(job).includes('"doors"')); assert.equal(surfaceMark(job, job.surfaces[0], layoutSurface(job, 'laundry-floor')) === surfaceMark(room(), room().surfaces[0], layoutSurface(room(), 'laundry-floor')), false, 'an approval sees a new doorway');
  const wall = { ...room(), surfaces: [{ ...room().surfaces[0], type: 'wall' as const }] }; assert.throws(() => readJob(JSON.stringify(wall)), /belongs to an outer side of a floor/);
  assert.throws(() => readJob(JSON.stringify(change(room(), { profile: 'nothing' }))), /there is no material "nothing"/);
});

test('slip resistance is asked for on floors that are dry in the drawing and wet at times, as something to look at', () => {
  const at = (name: string, dcof: number | null) => { const j = room([]), l = j.layers[0], id = l.type === 'field' ? l.material : ''; return materialWarnings({ ...j, surfaces: [{ ...j.surfaces[0], name }], materials: j.materials.map(m => m.id === id ? { ...m, dcof } : m) }, 'laundry-floor').filter(x => /DCOF/.test(x.text)); };
  assert.match(at('Laundry floor', 0.35)[0].text, /is 0\.35, under your limit of 0\.42 for wet floors\. This floor is not marked as wet, but the floor of a laundry is walked on wet at times/); assert.equal(at('Laundry floor', 0.35)[0].unsuitable, false);
  assert.match(at('Entry floor', null)[0].text, /^No wet slip resistance .* the floor of an entry .*: check its data sheet\.$/); assert.deepEqual(at('Kitchen floor', 0.42), []); assert.deepEqual(at('Bedroom floor', 0.2), []);
});

test('rooms taken off a floor plan bring their doors along', () => {
  // A sheet in inches, y down: a room of 96 by 120 at (100, 50), a door of 32 in its right wall, 20 in below the upper corner.
  const job = startedJob('t', 'T', 'in'), { surfaces, problems } = planSurfaces([newPlanRoom('Laundry', 1, [[100, 50], [196, 50], [196, 170], [100, 170]], 'in', { doors: [[[196, 70], [196, 102]]] })], { 1: 25.4 }, job), [x] = doorsOf(surfaces[0]);
  assert.deepEqual(problems, []); near(x.door.width, inches(32)); near(x.side.inward[0], -1); const up = x.side.a[1] < x.side.b[1]; near(x.door.from, inches(up ? 120 - 20 - 32 : 20)); assert.equal(x.door.next, 'unknown');
});

test('an opening without a door is one by its width or because it is said, and is drawn open', () => {
  const at = (width: number, open?: boolean) => room([door('front', 12, width, open === undefined ? {} : { open })]), names = (j: Job) => buildScene(j).scene.children.map(o => o.name).filter(n => n.startsWith('room-front/'));
  assert.deepEqual([at(36), at(42), at(72), at(72, false), at(36, true)].map(j => isOpen(only(j))), [false, false, true, false, true]);
  assert.ok(!('open' in only(at(72)))); assert.ok(!writeJob(at(72)).includes('"open"'), 'old jobs are written as they were'); assert.equal(only(readJob(writeJob(at(36, true)))).open, true);
  const shut = at(72, false), bare = at(72), wall = (j: Job) => shellOf(j)!.walls.find(w => w.name === 'front')!, hole = bounds([wall(bare).open[0].ring]);
  assert.equal(wall(shut).open.length, 0); near(area(wall(shut).shapes) - area(wall(bare).shapes), inches(72) * hole.y1, 200, 'the wall is cut there');
  assert.ok(names(bare).includes('room-front/past-floor') && names(bare).includes('room-front/jambs') && !names(bare).some(n => /door-(?!casing)/.test(n)), names(bare).join()); assert.ok(names(shut).some(n => /door-(?!casing)/.test(n)) && !names(shut).some(n => /past/.test(n)));
});

test('a door to the outside gets no strip for indoors: its own sill is left to settle', () => {
  const job = room([door('front', 12, 36, { next: 'outside' })]), open = doorProblems(job, job.surfaces[0]); assert.equal(open.length, 1); assert.match(open[0], /stops at the outside door, and which sill or threshold it meets there is not settled/);
  assert.deepEqual(offersFor(job, all, job.surfaces[0], only(job)), []); const r = setTransitions(job, all); assert.equal(strips(r.job).length, 0); assert.match(r.open.join(), /sill or threshold/);
  const set = (more: object) => setDoors(job, [{ surface: 'laundry-floor', door: 'door', ...more }]);
  assert.throws(() => set({ transition: { product: 'schluter-reno-ramp' } }), /It is a strip for indoors/); assert.throws(() => set({ lower: '1/4 in' }), /not for a door to the outside/);
  const settled = set({ transition: 'none' }).job; assert.deepEqual(doorProblems(settled, settled.surfaces[0]), []);
});

test('tile that is there already is another floor like wood, by its height', () => {
  const at = (lower?: number) => { const j = room([door('front', 12, 36, { next: 'other tile', ...lower === undefined ? {} : { lower } })]); return { need: needOf(only(j)), sku: strips(setTransitions(j, all).job)[0]?.material.sku }; };
  assert.deepEqual(at(), { need: null, sku: undefined }); assert.deepEqual(at(0), { need: 'level', sku: 'AE 100 D' }); assert.deepEqual(at(inches(1 / 4)), { need: 'down', sku: 'AEU 100' });
});

test('the sheet names openings, the outside and other tile, in both languages', () => {
  const start = room([door('front', 12, 72), door('back', 12, 36, { next: 'outside' }), door('left', 10, 30, { next: 'other tile', lower: 0 }), door('left', 60, 30, { next: 'other tile', lower: inches(1 / 4) }), door('right', 10, 30, { next: 'outside' }), door('right', 60, 30, { next: 'other tile', lower: -inches(1 / 4) })]);
  for (const job of [start, change(setTransitions(start, all).job, { plain: true }, 1)]) {
    const html = packageHtml(job, 'December 25, 2026'); assert.match(html, /an opening without a door/); assert.match(html, /leads outside/); assert.match(html, /next floor: another tile, already there, level with the tile/);
    const { html: es, left } = speak(html, job, 'es'); assert.deepEqual(left, []); assert.match(es, /una abertura sin puerta/); assert.match(es, /umbral de la puerta exterior/); assert.match(es, /otro azulejo que ya está/);
  }
});

test('a powder room of 5 by 6 ft is drawn as a room of its own, for a floor with a doorway is a room', () => {
  const size = { width: inches(60), depth: inches(72) }, with1 = shellOf(room([door('front', 12, 28, { next: 'wood' })], { patch: size }))!, plain = room([], { patch: size }), without = shellOf({ ...plain, surfaces: plain.surfaces.map(x => ({ ...x, name: 'Floor' })) })!;
  near((with1.box.p1 - with1.box.p0) * (with1.box.q1 - with1.box.q0), size.width * size.depth, 3000);
  assert.ok((without.box.p1 - without.box.p0) * (without.box.q1 - without.box.q0) > 2 * size.width * size.depth, 'without a doorway it may be part of a larger room');
});
