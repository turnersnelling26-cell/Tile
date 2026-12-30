// Veins, clouds and relief, measured without a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { BufferGeometry, Mesh, MeshPhysicalMaterial } from 'three';
import type { Material } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { LOOKS, newField, newJob, newMaterial, newOpening, newSurface } from '../src/core/starter.ts';
import { buildScene } from '../src/view/scene.ts';
import { COARSE, slabOf, swing, type Skin } from '../src/view/slab.ts';

const tile = (more: Partial<Material>): Material => ({ ...newMaterial('tile'), id: 'stone', size: [200, 100], variation: 6, ...more });
const marble = tile({ ...LOOKS.marble.look }), slate = tile({ finish: 'textured', ...LOOKS.slate.look }), glaze = tile({ finish: 'gloss', ...LOOKS.handmade.look });
const at = (s: Skin, k: number, j: number, c = 0) => s.data[4 * ((j + s.px) % s.px * s.px + (k + s.px) % s.px) + c];

test('a slab joins up with itself at its edges', () => {
  for (const [name, s] of [['marble', slabOf(marble, 512).color!], ['slate', slabOf(slate, 512).relief!], ['glaze', slabOf(glaze, 512).relief!]] as const) {
    for (const step of [[1, 0], [0, 1]]) {
      const jump = (line: number) => { let t = 0; for (let i = 0; i < s.px; i++) t += Math.abs(step[0] ? at(s, line, i) - at(s, line - 1, i) : at(s, i, line) - at(s, i, line - 1)); return t / s.px; };
      const inside = Array.from({ length: 60 }, (_, i) => jump(8 * i + 5));
      assert.ok(jump(0) <= Math.max(...inside) * 1.1, `${name}: a jump of ${jump(0).toFixed(2)} at the edge, at most ${Math.max(...inside).toFixed(2)} inside`);
    }
  }
});

test('a finer slab for pictures is the same stone', () => {
  const spread = (a: Skin, b: Skin, c = 0) => { let t = 0; for (let j = 0; j < 256; j++) for (let k = 0; k < 256; k++) t += Math.abs((at(a, 2 * k, 2 * j, c) + at(a, 2 * k + 1, 2 * j, c) + at(a, 2 * k, 2 * j + 1, c) + at(a, 2 * k + 1, 2 * j + 1, c)) / 4 - at(b, k, j, c)); return t / 65536; };
  const a = slabOf(marble, 512).color!, b = slabOf(marble, 256).color!, other = slabOf({ ...marble, id: 'another' }, 256).color!;
  assert.equal(a.world, b.world);
  assert.ok(spread(a, b) < 0.25 * spread(a, other), `${spread(a, b).toFixed(2)} against ${spread(a, other).toFixed(2)} for another stone`);
});

test('relief is as high as entered, worked back from its slopes', () => {
  for (const m of [slate, glaze]) {
    const { px, world, data, steepest } = slabOf(m, COARSE).relief!, step = world / px, h = new Float64Array(px * px);
    const lean = (i: number, c: number) => (127.5 - data[4 * i + c]) / 127.5 * steepest * step;
    for (let j = 1; j < px; j++) h[j * px] = h[(j - 1) * px] + (lean((j - 1) * px, 1) + lean(j * px, 1)) / 2;
    for (let j = 0; j < px; j++) for (let k = 1; k < px; k++) h[j * px + k] = h[j * px + k - 1] + (lean(j * px + k - 1, 0) + lean(j * px + k, 0)) / 2;
    let low = Infinity, high = -Infinity;
    for (const v of h) { low = Math.min(low, v); high = Math.max(high, v); }
    assert.ok(Math.abs((high - low) / m.relief.height - 1) < 0.15, `${m.finish}: ${(high - low).toFixed(2)} mm, entered ${m.relief.height}`);
  }
  assert.equal(slabOf(tile({ finish: 'textured' }), 256).relief, null);
});

test('more veining brings the stone nearer to the vein color, and never past it', () => {
  const look = (amount: number) => slabOf(tile({ color: '#ffffff', veins: { amount, clouds: 0, spacing: 60, color: '#404040' } }), 512).color;
  const mean = (s: Skin) => { let t = 0, low = 255; for (let i = 0; i < s.data.length; i += 4) { t += s.data[i]; low = Math.min(low, s.data[i]); } return [t / s.px / s.px, low]; };
  assert.equal(look(0), null);
  const [some, darkSome] = mean(look(40)!), [full, darkFull] = mean(look(100)!);
  assert.ok(255 > some && some > full && full > 200, `mean ${some}, then ${full}`); // veins are thin
  assert.ok(darkSome > darkFull && darkFull >= 0x40 && darkFull < 0x60, `darkest ${darkSome}, then ${darkFull}`);
});

test('veins and drift of a marble run one way, and large pieces are laid along it', () => {
  // Which way the face changes least, from the slopes of its color: 31 degrees from level is meant, and turned stone has none.
  const way = (clouds: number, amount: number) => {
    const { px, data } = slabOf(tile({ size: [600, 300], color: '#f0f0f0', veins: { amount, clouds, spacing: 150, color: '#606060' } }), 512).color!; let xx = 0, yy = 0, xy = 0;
    for (let j = 1; j < px - 1; j++) for (let k = 1; k < px - 1; k++) { const v = (a: number, b: number) => data[4 * (b * px + a)], x = v(k + 1, j) - v(k - 1, j), y = v(k, j + 1) - v(k, j - 1); xx += x * x; yy += y * y; xy += x * y; }
    return { deg: 90 - Math.abs(0.5 * Math.atan2(2 * xy, xx - yy) * 180 / Math.PI), one: Math.hypot(xx - yy, 2 * xy) / (xx + yy) };
  };
  for (const [clouds, amount] of [[60, 1], [0, 90], [30, 70]]) { const { deg, one } = way(clouds, amount); assert.ok(deg > 18 && deg < 45 && one > 0.3, `${clouds}/${amount}: ${deg.toFixed(0)} degrees, ${one.toFixed(2)}`); }
  assert.ok(swing(tile({ size: [600, 300], ...LOOKS.marble.look })) < 0.3); assert.ok(swing(tile({ size: [50, 50], ...LOOKS.marble.look })) > 1); assert.equal(swing(tile({ size: [600, 300], ...LOOKS.marble.look, marks: 'wood' })), 0);
});

test('each tile is its own part of the slab, at true size, and a split tile stays one piece of stone', () => {
  const job = newJob('t', 'T', 'mm'), s = newSurface('s', 'S', 'wall', 1000, 600);
  s.openings = [newOpening('o', 'O', 'outlet', 200, 0, 20, 600)];
  job.surfaces = [s]; job.materials.push(marble, tile({ id: 'flat' }));
  job.layers = [{ ...newField('l', 'L', 's', 'stone'), pattern: { type: 'herringbone' } }];
  const mesh = buildScene(job).scene.getObjectByName('s/l/tile') as Mesh<BufferGeometry, MeshPhysicalMaterial>, g = mesh.geometry;
  const p = g.getAttribute('position'), uv = g.getAttribute('uv'), tangent = g.getAttribute('tangent'), normal = g.getAttribute('normal'), world = slabOf(marble, COARSE).color!.world;
  assert.ok(Math.abs(mesh.material.map!.repeat.x * world - 1000) < 1e-9);
  // Where each piece's back corners fall on the slab, by tile.
  const corner = new Map<string, number>();
  for (let i = 0; i < p.count; i++) if (Math.abs(p.getZ(i) * 1000 - job.layers[0].bed) < 1e-3) corner.set(`${(p.getX(i) * 1000).toFixed(1)},${(p.getY(i) * 1000).toFixed(1)}`, i);
  const tiles = new Map<string, number[]>();
  for (const q of layoutSurface(job, 's').layers[0].pieces) for (const c of q.shape.outer) {
    const i = corner.get(`${c[0].toFixed(1)},${c[1].toFixed(1)}`);
    if (i !== undefined) tiles.set(q.tile, [...tiles.get(q.tile) ?? [], i]);
  }
  const places = new Set<string>(); let run = 0;
  // The stone goes on down a side: its back corner lies on the slab as far out from the face as the tile is thick.
  const deep = marble.thickness / 1000;
  for (const [name, list] of tiles) for (const i of list) {
    const j = list[0], px = (k: number) => p.getX(k) + normal.getX(k) * deep, py = (k: number) => p.getY(k) + normal.getY(k) * deep, apart = Math.hypot(px(i) - px(j), py(i) - py(j)), onSlab = Math.hypot(uv.getX(i) - uv.getX(j), uv.getY(i) - uv.getY(j));
    assert.ok(Math.abs(apart - onSlab) < 2e-6, `tile ${name}: ${apart} m apart, ${onSlab} m on the slab`);
    // The slab runs along the tangent: that is what relief is lit by. Only a side that faces that way itself takes the way through the tile, because a tangent like its normal has no light.
    assert.ok(Math.abs(normal.getX(i) * tangent.getX(i) + normal.getY(i) * tangent.getY(i) + normal.getZ(i) * tangent.getZ(i)) < 0.99);
    if (tangent.getZ(i) === 1) assert.ok(Math.abs(normal.getZ(i)) < 1e-6);
    else { run++;
    const along = (px(i) - px(j)) * tangent.getX(i) + (py(i) - py(j)) * tangent.getY(i);
    assert.ok(Math.abs(along - (uv.getX(i) - uv.getX(j))) < 2e-6); }
    if (i === j) places.add(`${uv.getX(i).toFixed(3)},${uv.getY(i).toFixed(3)}`);
  }
  assert.ok(run > 30, `${run} corners along the slab`);
  assert.ok(tiles.size > 30 && places.size === tiles.size, `${places.size} places for ${tiles.size} tiles`);

  job.layers = [newField('l', 'L', 's', 'flat')];
  const flat = buildScene(job).scene.getObjectByName('s/l/tile') as Mesh<BufferGeometry, MeshPhysicalMaterial>;
  // A plain tile has one color and no relief, but its shine still differs from spot to spot, so it has a place on a slab too.
  assert.deepEqual([flat.material.map, flat.material.normalMap], [null, null]); assert.ok(flat.material.roughnessMap && flat.geometry.getAttribute('uv'));
});

test('the slabs of a picture of many stones are all kept, so that a change in 3D does not paint them again', () => {
  const stones = Array.from({ length: 20 }, (_, i) => tile({ ...LOOKS.marble.look, id: `stone-${i}` }));
  const first = stones.map(m => slabOf(m, COARSE));
  stones.forEach((m, i) => assert.equal(slabOf(m, COARSE), first[i]));
});
