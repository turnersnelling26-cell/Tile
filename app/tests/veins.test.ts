// Which way the veins of an inlay run: the same on the drawing, in 3D, on the numbered map and on the sheet it is cut from.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { BufferGeometry, Mesh } from 'three';
import { smallestRect, type Point } from '../src/core/geometry.ts';
import { inlayDesign } from '../src/core/inlayDesign.ts';
import type { Job, Material } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { newInlay, newJob, newSurface } from '../src/core/starter.ts';
import { alongRun, veinRun } from '../src/core/veins.ts';
import { mapSvg, stoneSvg, veinArrow } from '../src/make/cutfile.ts';
import { cutPlan } from '../src/make/nest.ts';
import { partOf, slabOf } from '../src/view/slab.ts';

const box = (w: number, h: number, deg: number): Point[] => [[0, 0], [w, 0], [w, h], [0, h]].map(([x, y]) => { const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180); return [x * c - y * s, x * s + y * c] as Point; });
/** Degrees between two ways a line can run. */
const apart = (a: number, b: number) => { const d = Math.abs(a - b) % 180; return Math.min(d, 180 - d); };
const drawn = { grain: 'drawn' as const };

test('veins follow the length of a petal, whichever way it lies, and stand level or upright where that is asked', () => {
  for (let deg = 0; deg < 180; deg += 15) for (let i = 0; i < 20; i++) {
    const p = { tile: `P${i}`, whole: smallestRect(box(100, 40, deg)) }, run = veinRun(drawn, p)!;
    assert.ok(apart(run, deg) <= 15, `${deg}: ${run}`); assert.equal(veinRun(drawn, p), run);
    assert.equal(veinRun({ grain: 'level' }, p), 0); assert.equal(veinRun({ grain: 'upright' }, p), 90); assert.equal(veinRun({ grain: 'any' }, p), null);
  }
  const all = Array.from({ length: 60 }, (_, i) => veinRun(drawn, { tile: `P${i}`, whole: box(50, 48, 0) })!);
  assert.ok(new Set(all.map(n => Math.floor(n / 30))).size === 6, 'a round piece takes any way');
});

test('the slab is turned so that its markings run that way', () => {
  // How much a slab changes along a direction: least along its veins.
  const change = (m: Material, deg: number) => { const { color } = slabOf(m, 512), s = color!, k = s.world / s.px, { turn } = partOf(m, 'l', { tile: 'P1', whole: box(100, 40, 0) }, true), a = deg * Math.PI / 180 - turn; let t = 0;
    const at = (x: number, y: number) => s.data[4 * ((Math.round(y / k) % s.px + s.px) % s.px * s.px + (Math.round(x / k) % s.px + s.px) % s.px)];
    for (let i = 0; i < 4000; i++) { const x = i * 37.7 % s.world, y = i * 91.3 % s.world; t += Math.abs(at(x, y) - at(x + 14 * Math.cos(a), y + 14 * Math.sin(a))); } return t; };
  for (const stone of ['petal', 'bluestone', 'paonazzo', 'ivory']) {
    const { materials: [m] } = newInlay('a', 'A', 'w', inlayDesign({ id: 'd', request: 'x', canvas: { rect: [4, 4] }, ground: 'W', stones: { W: stone }, parts: [{ t: 'shape', p: [[-1, -1], [1, -1], [1, 1]], s: 'W' }] }, 'd'), [0, 0], [200, 200], [], '');
    const run = veinRun(m, { tile: 'P1', whole: box(100, 40, 0) })!; assert.ok(change(m, run) < (stone === 'paonazzo' ? 0.92 /* blots and flecks run less one way */ : 0.8) * change(m, run + 90), `${stone}: ${change(m, run)} along, ${change(m, run + 90)} across`);
  }
});

const petals = (): Job => {
  const shape = (x: number, y: number, deg: number, s: string) => ({ t: 'shape', s, p: Array.from({ length: 24 }, (_, i) => { const a = i / 12 * Math.PI, u = 3 * Math.cos(a), v = 1.1 * Math.sin(a), r = deg * Math.PI / 180; return [x + u * Math.cos(r) - v * Math.sin(r), y + u * Math.sin(r) + v * Math.cos(r)]; }) });
  const design = inlayDesign({ id: 'd', request: 'x', canvas: { rect: [20, 20] }, ground: 'G', stones: { G: 'bluestone', A: 'petal' }, parts: [shape(-5, -5, 0, 'A'), shape(5, -5, 40, 'A'), shape(-5, 5, 90, 'A'), shape(5, 5, 130, 'A')] }, 'd');
  const job = newJob('j', 'J', 'in'), { layer, materials } = newInlay('art', 'Art', 'w', design, [254, 254], [508, 508], job.materials, 'grout-white');
  return { ...job, surfaces: [newSurface('w', 'Wall', 'wall', 508, 508)], materials: [...job.materials, ...materials], layers: [layer] };
};

test('a piece lies on the sheet so that its veins run along it, and the map has an arrow the same way', () => {
  const job = petals(), plan = cutPlan(job), stone = plan.stones.find(s => s.material.id === 'stone-petal')!, laid = layoutSurface(job, 'w').layers[0].pieces.filter(p => p.material.id === 'stone-petal');
  assert.equal(laid.length, 4); assert.equal(stone.sheets.flatMap(s => s.placed).length, 4);
  for (const p of stone.sheets.flatMap(s => s.placed)) {
    const run = veinRun(p.piece.material, p.piece)!, was = p.piece.shape.outer, now = p.shape.outer, way = (r: Point[]) => Math.atan2(r[7][1] - r[0][1], r[7][0] - r[0][0]) * 180 / Math.PI;
    assert.ok(apart(way(now), way(was) - run) < 0.01, 'turned by exactly the way its veins run, so that they lie level on the sheet');
    const [[a, b], ...heads] = veinArrow(p); assert.equal(heads.length, 2);
    assert.ok(apart(Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI, run) < 0.01); assert.ok(Math.abs(alongRun(run)[0] * (b[1] - a[1]) - alongRun(run)[1] * (b[0] - a[0])) < 1e-6);
  }
  assert.match(mapSvg(job, plan.maps[0]), /id="VEINS"[\s\S]*Arrows: the way the veins run/); assert.match(stoneSvg(job, stone), /Veins run left to right on every sheet/);
  const free = { ...job, materials: job.materials.map(m => ({ ...m, grain: 'any' as const })) }, other = cutPlan(free);
  assert.doesNotMatch(mapSvg(free, other.maps[0]), /VEINS/); assert.doesNotMatch(stoneSvg(free, other.stones[0]), /Veins run/);
});

test('3D shows the same part of the slab as the drawing', async () => {
  const { buildScene } = await import('../src/view/scene.ts'), job = petals(), { scene } = buildScene(job), m = job.materials.find(m => m.id === 'stone-petal')!, mesh = scene.getObjectByName('w/art/tile/stone-petal') as Mesh<BufferGeometry> | undefined;
  assert.ok(mesh, 'the mesh of that stone'); const uv = mesh.geometry.getAttribute('uv'), at = mesh.geometry.getAttribute('position'), out = mesh.geometry.getAttribute('normal'); let back = Infinity; for (let i = 0; i < at.count; i++) back = Math.min(back, at.getZ(i));
  // Every corner of the mesh lies on the slab where one of the pieces says so.
  const parts = layoutSurface(job, 'w').layers[0].pieces.filter(p => p.material === m).map(p => ({ p, ...partOf(m, 'art', p, true) }));
  for (let i = 0; i < at.count; i += 7) assert.ok(parts.some(({ p, turn, u, v }) => { const deep = at.getZ(i) - back < 1e-6 ? m.thickness : 0 /* down a side the stone goes on */, x = at.getX(i) * 1000 + out.getX(i) * deep - p.whole[0][0], y = at.getY(i) * 1000 + out.getY(i) * deep - p.whole[0][1], c = Math.cos(turn), s = Math.sin(turn); return Math.abs(uv.getX(i) - u - (x * c + y * s) / 1000) < 1e-3 && Math.abs(uv.getY(i) - v - (y * c - x * s) / 1000) < 1e-3; }), `corner ${i}`);
});
