// A new shower or tub that starts with a ready-made niche: size, buying list and hole in the board from the first moment.
import test from 'node:test';
import assert from 'node:assert/strict';
import { catalog } from '../server/catalog.ts';
import { liveParts, workGroups } from '../src/core/amounts.ts';
import { takeReady, setReady } from '../src/core/fitted.ts';
import { bounds } from '../src/core/geometry.ts';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { newJob } from '../src/core/starter.ts';
import { asReady, readyChoices } from '../src/core/niches.ts';
import { buildShower, newShower, type Niche } from '../src/core/shower.ts';
import { buildSpace, newShape, type Tub } from '../src/core/spaces.ts';
import { inches } from '../src/core/units.ts';

const c = catalog(), pick = readyChoices(c).find(x => x.ready.item === 'KB 12 SN 305 508 A1')!, near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.1, `${a} is not ${b}`);
const own: Niche = { wall: 'back', across: inches(20), up: inches(44), width: inches(14), height: inches(12), depth: inches(3) }, job = (surfaces: Job['surfaces']): Job => ({ ...newJob('x', 'X', 'in'), surfaces });

test('the niche takes the size it is sold in, keeps its middle and lower edge, and is counted once', () => {
  const n = asReady(own, pick); near(n.across, inches(21)); near(n.up, inches(44)); assert.deepEqual([n.width, n.height, n.depth].map(v => Math.round(v / 2.54) / 10), [12, 20, 3.5]);
  const { surfaces, problems } = buildShower({ ...newShower('in', 2), niches: [n, { ...own, wall: 'left', across: inches(12) }] }); assert.deepEqual(problems, []);
  const made = takeReady(job(surfaces), c, surfaces.map(s => s.id)), o = made.surfaces.find(s => s.id === 'shower-back-wall')!.openings[0], b = bounds([o.outline]); near(b.x1 - b.x0, inches(12)); near(b.y1 - b.y0, inches(20));
  assert.deepEqual(liveParts(made).filter(p => p.role === 'ready-niche').map(p => [p.sku, p.count]), [['KB 12 SN 305 508 A1', 1]]);
  const g = workGroups(made).groups; assert.equal(g.get('ready-niches')!.length, 5); assert.equal(g.get('niches')!.length, 5, 'the other one is built on site'); for (const s of g.get('ready-niches')!) { assert.equal(s.waterproofing, null); assert.match(s.substrate, /Ready-made niche, KERDI-BOARD-SN/); }
  assert.deepEqual(readJob(writeJob(made)), made); assert.deepEqual(takeReady(made, c, surfaces.map(s => s.id)), made, 'twice changes nothing');
  // The same as drawing it first and making it ready-made afterwards.
  const { ready: _, ...plain } = n, later = buildShower({ ...newShower('in', 2), niches: [plain, { ...own, wall: 'left', across: inches(12) }] }).surfaces; assert.deepEqual(setReady(job(later), c, 'shower-back-wall', o.id, pick), made);
});

test('its flange has to fit on the wall and beside the next one, in a shower and over a tub', () => {
  const n = asReady(own, pick), shower = (...niches: Niche[]) => buildShower({ ...newShower('in', 2), niches }).problems.join(' ');
  assert.match(shower({ ...n, across: inches(1.5) }), /The flange of Niche 1 runs past the edge of Shower back wall/); assert.equal(shower({ ...n, across: inches(2.5) }), '');
  // 12 in wide each with 2 in of flange: 1 in between the openings is too little for one flange, 5 in is enough for two.
  assert.match(shower(n, { ...n, across: n.across + inches(13) }), /The flange of Niche 1 runs over Niche 2/); assert.equal(shower(n, { ...n, across: n.across + inches(17) }), '');
  const tub = (across: number) => buildSpace({ name: 'Tub', place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: { ...newShape('tub', 'in') as Tub, niches: [{ ...n, across }] } });
  assert.match(tub(inches(1)).problems.join(' '), /The flange of Niche 1 runs past the edge of Tub back wall/); const ok = tub(inches(24)); assert.deepEqual(ok.problems, []);
  assert.equal(liveParts(takeReady(job(ok.surfaces), c, ok.surfaces.map(s => s.id))).filter(p => p.role === 'ready-niche').length, 1);
});
