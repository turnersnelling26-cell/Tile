// A ready curb round the corner of a shower with an open side: redrawn, cut, counted and on paper, against sizes worked out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cornerSpots, workGroups } from '../src/core/amounts.ts';
import { assemble, startBuild } from '../src/core/assembly.ts';
import { basePoints, bases, baseSteps, curbOff } from '../src/core/base.ts';
import { curbCuts, curbPlan, curbRuns } from '../src/core/curbs.ts';
import { findings } from '../src/core/findings.ts';
import { chooseFixtures, startWish } from '../src/core/fixtures.ts';
import { framing, framingPoints } from '../src/core/framing.ts';
import { area, bounds, intersect, type Point, type Poly } from '../src/core/geometry.ts';
import { readJob, writeJob, type Job, type Surface } from '../src/core/job.ts';
import { buildShower, newShower, type Shower } from '../src/core/shower.ts';
import { meetings, outsides, reachOf, setLap } from '../src/core/sides.ts';
import { newField, newJob, newSurface } from '../src/core/starter.ts';
import { toRoom } from '../src/core/surface.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { formatCut, inches } from '../src/core/units.ts';
import { runRows, wetPlan } from '../src/core/wet.ts';
import { baseRows, baseSection } from '../src/install/baseSheet.ts';
import { curbFit, curbWords, drawCurb } from '../src/install/curb.ts';
import { pairOf } from '../src/install/refit.ts';
import { translator } from '../src/install/spanish.ts';
import { catalog } from '../server/catalog.ts';

const c = catalog(), len = (v: number) => formatCut(v, 'in'), near = (a: number, b: number, what = '') => assert.ok(Math.abs(a / 25.4 - b) < 0.02, `${what} ${a / 25.4}, not ${b}`);
const pairs = (j: Job) => meetings(j).map(pairOf).sort(), at = (j: Job, name: string): Surface => { const s = j.surfaces.find(s => s.name.endsWith(name)); assert.ok(s, name); return s; }, zs = (s: Surface) => s.outline.map(p => toRoom(s, p)[2]), top = (s: Surface) => Math.max(...zs(s)), low = (s: Surface) => Math.min(...zs(s)), wide = (s: Surface) => { const b = bounds([s.outline]); return b.x1 - b.x0; };
type Open = 'right' | 'left' | 'both';
/** 60 x 36 in, open at one side or both, with a curb of 4 x 5 in round it and the floor of the room about it; on a mortar bed unless another base is asked for. */
function shower(open: Open = 'right', more: Partial<Shower> = {}, turnDeg = 0, pan: 'mortar' | 'tray' = 'mortar'): Job {
  const [l, r] = [open !== 'right', open !== 'left'], { surfaces, problems } = buildShower({ ...newShower('in', 2), width: inches(60), depth: inches(36), height: inches(84), walls: { back: true, left: !l, right: !r }, curb: { height: inches(4), width: inches(5), round: { left: l, right: r } }, ...more }); assert.deepEqual(problems, []);
  const start = newJob('corner', 'Corner', 'in'), W = inches(60), D = inches(36), deep = more.depth ?? D, wide = more.width ?? W, x0 = l ? -inches(5 + 30) : 0, x1 = wide + (r ? inches(5 + 30) : 0), y = -deep - inches(5), step: [number, number][] = [[x0, y - inches(30)], [x1, y - inches(30)], ...(r ? [[x1, 0], [wide + inches(5), 0], [wide + inches(5), y]] : [[wide, y]]) as [number, number][], ...(l ? [[-inches(5), y], [-inches(5), 0], [x0, 0]] : [[0, y]]) as [number, number][]];
  const room = { ...newSurface('room', 'Room floor', 'floor', inches(60), inches(48)), outline: step, place: { x: 0, y: 0, z: 0, turnDeg: 0, tiltDeg: 0 } }, tile = start.materials.find(m => m.type === 'tile')!.id, grout = start.materials.find(m => m.type === 'grout')!.id, a = turnDeg * Math.PI / 180;
  const placed = [...surfaces, room].map(s => ({ ...s, place: { ...s.place, x: s.place.x * Math.cos(a) - s.place.y * Math.sin(a) + 500, y: s.place.x * Math.sin(a) + s.place.y * Math.cos(a) - 200, turnDeg: s.place.turnDeg + turnDeg } }));
  const job: Job = { ...start, surfaces: placed, layers: placed.filter(s => !s.name.endsWith('drain')).map((s, i) => newField(`l${i}`, 'Field tile', s.id, tile, grout)) };
  return assemble(job, c, { ...startBuild(job), system: 'schluter', walls: 'studs', floor: 'wood', pan }).job;
}
const curbs = (j: Job) => j.parts.find(p => p.role === 'curb')!;

test('both runs get the bought width and height, and meet at a miter, however the shower stands', () => {
  for (const open of ['right', 'left'] as const) for (const turn of [0, 90, 37]) {
    const job = shower(open, {}, turn), fit = curbFit(job)!; assert.equal(fit.hindered, ''); assert.equal(fit.done, false);
    // The bed is 1 1/4 in at the drain and rises 2% of 36 in to the entrance: 1.97 in. DITRA under the floor of the room is 3.5 mm. The top falls 2% of 4 1/2 in into the shower.
    near(fit.wide[1], 4.5); near(fit.inside[1], 6 - 1.97); near(fit.outside[1], 6 - 3.5 / 25.4 + 0.09); near(fit.lift, 1.97 - 3.5 / 25.4);
    const { job: next, notes } = drawCurb(job); assert.deepEqual(notes, []); assert.deepEqual(pairs(next), pairs(job), 'everything that touched still does'); assert.deepEqual(readJob(writeJob(next)), next);
    for (const [name, inch] of [['curb, inside', 60], ['curb, outside', 64.5], [`curb ${open}, inside`, 36], [`curb ${open}, outside`, 40.5], ['back wall', 64.5], [`${open === 'right' ? 'left' : 'right'} wall`, 40.5]] as const) near(wide(at(next, name)), inch, name);
    for (const name of ['curb, top', `curb ${open}, top`]) { const s = at(next, name), b = bounds([s.outline]); near((b.y1 - b.y0) * Math.cos(s.place.tiltDeg * Math.PI / 180), 4.5, `${name} across`); near(top(s), 6 - 3.5 / 25.4 + 0.09, name); near(top(s) - low(s), 0.09, name); }
    // Down to the floor of the room on both sides; the shower floor keeps its size.
    for (const name of ['curb, outside', `curb ${open}, outside`]) { near(low(at(next, name)), 0); near(top(at(next, name)), 5.952); }
    const [b] = bases(next); assert.deepEqual(b.size.map(len), ['60 in', '36 in']); assert.ok(!Object.values(curbOff(b)).some(Boolean)); near(b.curb!.inside, 4.03);
    // Half an inch more of the room's floor along both runs: 60 (1/2 in deeper) and 36 1/2 long.
    const sqIn = (s: Surface) => Math.abs(s.outline.reduce((t, [x, y], i) => { const [p, q] = s.outline[(i + 1) % s.outline.length]; return t + x * q - p * y; }, 0)) / 2 / 645.16; assert.ok(Math.abs(sqIn(at(next, 'Room floor')) - sqIn(at(job, 'Room floor')) - (64.5 * 0.5 + 41 * 0.5)) < 0.1);
    for (const s of next.surfaces) assert.equal(findings(next, s).wrong.some(t => /curb is not drawn|floor is open/.test(t)), false, s.name);
    assert.ok(job.surfaces.filter(s => /curb.*top/.test(s.name)).every(s => findings(job, s).wrong.some(t => /curb is not drawn.*can draw it as it is bought/.test(t))));
    assert.equal(curbFit(next)!.done, true); assert.equal(drawCurb(next).job, next, 'pressed twice it does nothing more');
  }
});

test('open at both sides, on a tray, and another base afterwards', () => {
  const job = shower('both'), next = drawCurb(job).job; assert.deepEqual(pairs(next), pairs(job)); near(wide(at(next, 'curb, outside')), 69); near(wide(at(next, 'back wall')), 69);
  // 60 in and twice 36 in with 4 1/2 in more where they go through: no run needs a joint, and three curbs of 60 in are bought.
  const plan = curbPlan(workGroups(next))!; assert.deepEqual(plan.cuts.map(x => [x.label, len(x.length), x.through]), [['A', '60 in', []], ['B', '40 1/2 in', ['A']], ['C', '40 1/2 in', ['A']]]); assert.equal(plan.count, 3); assert.equal(curbs(next).count, 3);
  const tray = assemble(drawCurb(shower()).job, c, { ...shower().build!, pan: 'tray' }).job, fit = curbFit(tray)!; assert.equal(fit.hindered, ''); const then = drawCurb(tray).job; near(bases(then)[0].curb!.inside, 6 - bases(then)[0].high! / 25.4); assert.deepEqual(pairs(then), pairs(tray));
});

test('how the runs are cut: no joint within a run first, then the fewest curbs, then the longer one goes through', () => {
  const cut = (width: number, depth: number, long: number) => { const j = shower('right', { width: inches(width), depth: inches(depth), drain: { type: 'linear', along: 'back', length: inches(width), width: inches(2.5) } }), p = curbCuts(curbRuns(workGroups(j)) as Exclude<ReturnType<typeof curbRuns>, string>, { wide: inches(4.5), long: inches(long) }); return [p.cuts.map(x => len(x.length)).join(' + '), p.count, p.joined]; };
  // 64 1/2 in would need two pieces of 60 in.
  assert.deepEqual(cut(60, 36, 60), ['60 in + 40 1/2 in', 2, 0]); assert.deepEqual(cut(42, 36, 48), ['46 1/2 in + 36 in', 2, 0]);
  // 72 in is too long either way. The longer one goes through: 60 in, and 16 1/2 in and the other run of 36 in from a second curb.
  assert.deepEqual(cut(72, 36, 60), ['76 1/2 in + 36 in', 2, 1]);
  const small = shower('right', { width: inches(42), drain: { type: 'linear', along: 'back', length: inches(42), width: inches(2.5) } }); assert.match(curbs(small).name, /48 in long/); assert.equal(curbs(small).count, 2);
});

test('the base sheet, the buying list and the waterproofing have both runs and the joint between them', () => {
  const job = drawCurb(shower()).job, [b] = bases(job), rows = baseRows(job, b), row = (re: RegExp) => rows.find(([a]) => re.test(a))?.[1];
  assert.equal(row(/^Curb A, butts against B, cut to length/), '60 in'); assert.equal(row(/^Curb B, goes through at the corner, cut to length/), '40 1/2 in'); assert.equal(row(/^Ready curbs/), '2'); assert.match(curbWords(curbFit(shower())!, len), /turns the corner in 2 runs: A is cut 60 in long and butts, B is cut 40 1\/2 in long and goes through/);
  assert.match(curbs(job).name, /60 in long/); assert.equal(curbs(job).count, 2); assert.equal(jobTakeoff(job).parts.find(p => p.part.role === 'curb')!.part.count, 2);
  assert.match(baseSteps(b)!.steps.join(' '), /Where curb A butts against curb B, comb the same mortar on its end too.*our own choice.*KERDI-BAND/);
  const html = baseSection(job); assert.match(html, /data-curb="A"/); assert.match(html, /data-curb="B"/);
  // Over the top of A at its end, 4 1/2 in, and down its face, 5.95 in to the floor of the room.
  const joint = runRows(wetPlan(job)).filter(r => r.kind === 'seam' && /curb/.test(r.where)); near(joint.reduce((t, r) => t + r.length, 0), 4.5 + 5.95); assert.ok(joint.every(r => r.by === 'band' && r.where.startsWith('Shower curb,')));
  // Outside corners: where the two faces to the room meet the top, and where the two edges on the shower's side meet.
  const w = workGroups(job), outer = cornerSpots(w, w.groups.get('curb')!).filter(x => x.kind === 'outside'); assert.equal(outer.length, 2); assert.ok(job.parts.some(p => p.role === 'outside-corners' && p.count > 0) || /outside corners/.test(html));
  const say = translator(job); for (const t of [...rows.map(r => r[0]), ...basePoints(b, len), ...baseSteps(b)!.steps, curbs(job).note]) { const es = say(t); if (/curb [ABC]|corner|glass|open side/i.test(t)) assert.notEqual(es, t); } assert.deepEqual([...say.left], []);
});

test('with a bench: along the back wall its end shows over the curb, along the closed wall nothing changes there', () => {
  for (const along of ['back', 'left'] as const) for (const point of [false, true]) {
    const job = shower('right', { bench: { along, depth: inches(12), height: inches(18) }, drain: point ? { type: 'point', fromLeft: inches(36), fromBack: inches(24), size: inches(4) } : { type: 'linear', along: 'front', length: inches(48), width: inches(2.5) } }), { job: next, notes } = drawCurb(job); assert.deepEqual(notes, [], along); assert.deepEqual(pairs(next), pairs(job), along); assert.equal(curbFit(next)!.done, true);
    near(low(at(next, 'bench seat')) - low(at(job, 'bench seat')), curbFit(job)!.lift / 25.4, 'the bench goes along');
    // The bench takes 12 in of the shower's side of the curb behind it; the curb itself runs on to the back wall.
    near(wide(at(next, 'curb right, inside')), along === 'back' ? 24 : 36); near(wide(at(next, 'curb right, outside')), 40.5);
    const cuts = curbPlan(workGroups(next))!.cuts.map(x => len(x.length)); assert.deepEqual(cuts, ['60 in', '40 1/2 in'], along);
    // The end of the bench stands on the inner edge of the curb.
    const end = at(next, 'bench end'); near(low(end), low(at(next, along === 'back' ? 'curb right, top' : 'curb, top')) / 25.4, along); near(wide(end), 12);
  }
  // Along the open side itself the bench closes the floor, and no curb is drawn there.
  const own = buildShower({ ...newShower('in', 2), walls: { back: true, left: true, right: false }, curb: { height: inches(4), width: inches(5), round: { right: true } }, drain: { type: 'linear', along: 'back', length: inches(40), width: inches(2.5) }, bench: { along: 'right', depth: inches(12), height: inches(18) } }); assert.ok(!own.surfaces.some(s => /curb right/.test(s.name))); assert.match(own.notes.join(), /bench is in the way/);
});

test('glass round the corner is told as made to measure, with the finished size of both sides, and no door is offered', () => {
  const job = drawCurb(shower()).job, [b] = bases(job), field = job.layers.find(l => l.surface === at(job, 'left wall').id)!, face = 'bed' in field ? field.bed + job.materials.find(m => m.type === 'tile')!.thickness : 0;
  // From the finished wall to the middle of the other run: 60 and 36 in, half of 4 1/2 in more, less tile and mortar on one wall.
  const [front, side] = b.curb!.corner!.runs.map(r => r.glass); near(front, 62.25 - face / 25.4); near(side, 38.25 - face / 25.4); assert.ok(face > 0);
  assert.match(basePoints(b, len).join(), /no ready one is in the catalog: a glass shop makes it to measure.*on curb A and .* on curb B/);
  const plan = chooseFixtures(job, c, startWish(job)); assert.ok(!plan.lines.some(l => l.slot === 'shower-door')); assert.match(plan.notes.join(), /glass shop make it to measure.*on Shower curb and .* on Shower curb right/);
  const wood = framingPoints(job, framing(job), len).find(t => /glass/.test(t))!; assert.match(wood, /It ends at Shower (left|back) wall and Shower (left|back) wall, over the middle of the curb/); const say = translator(job); assert.notEqual(say(wood), wood); assert.deepEqual([...say.left], []);
  assert.equal(bases(drawCurb(shower('right', { walls: { back: true, left: true, right: true }, curb: { height: inches(4), width: inches(5) } })).job)[0].curb!.corner, null);
});

test('tile that laps over the sides of the curb meets at the miter: no square left open at the point, and no tile twice', () => {
  for (const open of ['right', 'left'] as const) {
    let job = drawCurb(shower(open)).job; const names = ['curb, top', `curb ${open}, top`], over = (j: Job) => outsides(j).filter(c => names.some(n => c.one.surface.name.endsWith(n)) && /curb.*(inside|outside)$/.test(c.other.surface.name));
    for (let i = 0; i < over(job).length; i++) job = { ...job, surfaces: setLap(job, over(job)[i].one, 'over') };
    // Both tops seen from above, in the room: what their tile may cover.
    const flat = (s: Surface, r: Point[]) => r.map(q => toRoom(s, q)).map(([x, y]): Point => [x, y]), bare = bounds(names.map(n => flat(at(job, n), at(job, n).outline)));
    const seen = names.map(n => { const s = at(job, n); return reachOf(job, job.layers.find(l => l.surface === s.id)!, meetings(job), 0).map((p): Poly => ({ outer: flat(s, p.outer), holes: [] })); }), all = bounds(seen.flat().map(p => p.outer));
    assert.ok(area(intersect(seen[0], seen[1])) < 5, `${open}: ${area(intersect(seen[0], seen[1]))} mm2 twice`);
    // The square past the outer point of the corner is filled by the two together.
    const [x0, x1] = open === 'right' ? [bare.x1, all.x1] : [all.x0, bare.x0]; assert.ok(x1 - x0 > 5 && bare.y0 - all.y0 > 5, `${x1 - x0} and ${bare.y0 - all.y0} mm past`);
    const square: Poly[] = [{ outer: [[x0, all.y0], [x1, all.y0], [x1, bare.y0], [x0, bare.y0]], holes: [] }], filled = seen.reduce((t, p) => t + area(intersect(p, square)), 0);
    assert.ok(Math.abs(filled - area(square)) < 5, `${open}: ${filled} of ${area(square)} mm2`);
  }
});
