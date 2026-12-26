// What stands in a room has rounded forms, wood with its grain along each board, a glaze or metal that fits it, shade on the floor below it, and a view behind the window.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { type BufferGeometry, Mesh, MeshPhysicalMaterial, Vector3 } from 'three';
import { area, poly } from '../src/core/geometry.ts';
import { readJob } from '../src/core/job.ts';
import { inches } from '../src/core/units.ts';
import { hull, layShade } from '../src/view/contact.ts';
import { metalLook } from '../src/view/finish.ts';
import { block, hollow, towel } from '../src/view/forms.ts';
import { outlook } from '../src/view/outlook.ts';
import { buildScene } from '../src/view/scene.ts';
import { partsOf } from '../src/view/things.ts';

const sample = (name: string) => readJob(readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8'));
/** Its volume in litres: right only where every triangle faces out and nothing is left open but at height zero. */
function litres(g: BufferGeometry): number {
  const p = g.getAttribute('position'), i = g.index!, [a, b, c] = [new Vector3(), new Vector3(), new Vector3()]; let sum = 0;
  for (let k = 0; k < i.count; k += 3) sum += a.fromBufferAttribute(p, i.getX(k)).dot(b.fromBufferAttribute(p, i.getX(k + 1)).cross(c.fromBufferAttribute(p, i.getX(k + 2)))) / 6;
  return sum * 1000;
}

test('rounded forms face outwards, and a tub is hollow', () => {
  const full = litres(block([0, 0, 1000, 500], 30, 0, 400, 15)); assert.ok(full > 195 && full < 200, `${full}`);
  const tub = litres(hollow(1524, 813, 508, 75, 110, 170, 34, 18)), solid = 1.524 * 0.813 * 508; assert.ok(tub > solid * 0.3 && tub < solid * 0.6, `${tub} of ${solid}`);
  const cloth = litres(towel(95, 515, 636, 58, 0, 150)), flat = 0.42 * (0.636 + 0.486) * 8; assert.ok(cloth > flat * 0.8 && cloth < flat * 1.15, `${cloth}, flat ${flat}`);
});

test('a towel falls in folds and stays clear of its wall', () => {
  const p = towel(95, 515, 636, 58, 0, 150).getAttribute('position'), low: number[] = []; let nearest = Infinity;
  for (let i = 0; i < p.count; i++) { nearest = Math.min(nearest, p.getZ(i)); if (p.getY(i) < 0.1) low.push(p.getZ(i)); }
  assert.ok(nearest > 0, `${nearest}`); assert.ok(Math.max(...low) - Math.min(...low) > 0.015, 'folds');
});

test('grain runs up the doors and stiles of a vanity and along its rails and drawers', () => {
  const parts = partsOf({ kind: 'vanity', size: [inches(36), inches(21), inches(34.5)] }), of = (name: string) => parts.find(p => p.name === name)!;
  const ways = (g: BufferGeometry) => { const p = g.getAttribute('position'), uv = g.getAttribute('uv'), i = g.index!, seen = { up: 0, across: 0 };
    for (let k = 0; k < i.count; k += 3) for (const [a, b] of [[0, 1], [1, 2]]) { const [m, n] = [i.getX(k + a), i.getX(k + b)], dx = Math.abs(p.getX(m) - p.getX(n)), dy = Math.abs(p.getY(m) - p.getY(n)), du = Math.abs(uv.getX(m) - uv.getX(n)); if (dx < 1e-6 && dy > 0.1) seen[Math.abs(du - dy) < 1e-4 ? 'up' : 'across']++; if (dy < 1e-6 && dx > 0.1) seen[Math.abs(du - dx) < 1e-4 ? 'across' : 'up']++; }
    return seen; };
  assert.equal(ways(of('panels').geometry).across, 0); const frame = ways(of('fronts').geometry); assert.ok(frame.up > 0 && frame.across > 0);
  assert.ok(of('body').upright && of('body').wood); assert.ok(partsOf({ kind: 'base-cabinets', size: [900, 600, 880] }).every(p => !p.wood), 'painted ones stay as they were');
});

test('black fixtures are coated, bright ones are bare metal, and porcelain is glazed', () => {
  assert.deepEqual(['#1a1a1a', '#2e2019', '#8d9092', '#c9ccce', '#b08d57'].map(c => metalLook(c, 0.3).metalness), [0, 0, 1, 1, 1]);
  const { scene } = buildScene(sample('rose-wall-bath')), tub = scene.children.find((o): o is Mesh => o instanceof Mesh && /^thing:.*tub.*\/part-1$/.test(o.name))!;
  assert.equal((tub.material as MeshPhysicalMaterial).clearcoat, 1);
});

test('shade lies on the floor under what stands there, inside the room, and goes with the thing', () => {
  assert.equal(area([poly(hull([[0, 0], [4, 0], [4, 3], [0, 3], [2, 1], [2, 0]]))]), 12);
  for (const name of ['rose-wall-bath', 'marble-bathroom', 'hill-country-shower']) {
    const job = sample(name), { scene, layouts } = buildScene(job), before = scene.children.length; layShade(scene, job, layouts);
    const made = scene.children.slice(before) as Mesh[]; assert.ok(made.length >= 2, `${name}: ${made.map(m => m.name)}`);
    for (const m of made) {
      assert.match(m.name, /^thing:.+\/shade$/); assert.ok(scene.children.some(o => o.name.startsWith(m.name.replace('shade', '')) && o !== m));
      m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox!; assert.ok(b.min.y > 0 && b.max.y < 0.03, `${m.name} at ${b.min.y}`);
      assert.ok(m.geometry.index!.count / 3 < 6000, `${m.name}: ${m.geometry.index!.count / 3}`); assert.ok([...m.geometry.getAttribute('position').array].every(Number.isFinite));
    }
    assert.ok(!made.some(m => /mirror|towel|glass/.test(m.name)), 'nothing under what hangs');
  }
});

test('the view outside is the same every time, light above and darker below', () => {
  const { px, data } = outlook(), row = (y: number) => { let s = 0; for (let i = 0; i < px; i++) s += data[(Math.floor(y * px) * px + i) * 4 + 1]; return s / px; };
  assert.equal(outlook().data, data); assert.ok(row(0.95) > 240 && row(0.95) > row(0.35) + 60);
});
