// The bearded irises (core/bloomIris.ts): every flower stands upright with its heart in sight, leaves are halves of whole blades, and a color way keeps every part of the plant apart.
import test from 'node:test';
import assert from 'node:assert/strict';
import { artList, putArt } from '../server/art.ts';
import { BLOOM_ART } from '../src/core/bloomArt.ts';
import { stand } from '../src/core/bloomIris.ts';
import { inWay, otherWays, waySwaps } from '../src/core/colorWays.ts';
import { canPrint, printInstead } from '../src/core/printed.ts';
import type { InlayDesign } from '../src/core/inlayDesign.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { newField, newJob, newSurface } from '../src/core/starter.ts';
import { holds } from './pictureart-sizes.ts';

const IN = 25.4, art = BLOOM_ART.find(a => a.id === 'iris-bed')!, stones = (d: InlayDesign) => d.parts.map(p => 's' in p ? d.stones[p.s as string] : ''), count = (d: InlayDesign, stone: string) => stones(d).filter(s => s === stone).length;
const wall = () => { const job = newJob('t', 'T', 'in'); job.surfaces = [newSurface('back', 'Back wall', 'wall', 60 * IN, 60 * IN)]; job.layers = [newField('f', 'Field', 'back', 'sand-matte-12x12', job.materials.find(m => m.type === 'grout')!.id)]; return job; };

test('flowers stand upright, none before the heart of another, in more than one pose and in no rows', () => {
  for (const [w, h] of [[60, 60], [60, 96], [144, 96]]) for (let seed = 1; seed <= 12; seed++) {
    const { size, spots } = stand(w, h, seed), open = spots.filter(o => o.kind < 0.82);
    assert.ok(spots.every(o => Math.abs(o.turn) < 25)); assert.ok(open.length >= 4 && new Set(open.map(o => o.kind < 0.4 ? 1 : o.kind < 0.66 ? 2 : 3)).size > 1);
    open.forEach((a, i) => open.slice(i + 1).forEach(b => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 0.95 * size * Math.min(a.s, b.s), `${w} x ${h}, ${seed}`)));
    assert.equal(new Set(open.map(o => Math.round(o.y * 4))).size > open.length / 2, true, 'no rows');
    // What stands lower lies in front, so that a stem always goes behind; buds are behind them all.
    const first = spots.findIndex(o => o.kind >= 0.82); assert.ok(first < 0 || spots.slice(first).every(o => o.kind >= 0.82)); open.slice(1).forEach((o, i) => assert.ok(o.y <= open[i].y));
  }
});
test('beards, both halves of the leaves and the ground are in every drawing', () => {
  for (let way = 1; way <= 8; way++) { const d = art.make(60, 60, way); for (const s of ['honeyveined', 'mist', 'graphite', 'umber', 'alba']) assert.ok(count(d, s) >= 2, `way ${way}: ${s}`); }
});
test('a color way changes stones and nothing else, one after the other, and leaves the beard gold', () => {
  const d = art.make(60, 60, 1), ways = otherWays(d); assert.deepEqual(ways.map(w => w.id), ['taupe', 'blue', 'blush']);
  for (const a of ways) {
    assert.equal(a.design.parts, d.parts); assert.equal(count(a.design, 'honeyveined'), count(d, 'honeyveined')); assert.equal(new Set(stones(a.design)).size, new Set(stones(d)).size, 'no two stones became one');
    for (const b of ways) if (a !== b) assert.deepEqual(stones(inWay(a.design, b.id)), stones(b.design), `${a.id}, then ${b.id}`);
  }
  assert.throws(() => waySwaps({ ...d, stones: { ...d.stones, [(d.parts[0] as unknown as { s: string }).s]: 'rosso' } }, 'blue'), /changed by hand/);
});
test('through the tools: in the list, laid in a color way as cut stone, and printed on tile', () => {
  const job = wall(); assert.match(artList(job, job.surfaces[0], 'iris', []), /iris-bed \(Flowers; .*way 1 to 24; colors taupe, blue, blush\)/);
  const laid = putArt(job, { surface: 'back', design: 'iris-bed', colors: 'blue', way: 2 }, []), id = laid.layers[0], layer = laid.job.layers.find(l => l.id === id)!;
  assert.ok(laid.job.materials.some(m => m.id === 'stone-bluestone')); assert.ok(layoutSurface(laid.job, 'back').layers.find(l => l.layer.id === id)!.pieces.every(p => !p.thin && !p.weak));
  assert.ok(canPrint(layer)); const made = printInstead(laid.job, id); assert.ok(made.job.prints!.some(p => p.id === made.print)); assert.ok(!made.job.layers.some(l => l.id === id && l.type === 'inlay'));
});
holds(['iris-bed'], [[96, 30], [30, 88]]);
