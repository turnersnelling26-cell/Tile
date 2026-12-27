// Glaze that varies as the real one does: which tile is dark, how dark, where it pools, and that a wall keeps the color that was read. Measured without a browser.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { readCatalog } from '../src/core/catalog.ts';
import { glazeOf, tileLookOf } from '../src/core/looks.ts';
import { asMaterial, joinCatalog } from '../src/core/products.ts';
import { lab } from '../src/core/wear.ts';
import { coatOf, litSlab } from '../src/view/face.ts';
import { castHex, castOf, glazeStep, isGlaze, lightCast, SHADES, slabOf } from '../src/view/slab.ts';

const folder = new URL('../src/catalog/', import.meta.url), catalog = joinCatalog(readdirSync(folder).filter(f => f.endsWith('.json')).map(f => readCatalog(JSON.parse(readFileSync(new URL(f, folder), 'utf8')))));
const made = (product: string, item: string) => { const p = catalog.products.find(x => x.id === product)!, i = p.items.find(x => x.name.startsWith(item))!; return asMaterial(catalog, p, i, 'x'); };
const UNEVEN: [string, string][] = [['marazzi-zellige-neo-undulated-glossy', 'Petrolio'], ['marazzi-zellige-neo-undulated-glossy', 'Gesso'], ['daltile-artcrafted-handcrafted-glossy', 'Aloe'], ['daltile-remedy-handcrafted-glossy', 'Herbal'], ['daltile-miramo-glossy-picket-undulated-mosaic-2-x-5', 'Aqua'], ['daltile-contempee-handcrafted-glossy', 'Marigold'], ['daltile-mesmerist-undulated-glossy', 'Allure']];
const wall = Array.from({ length: 24 * 24 }, (_, i) => `${Math.floor(i / 24) - 12}:${i % 24 - 12}`), far = (a: string, b: string) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]));

test('pieces of an uneven glaze run from pale to dark, and the wall keeps its color', () => {
  for (const [product, item] of UNEVEN) {
    const m = made(product, item), tones = wall.map(t => castHex(m, glazeStep(t))), light = tones.map(t => lab(t)[0]), run = Math.max(...light) - Math.min(...light); assert.ok(isGlaze(m), item);
    assert.ok(run > (lab(m.color)[0] > 88 ? 2.5 : 6) && run < 26, `${item}: ${run.toFixed(1)} from light to dark`);
    const mean = [1, 3, 5].map(i => Math.round(tones.reduce((t, c) => t + parseInt(c.slice(i, i + 2), 16), 0) / tones.length).toString(16).padStart(2, '0')).join(''); assert.ok(far(`#${mean}`, m.color) < 1.6, `${item}: #${mean} for ${m.color}`);
  }
});
test('where glaze pools within a tile it is as much darker as it is lighter elsewhere', () => {
  for (const [product, item] of UNEVEN) {
    const m = made(product, item), { data, px } = slabOf(m, 256).color!, light: number[] = [], sum = [0, 0, 0], hex = (rgb: number[]) => `#${rgb.map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
    for (let i = 0; i < px * px; i++) { for (const c of [0, 1, 2]) sum[c] += data[4 * i + c]; if (i % 37 === 0) light.push(lab(hex([...data.subarray(4 * i, 4 * i + 3)]))[0]); }
    assert.ok(far(hex(sum.map(v => v / px / px)), m.color) < 1.5, item); light.sort((a, b) => a - b);
    const run = light[Math.floor(light.length * 0.97)] - light[Math.floor(light.length * 0.03)]; assert.ok(run > 1 && run < 14, `${item}: ${run.toFixed(1)}`);
    const lit = litSlab(m, 256).data; let mean = 0; for (let i = 1; i < lit.length; i += 4) mean += lit[i]; assert.ok(Math.abs(mean / px / px - sum[1] / px / px) < 5, `${item}: the light of the drawing does not gray it`);
  }
});
test('black, white and plain factory glaze stay as they were', () => {
  for (const item of ['White, 4', 'Black, 4', 'Currant, 4']) { const m = made('daltile-color-wheel-classic-glossy', item); assert.ok(!isGlaze(m)); assert.deepEqual([m.variation, m.veins.clouds, m.veins.amount], [1.5, 0, 0]); }
  assert.equal(glazeOf('#657c7f', '1', 13).variation, 1.5, 'its maker says low, whatever the picture shows');
  assert.equal(glazeOf('#8d98ab', '3', 65).variation, glazeOf('#8d98ab', '3', 0).variation, 'glare does not count'); assert.ok(glazeOf('#4a6c79', '3', 24).variation > glazeOf('#4a6c79', '3', 6).variation);
  for (const p of catalog.products) for (const i of p.items) { const l = tileLookOf(p, i); if (l) assert.ok(l.variation <= 30, `${p.id} ${i.name}`); }
});
test('neighbors differ, every tone is used, and the same name always has the same one', () => {
  const steps = new Map(wall.map(t => [t, glazeStep(t)])), used = Array.from({ length: SHADES }, (_, s) => [...steps.values()].filter(v => v === s).length); assert.ok(Math.min(...used) > 20 && Math.max(...used) < 60, `${used}`);
  let same = 0, dark = 0, all = 0; for (const [t, s] of steps) { const [r, c] = t.split(':').map(Number); for (const u of [`${r}:${c + 1}`, `${r + 1}:${c}`]) { const n = steps.get(u); if (n === undefined) continue; all++; if (n === s) same++; if (n < 3 && s < 3) dark++; } }
  assert.ok(same / all < 0.05, `${same} of ${all} alike`); assert.ok(dark / all < 0.02, `${dark} of ${all} both dark: chance alone gives 3.5%`); assert.equal(glazeStep('3:4'), glazeStep('3:4'));
});
test('the coat of the drawing gives the color that 3D gives, and lets the pools show', () => {
  for (const [product, item] of UNEVEN) { const m = made(product, item); for (let s = 0; s < SHADES; s++) {
    const { fill, opacity } = coatOf(m, s), on = [1, 3, 5].map(i => parseInt(m.color.slice(i, i + 2), 16) * (1 - opacity) + parseInt(fill.slice(i, i + 2), 16) * opacity), want = castHex(m, s); assert.ok(opacity <= 0.7);
    on.forEach((v, c) => assert.ok(Math.abs(v - parseInt(want.slice(1 + 2 * c, 3 + 2 * c), 16)) < 4, `${item} ${s}: ${on} for ${want}`)); } }
  const m = made(...UNEVEN[0]); lightCast(m, '3:4').forEach((v, i) => assert.ok(Math.abs(v - castOf(m, glazeStep('3:4'))[i] ** 2.2) < 1e-12));
});
