// A curb drawn as it is bought and the shower lifted onto its base, against sizes worked out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assemble, startBuild } from '../src/core/assembly.ts';
import { workGroups } from '../src/core/amounts.ts';
import { basePoints, bases, curbOff } from '../src/core/base.ts';
import { findings } from '../src/core/findings.ts';
import { bounds, poly, rect, subtract } from '../src/core/geometry.ts';
import { readJob, writeJob, type Build, type Job, type Surface } from '../src/core/job.ts';
import { buildShower, newShower, type Shower } from '../src/core/shower.ts';
import { meetings } from '../src/core/sides.ts';
import { newField, newJob, newSurface } from '../src/core/starter.ts';
import { toRoom } from '../src/core/surface.ts';
import { newThing } from '../src/core/things.ts';
import { formatCut, inches } from '../src/core/units.ts';
import { curbFit, curbWords, drawCurb } from '../src/install/curb.ts';
import { besideFeet, shellOf } from '../src/view/shell.ts';
import { packageHtml } from '../src/install/package.ts';
import { pairOf } from '../src/install/refit.ts';
import { translator } from '../src/install/spanish.ts';
import { catalog } from '../server/catalog.ts';

const c = catalog(), len = (v: number) => formatCut(v, 'in'), near = (a: number, b: number, what = '') => assert.ok(Math.abs(a / 25.4 - b) < 0.02, `${what} ${a / 25.4}, not ${b}`);
const pairs = (j: Job) => meetings(j).map(pairOf).sort(), at = (j: Job, name: string): Surface => j.surfaces.find(s => s.name.endsWith(name))!, zs = (s: Surface) => s.outline.map(p => toRoom(s, p)[2]), top = (s: Surface) => Math.max(...zs(s)), low = (s: Surface) => Math.min(...zs(s));
/** A shower 60 x 36 in with a curb of 4 x 5 in and a floor of the room in front of it, built up with Schluter. */
function shower(more: Partial<Shower> = {}, build: Partial<Build> = {}, floor = true, turnDeg = 0): Job {
  const { surfaces, problems } = buildShower({ ...newShower('in', 2), width: inches(60), depth: inches(36), height: inches(84), ...more }); assert.deepEqual(problems, []);
  const start = newJob('curb', 'Curb', 'in'), room = floor ? [{ ...newSurface('room', 'Room floor', 'floor', inches(60), inches(48)), place: { x: 0, y: -inches(41 + 48), z: 0, turnDeg: 0, tiltDeg: 0 } }] : [], all = [...surfaces, ...room];
  const tile = start.materials.find(m => m.type === 'tile')!.id, grout = start.materials.find(m => m.type === 'grout')!.id, a = turnDeg * Math.PI / 180;
  const placed = all.map(s => ({ ...s, place: { ...s.place, x: s.place.x * Math.cos(a) - s.place.y * Math.sin(a) + 500, y: s.place.x * Math.sin(a) + s.place.y * Math.cos(a) - 200, turnDeg: s.place.turnDeg + turnDeg } }));
  const job: Job = { ...start, surfaces: placed, layers: placed.filter(s => !s.name.endsWith('drain')).map((s, i) => newField(`l${i}`, 'Field tile', s.id, tile, grout)) };
  return assemble(job, c, { ...startBuild(job), system: 'schluter', walls: 'studs', floor: 'wood', pan: 'mortar', ...build }).job;
}

test('a mortar bed: 4 1/2 in wide, 6 in over the subfloor, and the shower goes up onto its bed', () => {
  for (const turnDeg of [0, 90, 37]) {
    const job = shower({ niches: [{ wall: 'back', across: inches(20), up: inches(40), width: inches(12), height: inches(12), depth: inches(3.5) }] }, {}, true, turnDeg), fit = curbFit(job)!; assert.equal(fit.hindered, ''); assert.equal(fit.done, false);
    // The bed is 1 1/4 in at the drain and rises 2% over 36 in: 1.97 in at the entrance. DITRA is 3.5 mm. The top falls 2% of 4 1/2 in into the shower.
    near(fit.wide[1], 4.5); near(fit.inside[1], 6 - 1.97); near(fit.outside[1], 6 - 3.5 / 25.4 + 0.09); near(fit.lift, 1.97 - 3.5 / 25.4); assert.equal(fit.floor, 3.5);
    const { job: next, notes } = drawCurb(job); assert.deepEqual(notes, []); assert.deepEqual(pairs(next), pairs(job), 'everything that touched still does'); assert.deepEqual(readJob(writeJob(next)), next);
    const [b] = bases(next); near(b.curb!.wide, 4.5); near(b.curb!.inside, 4.03); near(b.curb!.outside!, 5.95); assert.deepEqual(b.size.map(len), ['60 in', '36 in'], 'the floor of the shower keeps its size'); assert.ok(!Object.values(curbOff(b)).some(Boolean));
    near(low(at(next, 'Room floor')), 0); const was = bounds([at(job, 'Room floor').outline]), now = bounds([at(next, 'Room floor').outline]); near(now.y1 - was.y1, 0.5, 'the floor of the room reaches the narrower curb'); near(now.x1 - now.x0, 60);
    for (const name of ['back wall', 'left wall', 'right wall']) near(top(at(next, name)), 84, `${name} ends where it did`); near(low(at(next, 'niche, sill')) - low(at(job, 'niche, sill')), 1.832, 'the niche goes along');
    const side = bounds([at(next, 'left wall').outline]); near(side.x1 - side.x0, 40.5); near(low(at(next, 'curb, outside')), 0);
    assert.deepEqual(next.layers.map(l => 'origin' in l && l.origin), job.layers.map(l => 'origin' in l && l.origin), 'the tile keeps its place on every surface');
    assert.equal(curbFit(next)!.done, true); assert.equal(drawCurb(next).job, next, 'pressed twice it does nothing more');
  }
});

test('another tray afterwards: the shower follows it, up or down', () => {
  const bed = drawCurb(shower()).job, tray = assemble(bed, c, { ...bed.build!, pan: 'tray' }).job, fit = curbFit(tray)!, [b] = bases(tray); assert.ok(b.high !== null && b.tray);
  near(fit.lift, (b.high! - bases(bed)[0].high!) / 25.4); const next = drawCurb(tray).job; near(bases(next)[0].curb!.inside, 6 - b.high! / 25.4); assert.deepEqual(pairs(next), pairs(bed));
});

test('no floor outside, benches, windows, a drain in the middle and fittings', () => {
  const bare = shower({}, {}, false), open = drawCurb(bare).job; near(bases(open)[0].curb!.outside!, 6.09); near(low(at(open, 'curb, outside')), 0); assert.match(basePoints(bases(open)[0], len).join(), /drawn as it is bought.*No floor is drawn outside the curb/); assert.match(curbWords(curbFit(bare)!, len), /over the bare subfloor outside/);
  for (const along of ['left', 'right', 'back'] as const) for (const point of [false, true]) {
    const job = shower({ bench: { along, depth: inches(12), height: inches(18) }, ...point ? { drain: { type: 'point', fromLeft: inches(30), fromBack: inches(20), size: inches(4) } } : { drain: { type: 'linear', along: 'back', length: inches(48), width: inches(2.5) } } }), { job: next, notes } = drawCurb(job); assert.deepEqual(notes, [], along); assert.deepEqual(pairs(next), pairs(job), along);
    const seat = [job, next].map(j => low(at(j, 'bench seat'))); near(seat[1] - seat[0], curbFit(job)!.lift / 25.4, 'the bench goes along');
  }
  const windowed = shower({ windows: [{ wall: 'back', across: inches(20), up: inches(50), width: inches(20), height: inches(20), depth: inches(3) }] }), { job: lit, notes } = drawCurb(windowed), sill = (j: Job) => { const s = at(j, 'back wall'), o = s.openings.find(o => o.type === 'window')!; return Math.min(...o.outline.map(p => toRoom(s, p)[2])); };
  assert.deepEqual(notes, []); near(sill(lit), sill(windowed) / 25.4, 'the window stays'); near(low(at(lit, 'window, sill')), low(at(windowed, 'window, sill')) / 25.4);
  const plain = shower(), wall = at(plain, 'left wall'), valve = newThing(plain, 'shower-valve', wall), spot = { ...valve, at: { ...valve.at, y: at(plain, 'back wall').place.y - inches(18) } }, vanity = { ...valve, id: 'outside', at: { ...valve.at, y: at(plain, 'back wall').place.y - inches(70) } };
  const hung = { ...plain, things: [spot, vanity] }, done = drawCurb(hung).job; near(done.things[0].at.z - spot.at.z, curbFit(plain)!.lift / 25.4); assert.equal(done.things[1].at.z, vanity.at.z, 'what is in the room stays');
});

test('what cannot be redrawn is said, and a curb drawn otherwise is found', () => {
  const job = shower(), curb = at(job, 'curb, top'); assert.match(findings(job, curb).wrong.join(), /The curb is not drawn as the one that is bought, 4 1\/2 in wide and 6 in high: here it is 5 in wide/); const next = drawCurb(job).job; assert.doesNotMatch(findings(next, at(next, 'curb, top')).wrong.join(), /curb is not drawn/);
  assert.throws(() => drawCurb({ ...job, parts: [] }), /Build up behind the tile first/); assert.equal(curbFit(assemble(job, c, { ...job.build!, system: 'laticrete' }).job), null, 'where another maker’s curb stands was not read');
  // One wall along the shower and the room beside it.
  const long = { ...job, surfaces: job.surfaces.map(s => s.name.endsWith('left wall') ? { ...s, outline: [[-inches(48), 0], [0, 0], ...s.outline.map(([x, y]) => [x, y] as [number, number]).slice(0, -1), [-inches(48), bounds([s.outline]).y1]] as [number, number][], edges: [] } : s) };
  long.surfaces = long.surfaces.map(s => s.name.endsWith('left wall') ? { ...s, outline: s.outline.map(([x, y], i): [number, number] => i < 2 ? [x, -s.place.z] : [x, y]) } : s);
  assert.match(curbFit(long)!.hindered, /left wall stands on the floor of the shower and on that of the room/); assert.throws(() => drawCurb(long), /cannot be redrawn by itself/);
  for (const t of [...basePoints(bases(next)[0], len), ...basePoints(bases(drawCurb(shower({}, {}, false)).job)[0], len)]) if (/drawn as it is bought|No floor is drawn/.test(t)) { const say = translator(next), es = say(t); assert.notEqual(es, t); assert.deepEqual([...say.left], [], t); assert.match(es, /dibujado/); }
  assert.ok(workGroups(next).groups.get('curb')!.length === 3);
});

test('the marble bathroom: the papers told to wait with the tile at the curb, and no longer do', () => {
  const read = (file: string) => readJob(readFileSync(new URL(file, import.meta.url), 'utf8')), wait = (j: Job) => packageHtml(j, 'today').split('when the curb stands').length - 1, was = read('./fixtures/marble-curb-as-drawn.json'), now = read('../samples/marble-bathroom.json');
  assert.ok(wait(was) > 5); assert.equal(wait(now), 0); assert.equal(curbFit(now)!.done, true);
  // The same tray in both: 1 9/16 in at the entrance, on a floor over DITRA. The middle of the glass stays as far from the shower's edge of the curb.
  const drawn = drawCurb(was).job, [a, b] = [was, drawn].map(j => bases(j)[0]); near(curbFit(was)!.lift, 1.436); near(b.glass[0].fromCurb!, a.glass[0].fromCurb! / 25.4); assert.deepEqual(pairs(drawn), pairs(was)); assert.equal(wait(drawn), 0);
  const glass = [was, drawn].map(j => j.things.find(t => t.kind === 'glass-slider')!.at.z), top = [was, drawn].map(j => at(j, 'curb, top').place.z); near(glass[1] - glass[0], (top[1] - top[0]) / 25.4, 'the glass stands on the curb as before');
});

test('the baseboard of the room stops at a shower that stands on its base', () => {
  const job = drawCurb(shower()).job, wall = at(job, 'back wall'), shell = shellOf(job)!, b = bounds([wall.outline]);
  // The wall of the room runs on past the tile, and below it a strip of paint down to the floor of the room.
  const all = rect(b.x0 - 1000, -wall.place.z, b.x1 - b.x0 + 2000, 3000), painted = subtract([poly(all)], [poly(wall.outline)]), runs = besideFeet(job, wall, painted); assert.ok(shell && wall.place.z > 20);
  assert.deepEqual(runs.map(r => r.map(v => Math.round(v - b.x0))), [[-1000, 0], [Math.round(b.x1 - b.x0), Math.round(b.x1 - b.x0) + 1000]]);
});
