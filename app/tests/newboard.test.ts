// A scanned space taken from the face of the old tile to that of the new board: sizes worked out by hand, corners that still meet, and the way back.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { describeChanges } from '../src/core/changes.ts';
import { addChoice, openChoice } from '../src/core/choices.ts';
import { findings } from '../src/core/findings.ts';
import { bounds } from '../src/core/geometry.ts';
import { readJob, SCHEMA_VERSION, writeJob, type Job, type Surface } from '../src/core/job.ts';
import { buildScan, startScanPlan, type Scanned, type ScanPlan } from '../src/core/scanned.ts';
import { addSeat, readSeat } from '../src/core/seats.ts';
import { meetings } from '../src/core/sides.ts';
import { newField, startedJob } from '../src/core/starter.ts';
import { toRoom } from '../src/core/surface.ts';
import { looseSizes, scanRecord, tapeFirst } from '../src/core/taped.ts';
import { changeFace, startTearout, tearoutOf } from '../src/core/tearout.ts';
import { newThing } from '../src/core/things.ts';
import { tearoutHtml } from '../src/install/package.ts';
import { pairOf } from '../src/install/refit.ts';
import { speak } from '../src/install/spanish.ts';
import { boardPlans, tape, toBoard } from '../src/install/tape.ts';

const near = (a: number, b: number, off = 0.01) => assert.ok(Math.abs(a - b) <= off, `${a} is not ${b}`);
const W = 1500, D = 900, H = 2100, corners: Scanned['corners'] = {};
for (const [a, y] of [['back', 0], ['front', -D]] as const) for (const [b, x] of [['left', 0], ['right', W]] as const) for (const [c, z] of [['floor', 0], ['ceiling', H]] as const) corners[`${a} ${b} ${c}`] = [x, y, z];
const found: Scanned = { mm: 1, sizedBy: 'tile', about: 0.02, warnings: [], corners, walls: ['back', 'floor', 'left', 'right', 'front'], sizes: { width: { mm: W, between: 'walls' }, depth: { mm: D, between: 'walls' }, height: { mm: H, between: 'walls' } } };
const niche = (wall: 'back' | 'left', across: number) => ({ type: 'niche' as const, wall, across, up: 1100, width: 300, height: 300, depth: 90 });
/** Tiled everywhere, with what comes out listed: 9.525 of tile and 12.7 of board on every wall. */
function scanned(kind: ScanPlan['kind'], more: Partial<ScanPlan> = {}): Job {
  const job = startedJob('t', 'T', 'mm'), plan: ScanPlan = { ...startScanPlan(found, kind, 'mm'), marks: kind === 'room' ? [] : [niche('back', 1000), niche('left', 300)], ...more }, made = buildScan(found, plan, job); assert.deepEqual(made.problems, []);
  const all = { ...job, surfaces: made.surfaces, things: made.things, layers: made.surfaces.filter(s => s.type !== 'other').map(s => newField(`f-${s.id}`, 'Tile', s.id)), scans: [scanRecord(job, made, { name: plan.name, file: 'a.mp4', on: '2026-12-24', measured: null })] };
  return readJob(writeJob({ ...all, tearout: startTearout(all) }));
}
const wall = (job: Job, name: string): Surface => job.surfaces.find(s => s.name.toLowerCase().endsWith(name))!, face = (job: Job, name: string) => job.tearout!.faces.find(f => f.surface === wall(job, name).id)!.id;
const wide = (s: Surface) => { const b = bounds([s.outline]); return b.x1 - b.x0; }, pairs = (job: Job) => [...new Set(meetings(job).map(pairOf))].sort(), at = (s: Surface, i = 0) => toRoom(s, s.outline[i]);
const scan = (job: Job) => job.scans![0], ID = (job: Job) => scan(job).id;
/** Everything where it was, to the hundredth of a millimetre the file keeps. */
function alike(a: Job, b: Job) {
  assert.deepEqual(a.surfaces.map(s => s.id), b.surfaces.map(s => s.id));
  a.surfaces.forEach((s, k) => { const o = b.surfaces[k]; s.outline.forEach((_, i) => at(s, i).forEach((v, n) => near(v, at(o, i)[n], 0.05))); s.openings.forEach((x, i) => x.outline.forEach((p, j) => toRoom(s, p).forEach((v, n) => near(v, toRoom(o, o.openings[i].outline[j])[n], 0.05)))); });
  a.things.forEach((t, i) => { for (const k of ['x', 'y', 'z'] as const) near(t.at[k], b.things[i].at[k], 0.05); });
}

for (const kind of ['shower', 'tub', 'room'] as const) test(`a ${kind} is drawn to the new board, and back`, () => {
  let job = scanned(kind); const t = job.tearout!; job = { ...job, tearout: changeFace(changeFace(t, face(job, 'left wall'), { behind: 'mortar' }), face(job, 'left wall'), { behindThick: 38.1 }) };
  const [plan] = boardPlans(job); assert.equal(plan.done, false);
  // Left: 9.525 + 38.1 - 12.7. Elsewhere the new board is as thick as the old one, so only the tile is gained.
  near(plan.out.left, 34.925); near(plan.out.right, 9.525); near(plan.out.back, 9.525); near(plan.out.front, kind === 'room' ? 9.525 : 0); near(plan.width, 1500 + 34.925 + 9.525);
  const { job: next, notes } = toBoard(job, ID(job)); assert.deepEqual(notes.filter(n => /no longer/.test(n)), []); assert.deepEqual(pairs(next), pairs(job)); assert.deepEqual(readJob(writeJob(next)), next);
  near(wide(wall(next, 'back wall')), wide(wall(job, 'back wall')) + 44.45); near(wide(wall(next, 'left wall')), wide(wall(job, 'left wall')) + (kind === 'room' ? 19.05 : 9.525));
  near(at(wall(next, 'left wall'))[0], at(wall(job, 'left wall'))[0] - 34.925); near(at(wall(next, 'right wall'))[0], at(wall(job, 'right wall'))[0] + 9.525); near(at(wall(next, 'back wall'))[1], at(wall(job, 'back wall'))[1] + 9.525);
  // A niche stays where it is in the room but for the wall it is in, and keeps its size.
  if (kind !== 'room') for (const [name, by] of [['back wall', [0, 9.525]], ['left wall', [-34.925, 0]]] as const) { const o = (j: Job) => { const s = wall(j, name); return s.openings.find(o => o.type === 'niche')!.outline.map(p => toRoom(s, p)); }, was = o(job); o(next).forEach((p, i) => { near(p[0], was[i][0] + by[0]); near(p[1], was[i][1] + by[1]); near(p[2], was[i][2]); }); }
  assert.equal(boardPlans(next)[0].done, true); near(scan(next).width, plan.width); assert.match(describeChanges(job, next).join(), /drawn to the new board/);
  // The table still starts from the old tile.
  const gain = (j: Job) => tearoutOf(j)!.gains.map(g => [g.now, g.open, g.done].map(n => n === null ? null : +n.toFixed(1))); assert.deepEqual(gain(next), gain(job));
  const home = toBoard(next, ID(next), true).job; alike(home, job); assert.deepEqual({ ...scan(home), at: null }, { ...scan(job), at: null }); assert.deepEqual(pairs(home), pairs(job));
});

test('sizes for the new board wait for the tape, and one taped there is kept', () => {
  let job = scanned('shower'); job = tape(job, ID(job), 'width', 1510); let next = toBoard(job, ID(job)).job;
  near(scan(next).width, 1529.05); assert.deepEqual(scan(next).taped, []); assert.deepEqual(looseSizes(next).map(l => [l.size, l.off]), [['width', null], ['depth', 18.1905], ['height', 42]]);
  assert.equal(tapeFirst(next), 'Check by tape before anything is cut or ordered. Only from the scan so far: Shower, height 2100 mm (may be off by 42 mm). Worked out for the new board, to be measured when it is up: Shower, width 1529 mm, depth 910 mm (may be off by 18 mm).');
  assert.match(findings(next, wall(next, 'back wall')).unsure.join(), /Sizes are from a video/);
  assert.deepEqual(toBoard(next, ID(next)).job, next, 'pressed twice it does nothing more');
  // The old wall turns out to be thicker.
  const thick = { ...next, tearout: changeFace(next.tearout!, face(next, 'right wall'), { behindThick: 25.4 }) }; assert.equal(boardPlans(thick)[0].done, false); const again = toBoard(thick, ID(next)).job; near(scan(again).width, 1541.75); assert.deepEqual(pairs(again), pairs(job));
  // Now the board is up and somebody measures.
  next = tape(again, ID(again), 'width', 1536); assert.deepEqual(scan(next).taped, ['width']); near(wide(wall(next, 'back wall')), wide(wall(job, 'back wall')) + 26); assert.equal(boardPlans(next)[0].done, true);
  const later = toBoard({ ...next, tearout: { ...next.tearout!, board: 15.875 } }, ID(next)).job; near(scan(later).width, 1536); near(scan(later).depth, 900 + 22.225 - 15.875); assert.deepEqual(scan(later).taped, ['width']);
  const home = toBoard(later, ID(later), true).job; near(scan(home).width, 1510); assert.deepEqual(scan(home).taped, ['width']); assert.equal(scan(home).board, undefined); alike(home, job);
});

test('where only the tile comes off, no new board goes on', () => {
  let job = scanned('shower'); job = { ...job, tearout: { ...job.tearout!, faces: job.tearout!.faces.map(f => ({ ...f, behind: 'stays' as const })) } }; near(toBoard(job, ID(job)).job.scans![0].width, 1519.05);
  const bare = { ...job, tearout: undefined }; assert.deepEqual(boardPlans(bare), []); assert.throws(() => toBoard(bare, ID(job)), /List what comes out first/); assert.throws(() => toBoard(job, 'x'), /no scanned space/);
});

test('a bench, a corner seat, fittings and the tile keep together', () => {
  for (const along of ['left', 'right', 'back'] as const) { const job = scanned('shower', { bench: { along, depth: 350, height: 450 }, marks: [] }), next = toBoard(job, ID(job)).job; assert.deepEqual(pairs(next), pairs(job), along); const top = (j: Job) => j.surfaces.find(s => /bench$|bench top|bench seat/i.test(s.name))!, size = (j: Job) => { const b = bounds([top(j).outline]); return [b.x1 - b.x0, b.y1 - b.y0].sort((a, b) => a - b)[0]; }; near(size(next), size(job), 0.02); }
  let job = scanned('shower', { marks: [{ type: 'shower-valve', wall: 'left', across: 400, up: 1000, width: 178, height: 178, depth: 0 }] }); job = addSeat(job, wall(job, 'back wall').id, 'left', 'seat').job;
  job = { ...job, things: [...job.things, { ...newThing(job, 'shower-head', wall(job, 'back wall')), id: 'mid' }, newThing(job, 'glass-slider', wall(job, 'back wall'))] };
  const next = toBoard(job, ID(job)), seat = (j: Job) => readSeat(j, j.surfaces.find(s => s.type === 'other' && s.outline.length === 3)!.id)!; assert.deepEqual(pairs(next.job), pairs(job)); near(seat(next.job).size.leg, seat(job).size.leg); near(seat(next.job).size.up, seat(job).size.up);
  const thing = (j: Job, k: string) => j.things.find(t => t.kind === k)!.at; near(thing(next.job, 'shower-valve').x, thing(job, 'shower-valve').x - 9.525); near(thing(next.job, 'shower-head').y, thing(job, 'shower-head').y + 9.525); near(thing(next.job, 'shower-head').x, thing(job, 'shower-head').x);
  assert.match(next.notes.join(), /still fits: shower door, sliding glass/); alike(toBoard(next.job, ID(job), true).job, job);
  // Fittings hang off the face of the tile, and follow a taped size too.
  const right = { ...job, things: [newThing(job, 'shower-valve', wall(job, 'right wall'))] }, w = tape(right, ID(job), 'width', 1520); near(w.things[0].at.x, right.things[0].at.x + 20);
});

test('a linear drain stays along its wall, one from wall to wall gets longer and is named', () => {
  for (const [file, longer] of [['walk-in-shower', true], ['hill-country-shower', false], ['marble-bathroom', false]] as const) {
    const was = readJob(readFileSync(new URL(`../samples/${file}.json`, import.meta.url), 'utf8')), low = at(wall(was, 'shower back wall')), size = (n: string, up = false) => { const b = bounds([wall(was, n).outline]); return up ? b.y1 - b.y0 : b.x1 - b.x0; };
    let job: Job = { ...was, scans: [{ id: 'shower', name: 'Shower', file: 'a.mp4', on: '2026-12-24', about: 0.02, at: { x: low[0], y: low[1], z: low[2] }, width: size('shower back wall'), depth: size('shower left wall'), height: size('shower back wall', true), taped: [], surfaces: was.surfaces.filter(s => /shower/i.test(s.name)).map(s => s.id) }] }; job = { ...job, tearout: startTearout(job) };
    const { job: next, notes } = toBoard(job, 'shower'); assert.deepEqual(pairs(next), pairs(job), file); assert.equal(/drain from wall to wall/.test(notes.join()), longer, file); assert.deepEqual(next.surfaces.filter(s => !/shower/i.test(s.name)), job.surfaces.filter(s => !/shower/i.test(s.name))); assert.deepEqual(readJob(writeJob(next)), next);
  }
});

test('every design of the job goes along', () => {
  const job = addChoice(scanned('shower'), 'Second'), next = toBoard(job, ID(job)).job, other = openChoice(next, next.choices![0].id); near(scan(other).width, 1519.05); assert.deepEqual(other.surfaces.map(s => s.outline), next.surfaces.map(s => s.outline));
  const taped = openChoice(tape(next, ID(job), 'depth', 915), next.choices![0].id); assert.deepEqual(scan(taped).taped, ['depth']); near(scan(taped).depth, 915);
});

test('the paper says where the drawings end, in Spanish too, and older files still open', () => {
  const job = scanned('shower'), next = toBoard(job, ID(job)).job; assert.match(tearoutHtml(job, 'today'), /drawings end at the old tile/); assert.match(tearoutHtml(next, 'today'), /drawings end at the new board/);
  for (const j of [job, next, tape(next, ID(job), 'height', 2110)]) assert.deepEqual(speak(tearoutHtml(j, 'January 5, 2027'), j, 'es').left, []);
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v46.json', import.meta.url), 'utf8')); assert.equal(old.schemaVersion, 46); assert.ok(old.scans.length); assert.deepEqual(readJob(JSON.stringify(old)), { ...old, schemaVersion: SCHEMA_VERSION });
});
