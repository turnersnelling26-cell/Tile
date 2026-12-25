// Tile that is not flat, at its true depth: facets that cover the tile, cuts that show the profile, and a wall that stays light enough to draw.
import test from 'node:test';
import assert from 'node:assert/strict';
import { area, poly, subtract, type Point, type Poly, type Ring } from '../src/core/geometry.ts';
import type { Material } from '../src/core/job.ts';
import { newField, newJob, newMaterial, newSurface } from '../src/core/starter.ts';
import { buildScene } from '../src/view/scene.ts';
import { depthOf, facetsOf, pieceFacets, shapedSolids } from '../src/view/shaped.ts';

const FORMS = { flutes: [3, 22, 10], waves: [4, 50, 10], bevel: [2.5, 11, 8], cushion: [2, 12, 8], pyramid: [4, 50, 10], ledger: [14, 32, 28] } as const, names = Object.keys(FORMS) as (keyof typeof FORMS)[];
const made = (bumps: keyof typeof FORMS): Material => { const [height, spacing, thickness] = FORMS[bumps]; return { ...newMaterial('tile'), id: bumps, size: [300, 150], bumps, relief: { height, spacing }, thickness }; };
const box = (x0: number, y0: number, x1: number, y1: number): Ring => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], whole = box(0, 0, 300, 150), near = (a: number, b: number, by: number, why?: string) => assert.ok(Math.abs(a - b) <= by, `${why ?? ''} ${a}, not ${b}`);
const disc = (x: number, y: number, r: number): Ring => Array.from({ length: 24 }, (_, i): Point => [x + r * Math.cos(i * Math.PI / 12), y + r * Math.sin(i * Math.PI / 12)]);
/** Triangles of a mesh in millimetres, and the sum of what they cover seen from the front, looking at it from before (+) or behind (-). */
function mesh(m: Material, shape: Poly) {
  const g = shapedSolids(m, [{ shape, whole, seed: '3/4' }], 0, m.thickness), at = g.getAttribute('position'), n = g.getAttribute('normal'), index = [...g.index!.array], p = (i: number) => [at.getX(i) * 1000, at.getY(i) * 1000, at.getZ(i) * 1000];
  let front = 0; const heights: number[] = [];
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [p(index[i]), p(index[i + 1]), p(index[i + 2])], cross = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])];
    const facing = [n.getX(index[i]), n.getY(index[i]), n.getZ(index[i])], l = Math.hypot(...cross); if (l > 0.5) assert.ok((cross[0] * facing[0] + cross[1] * facing[1] + cross[2] * facing[2]) / l > 0.4, `${m.bumps}: a triangle that looks the other way than its light`);
    if (facing[2] > 0.01) { front += cross[2] / 2; heights.push(a[2], b[2], c[2]); }
  }
  return { front, heights, points: Array.from({ length: at.count }, (_, i) => p(i)) };
}

test('the facets of a tile cover it once, and lie between its highest and its lowest point', () => {
  for (const name of names) {
    const m = made(name), parts = facetsOf(m, whole, '3/4'), below = parts.flatMap(f => f.ring.map(f.below));
    near(parts.reduce((t, f) => t + area([poly(f.ring)]), 0), 300 * 150, 1, name);
    assert.ok(Math.min(...below) > -1e-6 && Math.max(...below) <= depthOf(m) + 1e-6, `${name} ${Math.min(...below)} ${Math.max(...below)}`); assert.ok(Math.max(...below) - Math.min(...below) > m.relief.height * 0.5, name);
    assert.deepEqual(facetsOf(m, whole, '3/4').map(f => f.ring), parts.map(f => f.ring), 'the same every time');
  }
  assert.notDeepEqual(facetsOf(made('ledger'), whole, '1/1').map(f => f.ring), facetsOf(made('ledger'), whole, '1/2').map(f => f.ring), 'no two pieces of ledger are the same');
  assert.equal(depthOf({ ...made('ledger'), thickness: 10 }), 6.5, 'some tile is always left');
});

test('ribs come out whole over the tile, and run along its long side', () => {
  const at = (r: Ring) => { const seen = facetsOf(made('flutes'), r, ''), level = seen[0].ring; return [seen.length / 8, Math.max(...level.map(p => p[0])) - Math.min(...level.map(p => p[0])) > 100 ? 'level' : 'upright']; };
  assert.deepEqual(at(whole), [7, 'level']); assert.deepEqual(at(box(0, 0, 150, 300)), [7, 'upright']);
});

test('a cut piece keeps its part of the face, also round a hole and a notch', () => {
  const notched = subtract([poly(whole)], [poly(box(200, 90, 320, 200))])[0], drilled = subtract([poly(whole)], [poly(disc(150, 75, 17))])[0], slanted = poly([[0, 0], [210, 0], [120, 150], [0, 150]]);
  assert.equal(drilled.holes.length, 1);
  for (const name of names) for (const [what, shape] of Object.entries({ whole: poly(whole), notched, drilled, slanted })) {
    const m = made(name), { front, heights } = mesh(m, shape); near(front, area([shape]), 3, `${name}, ${what}:`);
    assert.ok(Math.min(...heights) >= m.thickness - depthOf(m) - 0.01 && Math.max(...heights) <= m.thickness + 0.01, `${name}, ${what}`);
  }
});

test('a cut shows the profile it goes through', () => {
  /** The outline of the cut side at x: height over y. */
  const profile = (name: keyof typeof FORMS, x: number) => mesh(made(name), poly(box(0, 0, x, 150))).points.filter(p => Math.abs(p[0] - x) < 0.01 && p[2] > 0.01).map(p => [p[1], p[2]]);
  // Through the flat field of a bevel: low at the edges, high from one bevel's width on.
  const bevel = profile('bevel', 150), high = (list: number[][], y: number) => Math.max(...list.filter(p => Math.abs(p[0] - y) < 0.6).map(p => p[1]));
  near(high(bevel, 0), 5.5, 0.01); near(high(bevel, 150), 5.5, 0.01); assert.ok(bevel.some(p => p[1] > 7.99 && p[0] > 5 && p[0] < 20));
  const cushion = profile('cushion', 150); near(high(cushion, 0), 6, 0.01); assert.ok(cushion.filter(p => p[0] < 13 && p[1] > 6.1 && p[1] < 7.9).length >= 3, 'rounded, not one slope'); assert.ok(cushion.some(p => p[1] > 7.99 && p[0] < 13));
  // Across ribs: seven crowns, and valleys between them.
  const ribs = profile('flutes', 120), one = 150 / 7; for (let k = 0; k < 7; k++) { near(high(ribs, (k + 0.5) * one), 10, 0.01); near(high(ribs, k * one), 7, 0.01); }
  assert.ok(new Set(profile('ledger', 137).map(p => p[1].toFixed(1))).size > 4, 'stones that stand out by different amounts');
});

test('a whole wall of ledger is one mesh, quick to make, with its grout below the lowest edge', () => {
  const m = made('flutes'), job = newJob('w', 'Wall', 'in'), s = newSurface('w', 'Wall', 'wall', 6000, 2700), g = newMaterial('grout');
  for (const name of ['flutes', 'ledger'] as const) {
    const tile = { ...made(name), size: [600, 150] as [number, number] }, layer = { ...newField('t', 'Tile', 'w', name, g.id), joint: 3 }, start = performance.now(), { scene, failed } = buildScene({ ...job, materials: [tile, g], surfaces: [s], layers: [layer] }, true, 256), took = performance.now() - start;
    assert.deepEqual(failed, []); let triangles = 0, tiles = 0, top = 0;
    scene.traverse((o: any) => { if (/^w\/t\/tile/.test(o.name)) { tiles++; triangles += o.geometry.index.count / 3; } if (o.name === 'w/t/grout') { o.geometry.computeBoundingBox(); top = o.geometry.boundingBox.max.z * 1000; } });
    assert.equal(tiles, 1); assert.ok(triangles > 5000 && triangles < 80000, `${name}: ${triangles} triangles`); assert.ok(took < 4000, `${took} ms`);
    assert.ok(top <= layer.bed + tile.thickness - depthOf(tile), `grout at ${top}`);
  }
  assert.equal(pieceFacets(m, whole, poly(box(400, 0, 500, 150)), '').length, 0, 'nothing where the tile is not');
});
