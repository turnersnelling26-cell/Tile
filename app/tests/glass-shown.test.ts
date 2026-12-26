// Glass made to measure is seen where it will stand: in 3D and pictures, and by name and size on what the client approves.
import test from 'node:test';
import assert from 'node:assert/strict';
import { paneEnds } from '../src/core/base.ts';
import { glassOpenings, glassToClient, madePanes, undrawn, withGlass, type GlassOpening, type GlassPatch } from '../src/core/glassOrder.ts';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { sceneMark } from '../src/core/marks.ts';
import { priceOf } from '../src/core/price.ts';
import { buildShower, newShower, type Shower } from '../src/core/shower.ts';
import { newField, newJob } from '../src/core/starter.ts';
import { faceOf, newThing } from '../src/core/things.ts';
import { inches } from '../src/core/units.ts';
import { sheets } from '../src/install/package.ts';
import { presentationHtml } from '../src/share/presentation.ts';
import { forApprovalHtml } from '../src/share/forApproval.ts';
import { proposalHtml } from '../src/share/proposal.ts';

const near = (a: number, b: number, what = '') => assert.ok(Math.abs(a / 25.4 - b) < 0.02, `${what} ${a / 25.4}, not ${b}`);
/** 60 x 36 in with a curb of 5 in, 7/16 in of tile and mortar on every wall. The back wall is at y 0. */
function shower(more: Partial<Shower> = {}): Job {
  const { surfaces, problems } = buildShower({ ...newShower('in', 2), ...more }); assert.deepEqual(problems, []);
  const start = newJob('glass', 'Glass', 'in'), tile = start.materials.find(m => m.type === 'tile')!.id, grout = start.materials.find(m => m.type === 'grout')!.id;
  return { ...start, surfaces, layers: surfaces.filter(s => !s.name.endsWith('drain')).map((s, i) => newField(`l${i}`, 'Field tile', s.id, tile, grout)) };
}
const all = (job: Job): GlassOpening[] => { const x = glassOpenings(job); assert.ok(typeof x !== 'string', String(x)); return x; };
const put = (job: Job, patch: GlassPatch, i = 0): Job => readJob(writeJob({ ...job, ...withGlass(job, all(job)[i], patch) }));
/** From the left wall, seen from outside, in inches. */
const spans = (job: Job, wall = 0) => madePanes(job).map(t => { const x = paneEnds(t).map(p => (p[0] - wall) / 25.4); return [t.kind, +Math.min(...x).toFixed(2), +Math.max(...x).toFixed(2)]; });

test('a fixed pane stands on the finished curb at its end, and follows its sizes', () => {
  const bare = shower(), job = put(bare, { use: 'fixed', height: inches(78), pane: inches(32), from: 0 }), [t, ...more] = madePanes(job); assert.equal(more.length, 0);
  assert.equal(t.kind, 'glass'); assert.deepEqual(spans(job), [['glass', 0.44, 32.44]]); near(t.size[2], 78); assert.equal(t.turnDeg, 0);
  const curb = job.surfaces.find(s => s.name.endsWith('curb, top'))!; near(t.at.z, 4.05 + faceOf(job, curb) / 25.4, 'on the tile of the curb'); for (const p of paneEnds(t)) near(-p[1], 38.5, 'over the middle of the curb');
  assert.deepEqual(spans(put(job, { pane: inches(28) })), [['glass', 0.44, 28.44]]); assert.deepEqual(spans(put(job, { from: inches(27.125) })), [['glass', 27.56, 59.56]]); near(madePanes(put(job, { height: inches(72) }))[0].size[2], 72);
  assert.deepEqual(spans(put(job, { pane: null })), [['glass', 0.44, 59.56]], 'the whole opening');
  assert.deepEqual(job.things, [], 'nothing is kept in the job'); assert.deepEqual(madePanes({ ...job, glass: undefined }), []); assert.deepEqual(madePanes(bare), []);
  const marks = [bare, job, put(job, { pane: inches(28) }), put(job, { height: inches(72) })].map(sceneMark); assert.equal(new Set(marks).size, 4, 'an older picture is told from a new one'); assert.equal(sceneMark(put(bare, { metal: 'brass' })), marks[0], 'and stays good where no glass is seen');
  const turned = { ...job, surfaces: job.surfaces.map(s => ({ ...s, place: { ...s.place, x: -s.place.y, y: s.place.x, turnDeg: s.place.turnDeg + 90 } })) }, [q] = madePanes(turned); assert.equal(q.turnDeg, 90); for (const p of paneEnds(q)) near(p[0], 38.5);
});

test('what is not decided is not drawn, and it says what is missing', () => {
  for (const [patch, says] of [[{ use: 'fixed', pane: inches(32), from: 0 }, 'its height'], [{ use: 'fixed', height: inches(78), pane: inches(32) }, 'where it stands'], [{ use: 'door', height: inches(78) }, 'its width, the side of the hinges'], [{ height: inches(78) }, 'what stands there']] as [GlassPatch, string][]) { const job = put(shower(), patch); assert.deepEqual(madePanes(job), []); assert.equal(undrawn(all(job)[0]), says); }
  assert.deepEqual(madePanes(put(shower(), { use: 'none', height: inches(78) })), []);
});

test('a door hangs on its side, with fixed glass beside it', () => {
  const left = put(shower(), { use: 'door', height: inches(78), pane: inches(28), hinge: 'left' }), right = put(left, { hinge: 'right' });
  assert.deepEqual(spans(left), [['glass-door', 0.44, 28.44], ['glass', 28.44, 59.56]]); assert.deepEqual(spans(right), [['glass', 0.44, 31.56], ['glass-door', 31.56, 59.56]]);
  // Hinges are drawn at the left of a door, so this one is turned to have them at the wall.
  const door = madePanes(right)[1]; assert.equal(door.turnDeg, 180); near(paneEnds(door)[0][0], 59.56); near(-paneEnds(door)[0][1], 38.5);
  assert.deepEqual(spans(put(shower(), { use: 'slider', height: inches(76) })), [['glass-slider', 0.44, 59.56]]);
});

test('glass round a corner has a pane on each run', () => {
  let job = shower({ walls: { back: true, left: true, right: false }, curb: { height: inches(4), width: inches(5), round: { right: true } } }); assert.equal(all(job).length, 2);
  for (const i of [0, 1]) job = put(job, { use: 'fixed', height: inches(78) }, i); const panes = madePanes(job); assert.equal(panes.length, 2); assert.equal(Math.abs(panes[0].turnDeg - panes[1].turnDeg) % 180, 90);
  const ends = panes.map(paneEnds), gap = Math.min(...ends[0].flatMap(p => ends[1].map(q => Math.hypot(p[0] - q[0], p[1] - q[1])))); assert.ok(gap < 2, `they meet: ${gap}`);
});

test('a glass that stands there already is not doubled', () => {
  const job = put(shower(), { use: 'fixed', height: inches(78), pane: inches(32), from: 0 }), curb = job.surfaces.find(s => s.name.endsWith('curb, top'))!, own = newThing(job, 'glass', curb), at = { ...own, at: { ...own.at, x: inches(1), y: -inches(38.5), z: inches(4.4) }, turnDeg: 0 };
  assert.deepEqual(madePanes({ ...job, things: [at] }), []); assert.equal(all({ ...job, things: [at] })[0].there[0].id, own.id);
});

test('the client reads it by name and size, and the price does not change', () => {
  const bare = shower(), job = put(bare, { use: 'fixed', height: inches(78), pane: inches(32), from: 0 }), says = /Fixed glass made to measure, 32 in wide, 78 in high, at the left end, open at the right \(seen from outside the shower\)/;
  assert.match(glassToClient(job)[0].what, says); assert.deepEqual(glassToClient(bare), []); assert.equal(priceOf(job).total, priceOf(bare).total);
  const list = sheets(job); for (const html of [forApprovalHtml(job, 'December 26, 2026', list), presentationHtml(job, 'December 26, 2026', list), proposalHtml(job, 'December 26, 2026')]) { assert.match(html, says); assert.equal(html.match(/Fixtures and glass/g)!.length, 1); assert.equal(html.match(/Fixed glass made to measure/g)!.length, 1); }
  assert.match(forApprovalHtml(job, 'x', list), /Shower head and valve/); assert.match(forApprovalHtml(bare, 'x'), /Shower head, valve and glass/);
  assert.match(glassToClient(put(shower(), { use: 'door' }))[0].what, /^Hinged glass door made to measure, width still open, height still open$/);
});
