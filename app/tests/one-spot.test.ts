// Two machines added in one go without a place of their own stood in each other, and nothing said so (a contractor's trial, 27 December 2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { onOneSpot } from '../src/core/inWay.ts';
import { readJob, type Job } from '../src/core/job.ts';
import { newThing } from '../src/core/things.ts';
import { newJob, newSurface } from '../src/core/starter.ts';

test('a washer and a dryer in one place are said, beside or over each other they are not', () => {
  const floor = newSurface('floor', 'Floor', 'floor', 2184, 3200), room: Job = { ...newJob('r', 'Room', 'in'), surfaces: [floor] }, washer = { ...newThing(room, 'washer', floor), id: 'washer', at: { x: 100, y: 0, z: 0 } }, dryer = { ...newThing(room, 'dryer', floor), id: 'dryer', at: { x: 100, y: 0, z: 0 } };
  const said = (at: Partial<typeof dryer.at>) => onOneSpot({ ...room, things: [washer, { ...dryer, at: { ...dryer.at, ...at } }] }).length;
  assert.equal(said({}), 1); assert.equal(said({ x: 200 }), 1); assert.equal(said({ x: 100 + washer.size[0] }), 0); assert.equal(said({ z: washer.size[2] }), 0);
});
test('no sample has two things in one place', () => {
  for (const f of readdirSync(new URL('../samples/', import.meta.url)).filter(f => f.endsWith('.json'))) assert.deepEqual(onOneSpot(readJob(readFileSync(new URL(`../samples/${f}`, import.meta.url), 'utf8'))).map(x => x.text), [], f);
});
