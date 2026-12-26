// The ground floor of a house in one tile, tried through the MCP tools: rooms with doorways between them were laid each for itself, so no row met in a doorway; the floor under the walls there was
// missing; tile ran 30 ft through a doorway without a movement joint; heights 6 ft apart said “flat enough”; and wedges were bought for a room no crew sets in a day.
import test from 'node:test';
import assert from 'node:assert/strict';
import { area, bounds, poly, type Point } from '../src/core/geometry.ts';
import { tiledUnder } from '../src/core/inWay.ts';
import type { FieldLayer, Job } from '../src/core/job.ts';
import { putJoints } from '../src/core/joints.ts';
import { largestCuts } from '../src/core/largest.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { findings } from '../src/core/findings.ts';
import { prepSums, startPrep } from '../src/core/prep.ts';
import { doorsOf, newDoorway, putDoor } from '../src/core/doorways.ts';
import { sidesOf } from '../src/core/sides.ts';
import { countSpacing } from '../src/core/spacing.ts';
import { buildSpace, newShape, type Room } from '../src/core/spaces.ts';
import { newJob } from '../src/core/starter.ts';
import { toRoom } from '../src/core/surface.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { newThing } from '../src/core/things.ts';
import { addBehind, behindDoor, longThrough, openDoors, overlapProblems, settle, throughProblems, throughs } from '../src/core/through.ts';
import { openJoints } from '../src/core/movement.ts';
import { house, laid, room } from './houseJob.ts';
import { inches } from '../src/core/units.ts';
import { tryLayout } from '../src/core/findings.ts';
import { acrossDoors } from '../src/core/across.ts';
import { narrowPieces } from '../src/core/checks.ts';
import { labelsHtml, packageHtml, sheets } from '../src/install/package.ts';
import { sawCuts } from '../src/install/saw.ts';
import { layTile, moveTile, setDoors } from '../server/tools.ts';

const floor = (job: Job, id: string) => job.surfaces.find(s => s.id === id)!;
const wrong = (job: Job) => job.surfaces.flatMap(s => throughProblems(job, s));
/** The corners of all tiles of a floor, whole, as seen from above. */
const corners = (job: Job, id: string) => { const s = floor(job, id); return layoutSurface(job, id).layers[0].pieces.map(p => p.whole.map(q => toRoom(s, q).slice(0, 2) as Point)); };

test('a room is stood behind the doorway it belongs to, and the floor under the wall between is drawn', () => {
  const job = house(), hall = floor(job, 'hall-floor'), powder = floor(job, 'powder-floor'), b = bounds([hall.outline]);
  assert.ok(Math.abs(b.y1 - b.y0 - inches(148.5)) < 0.01); assert.equal(hall.outline.length, 4);
  assert.ok(Math.abs(area([poly(powder.outline)]) - inches(60) * inches(66) - inches(4.5) * inches(30)) < 1);
  // Its doorway is now where the two floors meet, and the one to the carpet stayed.
  const [{ side, door }] = doorsOf(powder); assert.ok(Math.abs(side.length - inches(30)) < 0.01); assert.equal(door.next, 'tile');
  assert.deepEqual(doorsOf(hall).map(x => x.door.next).sort(), ['carpet', 'tile', 'tile', 'tile']); assert.ok(throughs(job).every(t => t.gap < 0.01));
  assert.equal(new Set(throughs(job).map(t => [t.a.id, t.b.id].sort().join())).size, 3); assert.match(String(behindDoor(hall, 'door-4', [], 100)), /no doorway on the side/);
});

test('rows run on through every doorway when a house is laid, moved, or given its largest cuts', () => {
  const job = laid(); assert.deepEqual(wrong(job), []);
  // Tiles that lie across the doorway are the same tile on both floors, to a hundredth of a millimeter.
  const a = corners(job, 'great-room-floor'), b = corners(job, 'hall-floor'), same = b.filter(t => a.some(u => u.every((p, i) => Math.hypot(p[0] - t[i][0], p[1] - t[i][1]) < 0.01))); assert.ok(same.length >= 1, `${same.length}`);
  const moved = moveTile(job, { layer: 'great-room-floor-tile', up: 'full-first' } as Parameters<typeof moveTile>[1]); assert.deepEqual(wrong(moved.job), []); assert.match(moved.said.join(' '), /tile runs on through the doorways: Hall floor; Powder floor; Laundry floor/);
  assert.deepEqual(wrong(largestCuts(moved.job, ['hall-floor-tile'])!.job), []);
  // Moved by hand it no longer does, and that is said on one of the two floors.
  const off = { ...job, layers: job.layers.map(l => l.id === 'hall-floor-tile' ? { ...l, origin: [(l as FieldLayer).origin[0], (l as FieldLayer).origin[1] + 40] as Point } as FieldLayer : l) }, hall = floor(off, 'hall-floor');
  assert.match(findings(off, hall, tryLayout(off, hall)).wrong.join('\n'), /rows do not run on from Great room floor through the doorway \(Door\)\. They are 1 9\/16 in beside each other|rows do not run on from Great room floor/);
  // Another direction in the hall is a choice, not a fault.
  const across = layTile(job, { surfaces: ['hall-floor'], tile: 'plank', joint: '3/16 in', turned: 90 } as Parameters<typeof layTile>[1]).job; assert.deepEqual(wrong(across), []);
});

test('a floor laid later goes on from the one that is there, which stays', () => {
  const first = layTile(house(), { surfaces: ['great-room-floor'], tile: 'plank', joint: '3/16 in' } as Parameters<typeof layTile>[1]).job, next = layTile(first, { surfaces: ['hall-floor', 'laundry-floor'], tile: 'plank', joint: '3/16 in' } as Parameters<typeof layTile>[1]).job;
  assert.deepEqual(next.layers[0], first.layers[0]); assert.deepEqual(wrong(next), []);
});

test('tile through a doorway is one length: too long, it gets a joint there, and the rows still go on', () => {
  const job = laid(), limit = () => job.rules.jointSpacing, hall = floor(job, 'hall-floor'), all = putJoints(job, null, null), long = longThrough(job, limit); assert.equal(long.length, 1); assert.ok(Math.abs(long[0].length - inches(216 + 148.5)) < 1);
  assert.match(all.said.join('\n'), /Hall floor: a joint in the doorway \(Door\), because tile ran 30 ft 4 1\/2 in from Great room floor/); assert.deepEqual(longThrough(all.job, limit), []); assert.deepEqual(wrong(all.job), []);
  const j = floor(all.job, 'hall-floor').movementJoints, low = bounds([hall.outline]).y0; assert.equal(j.length, 1); assert.equal(j[0].runs, 'across'); assert.ok(j[0].at - low < inches(4.5) + 1, 'it lies in the doorway');
  // Said by the check as long as it is not there, once the great room itself is parted.
  const parted = { ...all.job, surfaces: all.job.surfaces.map(s => s.id === 'hall-floor' ? { ...s, movementJoints: [] } : s) }, s = floor(parted, 'hall-floor');
  assert.match(findings(parted, s, tryLayout(parted, s)).wrong.join('\n'), /Tile runs 364 1\/2 in without a movement joint, from Great room floor on through the doorway/);
});

test('a tile across a doorway is bought once, and fewer boxes with offcuts are named', () => {
  const job = laid(), tiles = job.surfaces.reduce((n, s) => n + new Set(layoutSurface(job, s.id).layers[0].pieces.map(p => p.tile)).size, 0), item = jobTakeoff(job).items.find(i => i.material.id === 'plank')!;
  assert.ok(item.used < tiles && item.used > tiles - 25, `${item.used} of ${tiles}`);
  const boxed = { ...job, materials: job.materials.map(m => m.id === 'plank' ? { ...m, pack: { ...m.pack, kind: 'box' as const, pieces: 6 } } : m) }; assert.match(jobTakeoff(boxed).items.find(i => i.material.id === 'plank')!.notes.join(' '), /With the same waste that is \d+ tiles, \d+ boxes in place of \d+\./);
});

test('heights further apart than half of the 10 ft line do not say that a floor is flat', () => {
  const job = laid(), s = floor(job, 'great-room-floor'), b = bounds([s.outline]), read = (every: number) => ({ ...job, prep: [{ ...startPrep(job, s), base: 'slab' as const, step: inches(every), readings: [0, 1, 2, 3].flatMap(r => [0, 1, 2, 3].map(c => ({ at: [b.x0 + c * inches(every), b.y0 + r * inches(every)] as Point, down: 25 }))) }] }), flat = (every: number) => prepSums(read(every))[0].checks.find(c => c.id === 'flat')!;
  assert.equal(flat(72).state, 'ask'); assert.match(flat(72).title, /too far apart/); assert.doesNotMatch(flat(24).title, /too far apart/);
});

test('wedges are for what the crew sets in a day, once its speed is known', () => {
  const job = laid(), tile = { system: 'lash' as const, from: inches(15), joint: 0, thick: [0, 1000] as [number, number] }, all = countSpacing(job, 'wedges', tile), day = (sqft: number) => countSpacing({ ...job, plan: { start: null, weekends: false, hours: 8, times: [{ task: 'floors', value: sqft * 92903.04 }] } }, 'wedges', tile);
  assert.ok(day(150) < all / 2, `${day(150)} of ${all}`); assert.ok(day(150) > all / 6); assert.ok(day(5000) >= all, 'all rooms in one day need all wedges');
});

test('rooms off a plan, side by side with a wall between: one doorway said to lead to tile joins them', () => {
  const doors = (next: 'unknown' | 'tile') => (s: Job['surfaces'][number], side: number, from: number) => putDoor(s, null, { side, door: newDoorway(s, sidesOf(s)[side], 'in', { from: inches(from), width: inches(36), next }) }), job = newJob('p', 'Plan', 'in');
  const [a, b] = [[0, 'A'], [124.5, 'B']].map(([x, name]) => buildSpace({ name: String(name), place: { x: inches(x as number), y: 0, z: 0, turnDeg: 0 }, shape: { ...newShape('room', 'in') as Room, width: inches(120), depth: inches(100) } }).surfaces[0]);
  job.surfaces = [doors('unknown')(a, 1, 20), doors('unknown')(b, 3, 44)]; assert.equal(throughs(job).length, 0);
  const made = setDoors(job, [{ surface: 'a-floor', door: 'door-1', next: 'tile' }] as Parameters<typeof setDoors>[1]); assert.match(made.said.join(), /A floor goes on 4 1\/2 in into the doorway to B floor/);
  assert.deepEqual(made.job.surfaces.map(s => doorsOf(s)[0].door.next), ['tile', 'tile']); assert.equal(throughs(made.job).length, 2);
});

test('the sheet of the second room says that the lines come from the first', () => {
  const job = laid(), text = packageHtml(job, 'today').replace(/<[^>]+>/g, ' '); assert.deepEqual([...text.matchAll(/The rows run on from ([^,:]+) through the doorway: carry its lines on/g)].map(m => m[1]), ['Great room floor', 'Hall floor', 'Hall floor']);
  assert.match(text, /A tile that lies across a doorway is one piece\. It is cut and numbered on the sheet of the room with the larger part of it/);
});

test('a tile across a doorway is one piece at the saw, on its label and in the checks', () => {
  const job = laid(), list = sheets(job), into = list.flatMap(s => s.cuts.cuts.filter(c => c.into).map(c => ({ on: s.surface.name, c }))); assert.ok(into.length >= 5, `${into.length}`);
  // No edge gap where the tile goes on: both parts end on the line, and every tile cut in one is as large as its parts together.
  const across = acrossDoors(job), tiles = [...new Set(across.values())]; assert.ok(tiles.length > into.length);
  for (const t of tiles) assert.ok(Math.abs(t.whole.area - t.parts.reduce((n, p) => n + p.piece.area, 0)) < 5, `${t.whole.area}`);
  assert.ok(tiles.some(t => !t.whole.cut), 'some are whole');
  // Every tile is on one sheet only: pieces and whole tiles of the lists together are the tiles that lie there.
  const listed = list.reduce((n, s) => n + s.cuts.cuts.reduce((k, c) => k + c.pieces.length, 0) + [...s.cuts.whole.values()].reduce((k, v) => k + v, 0), 0), parts = job.surfaces.reduce((n, s) => n + layoutSurface(job, s.id).layers[0].pieces.length, 0); assert.equal(listed, parts - tiles.reduce((n, t) => n + t.parts.length - 1, 0));
  assert.equal(sawCuts(list.map(s => ({ cuts: s.cuts, miters: [] }))).reduce((n, c) => n + c.pieces.reduce((k, p) => k + (p.twice ? p.count / 2 : p.count), 0), 0), list.flatMap(s => s.cuts.cuts).filter(c => c.kind === 'straight').reduce((n, c) => n + c.pieces.length, 0));
  // The other sheet says which number it has, and the label where it goes.
  const { on, c } = into[0], rest = list.flatMap(s => (s.cuts.rest ?? []).filter(r => r.label === c.label && r.on.name === on)); assert.equal(rest.length, c.pieces.length); assert.match(labelsHtml(job, list), new RegExp(`<b>${c.label}</b>.*?Across to: ${c.into![0]}`)); assert.match(packageHtml(job, 'today', list), new RegExp(`Lies across the doorway into ${c.into![0]}\\. Cut it in one piece`));
  // Where the rows do not meet, or a joint lies between, they are two pieces.
  const off = { ...job, layers: job.layers.map(l => l.id === 'hall-floor-tile' ? { ...l, origin: [(l as FieldLayer).origin[0] + 30, (l as FieldLayer).origin[1] + 40] as Point } as FieldLayer : l) }; assert.equal(acrossDoors(off).size, 0); assert.ok(sheets(off).every(s => !s.cuts.rest && s.cuts.cuts.every(x => !x.into)));
});

test('the best start leaves no sliver beside the jamb of a doorway', () => {
  const job = laid(); assert.deepEqual(job.surfaces.flatMap(s => narrowPieces(job, layoutSurface(job, s.id))), []);
});

test('tile under cabinets is named', () => {
  const job = laid(); assert.deepEqual(tiledUnder(job), []);
  const t = { ...newThing(job, 'base-cabinets'), surface: null, at: { x: inches(200), y: inches(-60), z: 0 }, size: [inches(84), inches(40), inches(34.5)] as [number, number, number] }, [x] = tiledUnder({ ...job, things: [t as Job['things'][number]] });
  assert.equal(x.floor.id, 'great-room-floor'); assert.ok(Math.abs(x.area - inches(84) * inches(40)) < 100);
});

test('rows still go on after the tile is moved in a house with movement joints, which go along', () => {
  let job = room(newJob('k', 'Kitchen', 'in'), 'Living', 300, 192, [['right', 36, 60, 'tile']]);
  job.materials = job.materials.map(m => m.id === 'charcoal-matte-12x24' ? { ...m, id: 'plank', name: 'Plank', size: [inches(47), inches(7.75)] as [number, number] } : m);
  job = room(job, 'Kitchen', 168, 192, [['left', 96, 60, 'tile']], ['living-floor', 'door']);
  job = putJoints(layTile(job, { surfaces: 'floors', tile: 'plank', joint: '1/8 in', turned: 90 } as Parameters<typeof layTile>[1]).job, null, null).job; assert.deepEqual(job.surfaces.map(s => s.movementJoints.length), [1, 1]); assert.deepEqual(wrong(job), []);
  for (const across of ['full-first', 'tile-centered', 'full-last'] as const) { const made = settle(job, moveTile(job, { layer: 'living-floor-tile', across } as Parameters<typeof moveTile>[1]).job); assert.deepEqual(wrong(made), [], across); assert.ok(made.surfaces.every(s => openJoints(made, s).size === 1), across); }
});

test('a room is put behind the doorway of a floor that is turned, with the wall between them', () => {
  const plain = room(newJob('h', 'House', 'in'), 'Hall', 120, 96, [['back', 30, 36, 'tile']]);
  for (const turnDeg of [0, 90, -37]) for (const wall of [0, 114.3]) {
    const job = { ...plain, surfaces: plain.surfaces.map(s => ({ ...s, place: { ...s.place, x: 500, y: -200, z: 40, turnDeg } })) }, at = { floor: 'hall-floor', door: openDoors(job)[0].door.id, wall, same: true };
    const shape = { ...newShape('room', 'in') as Room, width: inches(60), depth: inches(66), holes: [{ type: 'door' as const, wall: 'front' as const, across: inches(12), up: 0, width: inches(36), height: inches(80), depth: 0, next: 'tile' as const }] };
    const built = buildSpace({ name: 'Bath', place: { x: 0, y: 0, z: 0, turnDeg }, shape }, ['hall-floor']), whole = addBehind(job, at, built.surfaces); assert.ok(typeof whole !== 'string', String(whole));
    const next = { ...job, surfaces: whole.surfaces }, ways = throughs(next); assert.equal(ways.length, 2, `${turnDeg} ${wall}`); assert.ok(ways.every(t => t.gap < 0.2)); assert.equal(openDoors(next).length, 0); assert.ok(whole.made.every(s => Math.abs(s.place.z - 40) < 0.01));
  }
});

test('tile laid in one more room goes on from the rooms that have it, whichever is larger', () => {
  const all = laid();
  for (const { id, surface } of all.layers) {
    const before = { ...all, layers: all.layers.filter(l => l.id !== id) }, after = { ...all, layers: [...before.layers, { ...all.layers.find(l => l.id === id) as FieldLayer, origin: [33, 41] as Point }] }, next = settle(before, after);
    assert.deepEqual(next.surfaces.flatMap(s => throughProblems(next, s)), [], surface); assert.deepEqual(next.layers.filter(l => l.id !== id).map(l => (l as FieldLayer).origin), before.layers.map(l => (l as FieldLayer).origin), `${surface}: the others stay`);
  }
});

test('two rooms that lie over each other are named once, with how far, and rooms that only touch are not', () => {
  const job = house(), said = job.surfaces.flatMap(s => overlapProblems(job, s)); assert.deepEqual(said.length, 1, said.join('\n')); assert.match(said[0], /^Laundry floor and Powder floor lie over each other, by up to 60 in x 2 in\. /);
  // The laundry a little further off, and they stand clear.
  const clear = { ...job, surfaces: job.surfaces.map(s => s.id === 'laundry-floor' ? { ...s, place: { ...s.place, y: s.place.y + inches(2.1) } } : s) }; assert.deepEqual(clear.surfaces.flatMap(s => overlapProblems(clear, s)), []);
});
