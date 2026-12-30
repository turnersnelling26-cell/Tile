// The 3D scene, measured without a browser: every solid against the pieces and areas of the drawing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Mesh, Vector3, type BufferGeometry, type RectAreaLight } from 'three';
import { area, intersect, offset, poly, rect, type Point, type Poly } from '../src/core/geometry.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { addSettingFields } from './upgrade.ts';
import { readJob, SCHEMA_VERSION, type Surface } from '../src/core/job.ts';
import { newField, newJob, newOpening, newSurface } from '../src/core/starter.ts';
import { tileable, toRoom } from '../src/core/surface.ts';
import { fromScene, straightOn, toScene } from '../src/view/camera.ts';
import { kelvinColor } from '../src/view/light.ts';
import { buildScene } from '../src/view/scene.ts';
import { solids } from '../src/view/solid.ts';
import { partsOf } from '../src/view/things.ts';
import { backsplash } from '../samples/kitchen-backsplash.ts';

const near = (a: number, b: number, tolerance: number, what = '') => assert.ok(Math.abs(a - b) <= tolerance, `${what} ${a} is not ${b}`);
/** Enclosed volume in mm³. Right only when the mesh is closed and every triangle faces outwards. */
function volume(g: BufferGeometry): number {
  const p = g.getAttribute('position'), i = g.index!, [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  let v = 0;
  for (let k = 0; k < i.count; k += 3) {
    a.fromBufferAttribute(p, i.getX(k)); b.fromBufferAttribute(p, i.getX(k + 1)); c.fromBufferAttribute(p, i.getX(k + 2));
    v += a.dot(b.clone().cross(c)) / 6;
  }
  return v * 1e9;
}

test('the markings of stone go on down the sides of a slab instead of being smeared there', () => {
  const g = solids([{ shape: poly(rect(0, 0, 100, 50)), slab: { along: [1, 0], at: p => p } }], 0, 20, 1), at = g.getAttribute('position'), n = g.getAttribute('normal'), uv = g.getAttribute('uv');
  let sides = 0;
  for (let i = 0; i < at.count; i++) if (n.getZ(i) === 0 && at.getZ(i) === 0) { sides++; near(uv.getX(i), at.getX(i) * 1000 + n.getX(i) * 20, 0.01, 'across'); near(uv.getY(i), at.getY(i) * 1000 + n.getY(i) * 20, 0.01, 'up'); }
  assert.equal(sides, 8);
});
test('no side of a slab has its light worked out along its own direction, which came out black', () => {
  for (const along of [[1, 0], [0, 1]] as Point[]) {
    const g = solids([{ shape: poly(rect(0, 0, 100, 50)), slab: { along, at: p => p } }], 0, 10, 1), n = g.getAttribute('normal'), t = g.getAttribute('tangent');
    for (let i = 0; i < n.count; i++) assert.ok(Math.abs(n.getX(i) * t.getX(i) + n.getY(i) * t.getY(i) + n.getZ(i) * t.getZ(i)) < 0.99, `corner ${i}, slab along ${along}`);
  }
});

test('solids enclose area times height, holes included, and point outwards', () => {
  const holed: Poly = { outer: rect(-300, 40, 600, 400), holes: [rect(-100, 100, 70, 115), rect(50, 200, 100, 100)] };
  const wedge = poly([[0, 0], [200, 0], [0, 90]]);
  near(volume(solids([{ shape: holed }], -5, 8)), area([holed]) * 13, 20, 'plate with holes');
  near(volume(solids([{ shape: { outer: [...holed.outer].reverse(), holes: holed.holes.map(h => [...h].reverse()) } }], 0, 8)), area([holed]) * 8, 20, 'other direction');
  near(volume(solids([{ shape: wedge }], 0, 10)), 9000 * 10, 1, 'wedge');
  // An eased 100 x 50 x 8 tile, by hand: a full block to 7 mm, then a frustum 1 mm high from 100 x 50 to 98 x 48.
  near(volume(solids([{ shape: poly(rect(0, 0, 100, 50)) }], 0, 8, 1)), 5000 * 7 + (5000 + 98 * 48 + Math.sqrt(5000 * 98 * 48)) / 3, 1, 'eased');
  // Too narrow to ease: still a whole solid.
  near(volume(solids([{ shape: poly(rect(0, 0, 100, 1)) }], 0, 8, 1)), 800, 0.01, 'sliver');
});

test('the sample in 3D has exactly the pieces, grout and edge gaps of the drawing', () => {
  const job = backsplash(), { scene, layouts, failed } = buildScene(job);
  assert.deepEqual(failed, []);
  const mesh = (name: string) => scene.getObjectByName(name) as Mesh<BufferGeometry>;
  for (const s of job.surfaces) {
    let filled = 0;
    const layers = layoutSurface(job, s.id).layers;
    assert.equal(layouts.get(s.id)!.layers.length, layers.length);
    for (const { layer, depth, pieces, grouted } of layers) {
      const at = `${s.id}/${layer.id}`, tile = mesh(`${at}/tile`), p = tile.geometry.getAttribute('position');
      // The rim of every piece, taken from the finished 3D position back to the surface, is the drawn outline.
      const drawn = new Set(pieces.flatMap(q => [q.shape.outer, ...q.shape.holes].flat().map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)));
      const origin = toScene(toRoom(s, [0, 0])), u = toScene(toRoom(s, [1000, 0])).sub(origin), v = toScene(toRoom(s, [0, 1000])).sub(origin), n = toScene(toRoom(s, [0, 0], 1000)).sub(origin);
      const seen = new Set<string>(), corner = new Vector3();
      for (let i = 0; i < p.count; i++) {
        corner.fromBufferAttribute(p, i).applyMatrix4(tile.matrixWorld).sub(origin);
        const out = corner.dot(n) * 1000 - layer.bed; // above the mortar
        assert.ok(out > -0.01 && out < depth + 0.01, `${at}: ${out} mm off the mortar`);
        if (Math.abs(out) < 0.01) seen.add(`${(corner.dot(u) * 1000 + 0).toFixed(1)},${(corner.dot(v) * 1000 + 0).toFixed(1)}`);
      }
      const match = (a: Set<string>, b: Set<string>) => [...a].filter(k => {
        const [x, y] = k.split(',').map(Number); // rounding can land on either side
        return ![-0.1, 0, 0.1].some(dx => [-0.1, 0, 0.1].some(dy => b.has(`${(x + dx).toFixed(1)},${(y + dy).toFixed(1)}`)));
      });
      assert.deepEqual(match(drawn, seen), [], `${at}: drawn but not in 3D`);
      assert.deepEqual(match(seen, drawn), [], `${at}: in 3D but not drawn`);
      const laid = pieces.reduce((t, q) => t + q.area, 0), loss = volume(tile.geometry) / (laid * depth);
      assert.ok(loss > 0.97 && loss <= 1.0001, `${at}: tile volume ${loss}`); // a little less, for the eased edges
      const level = depth - layer.groutRecess;
      near(volume(mesh(`${at}/grout`).geometry), area(offset(grouted, -0.1)) * level, area(grouted) * level * 1e-4, `${at} grout`); // it stays a hair behind the side of the tile
      filled += area(grouted) + volume(mesh(`${at}/edge`)?.geometry ?? solids([], 0, 1)) / level;
    }
    if (layers.length) near(filled, area(tileable(s)), area(tileable(s)) * 2e-3, `${s.id}: grout and edges together`);
  }
});

test('the grout under a tile never lies in one plane with a side of it, which showed in its color at a bare edge', () => {
  const { scene } = buildScene(backsplash()), ends = (name: string) => { const g = (scene.getObjectByName(name) as Mesh).geometry; g.computeBoundingBox(); return g.boundingBox!; };
  const tile = ends('range-wall/range-field/tile'), grout = ends('range-wall/range-field/grout');
  assert.ok(grout.min.x > tile.min.x + 5e-5 && grout.max.x < tile.max.x - 5e-5, `grout ${grout.min.x} to ${grout.max.x}, tile ${tile.min.x} to ${tile.max.x}`);
});

test('openings: a window is set back behind the wall face, an outlet stands on it', () => {
  const { scene } = buildScene(backsplash());
  const reach = (name: string) => { const g = (scene.getObjectByName(name) as Mesh).geometry; g.computeBoundingBox(); return g.boundingBox!; };
  assert.ok(reach('window-wall/opening-window').max.z < -0.1);
  assert.ok(reach('window-wall/opening-outlet-window').max.z > 0);
});

test('plain wall fills in around the tile, stops at the corner, and never covers another surface', () => {
  const job = backsplash(), { scene } = buildScene(job), b = (name: string) => { const m = scene.getObjectByName(name) as Mesh; m.geometry.computeBoundingBox(); return m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld); };
  near(b('range-wall/plain-wall').min.x, 0, 1e-5, 'range wall stops at the window wall');
  near(b('window-wall/plain-wall').min.z, 0, 1e-5, 'window wall stops at the range wall');
  // Two walls side by side in one plane: the plain wall of each leaves the other free.
  const j = newJob('t', 'T', 'mm'), left = newSurface('left', 'L', 'wall', 1000, 1000), right = newSurface('right', 'R', 'wall', 800, 1000);
  right.place.x = 1200;
  j.surfaces = [left, right];
  const plain = buildScene(j).scene.getObjectByName('left/plain-wall') as Mesh<BufferGeometry>;
  // 900 mm of paint on either side of the two, up to an 8 ft ceiling.
  near(volume(plain.geometry) / 120, (900 + 2000 + 900) * 2440 - 1000 * 1000 - 800 * 1000, 2000);
  assert.equal(buildScene(j, false).scene.getObjectByName('left/plain-wall'), undefined);
});

test('a surface that cannot be laid out is named, and the rest is still shown', () => {
  const job = backsplash();
  job.surfaces[1].outline = [[0, 0], [1000, 1000], [1000, 0], [0, 1000]];
  const { failed, layouts } = buildScene(job);
  assert.deepEqual(failed, ['Window wall']);
  assert.ok(layouts.has('range-wall'));
});

test('a tile keeps its shade when it is split, and shades differ', () => {
  const job = newJob('t', 'T', 'mm'), s = newSurface('s', 'S', 'wall', 1000, 600);
  s.openings = [newOpening('o', 'O', 'outlet', 200, 0, 20, 600)];
  job.surfaces = [s]; job.layers = [newField('l', 'L', 's')];
  const colors = () => (buildScene(job).scene.getObjectByName('s/l/tile') as Mesh<BufferGeometry>).geometry;
  const g = colors(), color = g.getAttribute('color'), p = g.getAttribute('position');
  const shades = new Set(Array.from({ length: color.count }, (_, i) => color.getX(i)));
  assert.ok(shades.size > 5 && shades.size <= 16);
  assert.deepEqual([...colors().getAttribute('color').array], [...color.array]);
  // The two halves of every tile the opening splits: same shade on both sides of it.
  const { pieces } = layoutSurface(job, 's').layers[0], split = pieces.filter(a => pieces.some(b => b !== a && b.tile === a.tile));
  const shadeAt = ([x, y]: Point) => { for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i) * 1000 - x) < 0.01 && Math.abs(p.getY(i) * 1000 - y) < 0.01) return color.getX(i); return assert.fail(`no corner at ${x}, ${y}`); };
  assert.ok(split.length > 4);
  for (const a of split) assert.equal(shadeAt(a.shape.outer[0]), shadeAt(split.find(b => b !== a && b.tile === a.tile)!.shape.outer[0]));
});

test('cameras: straight on is square to any surface, and saved positions survive the trip', () => {
  const tilted: Surface = { ...newSurface('s', 'S', 'wall', 2000, 1000), place: { x: 300, y: -200, z: 900, turnDeg: 30, tiltDeg: 80 } };
  for (const s of [tilted, newSurface('f', 'F', 'floor', 3000, 2000)]) {
    const look = straightOn(s, 1.5), o = toRoom(s, [0, 0]), n = toRoom(s, [0, 0], 1).map((x, i) => x - o[i]);
    const d = [look.from.x - look.to.x, look.from.y - look.to.y, look.from.z - look.to.z], len = Math.hypot(...d);
    near(d.reduce((t, x, i) => t + x * n[i], 0) / len, 1, 1e-6);
  }
  assert.deepEqual(fromScene(toScene([123.4, -567.8, 0])), { x: 123.4, y: -567.8, z: 0 });
});

test('lamps carry their lumens and shine down', () => {
  const job = backsplash(), { scene } = buildScene(job);
  const [a, b] = ['under-cabinet-left', 'ceiling'].map(id => scene.getObjectByName(id) as RectAreaLight);
  near(b.power / a.power, 3500 / 300, 1e-9);
  const down = new Vector3(0, 0, -1).applyQuaternion(b.quaternion);
  near(down.y, -1, 1e-9);
  near(a.position.z, 6 * 0.0254, 1e-9); // 6 in out from the wall, which is y = 0
});

test('light color: daylight at 6500 K is close to white, and lower is warmer', () => {
  for (const v of kelvinColor(6500)) near(v, 1, 0.06); // sRGB white is about 6500 K
  const [r, g, b] = kelvinColor(3000);
  assert.ok(r > g && g > b);
  near(0.2126 * r + 0.7152 * g + 0.0722 * b, 1, 1e-3, 'brightness');
});

test('a job saved by the first version opens with nothing lost', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v1.json', import.meta.url), 'utf8')), job = readJob(JSON.stringify(old));
  assert.equal(old.schemaVersion, 1);
  assert.equal(job.schemaVersion, SCHEMA_VERSION);
  assert.equal(job.currency, '$');
  assert.deepEqual(job.layers.map(({ groutRecess, ...l }) => (assert.equal(groutRecess, 1), l)), addSettingFields(old).layers);
  assert.deepEqual(job.surfaces.map(({ color, wet, outdoors, ...s }) => (assert.match(color, /^#/), assert.ok(!wet && !outdoors), s)), addSettingFields(old).surfaces);
  assert.deepEqual(job.materials.map(({ variation, maker, pack, price, veins, relief, ...m }) => (assert.deepEqual([veins.amount, veins.clouds, relief.height], [0, 0, 0]), assert.deepEqual([variation, maker, pack.pieces, pack.area, pack.litres, price], [0, '', null, null, null, null]), m)), addSettingFields(old).materials);
  assert.throws(() => readJob(JSON.stringify({ ...old, layers: 5 })), /layers: must be a list/);
});

test('grout fills the joint between two layers', () => {
  const { layers: [field, accent] } = layoutSurface(backsplash(), 'range-wall');
  assert.ok(area(intersect(field.grouted, accent.grouted)) < 1);
  // A band just outside the accent, half a joint wide, is all the field's grout.
  const band = offset(accent.room, 1.5), inner = area(accent.room);
  near(area(intersect(band, field.grouted)), area(band) - inner, 5);
});

test('a window with its glass named is drawn with frame and sashes behind the tile, and a tilted shower head keeps its size', () => {
  const job = newJob('bath', 'Bath', 'in'), wall = newSurface('wall', 'Wall', 'wall', 1500, 2300), pane = newOpening('window', 'Window', 'window', 300, 900, 900, 880); job.surfaces = [{ ...wall, openings: [pane] }];
  const names = (glass?: 'privacy') => { const built = buildScene({ ...job, surfaces: [{ ...job.surfaces[0], openings: [{ ...pane, ...glass && { glass } }] }] }, false), of = built.scene.children.filter((o): o is Mesh => o instanceof Mesh && o.name.includes(`/opening-${pane.id}`)); return of; };
  assert.equal(names().length, 1);
  const parts = names('privacy'); assert.deepEqual(parts.map(o => o.name.split('/').slice(2).join()).sort(), ['', 'frame', 'lock', 'sash-high', 'sash-low']);
  for (const o of parts) { o.geometry.computeBoundingBox(); assert.ok(o.geometry.boundingBox!.max.z <= 0.001, `${o.name} stands out of the wall`); }
  const box = new Vector3(), all = partsOf({ kind: 'shower-head', size: [152, 279, 258], head: 'wall' }); const max = all.reduce((m, p) => { p.geometry.computeBoundingBox(); return m.max(p.geometry.boundingBox!.max); }, box);
  near(max.x, 0.152, 1e-4); near(max.y, 0.258, 1e-4); near(max.z, 0.279, 1e-4);
});
