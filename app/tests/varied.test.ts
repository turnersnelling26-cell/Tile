// What a contractor sees first when nothing was searched for.
import test from 'node:test';
import assert from 'node:assert/strict';
import { varied } from '../src/core/varied.ts';

test('the first few differ in color, then in look; nothing is lost and the rest keep their order', () => {
  const all = ['white/marble', 'white/marble', 'white/wood', 'grey/marble', 'grey/wood', 'brown/wood', 'white/cement'].map((of, n) => ({ of, n })), out = varied(all, x => x.of.split('/'), 4);
  assert.deepEqual(out.slice(0, 4).map(x => x.of), ['white/marble', 'grey/wood', 'brown/wood', 'white/cement']);
  assert.deepEqual(out.map(x => x.n).toSorted(), [0, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(out.slice(4).map(x => x.n), out.slice(4).map(x => x.n).toSorted()); assert.deepEqual(varied([], () => []), []);
});
