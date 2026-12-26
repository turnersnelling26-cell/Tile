// The leaves of the magnolias (core/bloomMagnolia.ts): whole ones that come from under a flower, each in two halves, with their points in the open.
import test from 'node:test';
import assert from 'node:assert/strict';
import { wheels } from '../src/core/bloomMagnolia.ts';
import type { P } from '../src/core/geoArt.ts';

const S = 24, round = (x: number, y: number, r: number): P[] => Array.from({ length: 40 }, (_, i): P => [x + r * Math.cos(i / 40 * 2 * Math.PI), y + r * Math.sin(i / 40 * 2 * Math.PI)]);
const seats = [{ x: -16, y: -14, foot: [-16, -4] as P, s: 1 }, { x: 18, y: 15, foot: [18, 25] as P, s: 1 }], flowers = seats.map(o => round(o.x, o.y, 11));
test('every leaf grows from a flower, ends in the open, and can be cut in one length', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const all = wheels(60, 60, S, seed, flowers, seats); assert.ok(all.length >= 6 && all.length % 2 === 0, `${all.length}`);
    for (let i = 0; i < all.length; i += 2) {
      const [leaf, half] = [all[i], all[i + 1]]; assert.deepEqual([leaf.r, half.r], ['leaf', 'shade']);
      const foot = leaf.p[0], tip = leaf.p[34], inside = ([x, y]: P) => seats.some(o => Math.hypot(x - o.x, y - o.y) < 10.5);
      assert.ok(!inside(tip), `seed ${seed}: a point under a flower`); assert.ok(Math.hypot(tip[0] - foot[0], tip[1] - foot[1]) < 21.5);
      assert.ok(half.p.every(([x, y]) => leaf.p.some(([a, b]) => Math.hypot(a - x, b - y) < 0.2 * S)), 'half of this leaf');
    }
    assert.deepEqual(wheels(60, 60, S, seed, flowers, seats), all);
  }
});
