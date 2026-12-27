// Cabinets of wood: which things are drawn as wood, in what color, and what their grain looks like.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Mesh, type MeshPhysicalMaterial } from 'three';
import { checkJob, readJob, type Thing } from '../src/core/job.ts';
import { newThing, PRESETS } from '../src/core/things.ts';
import { woodColor, woodOf } from '../src/core/woods.ts';
import { buildScene } from '../src/view/scene.ts';
import { timber } from '../src/view/slab.ts';

const kitchen = () => readJob(readFileSync(new URL('../samples/painted-kitchen.json', import.meta.url), 'utf8'));
const is = (color: string, name = 'Base cabinets', kind: Thing['kind'] = 'base-cabinets') => woodOf({ kind, name, color });

test('browns that only wood has are wood, and paint stays paint', () => {
  for (const c of ['#c8a77e', '#c9b08b', '#6b4e3b', '#a37d58', '#6a432b', '#2b1d16', '#d3bb95']) assert.ok(is(c), c);
  for (const c of ['#e8e6e0', '#efe9dc', '#3f5a73', '#33505f', '#6f7f78', '#25211e', '#b8b0a4', '#c99a3b', '#b5654a', '#ffffff', '#000000']) assert.equal(is(c), null, c);
  // Every preset of a cabinet is white paint; a vanity nobody colored is wood.
  assert.equal(is(PRESETS['base-cabinets'].color), null); assert.ok(is(PRESETS.vanity.color, 'Vanity with basin and faucet', 'vanity'));
  assert.equal(is('#3f5a73', 'Vanity', 'vanity'), null);
});

test('a name says which wood, unless it is painted or the color cannot be wood', () => {
  assert.equal(is('#e8e6e0', 'White oak base cabinets')!.color, woodColor('white oak'));
  assert.equal(is('#a37d58', 'Walnut vanity', 'vanity')!.color, woodColor('walnut'));
  assert.equal(is('#8f8a83', 'Gray-washed oak cabinets')!.color, '#8f8a83', 'a stain keeps its own color');
  for (const [c, n] of [['#c8a77e', 'Painted cabinets'], ['#33505f', 'Oak cabinets'], ['#e8e6e0', 'Washed cabinets']]) assert.equal(is(c, n), null, n);
  assert.ok(is('#c9c5bc', 'Walnut counter', 'box')); assert.equal(is('#8a5a34', 'Tile box', 'box'), null, 'a plain box is wood by its name only');
});

test('a job takes the name of a wood as a color and keeps a real color', () => {
  const job = kitchen(), wall = job.surfaces[0], vanity = { ...newThing(job, 'vanity', wall), color: 'Natural Oak' };
  const read = checkJob(JSON.parse(JSON.stringify({ ...job, things: [vanity] })));
  assert.match(read.things[0].color, /^#[0-9a-f]{6}$/); assert.ok(woodOf(read.things[0]));
  assert.throws(() => checkJob({ ...job, things: [{ ...vanity, color: 'sky' }] }), /not allowed here/);
});

test('the grain is long, quiet, and on average the color asked for', () => {
  for (const color of ['white oak', 'walnut']) {
    const wood = is(woodColor(color)!)!, { px, data } = timber(wood, 512), at = (x: number, y: number) => data[4 * (y * px + x) + 1];
    let along = 0, across = 0, sum = 0, square = 0;
    for (let y = 0; y < px - 6; y++) for (let x = 0; x < px - 6; x++) { along += Math.abs(at(x + 6, y) - at(x, y)); across += Math.abs(at(x, y + 6) - at(x, y)); }
    for (let i = 1; i < data.length; i += 4) { sum += data[i]; square += data[i] ** 2; }
    const mean = sum / px / px, spread = Math.sqrt(square / px / px - mean ** 2);
    assert.ok(across > 2 * along, `${color}: ${across / along}`); assert.ok(spread > 3 && spread < 22, `${color}: ${spread}`);
    assert.ok(Math.abs(mean - parseInt(wood.color.slice(3, 5), 16)) < 6, `${color}: ${mean}`);
  }
});

test('fronts of wood are joined of boards that differ, no cabinet is the twin of another, and painted ones have no grain', () => {
  const job = kitchen(), [a, b] = job.things.filter(t => t.kind === 'base-cabinets');
  a.color = b.color = woodColor('white oak')!;
  const built = buildScene(job, false, 256), fronts = (t: Thing) => { let found: Mesh | undefined; built.scene.traverse(o => { if (o instanceof Mesh && o.name === `thing:${t.id}/fronts`) found = o; }); return found!; };
  const [one, two] = [a, b].map(t => fronts(t).geometry), tones = (g: typeof one) => [...new Set([...g.getAttribute('color').array].map(v => v.toFixed(4)))];
  assert.ok((fronts(a).material as MeshPhysicalMaterial).map); assert.ok(tones(one).length > 4); assert.notDeepEqual(tones(one), tones(two));
  assert.equal((fronts(job.things.find(t => t.kind === 'wall-cabinets')!).material as MeshPhysicalMaterial).map, null);
  built.dispose();
});
