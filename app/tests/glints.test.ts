// What fresh eyes took for faults of realistic pictures: lamps like cut paper in a glaze, thin white lines along tile, brick as smooth as leather between black joints, and gray tiles in a white wall. Measured without a browser.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BufferGeometry, Color, DataTexture, Mesh, MeshPhysicalMaterial } from 'three';
import { readCatalog } from '../src/core/catalog.ts';
import type { Poly } from '../src/core/geometry.ts';
import { asMaterial, joinCatalog } from '../src/core/products.ts';
import { lab } from '../src/core/wear.ts';
import { toScreen } from '../src/view/develop.ts';
import { byHand, dress, frost, undarken, undarkened, unveil } from '../src/view/finish.ts';
import { castHex, SHADES, slabOf } from '../src/view/slab.ts';
import { rises, solids } from '../src/view/solid.ts';

const folder = new URL('../src/catalog/', import.meta.url), catalog = joinCatalog(readdirSync(folder).filter(f => f.endsWith('.json')).map(f => readCatalog(JSON.parse(readFileSync(new URL(f, folder), 'utf8')))));
const made = (product: string, item: string) => { const p = catalog.products.find(x => x.id === product)!; return asMaterial(catalog, p, p.items.find(x => x.name.startsWith(item))!, 'x'); };
const ZELLIGE = 'marazzi-zellige-neo-undulated-glossy', box = (x: number, y: number, w: number, h: number): Poly => ({ outer: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], holes: [] });

test('a lamp fades toward its rim, so that its image in a glaze has no hard edge', () => {
  const disc: Poly = { outer: Array.from({ length: 40 }, (_, i) => [Math.cos(i * Math.PI / 20) * 50, Math.sin(i * Math.PI / 20) * 50]), holes: [] }, lens = new Mesh(solids([{ shape: disc }], -1.5, 0.5), new MeshPhysicalMaterial()); frost(lens, 0.05);
  const map = lens.material.emissiveMap!, { data, width } = map.image as { data: Uint8Array; width: number }, at = (u: number) => data[4 * (width / 2 * width + Math.min(width - 1, Math.round(u * width)))] / 255, across = [0.5, 0.65, 0.8, 0.9, 0.99].map(at);
  assert.ok(across[0] > 0.98 && across[4] < 0.12 && across.every((v, i) => !i || v < across[i - 1]), `${across}`);
  const uv = lens.geometry.getAttribute('uv'); for (let i = 0; i < uv.count; i++) assert.ok(Math.abs(Math.hypot(uv.getX(i) - 0.5, uv.getY(i) - 0.5) - 0.5) < 0.01, 'the rim of the lens is the rim of the map');
});
test('the mirror of a deep hand-made glaze is soft enough to blur a lamp, and that of white tile stays crisp', () => {
  const rough = (item: string) => { const m = made(ZELLIGE, item), look = dress(m, 64, [], () => new DataTexture(), undefined, byHand(m)).look; unveil(look, m.color); return look.clearcoatRoughness; };
  const deep = rough('Petrolio'), white = rough('Gesso'); assert.ok(deep > 0.08 && deep < 0.13, `${deep}`); assert.ok(white > 0.04 && white < 0.07, `${white}`);
});
test('a joint is as hollow to the light as it is in truth: one side of it is no white line and the other no black one', () => {
  const g = rises([box(0, 0, 100, 100), box(103, 0, 100, 100)], 1, 1.3, 1.26, () => true), n = g.getAttribute('normal'); let most = 0; for (let i = 0; i < n.count; i++) most = Math.max(most, Math.hypot(n.getX(i), n.getY(i)) / n.getZ(i));
  assert.ok(most > 0.1 && most < 0.3, `leans ${most.toFixed(2)}, in truth ${(0.3 / 1.26).toFixed(2)}`);
});
test('dark grout comes out of the tone curve of a picture as the color it was chosen in, and pale grout hardly changes', () => {
  const curve = (c: number[]) => { const x = Math.min(...c), less = x < 0.08 ? x - 6.25 * x * x : 0.04; return c.map(v => v - less); }, shown = (c: number[]) => curve(c.map(v => v * 0.62 + 0.02)).map(v => v / 0.62), light = (c: number[]) => lab(`#${c.map(v => Math.round(255 * toScreen(Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`)[0];
  for (const hex of ['#3f4042', '#47403b', '#62656a', '#1d1f24']) { const c = new Color(hex).toArray(); assert.ok(Math.abs(light(shown(undarkened(c))) - light(c)) < 1.5, `${hex}: ${light(shown(undarkened(c)))} for ${light(c)}`); assert.ok(light(shown(c)) < light(c) - 2, `${hex} was darker`); }
  const pale = new Color('#e6e4dd').toArray(); assert.ok(undarkened(pale).every((v, i) => v - pale[i] < 0.04 && v <= 1));
});
test('only grout, sealant and brick get it, and glazed tile keeps its color', () => {
  const brick = made('daltile-brickwork-matte-2-25-x-8', 'Terrace'), glaze = made(ZELLIGE, 'Petrolio'), job = { materials: [{ ...brick, id: 'b' }, { ...glaze, id: 'g' }], layers: [{ id: 'l', material: 'b' }, { id: 'k', material: 'g' }] } as never;
  const after = (name: string, color = '#3f4042') => { const o = new Mesh(new BufferGeometry(), new MeshPhysicalMaterial({ color })); o.name = name; undarken(o, job); return o.material.color; }, was = new Color('#3f4042');
  for (const n of ['s/l/grout', 's/l/hollow']) assert.ok(after(n).r > 1.3 * was.r, n);
  const b = after('s/l/tile', '#ffffff'); assert.ok(b.b > b.r && b.r > 1 && b.b < 1.6, 'brick is lighter, and less orange');
  for (const n of ['s/k/tile', 's/l/tile/g', 'room-wall/paint', 'thing:x']) assert.ok(after(n).equals(was), n);
});
test('brick and dull clay have sand in their face, finer than their clouds', () => {
  // How much the face changes within 2 mm, as a share of all it changes.
  const fine = (product: string, item: string) => { const { px, world, data } = slabOf(made(product, item), 512).color!, step = Math.max(1, Math.round(2 / (world / px))), n = px * px; let mean = 0, all = 0, near = 0; for (let i = 0; i < n; i++) mean += data[4 * i] / n; for (let i = 0; i < n; i++) { const j = Math.floor(i / px) * px + (i + step) % px; all += (data[4 * i] - mean) ** 2; near += (data[4 * i] - data[4 * j]) ** 2; } return Math.sqrt(near / all / 2); };
  for (const [p, i] of [['daltile-brickwork-matte-2-25-x-8', 'Terrace'], ['marazzi-cotto-revival-matte-1-8-in-joint', 'Ash, 2 x 9']]) assert.ok(fine(p, i) > 0.3, `${i}: ${fine(p, i).toFixed(2)}`); assert.ok(fine(ZELLIGE, 'Petrolio') < 0.15, 'none in a glaze');
});
test('a white wall made by hand keeps its play from tile to tile', () => {
  const light = Array.from({ length: SHADES }, (_, s) => lab(castHex(made(ZELLIGE, 'Gesso'), s))[0]), run = Math.max(...light) - Math.min(...light); assert.ok(run > 6 && run < 12, `${run.toFixed(1)} from pale to dark: more even, three critics called it washed out`);
});
