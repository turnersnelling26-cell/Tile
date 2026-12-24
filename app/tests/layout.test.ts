import test from 'node:test';
import assert from 'node:assert/strict';
import type { FieldLayer, Job, Pattern } from '../src/core/job.ts';
import { area, intersect, offset, poly, rect, union, type Ring } from '../src/core/geometry.ts';
import { cutToArea, layerAreas, layoutSurface } from '../src/core/layout.ts';
import { newField, newJob, newOpening, newSurface } from '../src/core/starter.ts';
import { tileable } from '../src/core/surface.ts';
import { shapeFor } from '../src/core/tileShape.ts';
import { backsplash } from '../samples/kitchen-backsplash.ts';

const near = (a: number, b: number, tolerance: number, what = '') => assert.ok(Math.abs(a - b) <= tolerance, `${what} ${a} is not ${b}`);

/** A job with field tile only. */
type FieldJob = Job & { layers: FieldLayer[] };
function job(pattern: Pattern, size: [number, number], more: Partial<FieldLayer> = {}, outline: Ring = rect(0, 0, 1000, 700), others: [number, number][] = [], point = 0): FieldJob {
  const j = newJob('t', 'T', 'mm') as FieldJob;
  j.surfaces = [{ ...newSurface('s', 'S', 'floor', 1, 1), outline }];
  const tile = j.materials.find(m => m.id === (pattern.type === 'hexagon' ? 'white-hex-2' : 'white-gloss-3x6'))!;
  tile.size = size; tile.shape = shapeFor(pattern.type); tile.point = point;
  if ('others' in pattern) j.materials.push(...others.map((s, i) => ({ ...tile, id: pattern.others[i], name: `Other ${i + 1}`, size: s })));
  j.layers = [{ ...newField('l', 'L', 's'), material: tile.id, pattern, joint: 3, edgeJoint: 0, ...more }];
  return j;
}

const PATTERNS: [string, Pattern, [number, number], [number, number][]?, number?][] = [
  ['grid', { type: 'grid' }, [97, 97]],
  ['half bond', { type: 'running-bond', offset: 0.5 }, [150, 75]],
  ['third bond', { type: 'running-bond', offset: 1 / 3 }, [600, 100]],
  ['uneven rows', { type: 'random-bond', least: 0.15, most: 0.33, seed: 4 }, [600, 100]],
  ['herringbone 2:1', { type: 'herringbone' }, [153, 75]],
  ['herringbone, odd ratio', { type: 'herringbone' }, [203.2, 63.5]],
  ['herringbone, square tile', { type: 'herringbone' }, [90, 90]],
  ['double herringbone', { type: 'double-herringbone' }, [203.2, 63.5]],
  ['double herringbone, 2:1', { type: 'double-herringbone' }, [153, 75]],
  ['basketweave with dots', { type: 'basketweave-dot', others: ['a'] }, [50, 153], [[22, 22]]],
  ['basketweave with dots, uneven', { type: 'basketweave-dot', others: ['a'] }, [200, 40], [[50, 50]]],
  ['basketweave', { type: 'basketweave' }, [153, 75]],
  ['basketweave, uneven', { type: 'basketweave' }, [152.4, 76.2]],
  ['basketweave of three', { type: 'basketweave' }, [147, 47]],
  ['hexagon', { type: 'hexagon' }, [50.8, 50.8]],
  ['picket', { type: 'picket' }, [76.2, 304.8], [], 38.1],
  ['picket with flat points', { type: 'picket' }, [100, 150], [], 20],
  ['diamond', { type: 'diamond' }, [100, 173.2]],
  ['diamond, lying', { type: 'diamond' }, [200, 90]],
  ['cubes', { type: 'cubes', others: ['a', 'b'] }, [100, 173.2], [[100, 173.2], [100, 173.2]]],
  ['fish scale', { type: 'fish-scale' }, [97, 97]],
  ['chevron', { type: 'chevron', angleDeg: 45 }, [400, 90]],
  ['flat chevron, tile entered upright', { type: 'chevron', angleDeg: 30 }, [75, 300]],
  ['octagon and dot', { type: 'octagon-dot', others: ['a'] }, [97, 97], [[30, 30]]],
  ['pinwheel', { type: 'pinwheel', others: ['a'] }, [150, 150], [[70, 70]]],
  ['pinwheel, odd sizes', { type: 'pinwheel', others: ['a'] }, [203.2, 203.2], [[23, 23]]],
  ['windmill', { type: 'windmill', others: ['a'] }, [197, 97], [[97, 97]]],
  ['windmill, uneven', { type: 'windmill', others: ['a'] }, [97, 297], [[180, 180]]],
  ['four sizes', { type: 'four-sizes', others: ['a', 'b', 'c'] }, [297, 197], [[197, 197], [97, 197], [97, 97]]],
  ['rows of three tiles', { type: 'courses', others: ['a', 'b'], offset: 1 / 3 }, [297, 97], [[197, 47], [100, 200]]],
];
// An L-shaped, out-of-square floor with a sloping side and two openings.
const ROOM: Ring = [[0, 0], [1510, 12], [1480, 640], [900, 655], [890, 1210], [-15, 1190]];

for (const [name, pattern, size, others, point] of PATTERNS) {
  test(`${name}: pieces plus joints equal the surface`, () => {
    for (const [rotationDeg, origin] of [[0, [0, 0]], [45, [733, 212]], [17.3, [-250, 91]]] as [number, [number, number]][]) {
      const j = job(pattern, size, { rotationDeg, origin }, ROOM, others, point), s = j.surfaces[0];
      s.openings = [newOpening('a', 'A', 'outlet', 200, 300, 70, 115), newOpening('b', 'B', 'drain', 1005.5, 100, 100, 100)];
      const net = area(tileable(s)), layer = j.layers[0], tile = j.materials.find(m => m.id === layer.material)!;
      const { pieces } = cutToArea(layer, tile, tileable(s), false, j), cells = cutToArea(layer, tile, tileable(s), true, j).pieces;
      const sum = (list: { area: number }[]) => list.reduce((t, p) => t + p.area, 0);
      const tiled = sum(pieces), at = `turned ${rotationDeg}:`;
      // Each tile's cell is the tile and its share of the joints. The cells fill the surface exactly...
      near(sum(cells), net, net * 5e-6, `${at} cells`);
      // ...without overlapping. (Shrunk by a hair first: joining shapes that share edges is extremely slow in Clipper.)
      const apart = cells.map(c => offset([c.shape], -0.02));
      near(area(union(apart.flat())), apart.reduce((t, c) => t + area(c), 0), 0.1, `${at} cells overlap`);
      // ...and the joints, measured separately as the cells minus their tiles, are the whole difference.
      const byTile = Map.groupBy(pieces, p => p.tile);
      const joints = cells.reduce((t, c) => {
        const covered = (byTile.get(c.tile) ?? []).flatMap(p => intersect([p.shape], [c.shape]));
        return t + c.area - area(covered);
      }, 0);
      near(tiled + joints, net, net * 5e-6, `${at} pieces plus joints`);
      // No two tiles are closer than the joint: grown by half of it, less a hair, they still do not overlap.
      const grown = pieces.map(p => offset([poly(p.whole)], 1.49));
      const whole = [...new Map(pieces.map((p, i) => [p.tile, grown[i]])).values()];
      near(area(union(whole.flat())), whole.reduce((t, p) => t + area(p), 0), 1, `${at} joint width`);
    }
  });
}

test('a grid on a plain rectangle matches a hand count', () => {
  // 1000 x 700 with 97 mm tiles and 3 mm joints from the corner: 10 x 7 whole tiles, each joint 3 mm.
  const { layers, tiled, net } = layoutSurface(job({ type: 'grid' }, [97, 97]), 's');
  assert.equal(layers[0].pieces.length, 70);
  assert.ok(layers[0].pieces.every(p => !p.cut));
  near(tiled, 70 * 97 * 97, 1e-3);
  near(net, 700000, 1e-3);
});

test('running bond starts every second row half a tile along', () => {
  const { layers: [{ pieces }] } = layoutSurface(job({ type: 'running-bond', offset: 0.5 }, [97, 47], {}, rect(0, 0, 400, 100)), 's');
  // Row one: four whole tiles. Row two starts at 50, so a 47 mm piece fills the start and a 50 mm piece the end.
  assert.deepEqual(pieces.map(p => Math.round(p.area / 47)).sort((a, b) => a - b), [47, 50, 97, 97, 97, 97, 97, 97, 97]);
  assert.equal(pieces.filter(p => p.cut).length, 2);
});

test('the origin and rotation move the pattern without changing the tiles', () => {
  const { layers: [{ pieces }] } = layoutSurface(job({ type: 'grid' }, [97, 47], { origin: [500, 350], rotationDeg: 90 }), 's');
  const start = pieces.find(p => p.tile === '0:0')!;
  // Turned 90 degrees about its corner, a 97 x 47 tile stands up to the left of the origin.
  assert.deepEqual([...start.whole].sort((a, b) => a[0] - b[0] || a[1] - b[1]), [[453, 350], [453, 447], [500, 350], [500, 447]]);
});

test('an opening is cut out, and a tile it splits still counts as one tile', () => {
  const j = job({ type: 'grid' }, [297, 97], {}, rect(0, 0, 297, 97));
  j.surfaces[0].openings = [newOpening('slot', 'Slot', 'obstacle', 100, 0, 50, 97)];
  const { layers: [{ pieces }], tiled } = layoutSurface(j, 's');
  assert.equal(pieces.length, 2);
  assert.equal(new Set(pieces.map(p => p.tile)).size, 1);
  near(tiled, (297 - 50) * 97, 1e-3);
});

test('the edge joint keeps tile off the edges and openings', () => {
  const j = job({ type: 'grid' }, [100, 100], { joint: 0, edgeJoint: 6 }, rect(0, 0, 500, 400));
  j.surfaces[0].openings = [newOpening('o', 'O', 'outlet', 200, 150, 70, 110)];
  near(layoutSurface(j, 's').tiled, 488 * 388 - 82 * 122, 0.01);
});

test('a later layer sits inside an earlier one, one joint apart', () => {
  const j = job({ type: 'grid' }, [97, 97], { edgeJoint: 5 }, rect(0, 0, 1000, 700));
  j.layers.push({ ...j.layers[0], id: 'accent', region: rect(300, 200, 400, 300), edgeJoint: 0, joint: 2, pattern: { type: 'herringbone' } });
  const [[, { room: field }], [, { room: accent }]] = [...layerAreas(j, 's')];
  near(area(accent), 400 * 300, 0.01);
  near(area(field), 990 * 690 - 406 * 306, 0.01);
  const [a, b] = layoutSurface(j, 's').layers.map(l => l.pieces.map(p => p.shape));
  near(area(intersect(a, offset(b, 2.99))), 0, 0.01);
});

test('a surface with no room left gives no pieces, and absurd layouts are refused', () => {
  assert.equal(layoutSurface(job({ type: 'grid' }, [97, 97], { edgeJoint: 60 }, rect(0, 0, 100, 100)), 's').tiled, 0);
  assert.throws(() => layoutSurface(job({ type: 'grid' }, [1, 1], { joint: 0 }), 's'), /more than the/);
});

test('the backsplash sample lays out on both walls', () => {
  const j = backsplash();
  assert.deepEqual([...new Set(j.layers.map(l => l.surface))], ['range-wall', 'window-wall']);
  for (const s of j.surfaces.slice(0, 2)) { // the third is the bare countertop
    const { layers, net, tiled } = layoutSurface(j, s.id);
    assert.ok(layers.every(l => l.pieces.length > 20), 'every layer has pieces');
    const share = tiled / net;
    assert.ok(share > 0.88 && share < 0.98, `tile covers ${(share * 100).toFixed(1)}% of ${s.name}`);
    // Nothing is laid over an outlet or window.
    near(area(intersect(layers.flatMap(l => l.pieces.map(p => p.shape)), s.openings.map(o => poly(o.outline)))), 0, 0.01);
  }
});
