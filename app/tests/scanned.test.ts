// What a room scan found, made into surfaces: sizes worked out by hand, no video.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { beforeOf, withFrames } from '../src/core/before.ts';
import { designOnly } from '../src/core/changes.ts';
import { bounds } from '../src/core/geometry.ts';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { alongWall, boxOver, boxSize, buildScan, fromPicture, moveBox, onWall, readScan, scaleOf, scanHints, startScanPlan, toPicture, type Scanned, type ScanPlan } from '../src/core/scanned.ts';
import { startedJob } from '../src/core/starter.ts';
import { toRoom } from '../src/core/surface.ts';

/** A shower of 1500 x 900 x 2100 mm that the scan, not knowing its size, took for 1650 x 990 x 2310. */
const K = 1.1, W = 1500, D = 900, H = 2100, corners: Scanned['corners'] = {};
for (const [a, y] of [['back', 0], ['front', -D]] as const) for (const [b, x] of [['left', 0], ['right', W]] as const) for (const [c, z] of [['floor', 0], ['ceiling', H]] as const) corners[`${a} ${b} ${c}`] = [x * K, y * K, z * K];
const found: Scanned = { mm: 1, sizedBy: 'guess', about: 0.2, aboutOnceSized: 0.03, warnings: [], corners, walls: ['back', 'floor', 'left', 'right'],
  sizes: { width: { mm: W * K, between: 'walls' }, depth: { mm: D * K, between: 'seen to here' }, height: { mm: H * K, between: 'seen to here' } }, tile: { across: 155 * K, up: 79 * K, apart: 0.01 },
  steps: [{ wall: 'back', in: -89.3 * K, low: [560 * K, 80, 1120 * K], high: [915.7 * K, 90, 1425.3 * K] }, { wall: 'back', in: 12, low: [0, 0, 0], high: [500, 0, 500] }, { wall: 'floor', in: 400 * K, low: [0, -800, 440], high: [1600, 0, 440] }],
  // From the middle, 1.5 m in front of the back wall, looking straight at it.
  camera: { width: 720, height: 1280, lens: [900, 360, 640, 0.02] }, pictures: [{ at: 0, from: [750 * K, -1500 * K, 1400 * K], turn: [[1, 0, 0], [0, 0, -1], [0, 1, 0]] }], frames: [{ file: 'frame-1.jpg', picture: 0 }] };
const job = (units: 'in' | 'mm' = 'mm') => startedJob('t', 'T', units), plan = (more: Partial<ScanPlan> = {}, kind: ScanPlan['kind'] = 'shower') => ({ ...startScanPlan(found, kind, 'mm'), ...more });
const near = (a: number, b: number, off = 0.01) => assert.ok(Math.abs(a - b) <= off, `${a} is not ${b}`), wide = (j: { surfaces: Job['surfaces'] }, name: string) => { const b = bounds([j.surfaces.find(s => s.name.endsWith(name))!.outline]); return [b.x1 - b.x0, b.y1 - b.y0]; };
const TILE = { by: 'tile', width: 155, height: 79 } as const;

test('nothing is built on a guess', () => {
  const b = buildScan(found, plan(), job()); assert.equal(b.surfaces.length, 0); assert.match(b.problems[0], /only guessed/);
});

test('a tile sets the size, also when it was read as half, two or three', () => {
  near(scaleOf(found, plan({ ruler: TILE })).factor, 1 / K, 1e-6);
  for (const [a, b] of [[0.5, 1], [2, 1], [3, 1], [1 / 3, 1], [1, 2], [1, 3]]) near(scaleOf({ ...found, tile: { across: 155 * K * a, up: 79 * K * b, apart: 0 } }, plan({ ruler: TILE })).factor, 1 / K, 1e-6);
  const other = scaleOf(found, plan({ ruler: { by: 'tile', width: 155, height: 110 } })); assert.match(other.problem, /proportions/); assert.ok(other.about > 0.3);
  assert.match(scaleOf({ ...found, tile: { across: null, up: null, apart: 0 } }, plan({ ruler: TILE })).problem, /No regular tile/);
});

test('one measured size sets the others, and comes out exactly as typed', () => {
  const b = buildScan(found, plan({ ruler: { by: 'width', mm: 1503 } }), job()); assert.deepEqual(b.sizes, { width: 1503, depth: 900, height: 2105 }); assert.equal(wide(b, 'back wall')[0], 1503);
  near(b.about, 0.03, 1e-9);
  // One typed over what the video says is kept too, and is not rounded with the rest.
  const typed = buildScan(found, moveBox(plan({ ruler: TILE }), { top: 84.375 * 25.4 * K }), job('in')); near(typed.sizes.height, 84.375 * 25.4, 1e-6); near(typed.sizes.depth, 35.5 * 25.4, 1e-6);
});

test('a shower with a niche, a drain and its fittings where they were marked', () => {
  const at = (v: number) => v * K, start = job(), b = buildScan(found, plan({ ruler: TILE, drain: { x: at(700), y: at(-420) }, marks: [
    { type: 'niche', wall: 'back', across: at(560), up: at(1120), width: at(355), height: at(305), depth: at(90) },
    { type: 'shower-valve', wall: 'left', across: at(500), up: at(1100), width: at(180), height: at(180), depth: 0 }, { type: 'shower-head', wall: 'right', across: at(300), up: at(2050), width: at(200), height: at(250), depth: 0 }] }), start);
  assert.deepEqual(b.problems, []);
  const niche = b.surfaces.find(s => s.name.includes('niche, back'))!; near(niche.place.x, 560); near(niche.place.y, 90); near(niche.outline[1][0] - niche.outline[0][0], 355);
  const drain = b.surfaces.find(s => s.name.toLowerCase().includes('drain'))!, mid = toRoom(drain, [bounds([drain.outline]).x1 / 2 + bounds([drain.outline]).x0 / 2, (bounds([drain.outline]).y0 + bounds([drain.outline]).y1) / 2]); near(mid[0], 700, 0.5); near(mid[1], -420, 0.5);
  // Middle of the valve: 500 + 90 from the front of the left wall, so 310 in front of the back wall. The left wall faces right, the right one left.
  const [valve, head] = b.things, middle = (t: typeof valve) => { const r = t.turnDeg * Math.PI / 180; return [t.at.x + Math.cos(r) * t.size[0] / 2, t.at.y + Math.sin(r) * t.size[0] / 2, t.at.z + t.size[2] / 2]; };
  near(middle(valve)[1], -310, 0.5); near(middle(valve)[2], 1190, 0.5); near(middle(valve)[0], 0, 1); near(middle(head)[1], -400, 0.5); near(middle(head)[0], 1500, 1);
  assert.ok(!b.notes.some(n => /drain was marked/.test(n))); assert.ok(b.notes.some(n => /depth only goes as far/.test(n)));
  // The phone stood 1500 in front of the back wall, 1400 up, and looked straight at it.
  assert.deepEqual(b.views.map(v => [v.name, v.from, v.to]), [['As in the video, 1', { x: 750, y: -1500, z: 1400 }, { x: 750, y: 500, z: 1400 }]]); near(b.views[0].fovDeg, 70.83);
  // The frame of the video goes with the view, and a view without one is kept.
  assert.deepEqual(b.frames, { [b.views[0].id]: 'frame-1.jpg' }); const [framed] = withFrames(b.views, b.frames, new Map([['frame-1.jpg', new Uint8Array([255, 216, 255])]])); assert.equal(framed.before, 'data:image/jpeg;base64,/9j/'); assert.deepEqual(withFrames(b.views, b.frames, new Map()), b.views);
  const kept = readJob(writeJob({ ...start, views: [framed] })), shot = { ...framed, before: undefined, id: 'p', name: 'P', width: 2, height: 1, surroundings: true, made: '0'.repeat(16), jpeg: 'data:image/jpeg;base64,AAAA' };
  assert.equal(beforeOf(kept, shot), framed.before); assert.equal(beforeOf(kept, { ...shot, fovDeg: 50 }), null); assert.equal(designOnly(kept).views[0].before, undefined, 'an approval does not keep it again');
  readJob(writeJob({ ...start, surfaces: b.surfaces, things: b.things, views: b.views })); // a job that can be kept
});

test('a tub and a room, beside what is there already', () => {
  const tub = buildScan(found, plan({ ruler: TILE, rim: 400, marks: [{ type: 'window', wall: 'back', across: 500 * K, up: 1300 * K, width: 400 * K, height: 500 * K, depth: 0 }] }, 'tub'), job());
  assert.deepEqual(wide(tub, 'back wall'), [1500, 1700]); near(tub.surfaces[0].openings[0].outline.reduce((m, p) => Math.min(m, p[1]), 1e9), 900);
  const was = { ...job(), surfaces: tub.surfaces }, room = buildScan(found, plan({ ruler: TILE, walls: { back: true, left: true, right: false, front: false }, marks: [{ type: 'door', wall: 'left', across: 50 * K, up: 40, width: 600 * K, height: 2000 * K, depth: 0 }] }, 'room'), was);
  assert.deepEqual(room.problems, []); assert.deepEqual(wide(room, 'floor'), [1500, 900]); assert.equal(room.surfaces.length, 3); assert.ok(Math.min(...room.surfaces.map(s => s.place.x)) >= 2400);
});

test('marks that do not fit are refused with the reason', () => {
  const m = { type: 'niche', wall: 'back', across: 1400 * K, up: 1000, width: 300, height: 300, depth: 90 } as const;
  assert.match(buildScan(found, plan({ ruler: TILE, marks: [m] }), job()).problems[0], /niche on the back wall reaches past/);
  assert.match(buildScan(found, plan({ ruler: TILE, walls: { back: false, left: true, right: true, front: false }, marks: [{ ...m, across: 0 }] }), job()).problems[0], /not tiled/);
  assert.match(buildScan(found, plan({ ruler: TILE, marks: [{ ...m, across: 0 }] }, 'room'), job()).problems[0], /niche can be drawn/);
});

test('hints are the recess and the rim, not the noise', () => {
  const [niche, ...more] = scanHints(found, plan({ ruler: TILE }), 'mm'); assert.equal(more.length, 0); assert.match(niche.words, /back wall, about 355 x 305 mm, 90 mm deep|back wall, about 355 mm x 305 mm, 90 mm deep/); near(niche.mark!.across, 560 * K);
  const curb = scanHints({ ...found, steps: [{ wall: 'floor', in: 100 * K, low: [150 * K, -890 * K, 0], high: [1400 * K, -770 * K, 0] }] }, plan({ ruler: TILE }), 'mm')[0].curb!; assert.deepEqual([curb.height, curb.width], [100, 120]); near(curb.front, -770 * K);
  near(scanHints(found, plan({ ruler: TILE }, 'tub'), 'mm').find(h => h.rim)!.rim!, 400);
});

test('places on every wall and in the picture go there and back; marks stay when a side moves', () => {
  const p = plan(), { box } = p;
  for (const w of ['back', 'left', 'right', 'front'] as const) { const [a, u] = alongWall(box, w, onWall(box, w, 123, 456)); near(a, 123, 1e-6); near(u, 456, 1e-6); }
  const spot: [number, number, number] = [300, 0, 900], px = toPicture(found, 0, spot)!; assert.ok(px[0] < 360 && px[1] > 640, 'left of the middle and below it'); fromPicture(found, 0, px, 1, 0)!.forEach((v, i) => near(v, spot[i], 0.01));
  assert.equal(toPicture(found, 0, [0, -3000, 0]), null); assert.ok(boxOver(found, 0, box).length >= 4);
  const marked = moveBox({ ...p, marks: [{ type: 'niche', wall: 'back', across: 600, up: 1000, width: 300, height: 300, depth: 90 }] }, { left: 50, floor: -20 }); assert.equal(marked.marks[0].across, 550); assert.equal(marked.marks[0].up, 1020); near(boxSize(marked.box).width, W * K - 50);
  assert.equal(moveBox(p, { right: 20 }), p, 'a box cannot be turned inside out');
});

test('something else is not taken for a scan', () => { readScan(JSON.parse(JSON.stringify(found))); for (const bad of [null, {}, { ...found, corners: {} }, { ...found, mm: 'x' }]) assert.throws(() => readScan(bad), /not a result/); });
