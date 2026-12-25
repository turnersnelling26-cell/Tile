// Rooms taken off a made-up house plan of known sizes (houseplan.ts), as a PDF and as a picture.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readPlan } from '../server/readers/plan.ts';
import { bounds, ringArea, type Ring } from '../src/core/geometry.ts';
import { findRoom, newPlanRoom, offPrinted, ontoLines, planSurfaces, printedScales, printedSize, PRINTED_WITHIN, roomArea, roomLabels, roomOnSheet, scaleBetween, snapPlan, type Sheet } from '../src/core/plan.ts';
import { newJob } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { housePlan, onSheet, ROOMS } from './houseplan.ts';

const words = (...s: string[]): Pick<Sheet, 'paper' | 'words'> => ({ paper: true, words: s.map((s, i) => ({ x: 0, y: i * 50, w: 80, h: 10, s })) });
const IN2 = 25.4 ** 2, close = (a: number, b: number, off: number, what: string) => assert.ok(Math.abs(a / b - 1) <= off, `${what}: ${a} instead of ${b}`);

test('a printed scale is read however it is written, and nothing else is taken for one', () => {
  const times = (...s: string[]) => printedScales(words(...s)).map(x => x.times);
  assert.deepEqual(times(`SCALE: 1/4" = 1'-0"`), [48]); assert.deepEqual(times('3/16”=1’'), [64]); assert.deepEqual(times(`1 1/2" = 1'-0"`), [8]); assert.deepEqual(times(`1" = 10'`), [120]); assert.deepEqual(times('Scale 1:50'), [50]); assert.deepEqual(times('1 : 100'), [100]);
  assert.deepEqual(times('SLOPE 1:12 MAX', '10:30', `5'-0" x 8'-0"`, 'N.T.S.'), []);
  // The plan has it twice, a detail once.
  assert.deepEqual(times(`1/2" = 1'-0"`, `1/4" = 1'-0"`, `1/4" = 1'`), [48, 24]);
  assert.deepEqual(printedScales({ ...words(`1/4" = 1'-0"`), paper: false }), [], 'a picture has no paper size');
  // A quarter inch of paper is 18 points, and a foot of the house.
  close(printedScales(words(`1/4" = 1'-0"`))[0].mm * 18, 304.8, 1e-9, 'a foot');
});

test('sizes of rooms as plans print them', () => {
  assert.deepEqual(printedSize(`5'-0" x 8'-0"`, 'in'), [1524, 2438.4]); assert.deepEqual(printedSize(`8'-3 1/2" X 12'`, 'in'), [inches(99.5), inches(144)]); assert.deepEqual(printedSize('3.20 x 4.10 m', 'mm'), [3200, 4100]); assert.deepEqual(printedSize('3.20 x 4.10', 'mm'), [3200, 4100]);
  for (const no of ['12 x 24', 'BATH', '2 x 6 STUDS @ 16"', `5'-0"`]) assert.equal(printedSize(no, 'in'), null, no);
  const labels = roomLabels({ words: [{ x: 100, y: 100, w: 60, h: 9, s: 'MASTER' }, { x: 108, y: 110, w: 40, h: 9, s: 'BATH' }, { x: 95, y: 121, w: 70, h: 7, s: `10'-0" x 9'-0"` }, { x: 400, y: 100, w: 60, h: 9, s: 'SEE NOTE 4' }] }, 'in');
  assert.deepEqual(labels.map(l => [l.name, l.size]), [['Master Bath', [3048, 2743.2]]]);
});

for (const filled of [true, false]) for (const scale of [0.25, 0.125]) test(`rooms are found to a tenth of a percent: ${filled ? 'filled' : 'open'} walls at ${scale} in to the foot`, async () => {
  const { sheet, raster } = await readPlan('house.pdf', housePlan({ filled, scale })), [{ mm }] = printedScales(sheet), labels = roomLabels(sheet, 'in');
  assert.deepEqual(labels.map(l => l.name).sort(), ['Bath 1', 'Bath 2', 'Entry', 'Kitchen', 'Sunroom']);
  for (const [name, want] of Object.entries(ROOMS)) {
    const l = labels.find(l => l.name === name)!, got = roomOnSheet(sheet, raster, l.at, mm, l.size); assert.ok(got, name);
    const r = newPlanRoom(name, 1, got.outline, 'in', { leave: got.inside, doors: got.doors, size: l.size });
    close(roomArea(r, mm), want.area * IN2, 0.001, name);
    // The tub ends the floor of the first bath, so there it does not agree with the size that is printed.
    assert.equal(l.size === null ? null : offPrinted(r, mm)! <= PRINTED_WITHIN, name === 'Entry' ? null : name !== 'Bath 1', name);
    const wide = got.doors.map(([a, b]) => Math.hypot(a[0] - b[0], a[1] - b[1]) * mm / 25.4).sort((a, b) => a - b), doors = { 'Bath 1': [30], 'Bath 2': [32], Kitchen: [30, 32, 36], Entry: [36, 36] }[name]!;
    assert.equal(wide.length, doors.length, `${name}: ${wide}`); wide.forEach((w, i) => assert.ok(Math.abs(w - doors[i]) < 0.1, `${name}: ${wide}`));
  }
  // The slanted room cannot be found by its walls, and is not made up either.
  assert.equal(roomOnSheet(sheet, raster, labels.find(l => l.name === 'Sunroom')!.at, mm), null);
});

test('the same plan as a picture: the scale comes from one size, and rooms are within 1%', async () => {
  const pdf = await readPlan('house.pdf', housePlan({ filled: true, scale: 0.25 })), { sheet, raster } = await readPlan('house.png', pdf.png);
  assert.deepEqual(printedScales(sheet), []); const d = pdf.sheet.dots, px = (x: number, y: number) => onSheet(x, y, 0.25).map(v => v * d) as [number, number];
  const mm = scaleBetween(px(-4.5, -30), px(168.5, -30), inches(173));
  for (const [name, x, y] of [['Bath 2', 120, 20], ['Kitchen', 20, 200], ['Entry', 200, 170], ['Bath 1', 30, 80]] as const) { const got = roomOnSheet(sheet, raster, px(x, y), mm); assert.ok(got, name); close(roomArea(newPlanRoom(name, 1, got.outline, 'in', { leave: got.inside }), mm), ROOMS[name].area * IN2, 0.01, name); }
  // Outside the house there is no room.
  assert.equal(roomOnSheet(sheet, raster, px(230, 20), mm), null); assert.equal(findRoom(raster, [-5, 10], mm), null);
});

test('a corner that is set by hand goes to a corner of the drawing, then to a line, then straight on from the last', () => {
  const lines = [[0, 0, 100, 0], [100, 0, 100, 80]] as const;
  assert.deepEqual(snapPlan([97, 3], lines, 6), { at: [100, 0], to: 'corner' }); assert.deepEqual(snapPlan([50, 3], lines, 6), { at: [50, 0], to: 'line' });
  assert.deepEqual(snapPlan([51, 3], lines, 6, [50, 60]), { at: [50, 0], to: 'line' }); assert.deepEqual(snapPlan([48, 40], lines, 6, [50, 60]), { at: [50, 40], to: 'straight' }); assert.deepEqual(snapPlan([30, 40], lines, 6, [50, 60]), { at: [30, 40], to: null });
  assert.deepEqual(ontoLines([[2, 1.5], [98, 1.5], [98, 70], [2, 70]], lines, 4), [[2, 0], [100, 0], [100, 70], [2, 70]]);
});

test('rooms become floors where they are to each other, with islands left out, and tiled walls with their doors', async () => {
  const { sheet, raster } = await readPlan('house.pdf', housePlan({ filled: false, scale: 0.25 })), [{ mm }] = printedScales(sheet), job = newJob('j', 'J', 'in');
  const rooms = roomLabels(sheet, 'in').filter(l => l.name !== 'Sunroom').map(l => { const g = roomOnSheet(sheet, raster, l.at, mm, l.size)!; return newPlanRoom(l.name, 1, g.outline, 'in', { leave: g.inside, doors: g.doors, height: inches(96) }); }), bath = rooms.find(r => r.name === 'Bath 2')!;
  bath.walls = bath.outline.map(() => true);
  const slant: Ring = [onSheet(300, 0, .25), onSheet(420, 0, .25), onSheet(420, 72, .25), onSheet(360, 120, .25), onSheet(300, 120, .25)]; rooms.push(newPlanRoom('Sunroom', 1, slant, 'in', { walls: [false, false, true, false, false], height: 900 }));
  for (const turned of [false, true]) { // drawn either way round
    if (turned) for (const r of rooms) { r.outline = [...r.outline].reverse(); r.walls = r.outline.map((_, i) => r.walls[(2 * r.outline.length - 2 - i) % r.outline.length]); }
    const { surfaces, problems, notes } = planSurfaces(rooms, { 1: mm }, job); assert.deepEqual(problems, []); assert.equal(surfaces.length, 5 + 4 + 1); assert.match(notes.join(' '), /Measure the rooms/);
    const by = (n: string) => surfaces.find(s => s.name === n)!, bath2 = by('Bath 2'), kitchen = by('Kitchen');
    close(ringArea(kitchen.outline) - ringArea(kitchen.openings[0].outline), ROOMS.Kitchen.area * IN2, 0.001, 'kitchen'); assert.equal(kitchen.openings[0].type, 'obstacle');
    // The bath is 64.5 in to the right of the kitchen's left wall and 4.5 in behind its back wall. Up on the sheet is back in the job.
    assert.ok(Math.abs(bath2.place.x - kitchen.place.x - inches(64.5)) < 2 && Math.abs(bath2.place.y - kitchen.place.y - inches(144 + 4.5)) < 2, JSON.stringify([bath2.place, kitchen.place]));
    const walls = surfaces.filter(s => s.name.startsWith('Bath 2, wall')), withDoor = walls.filter(w => w.openings.length); assert.equal(walls.length, 4); assert.equal(withDoor.length, 1);
    const w = withDoor[0], door = bounds([w.openings[0].outline]), wall = bounds([w.outline]); assert.equal(w.openings[0].type, 'door');
    assert.ok(Math.abs(wall.x1 - inches(99.5)) < 1 && Math.abs(wall.y1 - inches(96)) < 0.01 && Math.abs(door.y1 - inches(80)) < 0.01);
    // Seen from inside the bath, looking at the kitchen, its door is at the right: 5.5 to 37.5 in from the left wall of the bath, which is then on the right.
    assert.ok(Math.abs(wall.x1 - door.x1 - inches(5.5)) < 1 && Math.abs(door.x1 - door.x0 - inches(32)) < 1, JSON.stringify(door));
    const leaning = surfaces.filter(s => s.name.startsWith('Sunroom, wall')); assert.equal(leaning.length, 1); assert.ok(Math.abs(bounds([leaning[0].outline]).x1 - inches(Math.hypot(60, 48))) < 0.1);
    assert.equal(new Set(surfaces.map(s => s.id)).size, surfaces.length);
  }
  assert.match(planSurfaces([rooms[0]], {}, job).problems.join(), /no scale/);
});

test('files that cannot be read say why, and a page that is not there too', async () => {
  await assert.rejects(readPlan('house.dwg', Buffer.from('x')), /can save a PDF/); await assert.rejects(readPlan('house.pdf', Buffer.from('nothing')), /cannot be opened/); await assert.rejects(readPlan('house.png', Buffer.from('nothing')), /cannot be opened as a picture/); await assert.rejects(readPlan('house.pdf', Buffer.alloc(0)), /empty/);
  await assert.rejects(readPlan('house.pdf', housePlan({ filled: true, scale: 0.25 }, 2), 3), /has 2 pages/); assert.equal((await readPlan('house.pdf', housePlan({ filled: true, scale: 0.25 }, 2), 2)).sheet.pages, 2);
});
