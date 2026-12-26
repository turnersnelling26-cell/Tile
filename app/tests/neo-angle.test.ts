// A neo-angle shower: five sides in a corner of the room, the entrance slanted across. Drawn, cut, counted, glazed and on paper, against sizes worked out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { workGroups } from '../src/core/amounts.ts';
import { assemble, startBuild } from '../src/core/assembly.ts';
import { bases, slantOf } from '../src/core/base.ts';
import { curbPlan, slantedCorners } from '../src/core/curbs.ts';
import { ringArea, signedArea } from '../src/core/geometry.ts';
import { glassOpenings } from '../src/core/glassOrder.ts';
import { readJob, writeJob, type Job, type Surface } from '../src/core/job.ts';
import { angledFoot, angledMiddle, angledStart, buildShower, newShower, type Shower } from '../src/core/shower.ts';
import { cornerProblems, decideCorners, endOf, meetings, outsides } from '../src/core/sides.ts';
import { placeIn, standIn, type Standable } from '../src/core/stand.ts';
import { newField, newJob, newSurface } from '../src/core/starter.ts';
import { toRoom } from '../src/core/surface.ts';
import { inches } from '../src/core/units.ts';
import { baseRows, baseSection } from '../src/install/baseSheet.ts';
import { curbFit, drawCurb } from '../src/install/curb.ts';
import { glassRows, glassSection } from '../src/install/glassSheet.ts';
import { pairOf } from '../src/install/refit.ts';
import { translator } from '../src/install/spanish.ts';
import { buildWalk, sketchOf, stepsOf, type Walk } from '../src/install/walk.ts';
import { catalog } from '../server/catalog.ts';

const near = (a: number, b: number, what = '', by = 0.02) => assert.ok(Math.abs(a / 25.4 - b) < by, `${what} ${a / 25.4}, not ${b}`), T = Math.tan(Math.PI / 8);
type Corner = 'left' | 'right';
const neo = (corner: Corner, more: Partial<Shower> = {}): Shower => {
  const s: Shower = { ...newShower('in', 2), width: inches(38), depth: inches(38), walls: { back: true, left: corner === 'left', right: corner === 'right' }, angled: { side: inches(16), front: inches(16) }, ...more }, m = angledMiddle({ ...s, angled: s.angled! });
  return more.drain ? s : { ...s, drain: { type: 'point', fromLeft: corner === 'left' ? m : s.width - m, fromBack: m, size: inches(4) } };
};
/** In a corner of a room of 8 x 7 ft, tiled all over and built up with Schluter. */
function job(corner: Corner, more: Partial<Shower> = {}): Job {
  const start = newJob('neo', 'Neo', 'in'), room = newSurface('room', 'Room floor', 'floor', inches(96), inches(84)), shape = neo(corner, more), what: Standable = { kind: 'shower', ...shape }, had: Job = { ...start, surfaces: [room], layers: [] };
  const stand = { floor: 'room', wall: 'back' as const, across: null }, spot = placeIn(had, stand, what); assert.ok(spot.place, spot.problem ?? '');
  const built = buildShower({ ...shape, place: spot.place }, ['room']); assert.deepEqual(built.problems, []);
  const made = standIn(had, stand, what, spot.place, built.surfaces, false); assert.deepEqual(made.problems, []);
  const tile = start.materials.find(m => m.type === 'tile')!.id, grout = start.materials.find(m => m.type === 'grout')!.id, surfaces = [...made.surfaces, ...built.surfaces.filter(b => !made.surfaces.some(s => s.id === b.id))];
  const tiled: Job = { ...had, surfaces, layers: surfaces.filter(s => !s.name.endsWith('drain')).map((s, i) => newField(`l${i}`, 'Field tile', s.id, tile, grout)) };
  return assemble(tiled, catalog(), { ...startBuild(tiled), system: 'schluter', walls: 'studs', floor: 'wood' }).job;
}
const at = (j: Job, name: string): Surface => { const s = j.surfaces.find(s => s.name.endsWith(name)); assert.ok(s, name); return s; }, sqIn = (s: Surface) => ringArea(s.outline) / 645.16;

test('floor, curb and walls have the sizes worked out by hand, in either corner', () => {
  for (const corner of ['left', 'right'] as const) {
    const s = neo(corner), { surfaces, problems, falls } = buildShower(s); assert.deepEqual(problems, []);
    for (const x of surfaces) assert.ok(signedArea(x.outline) > 0, x.name);
    // 38 x 38 in less a triangle of 22 x 22: 1202 sq in, a hair more on the slope.
    const floor = surfaces.filter(x => /floor|drain/.test(x.name)).reduce((t, x) => t + sqIn(x), 0); assert.ok(floor > 1202 && floor < 1203, `${floor}`);
    const side = (name: string) => { const o = surfaces.find(x => x.name === `Shower ${name}`)!.outline; return Math.hypot(o[1][0] - o[0][0], o[1][1] - o[0][1]); };
    near(side('curb, inside'), 22 * Math.SQRT2); near(side('curb, outside'), 22 * Math.SQRT2 + 10 * T); near(side('curb front, inside'), 16); near(side('curb front, outside'), 16 + 5 * T); near(side('curb side, outside'), 16 + 5 * T);
    // The drain lies as far from the entrance as from the walls, and no side falls less than asked.
    const m = angledMiddle({ ...s, angled: s.angled! }); near(m, (54 - 2 * m / 25.4) / Math.SQRT2, 'to the entrance'); assert.ok(falls[0] >= 1.999, `${falls}`);
    // All parts of the edge are level and as high as each other.
    for (const name of ['curb, inside', 'curb front, inside', 'curb side, inside']) { const x = surfaces.find(x => x.name === `Shower ${name}`)!; for (const p of x.outline.slice(0, 2)) near(toRoom(x, p)[2], 0, name); }
  }
  assert.equal(angledStart(inches(38), 'in'), inches(16)); assert.equal(angledStart(900, 'mm'), 380);
});

test('uneven sides, a linear drain, a ceiling and a shower without a curb', () => {
  const uneven = neo('left', { width: inches(48), depth: inches(36), angled: { side: inches(12), front: inches(20) }, ceiling: { towards: null, perFoot: 0 } }), a = buildShower(uneven); assert.deepEqual(a.problems, []);
  // The ceiling ends over the outside of the curb, as the foot of the shower does.
  const foot = ringArea(angledFoot({ ...uneven, angled: uneven.angled! })); assert.ok(Math.abs(ringArea(a.surfaces.find(s => s.name.endsWith('ceiling'))!.outline) - foot) < 1);
  const line = buildShower(neo('right', { drain: { type: 'linear', along: 'back', length: inches(38), width: 65 } })); assert.deepEqual(line.problems, []); assert.equal(line.surfaces.filter(s => s.type === 'floor').length, 1); assert.equal(line.surfaces.find(s => s.type === 'floor')!.outline.length, 5);
  const bare = buildShower(neo('left', { curb: null })); assert.deepEqual(bare.problems, []); assert.equal(bare.surfaces.some(s => /curb/.test(s.name)), false);
});

test('what cannot be built is said', () => {
  const says = (more: Partial<Shower>, words: RegExp) => { const b = buildShower(neo('left', more)); assert.equal(b.surfaces.length, 0); assert.match(b.problems.join(' '), words); };
  says({ walls: { back: true, left: true, right: true } }, /stands in a corner/); says({ angled: { side: inches(38), front: inches(16) }, drain: { type: 'point', fromLeft: 300, fromBack: 300, size: 100 } }, /shorter than the floor/);
  says({ bench: { along: 'back', depth: 300, height: 450 } }, /corner seat/); says({ drain: { type: 'linear', along: 'right', length: 300, width: 65 } }, /back or left/); says({ drain: { type: 'point', fromLeft: inches(33), fromBack: inches(33), size: 100 } }, /not inside the floor/);
});

test('it stands in the corner its walls make, and the floor of the room ends at its curb', () => {
  for (const corner of ['left', 'right'] as const) {
    const j = job(corner), room = at(j, 'Room floor'); const foot = 43 * 43 - (43 - 16 - 5 * T) ** 2 / 2;
    assert.ok(Math.abs(sqIn(room) - (96 * 84 - foot)) < 0.5, `${sqIn(room)}`); near(Math.min(...at(j, 'back wall').outline.map(p => toRoom(at(j, 'back wall'), p)[0])), corner === 'left' ? 0 : 53);
  }
});

test('the ready curb is cut with slanted ends, and the corners are bought for that angle', () => {
  for (const corner of ['left', 'right'] as const) {
    const j = job(corner), w = workGroups(j); assert.equal(slantedCorners(w), 2);
    const { cuts, count } = curbPlan(w)!; assert.deepEqual(cuts.map(c => c.slanted.map(x => x.by)), [[22.5, 22.5], [22.5], [22.5]]); assert.equal(count, 2);
    near(cuts[0].length, 22 * Math.SQRT2 + 9 * T); near(cuts[1].length, 16 + 4.5 * T);
    const kit = j.parts.find(p => p.role === 'slanted-corners')!; assert.equal(kit.sku, 'KERSB 135 K'); assert.equal(kit.count, 1);
  }
});

test('drawn as it is bought, everything still touches', () => {
  for (const corner of ['left', 'right'] as const) {
    const j = job(corner); assert.equal(curbFit(j)!.hindered, '');
    const { job: next, notes } = drawCurb(j); assert.deepEqual(notes, []); assert.deepEqual(meetings(next).map(pairOf).sort(), meetings(j).map(pairOf).sort()); assert.deepEqual(readJob(writeJob(next)), next); assert.equal(curbFit(next)!.done, true);
    const o = at(next, 'curb, outside').outline; near(Math.hypot(o[1][0] - o[0][0], o[1][1] - o[0][1]), 22 * Math.SQRT2 + 9 * T);
  }
});

test('tile on the outside of the curb is mitered by half of the turn', () => {
  const j = job('right'), done: Job = { ...j, surfaces: decideCorners(j) }, blunt = outsides(done).filter(c => c.blunt); assert.equal(blunt.length, 4); // two corners, seen from both sides
  for (const c of blunt) { assert.equal(endOf(c), 'miter'); assert.ok(Math.abs(c.slope - T) < 1e-6); assert.ok(Math.abs(c.over - c.face * T) < 1e-6); }
  const open: Job = { ...done, surfaces: done.surfaces.map(s => s.name.endsWith('curb, outside') ? { ...s, edges: [] } : s) }; assert.match(cornerProblems(open, at(open, 'curb, outside')).join(' '), /only a miter closes that corner/);
  assert.equal(done.surfaces.some(s => cornerProblems(done, s).some(p => /square|miter/.test(p))), false);
});

test('the glass shop gets three widths and the angle between them', () => {
  const j = job('right'), all = glassOpenings(j); assert.ok(typeof all !== 'string'); assert.equal(all.length, 3); assert.ok(all.every(o => o.wanted));
  const middle = all.find(o => o.name === 'Shower curb')!; near(middle.width.bottom.mm!, 22 * Math.SQRT2 + 5 * T); assert.deepEqual([middle.ends.left.angle, middle.ends.right.angle], [135, 135]);
  const front = all.find(o => o.name === 'Shower curb front')!; assert.equal(front.ends.left.angle, 135); assert.equal(front.ends.right.kind, 'wall'); assert.ok(glassRows(j, front).some(r => /angle between/.test(r.what) && r.size === '135°'));
});

test('the base sheet is square to the walls, says where the corner comes off, and is in Spanish too', () => {
  const j = drawCurb(job('right')).job, [b] = bases(j); assert.deepEqual(b.size.map(v => Math.round(v / 25.4)), [38, 38]); const cut = slantOf(b)!; near(cut[0], 22); near(cut[1], 22);
  const rows = baseRows(j, b).map(r => r[0]); assert.ok(rows.includes('Middle of the hole for the drain, from the right')); assert.ok(rows.some(r => /both ends cut 22\.5° from square/.test(r)));
  const html = baseSection(j) + glassSection(j); assert.match(html, /cut both ends 22\.5° from square/); assert.doesNotMatch(html, /butts against/);
  const say = translator(j); for (const t of html.replace(/<[^>]+>/g, '\n').split('\n').map(t => t.trim()).filter(Boolean)) say(t);
  assert.deepEqual([...say.left].filter(t => /slant|square|panes|corner|tray/i.test(t)), []);
});

test('measured step by step, a corner shower can have a slanted entrance, and comes out as the form draws it', () => {
  const start = { ...newJob('w', 'W', 'in'), surfaces: [], layers: [] };
  for (const corner of ['left', 'right'] as const) {
    const walk: Walk = { kind: 'shower', name: 'S', answers: { walls: corner, top: 'line', 'back.bottom': inches(38), 'back.top': null, 'back.left': inches(84), [`${corner}.bottom`]: inches(38), [`${corner}.top`]: null } };
    assert.ok(stepsOf(walk, 'in').some(s => s.key === 'entrance')); assert.ok(!stepsOf({ ...walk, answers: { ...walk.answers, walls: 'all' } }, 'in').some(s => s.key === 'entrance'), 'between three walls no corner is open');
    assert.ok(!stepsOf(walk, 'in').some(s => s.key.startsWith('slant'))); Object.assign(walk.answers, { entrance: 'slanted', 'slant.side': inches(16), 'slant.front': inches(16) });
    const steps = stepsOf(walk, 'in'), drain = steps.find(s => s.key === 'drain')!; assert.ok(!steps.some(s => s.key === 'bench')); assert.ok(drain.type === 'choice' && drain.usual === 'point'); assert.deepEqual(drain.type === 'choice' && drain.options.map(o => o[0]), ['back', corner, 'point']);
    Object.assign(walk.answers, { drain: 'point', 'drain.left': null, 'drain.back': null, 'drain.size': null, curb: 'yes', 'curb.height': null, 'curb.width': null });
    const taped = buildWalk(walk, start), form = buildShower({ ...neo(corner), name: 'S', height: inches(84) }); assert.deepEqual(taped.problems, []);
    const plan = (all: Surface[]) => all.filter(s => /floor|curb/.test(s.name)).map(s => [s.name, s.outline.map(p => p.map(n => Math.round(n * 10) / 10))]);
    assert.deepEqual(plan(taped.surfaces), plan(form.surfaces)); assert.equal(plan(form.surfaces).length, 5 + 9);
    const floor = steps.find(s => s.key === 'slant.side')!, sketch = sketchOf(walk, start, taped, floor); assert.equal(sketch.ring.length, 5); assert.ok(signedArea(sketch.ring) > 0);
    assert.equal(Math.round(ringArea(sketch.ring) / 645.16), 38 * 38 - 22 * 22 / 2); near(Math.abs(sketch.tape![0][1] - sketch.tape![1][1]), 16, 'the tape');
  }
});
