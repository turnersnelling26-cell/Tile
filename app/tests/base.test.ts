// The base of a shower and the framing behind it, against sizes worked out by hand.
// The marble bathroom here is the sample as it was before its curb was drawn as it is bought: 5 in wide and 4 in high, with the shower floor level with the room.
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
import { packageHtml, sheets } from '../src/install/package.ts';
import { undecidedEdges } from '../src/core/edges.ts';
import { buyingTable, leftOut } from '../src/install/buying.ts';
import { boardPlans } from '../src/core/boards.ts';
import { boardsOf, boardNotes } from '../src/install/boardSheet.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { schedule } from '../src/core/fixtures.ts';
import { toRoom } from '../src/core/surface.ts';
import { runRows, wetPlan } from '../src/core/wet.ts';
import { catalog } from '../server/catalog.ts';

const c = catalog(), marble = readJob(readFileSync(new URL('./fixtures/marble-curb-as-drawn.json', import.meta.url), 'utf8')), len = (v: number) => formatCut(v, 'in'), near = (a: number | null | undefined, b: number, by = 0.2) => assert.ok(a != null && Math.abs(a / 25.4 - b) < by / 25.4 + 0.02, `${a && a / 25.4}, not ${b}`);
const tile = marble.layers.find(l => l.type === 'field')!;
/** A shower of 60 x 36 in with a drain in its floor, turned and moved in the room. */
function pointShower(build: Partial<Build>, fromLeft = 30, turnDeg = 0): Job {
  const { surfaces, problems } = buildShower({ ...newShower('in', 2), place: { x: 700, y: 300, z: 0, turnDeg }, width: inches(60), depth: inches(36), drain: { type: 'point', fromLeft: inches(fromLeft), fromBack: inches(18), size: inches(4) } }); assert.deepEqual(problems, []);
  const bare: Job = { ...marble, surfaces, things: [], parts: [], build: undefined, layers: surfaces.filter(s => !s.name.endsWith('drain')).map((s, i) => newField(s.id, tile.material, tile.grout, `l${i}`)) } as Job;
  return assemble(bare, c, { ...startBuild(marble), ...build }).job;
}

test('heights of the trays are those of the catalog, and the sloped ones rise by 2%', () => {
  const items = c.products.filter(p => ['schluter-kerdi-shower-lts', 'schluter-kerdi-shower-t', 'schluter-kerdi-shower-ts', 'schluter-kerdi-shower-tt'].includes(p.id)).flatMap(p => p.items.filter(i => i.thickness && !/neo/.test(i.name)).map(i => ({ p, i })));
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
  near(b.curb.bought!.wide, 4.5); near(b.curb.bought!.high, 6); assert.deepEqual(betweenStuds(b).map(len), ['61 in', '36 1/2 in']); assert.equal(basePoints(b, len).length, 6); assert.match(basePoints(b, len)[0], /drawn 1 7\/16 in from the board, and the handbook puts the outlet 2 1\/8 in/); /* half of 5 in, less 2 1/8 in */ assert.match(basePoints(b, len)[1], /full 5 in would reach 3\/8 in under the board/); assert.match(basePoints(b, len)[2], /waste pipe and the way the joists run/); assert.match(basePoints(b, len)[4], /4 7\/16 in over the base, and the drawing has 4 in/);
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
  // Off the middle: more off one side. By 4 in the next longer tray, 72 in, still covers the floor; by 10 in it does not, and the other side has to be filled up.
  const off = (b: ReturnType<typeof bases>[number]) => [b.tray!.cuts[0].by, b.tray!.cuts[1].by].map(v => Math.round((v - (b.tray!.size[0] - inches(60)) / 2) / 25.4));
  const [a] = bases(pointShower({}, 26)); assert.deepEqual(off(a), [4, -4]); near(a.tray!.size[0], 72); assert.ok(a.tray!.cuts.every(x => x.by >= -1)); assert.doesNotMatch(baseSteps(a)!.steps.join(), /Fill what the tray does not reach/);
  const [b] = bases(pointShower({}, 20)); assert.deepEqual(off(b), [10, -10]); assert.match(baseSteps(b)!.steps.join(), /Fill what the tray does not reach/);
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
  near(left.blocks.find(b => b.kind === 'glass')!.at[0], 5 - 1.43); near(right.blocks[0].at[0], 36 + 1.43);
  // Measured between the bare studs and from the subfloor: 1/2 in of board more at both ends of the back wall and at one of the others, and the 7/8 in of the tray below.
  assert.equal(back.lift, 0); near(back.box.x0, -0.5); near(back.box.x1, 60.5); near(left.box.x0, 0); near(left.box.x1, 41.5); near(right.box.x0, -0.5); near(right.box.x1, 41); { const floor = marble.surfaces.find(s => s.id === 'shower-floor')!; near(toRoom(back.surface, [0, back.box.y0])[2], (Math.min(...floor.outline.map(p => toRoom(floor, p)[2])) - bases(marble)[0].low!) / 25.4); }
  assert.equal(framingPoints(marble, walls, len).length, 3); assert.match(framingPoints(marble, walls, len)[2], /nothing stands behind the back board of Niche 1/); assert.match(framingPoints(marble, walls, len)[1], /only 1 1\/4 in is left between the stud and the left side/);
  // The first stud moved to where the valve is.
  const at = left.blocks.find(b => b.kind === 'valve')!.at[0], moved = { ...marble, build: { ...marble.build!, boards: [{ surface: left.surface.id, first: at }] } } as Job; assert.match(framingPoints(moved, framing(moved), len).join(), /a stud stands where Shower valve trim comes/);
  assert.equal(frameSection({ ...marble, build: { ...marble.build!, walls: 'concrete' }, parts: marble.parts.filter(p => p.role !== 'wall-board') }), '');
});

test('edges nobody decided are named, and no longer once they are', () => {
  // As it was before its trim was put in: the ceiling side of three walls, both ends towards the room, and both ends of the curb's face.
  const JOLLY = 'schluter-j-100-mgs', start = marble, bare: Job = { ...start, surfaces: start.surfaces.map(s => ({ ...s, edges: s.edges.filter(e => !(e.free && e.strips.includes(JOLLY))) })) }; assert.deepEqual(undecidedEdges(start, sheets(start)), []); assert.equal(jobTakeoff(start).undecided, ''); assert.match(jobTakeoff(bare).undecided, /edges of Shower back wall, top; Shower left wall, top, left; Shower right wall, right, top; Shower curb, outside, right, left\./); assert.match(buyingTable(bare), /No trim or sealant chosen yet for edges/);
  const open7 = bare, list = sheets(open7), open = undecidedEdges(open7, list); assert.equal(open.length, 7); assert.equal(open.filter(t => /ceiling/.test(t)).length, 3);
  const wall = marble.surfaces.find(s => s.name.endsWith('right wall'))!, side = +/right wall, Side (\d)/.exec(open.find(t => /right wall.*shows/.test(t))!)![1] - 1, strip = marble.materials.find(m => m.type === 'strip')!.id;
  const done: Job = { ...open7, surfaces: open7.surfaces.map(s => s.id === wall.id ? { ...s, edges: [...s.edges.filter(x => x.opening || x.side !== side), { opening: null, side, sealant: null, strips: [strip], free: false, against: false, laps: null }] } : s) };
  assert.equal(undecidedEdges(done, sheets(done)).length, 6);
});

test('the band has its mortar on the buying list, and the sheets are in the package', () => {
  const { job } = assemble(marble, c, marble.build!), m = job.parts.find(p => p.role === 'band-mortar'); assert.ok(m && m.count === 1, 'one bag for about 56 sq ft'); assert.ok(workGroups(job).groups.size);
  const html = packageHtml(marble, 'today'); for (const t of ['data-base-sheet', 'data-frame-sheet', 'data-base-steps']) assert.ok(html.includes(t), t);
});

test('one order for the walls and the base: boards down to the subfloor, the back wall into the corners, no notch for the curb', () => {
  const [plan] = boardsOf(marble), on = (name: string) => plan.surfaces.find(x => x.surface.name.endsWith(name))!, wide = (name: string) => { const all = on(name).pieces.map(p => p.box); return [Math.max(...all.map(b => b.x1)) - Math.min(...all.map(b => b.x0)), Math.max(...all.map(b => b.y1)) - Math.min(...all.map(b => b.y0))].map(v => v / 25.4); };
  // 60 in between the finished boards and 1/2 in behind each side board; the sides are 36 in and 5 in of curb. Heights: the wall as drawn, 96 23/32 in, and the 0.85 in that the tray is high at the drain.
  const low = bases(marble)[0].low! / 25.4;
  for (const [name, w] of [['back wall', 61], ['left wall', 41], ['right wall', 41]] as const) { near(wide(name)[0] * 25.4, w); near(wide(name)[1] * 25.4, 96.72 + low); }
  assert.deepEqual([on('back wall').first, on('left wall').first, on('right wall').first, on('niche, sill').first], [true, false, false, null]);
  for (const x of plan.surfaces.filter(x => x.first !== null)) for (const p of x.pieces) { assert.equal(p.skew, false, p.label); assert.ok(!p.cutOuts.some(c => /Step/.test(c.name)), 'nothing is cut out for the curb'); }
  // Screws of the back wall stay clear of the side boards, and studs count from the bare framing.
  assert.ok(on('back wall').pieces.every(p => p.screws.every(([x]) => x > 5 && x < 60 * 25.4 - 5))); near(on('back wall').studs[0], 15.5); near(on('left wall').studs[0], 16);
  assert.match(boardNotes([plan]).join(' '), /First Shower back wall: .* Then Shower left wall, Shower right wall/); assert.match(baseSteps(bases(marble)[0])!.steps[0], /page 22.*page 31/);
  // A shower whose maker has another order, or none that was read, keeps its boards at the base.
  const other = pointShower({ system: 'custom' }); assert.ok(boardsOf(other).flatMap(p => p.surfaces).every(x => x.first === null));
  // However the shower stands in the room.
  for (const turn of [0, 90, 200]) { const all = boardsOf(pointShower({}, 30, turn)).flatMap(p => p.surfaces); assert.deepEqual(all.map(x => x.first).sort(), [false, false, true]); }
});

test('band, valve, mortar, sealant and list say what is there', () => {
  // The body of the channel is 57 1/8 in long on 60 in, and its collar seals that wall: 1 7/16 in of band is left at both ends.
  const rows = runRows(wetPlan(marble)), back = rows.find(r => r.cove && /back wall/.test(r.where))!; assert.equal(back.count, 2); near(back.length, 60 - 57.125, 2); near(rows.find(r => r.cove && /left wall/.test(r.where))!.length, 36, 1);
  assert.match(schedule(marble).find(r => r.depth)!.depth, /tile and mortar take 1\/2 in of it and the board 1\/2 in, which leaves 1 1\/2 in to 2 in behind the face of the studs/);
  const left = leftOut(marble); assert.doesNotMatch(left, /drains|wall board|corners/); assert.match(left, /backer rod.*spacers.*tools/); assert.match(leftOut({ ...marble, parts: [] }), /wall board and what holds it, drains, corners/);
  assert.doesNotMatch(marble.parts.find(p => p.role === 'tray-mortar')!.note, /DITRA/); for (const l of marble.layers) { const m = marble.materials.find(m => m.id === l.mortar)!; assert.match(m.packFor!, l.surface === 'bathroom-floor' ? /over DITRA/ : /over KERDI/); }
  // Charcoal grout on the shower floor and white on its walls: the joint between them goes with the floor.
  const color = (id: string | null) => marble.materials.find(m => m.id === id)?.name ?? '', wall = marble.surfaces.find(s => s.name.endsWith('left wall'))!, used = wall.edges.map(e => color(e.sealant)).filter(Boolean); assert.deepEqual([...new Set(used)].sort(), ['Commercial 100% Silicone Sealant, #381 Bright White', 'Commercial 100% Silicone Sealant, #60 Charcoal']);
});

test('what a reader of the book alone could not build: niche boards that close, tile at the curb, band at the channel', () => {
  // The niche is 24 x 13 in inside its boards of 1/2 in: sill and top are 25 long and close the opening of 25 x 14 with the two sides of 13 between them.
  const size = (name: string) => boardPlans(marble, workGroups(marble)).flatMap(p => p.pieces).find(p => p.surface.name === name)!.size.map(v => Math.round(v / 25.4 * 2) / 2).sort((a, b) => b - a);
  assert.deepEqual([size('Shower niche, sill'), size('Shower niche, top'), size('Shower niche, left'), size('Shower niche, right'), size('Shower niche, back')], [[25, 3.5], [25, 3.5], [13, 3.5], [13, 3.5], [24, 13]]);
  const html = packageHtml(marble, 'December 25, 2026').replace(/<[^>]+>/g, ' ');
  // The curb that is bought is not the one drawn: both side walls and the floor of the room meet it, the back wall does not.
  assert.equal(html.split('Cut the tile that meets the curb when the curb stands.').length - 1, 3);
  // The channel is not bought where it is drawn: the shower floor says so at its cuts, and so does the list for the saw.
  assert.equal(html.split('Cut the tile that meets the grate when the grate lies in the channel.').length - 1, 1); assert.match(html, /Leave the cuts beside the grate of the shower floor too/);
  assert.equal(html.split('only beside the channel: its collar seals along it').length - 1 > 0, true);
});
