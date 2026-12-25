// The base of a shower and the framing behind it, against sizes worked out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assemble, startBuild } from '../src/core/assembly.ts';
import { workGroups } from '../src/core/amounts.ts';
import { basePoints, bases, betweenStuds, baseSteps, TRAY_FALL, TRAY_HIGH } from '../src/core/base.ts';
import { lengthMm } from '../src/core/catalog.ts';
import { framing, framingPoints } from '../src/core/framing.ts';
import { readJob, type Build, type Job } from '../src/core/job.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { newField } from '../src/core/starter.ts';
import { formatCut, inches } from '../src/core/units.ts';
import { baseSection, frameSection } from '../src/install/baseSheet.ts';
import { packageHtml, sheets, undecidedEdges } from '../src/install/package.ts';
import { catalog } from '../server/catalog.ts';

const c = catalog(), marble = readJob(readFileSync(new URL('../samples/marble-bathroom.json', import.meta.url), 'utf8')), len = (v: number) => formatCut(v, 'in'), near = (a: number | null | undefined, b: number, by = 0.2) => assert.ok(a != null && Math.abs(a / 25.4 - b) < by / 25.4 + 0.02, `${a && a / 25.4}, not ${b}`);
const tile = marble.layers.find(l => l.type === 'field')!;
/** A shower of 60 x 36 in with a drain in its floor, turned and moved in the room. */
function pointShower(build: Partial<Build>, fromLeft = 30, turnDeg = 0): Job {
  const { surfaces, problems } = buildShower({ ...newShower('in', 2), place: { x: 700, y: 300, z: 0, turnDeg }, width: inches(60), depth: inches(36), drain: { type: 'point', fromLeft: inches(fromLeft), fromBack: inches(18), size: inches(4) } }); assert.deepEqual(problems, []);
  const bare: Job = { ...marble, surfaces, things: [], parts: [], build: undefined, layers: surfaces.filter(s => !s.name.endsWith('drain')).map((s, i) => newField(s.id, tile.material, tile.grout, `l${i}`)) } as Job;
  return assemble(bare, c, { ...startBuild(marble), ...build }).job;
}

test('heights of the trays are those of the catalog, and the sloped ones rise by 2%', () => {
  const items = c.products.filter(p => ['schluter-kerdi-shower-lts', 'schluter-kerdi-shower-t', 'schluter-kerdi-shower-tt'].includes(p.id)).flatMap(p => p.items.filter(i => i.thickness && !/neo/.test(i.name)).map(i => ({ p, i })));
  for (const [sku, high] of Object.entries(TRAY_HIGH)) { const x = items.find(x => x.i.sku === sku); assert.ok(x, sku); assert.equal(lengthMm(x.i.thickness!), high, sku); }
  const low = items.filter(x => x.p.id === 'schluter-kerdi-shower-lts').map(({ i }) => TRAY_HIGH[i.sku!] - lengthMm(i.size![1]!) * TRAY_FALL); assert.ok(Math.max(...low) - Math.min(...low) < 2, low.join());
});

test('a tray with a drain at the wall: cuts, hole, heights and curb as by hand', () => {
  const [b] = bases(marble); assert.ok(b.tray && b.drain?.hole && b.curb);
  near(b.size[0], 60); near(b.size[1], 36);
  // 76 x 38 in: 16 in off an end, 2 in off the thick end. 41 mm less 2% of 38 in, and of 2 in.
  assert.deepEqual(b.tray.cuts.map(x => [x.where, Math.round(x.by / 25.4)]), [['ends', 16], ['high', 2]]); near(b.low, (41 - 0.02 * 38 * 25.4) / 25.4); near(b.high, (41 - 0.02 * 2 * 25.4) / 25.4);
  near(b.drain.hole[0], 30); near(b.size[1] - b.drain.hole[1], 54 / 25.4); assert.equal(b.drain.side?.name, 'Shower back wall');
  assert.deepEqual(b.sides.map(s => s.kind).sort(), ['curb', 'wall', 'wall', 'wall']); assert.ok(b.sides.find(s => s.kind === 'curb')!.a[1] < 1, 'the entrance is at the bottom');
  near(b.curb.bought!.wide, 4.5); near(b.curb.bought!.high, 6); assert.deepEqual(betweenStuds(b).map(len), ['61 in', '36 1/2 in']); assert.equal(basePoints(b, len).length, 5); assert.match(basePoints(b, len)[3], /4 7\/16 in over the base, and the drawing has 4 in/);
  assert.equal(b.glass.length, 1); near(b.glass[0].fromCurb, 1.43);
  assert.match(baseSteps(b)!.steps.join(' '), /thicker end only.*page 33/);
});

test('a tray with its drain in the middle is cut so that the drains meet, however the shower is turned', () => {
  for (const turn of [0, 90, 200]) {
    const [b] = bases(pointShower({}, 30, turn)); assert.ok(b.tray, 'a tray');
    const [w, h] = b.tray.size; assert.ok(w >= inches(60) - 1 && h >= inches(36) - 1);
    assert.deepEqual(b.tray.cuts.map(x => +(x.by / 25.4).toFixed(1) + 0), [(w / 25.4 - 60) / 2, (w / 25.4 - 60) / 2, (h / 25.4 - 36) / 2, (h / 25.4 - 36) / 2].map(v => +v.toFixed(1) + 0), `turned ${turn}`);
    near(b.drain!.hole![0], 30); near(b.drain!.hole![1], 18); assert.equal(b.sides.filter(s => s.kind === 'wall').length, 3);
    assert.match(b.tray.cuts[0].where, /left wall/); assert.match(b.tray.cuts[1].where, /right wall/);
  }
  // 4 in off the middle: more off one side, and the other has to be filled up.
  const [b] = bases(pointShower({}, 26)); assert.deepEqual([b.tray!.cuts[0].by, b.tray!.cuts[1].by].map(v => Math.round((v - (b.tray!.size[0] - inches(60)) / 2) / 25.4)), [4, -4]); assert.match(baseSteps(b)!.steps.join(), /Fill what the tray does not reach/);
});

test('a mortar bed, and a maker whose steps were not read', () => {
  const [bed] = bases(pointShower({ pan: 'mortar' })); near(bed.low, 1.25); near(bed.high, 1.25 + bed.fall / 25.4); assert.match(baseSteps(bed)!.steps.join(), /1 in thick at the edge of its flange over wood/);
  const job = pointShower({ system: 'laticrete' }), [other] = bases(job); assert.equal(baseSteps(other), null); assert.match(baseSection(job), /were not read, so there are no steps here/); assert.doesNotMatch(basePoints(other, len).join(), /over the bare subfloor/);
});

test('framing: the opening of a niche, the stud in its way, wood for valve and glass', () => {
  const walls = framing(marble), back = walls.find(x => x.surface.name.endsWith('back wall'))!, left = walls.find(x => x.surface.name.endsWith('left wall'))!, right = walls.find(x => x.surface.name.endsWith('right wall'))!, [g] = back.gaps;
  // A niche of 24 x 13 x 3 1/2 in, lined with 1/2 in board.
  near(g.box.x0, 17.5); near(g.box.x1 - g.box.x0, 25); near(g.box.y1 - g.box.y0, 14); near(g.deep, 3.5, 1); assert.deepEqual(g.cut.map(x => Math.round(x / 25.4)), [32]);
  assert.deepEqual(left.blocks.map(b => b.kind).sort(), ['glass', 'pipe', 'valve']); assert.deepEqual(right.blocks.map(b => b.kind), ['glass']);
  near(left.blocks.find(b => b.kind === 'glass')!.at[0], 5 - 1.43); near(right.blocks[0].at[0], 36 + 1.43); near(back.lift, bases(marble)[0].low! / 25.4);
  assert.equal(framingPoints(marble, walls, len).length, 2); assert.match(framingPoints(marble, walls, len)[1], /only 3\/4 in is left between the stud and the left side/);
  // The first stud moved to where the valve is.
  const at = left.blocks.find(b => b.kind === 'valve')!.at[0], moved = { ...marble, build: { ...marble.build!, boards: [{ surface: left.surface.id, first: at }] } } as Job; assert.match(framingPoints(moved, framing(moved), len).join(), /a stud stands where Shower valve trim comes/);
  assert.equal(frameSection({ ...marble, build: { ...marble.build!, walls: 'concrete' }, parts: marble.parts.filter(p => p.role !== 'wall-board') }), '');
});

test('edges nobody decided are named, and no longer once they are', () => {
  const list = sheets(marble), open = undecidedEdges(marble, list); assert.equal(open.length, 7); assert.equal(open.filter(t => /ceiling/.test(t)).length, 3);
  const wall = marble.surfaces.find(s => s.name.endsWith('right wall'))!, side = +/right wall, Side (\d)/.exec(open.find(t => /right wall.*shows/.test(t))!)![1] - 1, strip = marble.materials.find(m => m.type === 'strip')!.id;
  const done: Job = { ...marble, surfaces: marble.surfaces.map(s => s.id === wall.id ? { ...s, edges: [...s.edges.filter(x => x.opening || x.side !== side), { opening: null, side, sealant: null, strips: [strip], free: false, against: false, laps: null }] } : s) };
  assert.equal(undecidedEdges(done, sheets(done)).length, 6);
});

test('the band has its mortar on the buying list, and the sheets are in the package', () => {
  const { job } = assemble(marble, c, marble.build!), m = job.parts.find(p => p.role === 'band-mortar'); assert.ok(m && m.count === 1, 'one bag for about 56 sq ft'); assert.ok(workGroups(job).groups.size);
  const html = packageHtml(marble, 'today'); for (const t of ['data-base-sheet', 'data-frame-sheet', 'data-base-steps']) assert.ok(html.includes(t), t);
});
