// Backer board sheet by sheet: layouts, cut lists, screws and seams that were worked out by hand, on a wood floor and in a shower.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { liveParts, workGroups } from '../src/core/amounts.ts';
import { assemble, BOARDS, startBuild } from '../src/core/assembly.ts';
import { boardPlans, boardProblems, BOARD_RULES, layBoards, ruleOf, type BoardPlan } from '../src/core/boards.ts';
import { area, bounds, intersect, poly, rect, subtract, type Point } from '../src/core/geometry.ts';
import { newOpening, newField, newSurface, startedJob } from '../src/core/starter.ts';
import { newHole } from '../src/core/round.ts';
import { readJob, SCHEMA_VERSION, writeJob, type Build, type Job, type Opening } from '../src/core/job.ts';
import { workIn, startLabor, noUsual } from '../src/core/price.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { keptDry } from '../src/core/amounts.ts';
import { tileable } from '../src/core/surface.ts';
import { inches } from '../src/core/units.ts';
import { boardsOf, pieceRows, planLine } from '../src/install/boardSheet.ts';
import { boardHtml, packageHtml } from '../src/install/package.ts';
import { catalog } from '../server/catalog.ts';
import { layTile } from '../server/tools.ts';

const HARDIE: Point = [inches(60), inches(36)], KERDI: Point = [inches(96), inches(48)];
const one = (type: 'floor' | 'wall', w: number, h: number, openings: Opening[] = []): Job => { const job = startedJob('t', 'T', 'in'); return { ...job, surfaces: [{ ...newSurface('s', 'Here', type, inches(w), inches(h)), openings }], layers: [newField('f', 'Field', 's')] }; };
const lay = (job: Job, product = 'hardie-backer', sheet = HARDIE) => layBoards(job, workGroups(job), { on: [job.surfaces[0].type === 'floor' ? 'floors' : 'dry-walls'], product, sheet });
const near = (a: number, b: number, off = 0.1) => assert.ok(Math.abs(a - inches(b)) < off * 25.4, `${(a / 25.4).toFixed(3)} is not ${b}`);
const sizes = (p: Omit<BoardPlan, 'part'>) => p.pieces.map(x => x.size.map(v => Math.round(v / 25.4 * 8) / 8));
/** What has to be true of every layout. */
function sound(p: Omit<BoardPlan, 'part'>) {
  for (const x of p.surfaces) {
    // Boards cover all there is but the gaps, and never more.
    const covered = x.pieces.reduce((n, q) => n + area([q.shape]), 0), there = area(tileable({ ...x.surface, outline: x.outline })), b = bounds([x.outline]), gaps = (x.seamLength + 2 * (b.x1 - b.x0 + b.y1 - b.y0)) * inches(0.3) + 100;
    assert.ok(covered <= there + 10 && covered >= there - gaps, `${x.surface.name}: ${covered} of ${there}`);
    for (const q of x.pieces) { assert.ok(Math.min(...q.size) <= p.sheet[0] + 1 && Math.max(...q.size) <= p.sheet[1] + 1, `${q.label} fits a sheet`); assert.ok(q.screws.length >= 2); }
    for (const seam of x.seams) if (x.studs.length && Math.abs(seam.a[0] - seam.b[0]) < 1 && !x.loose.length) assert.ok(x.studs.some(s => Math.abs(s - seam.a[0]) < 1), 'an upright seam is on a stud');
  }
  const cut = p.sheets.flatMap(s => s.pieces); assert.equal(cut.length, p.pieces.length); assert.equal(new Set(cut.map(c => c.piece)).size, p.pieces.length, 'every piece is cut once');
  for (const s of p.sheets) {
    for (const c of s.pieces) assert.ok(c.at.x0 >= -1 && c.at.y0 >= -1 && c.at.x1 <= p.sheet[1] + 1 && c.at.y1 <= p.sheet[0] + 1);
    s.pieces.forEach((c, i) => s.pieces.slice(i + 1).forEach(d => assert.ok(area(intersect([poly(rect(c.at.x0, c.at.y0, c.at.x1 - c.at.x0, c.at.y1 - c.at.y0))], [poly(rect(d.at.x0, d.at.y0, d.at.x1 - d.at.x0, d.at.y1 - d.at.y0))])) < 100, 'pieces do not overlap on a sheet')));
  }
}

test('a wood floor of 10 x 10 ft in HardieBacker, as worked out by hand', () => {
  const job = one('floor', 120, 120), p = lay(job); sound(p);
  // Three rows of 36 in and one of what is left: 120 less 1/8 at both walls, less 3 x 36 and 3 gaps of 1/8 = 11 3/8. Rows 1 to 3 take two sheets each, the last row is ripped from a seventh.
  assert.equal(p.sheets.length, 7);
  const rows = Map.groupBy(p.pieces, x => Math.round(x.box.y0 / 25.4)); assert.deepEqual([...rows.keys()], [0, 36, 72, 109].map((y, i) => i === 3 ? [...rows.keys()][3] : y)); near([...rows.values()][3][0].size[1], 11.375, 0.02);
  // 1/8 in off the walls, 1/8 in between.
  near(p.pieces[0].box.x0, 0.125, 0.01); near(p.pieces[1].box.x0 - p.pieces[0].box.x1, 0.125, 0.01);
  // Seams of neighbouring rows are 16 in apart or more, so four corners never meet.
  const seams = [...rows.values()].map(r => r.slice(1).map(x => x.box.x0)); seams.slice(1).forEach((r, i) => r.forEach(a => seams[i].forEach(b => assert.ok(Math.abs(a - b) >= inches(16) - 1))));
  // Seams: three of 120 in across, and in the rows one, two, one and two of the height of the row.
  near(p.seamLength, 360 + 36.1 + 2 * 36.1 + 36.1 + 2 * 11.5, 1);
  // A whole sheet, screws 3/8 in from its edge and at most 8 in apart: 59 1/4 / 8 = 7.4, so 9 across; 35 1/4 / 8 = 4.4, so 6 up.
  assert.equal(p.pieces[0].whole, true); assert.equal(p.pieces[0].screws.length, 54);
  // In all: 5 long and 1 whole-row pieces in three rows of 6 screws up, and the last row 3 up (10 5/8 / 8 = 1.3).
  const across = (w: number) => Math.ceil((w - 0.75) / 8 - 0.01) + 1; assert.equal(p.screws, p.pieces.reduce((n, x) => n + across(x.size[0] / 25.4) * (x.size[1] > inches(30) ? 6 : 3), 0));
});

test('USG asks for other gaps than James Hardie, and an unread board says that it was not read', () => {
  const p = lay(one('floor', 120, 120), 'usg-durock'); sound(p); near(p.pieces[0].box.x0, 0.25, 0.01); near(p.pieces[1].box.x0 - p.pieces[0].box.x1, 0, 0.01); assert.equal(p.sheets.length, 7);
  near(lay(one('wall', 60, 96), 'usg-durock').pieces[0].box.y0, 0.25, 0.01);
  assert.match(ruleOf('some-other-board').layout, /not read/); assert.ok(Object.keys(BOARDS).every(id => BOARD_RULES[id]));
});

test('walls: upright seams on studs, rows staggered, and the fewest sheets', () => {
  // 60 in between two side walls: whole sheets lying, 36 1/8 + 36 1/8 + 23 1/2 on top of 1/4 in.
  const back = lay(one('wall', 60, 96)); sound(back); assert.deepEqual(sizes(back), [[60, 36], [60, 36], [60, 23.5]]); assert.equal(back.sheets.length, 3); assert.deepEqual(back.surfaces[0].loose, []);
  // Screws on both edges and three studs: 5 x 6 + 5 x 6, and 5 x 4 on the narrow one.
  assert.equal(back.screws, 80);
  // 8 ft, 64 sq ft on sheets of 15: no fewer than 5.
  const wide = lay(one('wall', 96, 96)); sound(wide); assert.equal(wide.sheets.length, 5);
  // A 4 x 8 board stands on studs 16 in apart without a seam in its height.
  const foam = lay(one('wall', 96, 96), 'schluter-kerdi-board', KERDI); sound(foam); assert.equal(foam.sheets.length, 2); assert.equal(foam.pieces.length, 2); near(foam.seamLength, 96, 0.5);
  // One board covers a low wall, however many studs are behind it.
  assert.equal(lay(one('wall', 48, 30)).pieces.length, 1);
});

test('the first stud and the way of the sheets are the user’s to say', () => {
  const job = one('wall', 96, 96), wish = (boards: Build['boards'], studs = inches(16)): Job => ({ ...job, build: { ...startBuild(job), studs, boards } });
  const moved = lay(wish([{ surface: 's', first: inches(10) }])); sound(moved); near(moved.surfaces[0].studs[0], 10, 0.01); near(moved.surfaces[0].studs[1], 26, 0.01);
  assert.equal(lay(wish([{ surface: 's', way: 'across' }])).surfaces[0].way, 'across'); assert.equal(lay(wish([{ surface: 's', way: 'up' }])).surfaces[0].way, 'up');
  // Studs 6 ft apart: a seam hangs in the air, and that is said.
  const far = lay(wish([], inches(72))), plan = { ...far, part: { name: 'x' } } as BoardPlan; assert.ok(far.surfaces[0].loose.length); assert.match(boardProblems(plan, inches(72)).join(), /no stud behind it/);
});

test('outlets, valves and a door are cut out of the boards, with their place on the piece', () => {
  const p = lay(one('wall', 60, 96, [newOpening('o', 'Outlet', 'outlet', inches(20), inches(10), inches(2.75), inches(4.5)), newHole('v', 'Valve', [inches(30), inches(48)], inches(5)), newOpening('w', 'Window', 'window', inches(40), inches(60), inches(20), inches(36))])); sound(p);
  const outlet = p.pieces.flatMap(x => x.cutOuts).find(c => c.name === 'Outlet')!, valve = p.pieces.flatMap(x => x.cutOuts).find(c => c.name === 'Valve')!, window = p.pieces.flatMap(x => x.cutOuts).filter(c => c.name === 'Window');
  near(outlet.left, 20, 0.01); near(outlet.bottom, 9.75, 0.01); assert.equal(outlet.notch, false); assert.equal(valve.round, true); near(valve.width, 5, 0.01); near(valve.bottom, 48 - 36.375, 0.01); assert.ok(window.length && window.every(c => c.notch));
  // No screw where there is no board.
  for (const x of p.pieces) for (const [a, b] of x.screws) assert.ok(!(a > inches(20) && a < inches(22.75) && b > inches(10) && b < inches(14.5)) && !(a > inches(40) && b > inches(60)));
  // A door up to the ceiling parts the wall: every piece is on one side of it.
  const parted = lay(one('wall', 120, 96, [newOpening('d', 'Door', 'door', inches(40), 0, inches(32), inches(96))])); sound(parted); assert.ok(parted.pieces.every(x => x.box.x1 <= inches(40) + 1 || x.box.x0 >= inches(72) - 1));
});

const shower = (): Job => { const job = startedJob('t', 'T', 'in'); return layTile({ ...job, surfaces: buildShower(newShower('in', 2)).surfaces }, { surfaces: 'all', tile: 'white-gloss-3x6' }).job; };
const built = (job: Job, more: Partial<Build>) => { const p = assemble(job, catalog(), { ...startBuild(job), ...more }); assert.deepEqual(readJob(writeJob(p.job)), p.job); return p; };

test('a shower in HardieBacker: the system’s membrane goes over it, and everything is counted from the sheets', () => {
  for (const [system, membrane] of [['schluter', 'schluter-kerdi'], ['laticrete', 'laticrete-hydro-ban'], ['custom', 'custom-redgard'], ['mapei', 'mapei-aquadefense']] as const) {
    const p = built(shower(), { system, wallBoard: 'hardie-backer' }), line = (role: string) => p.lines.find(l => l.role === role);
    assert.equal(line('wall-board')!.product!.id, 'hardie-backer', system); assert.match(line('wall-board')!.item!.name, /0\.42/); assert.match(line('wall-board')!.why, /asked for/);
    assert.equal(line('membrane')!.product!.id, membrane); assert.ok(line('membrane')!.on.includes('wet-walls'), `${system}: cement board is not waterproof`); assert.ok(line('wall-screws')!.product && line('wall-tape')!.product);
    const [plan] = boardsOf(p.job), part = (role: string) => liveParts(p.job).find(x => x.role === role)!; sound(plan);
    assert.equal(part('wall-board').count, plan.sheets.length); assert.equal(part('wall-screws').count, Math.ceil(plan.screws * 1.1 / part('wall-screws').counts!.per - 1e-6));
    const wall = p.job.surfaces.find(s => s.type === 'wall')!; assert.equal(keptDry(p.job).has(wall), false); assert.ok(wall.waterproofing); assert.match(wall.substrate, /Hardie Backer/);
  }
  // Foam board is waterproof by itself and is said to be.
  const foam = built(shower(), { system: 'schluter' }), wall = foam.job.surfaces.find(s => s.type === 'wall')!; assert.equal(foam.lines.find(l => l.role === 'wall-board')!.product!.id, 'schluter-kerdi-board'); assert.equal(wall.waterproofing, null); assert.ok(keptDry(foam.job).has(wall)); assert.ok(boardsOf(foam.job)[0].pieces.length);
  // Swapping the foam for cement board does not leave the wall without a membrane.
  const swapped = built(shower(), { system: 'schluter', picks: [{ role: 'wall-board', product: 'hardie-backer', item: catalog().products.find(p => p.id === 'hardie-backer')!.items[1].name }] }); assert.equal(swapped.lines.find(l => l.role === 'wall-board')!.product!.id, 'hardie-backer'); assert.ok(swapped.job.surfaces.find(s => s.type === 'wall')!.waterproofing);
});

test('the three walls of a 60 x 36 in shower in HardieBacker, as worked out by hand', () => {
  // By hand, studs 16 in apart. Each side: a whole sheet standing, 36 x 60, and 36 x 35 5/8 over it (96 less 1/4 below, 60 and 1/8 between), which leaves 24 3/8 x 36 of its sheet.
  // Back: two whole sheets lying, and over them 23 1/2 in (96 less 1/4, 72 and two times 1/8), parted on the stud at 32 in, so that both halves come out of what the sides left. 2 + 2 + 2 = 6 sheets for 88 sq ft, and 5 would only cover 75.
  const job = startedJob('t', 'T', 'in'), wall = (id: string, wide: number, x: number, z: number, turnDeg: number) => ({ ...newSurface(id, id, 'wall', inches(wide), inches(96)), wet: true, place: { x: inches(x), y: 0, z: inches(z), turnDeg, tiltDeg: 90 } });
  const p = built({ ...job, surfaces: [wall('left', 36, -20, 36, 90), wall('back', 60, 20, -10, 0), wall('right', 36, 100, 0, -90)], layers: ['left', 'back', 'right'].map(s => newField(`f-${s}`, 'Field', s)) }, { system: 'custom', wallBoard: 'hardie-backer' }), [plan] = boardsOf(p.job); sound(plan);
  assert.equal(plan.sheets.length, 6); assert.deepEqual(sizes(plan), [[36, 60], [36, 35.625], [60, 36], [60, 36], [32, 23.5], [28, 23.5], [36, 60], [36, 35.625]]);
  // Screws every 8 in at most, on both edges and every stud between. Sides: 4 columns of 9 and of 6. Back: 5 columns of 6, twice, and 3 of 4, twice.
  assert.equal(plan.screws, 2 * (36 + 24) + 2 * 30 + 2 * 12);
  near(plan.seamLength, 36 + 36 + 60 + 60 + 24, 0.5);
});

test('GoBoard is sealed at its joints and screws and needs no membrane on the walls', () => {
  for (const system of ['schluter', 'laticrete', 'custom', 'mapei'] as const) {
    const p = built(shower(), { system, wallBoard: 'jm-goboard' }), line = (role: string) => p.lines.find(l => l.role === role), wall = p.job.surfaces.find(s => s.type === 'wall')!;
    assert.equal(line('wall-board')!.product!.id, 'jm-goboard'); assert.match(line('wall-board')!.item!.name, /^1\/2 in/); assert.equal(wall.waterproofing, null, system); assert.ok(keptDry(p.job).has(wall)); assert.equal(line('wall-tape'), undefined);
    const plan = boardsOf(p.job)[0]; sound(plan); assert.match(line('joint-sealant')!.check, /polyurethane sealant.*in about \d+ ft of seams.*every screw/); assert.equal(line('joint-sealant')!.product, null);
    assert.ok(!p.lines.some(l => /membrane|band|corners|seals/.test(l.role) && l.on.includes('wet-walls')), `${system}: ${p.lines.filter(l => l.on.includes('wet-walls')).map(l => l.role)}`);
  }
  // 1/8 in between the boards and round them, a screw every 6 in: 60 x 60 in of wall is a sheet of 3 x 5 ft over a ripped one.
  const p = built(one('floor', 60, 60), { system: 'custom', floor: 'wood', floorBoard: 'jm-goboard' }), [plan] = boardsOf(p.job); sound(plan); assert.equal(plan.sheets.length, 2); near(plan.pieces[0].box.x0, 0.125); assert.match(p.lines.find(l => l.role === 'floor-board')!.item!.name, /^1\/4 in/); assert.ok(p.lines.some(l => l.role === 'floor-tape' && l.product) && p.lines.some(l => l.role === 'floor-mortar' && l.product));
  assert.equal(p.lines.find(l => l.role === 'floor-board')!.does, 'Foam board');
});

test('a wood floor takes cement board in place of a mat, and the board follows the drawing', () => {
  const p = built(one('floor', 120, 120), { system: 'schluter', floor: 'wood', floorBoard: 'hardie-backer' }); assert.equal(p.lines.some(l => l.role === 'floor-mat'), false); assert.equal(p.lines.find(l => l.role === 'floor-board')!.item!.thickness, '.25 in');
  assert.deepEqual(liveParts(p.job).find(x => x.role === 'floor-board')!.count, 7);
  const half: Job = { ...p.job, surfaces: p.job.surfaces.map(s => ({ ...s, outline: rect(0, 0, inches(60.25), inches(120)) })) }; assert.equal(liveParts(half).find(x => x.role === 'floor-board')!.count, 4);
  assert.equal(built(one('floor', 120, 120), { floor: 'concrete', floorBoard: 'hardie-backer' }).lines.some(l => l.role === 'floor-board'), false);
  // The estimate has a line for hanging it.
  assert.equal(Math.round(workIn(p.job).boards / 304.8 ** 2), 100); assert.ok(startLabor(p.job, noUsual()).some(l => l.of === 'boards' && l.rate === null)); assert.equal(workIn(one('floor', 120, 120)).boards, 0);
});

test('the gap below follows a sloped pan, and that round a floor its inner corner', () => {
  const job = one('wall', 60, 96), slope: Job = { ...job, surfaces: job.surfaces.map(s => ({ ...s, outline: [[0, inches(1)], [inches(60), 0], [inches(60), inches(96)], [0, inches(96)]] as Point[] })) }, p = lay(slope); sound(p);
  const low = p.pieces[0].shape.outer.filter(q => q[1] < inches(10)).sort((a, b) => a[0] - b[0]); near(low[0][1], 1.25, 0.01); near(low.at(-1)![1], 0.25, 0.01); assert.match(pieceRows(slope, { ...p, part: {} } as BoardPlan)[0].about, /not square: 35 1\/8 high at the left, 36 1\/8 at the right|not square: 35 high at the left, 36 at the right/);
  const floor = one('floor', 120, 120), ell: Job = { ...floor, surfaces: floor.surfaces.map(s => ({ ...s, outline: [[0, 0], [inches(120), 0], [inches(120), inches(60)], [inches(60), inches(60)], [inches(60), inches(120)], [0, inches(120)]] as Point[] })) }, l = lay(ell); sound(l);
  assert.ok(l.pieces.every(x => x.box.x1 <= inches(59.875) + 1 || x.shape.outer.every(([a, b]) => a <= inches(59.875) + 1 || b <= inches(59.875) + 1)));
});

test('two kinds of board are numbered through, and the installer gets the sheets', () => {
  const both = one('floor', 60, 60), wall = { ...newSurface('w', 'Wall', 'wall', inches(60), inches(60)), place: { x: 0, y: inches(60), z: 0, turnDeg: 0, tiltDeg: 90 } };
  const job = built({ ...both, surfaces: [...both.surfaces, wall], layers: [...both.layers, newField('g', 'Field', 'w')] }, { system: 'custom', dryWalls: 'studs', floorBoard: 'hardie-backer', wallBoard: 'usg-durock' }).job, plans = boardPlans(job, workGroups(job));
  assert.equal(plans.length, 2); const labels = plans.flatMap(p => p.pieces.map(x => x.label)); assert.deepEqual(labels, labels.map((_, i) => `B${i + 1}`)); assert.deepEqual(plans[1].sheets.flatMap(s => s.pieces.map(x => x.piece.label)).sort(), plans[1].pieces.map(x => x.label).sort());
  const html = packageHtml(job, 'today'), alone = boardHtml(job, 'today'); for (const l of labels) assert.ok(html.includes(`<b>${l}</b>`), l);
  assert.match(html, /Put up the backer board/); assert.match(alone, /How to cut the sheets/); assert.doesNotMatch(alone, /NaN|undefined|null/); assert.match(planLine(job, plans[0]), /^\d+ sheets? of 36 in × 60 in/); assert.equal(pieceRows(job, plans[0]).length, plans[0].pieces.length);
  assert.doesNotMatch(packageHtml(one('floor', 60, 60), 'today'), /data-board-sheets/);
});

test('an out-of-square wall is covered to its edge, and a large floor does not take long', () => {
  const job = one('wall', 60, 96), lean: Job = { ...job, surfaces: job.surfaces.map(s => ({ ...s, outline: [[0, 0], [inches(60), 0], [inches(61.5), inches(96)], [0, inches(96)]] as Point[] })) }, p = lay(lean); sound(p);
  assert.ok(p.pieces.some(x => x.skew)); const bare = area(subtract([poly(lean.surfaces[0].outline)], p.pieces.map(x => x.shape))); assert.ok(bare < inches(62) * inches(0.75), 'only gaps are left open');
  const from = performance.now(), hall = lay(one('floor', 600, 480)); sound(hall); assert.ok(hall.sheets.length <= Math.ceil(2000 / 15 * 1.06), `${hall.sheets.length} sheets for 2000 sq ft`); assert.ok(performance.now() - from < 4000); assert.ok(bounds(hall.pieces.map(x => x.shape.outer)).x1 <= inches(600));
});

test('jobs of version 27 open as they were, with their board counted by area until the build-up is put in again', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v27.json', import.meta.url), 'utf8')); assert.equal(old.schemaVersion, 27);
  const job = readJob(JSON.stringify(old)); assert.deepEqual(job, { ...old, schemaVersion: SCHEMA_VERSION }); assert.deepEqual(boardsOf(job), []);
  const [plan] = boardsOf(assemble(job, catalog(), startBuild(job)).job); sound(plan); assert.equal(plan.product, 'schluter-kerdi-board');
});

test('a seam goes beside the hole of a valve, not through it, when that takes no more sheets', () => {
  const bare = one('wall', 72, 96), before = lay(bare, 'schluter-kerdi-board', KERDI);
  assert.ok(before.pieces.every(x => { const b = bounds([x.shape.outer]); return Math.abs(b.y1 - b.y0 - inches(48)) < 10; }), 'by itself the wall takes two boards lying down, with a seam 48 in up');
  const job = one('wall', 72, 96, [newHole('v', 'Valve', [inches(30), inches(48)], inches(4))]), after = lay(job, 'schluter-kerdi-board', KERDI); sound(after);
  const hole = bounds([job.surfaces[0].openings[0].outline]);
  assert.equal(after.pieces.filter(x => { const b = bounds([x.shape.outer]); return b.x0 < hole.x1 && b.x1 > hole.x0 && b.y0 < hole.y1 && b.y1 > hole.y0; }).length, 1, 'one board goes all the way round the valve');
  assert.equal(after.sheets.length, before.sheets.length);
});
