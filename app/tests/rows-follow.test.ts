// Tile moved by hand takes the rows round it along, or says which no longer meet. And: the mitered end of a curb is no narrow cut.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isNarrow } from '../src/core/checks.ts';
import { courseProblems } from '../src/core/courses.ts';
import { poly, type Point } from '../src/core/geometry.ts';
import { readJob, type Job } from '../src/core/job.ts';
import type { Piece } from '../src/core/layout.ts';
import { newJob } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { moveTile } from '../server/tools.ts';

const job = readJob(readFileSync(new URL('../samples/marble-bathroom.json', import.meta.url), 'utf8')), apart = (j: Job) => j.surfaces.flatMap(s => courseProblems(j, s)), layer = 'shower-back-wall-tile';
const up = (j: Job, id: string) => { const l = j.layers.find(l => l.id === id)!; return l.type === 'field' ? l.origin[1] : NaN; };

test('round the corners the sides of a niche and the curb go with the walls', () => {
  assert.deepEqual(apart(job), []);
  const { job: next, layers, said } = moveTile(job, { layer, up: 'full-first', round_corners: true });
  assert.deepEqual(apart(next), []); assert.deepEqual([...layers].sort(), ['shower-back-wall-tile', 'shower-curb-inside-tile', 'shower-left-wall-tile', 'shower-niche-left-tile', 'shower-niche-right-tile', 'shower-right-wall-tile']);
  assert.match(said.join(), /so that the rows still meet: .*Shower curb, inside.*Shower niche, left/);
  // The same way up, or one row of 12 in and its joint of 1/8 in more or less.
  const row = inches(12.125), by = up(next, layer) - up(job, layer), off = (id: string) => { const d = (up(next, id) - up(job, id) - by) / row; return Math.abs(d - Math.round(d)) * row; };
  for (const id of ['shower-niche-left-tile', 'shower-niche-right-tile']) assert.ok(off(id) < 1.1, `${id} ${off(id)}`);
});

test('one wall moved alone says which rows it left', () => {
  const { job: next, layers, said } = moveTile(job, { layer, up: 'full-first' });
  assert.deepEqual(layers, [layer]); assert.ok(apart(next).length > 0); assert.match(said.join(), /no longer meet those on: .*Shower right wall.*They did before.*“round_corners”: true/);
  assert.deepEqual(moveTile(job, { layer, across: 'full-first' }).said, [], 'side to side parts no rows');
});

test('the heel of a mitered end is no narrow part, but real strips and legs are', () => {
  const material = newJob('t', 'T', 'in').materials.find(m => m.type === 'tile')!, piece = (pts: Point[], w = 24, h = 12): Piece => ({ tile: '0:0', cut: true, material, whole: ([[0, 0], [w, 0], [w, h], [0, h]] as Point[]).map(([x, y]) => [inches(x), inches(y)]), shape: poly(pts.map(([x, y]) => [inches(x), inches(y)])) }) as unknown as Piece, one = inches(1);
  // The top of the curb of a 60 x 36 in corner shower, 16.3 x 4.9 in: along the shower its miter begins 0.23 in up, where the tile runs on over the inside of the curb with a trim at its end.
  assert.equal(isNarrow(piece([[0, 0], [11.8, 0], [11.8, 0.23], [16.3, 4.73], [16.3, 4.88], [0, 4.88]]), one), false);
  // The same with the miter the other way round.
  assert.equal(isNarrow(piece([[0, 4.73], [4.5, 0.23], [4.5, 0], [16.3, 0], [16.3, 4.88], [0, 4.88]]), one), false);
  // A strip of 3/16 in along the front of a bench, a leg of 3/8 in beside a notch, and a corner cut off a tile, 0.9 in at its widest.
  assert.equal(isNarrow(piece([[0, 0], [24, 0], [24, 0.1875], [0, 0.1875]]), one), true);
  assert.equal(isNarrow(piece([[0, 0], [24, 0], [24, 12], [3, 12], [3, 6], [0.375, 6], [0.375, 12], [0, 12]]), one), true);
  assert.equal(isNarrow(piece([[0, 0], [1.2, 0], [0, 1.2]]), one), true);
  // A leg that ends in a slant is still a leg.
  assert.equal(isNarrow(piece([[0, 0], [11.8, 0], [11.8, 2], [16.3, 6.5], [16.3, 8], [12, 8], [12, 11], [11.5, 11], [11.5, 8], [0, 8]]), one), true);
});
