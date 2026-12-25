import test from 'node:test';
import assert from 'node:assert/strict';
import { grouped } from '../src/core/words.ts';

const of = (...names: string[]) => grouped(names.map(name => ({ name }))).map(g => [g.title, ...g.items.map(i => i.short)]);

test('surfaces of one space are put under its name, and others are left alone', () => {
  assert.deepEqual(of('Shower floor', 'Shower back wall', 'Shower niche, sill', 'Bathroom floor'), [['Shower', 'Floor', 'Back wall', 'Niche, sill'], ['', 'Bathroom floor']]);
  // A floor that gave its walls their names keeps its own.
  assert.deepEqual(of('Entry floor', 'Entry floor, wall 1', 'Entry floor, wall 2'), [['Entry floor', 'Entry floor', 'Wall 1', 'Wall 2']]);
  assert.deepEqual(of('Shower 2 floor', 'Shower 2 left wall', 'Shower 2 curb'), [['Shower 2', 'Floor', 'Left wall', 'Curb']]);
  assert.deepEqual(of('Range wall', 'Window wall'), [['', 'Range wall'], ['', 'Window wall']]); // two are no group
  assert.deepEqual(of('Wall', 'Wall', 'Wall'), [['Wall', 'Wall', 'Wall', 'Wall']]);
  assert.deepEqual(of(), []);
});

test('numbered rooms are groups of their own', () => {
  assert.deepEqual(of('Bath 2', 'Bath 2, wall 1', 'Bath 2, wall 2', 'Bath 1', 'Kitchen'), [['Bath 2', 'Bath 2', 'Wall 1', 'Wall 2'], ['', 'Bath 1'], ['', 'Kitchen']]);
});
