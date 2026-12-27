// Deep glaze keeps its color in realistic pictures: no gray veil of the room over it, while pale and dull tile stay as they were. Measured without a browser.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DataTexture, Mesh, type MeshPhysicalMaterial } from 'three';
import { readCatalog } from '../src/core/catalog.ts';
import { readJob } from '../src/core/job.ts';
import { asMaterial, joinCatalog } from '../src/core/products.ts';
import { byHand, dress, tileOf, unveil } from '../src/view/finish.ts';
import { buildScene } from '../src/view/scene.ts';

const folder = new URL('../src/catalog/', import.meta.url), catalog = joinCatalog(readdirSync(folder).filter(f => f.endsWith('.json')).map(f => readCatalog(JSON.parse(readFileSync(new URL(f, folder), 'utf8')))));
const made = (product: string, item: string) => { const p = catalog.products.find(x => x.id === product)!; return asMaterial(catalog, p, p.items.find(x => x.name.startsWith(item))!, 'x'); };
const looks = (product: string, item: string, color?: string) => { const m = made(product, item), one = () => dress(m, 64, [], () => new DataTexture(), undefined, byHand(m)).look, before = one(), after = one(); unveil(after, color ?? m.color); return { before, after }; };
/** What a glaze sends back of an even room, seen at a slant with this cosine: its mirror, and its body under it (Schlick, as both renderers have it). */
const veil = (l: MeshPhysicalMaterial, cos: number) => { const f = 0.04 + 0.96 * (1 - cos) ** 5, mirror = l.clearcoat * f; return mirror + (1 - mirror) * l.specularIntensity * f; };
const values = (l: MeshPhysicalMaterial) => [l.clearcoat, l.clearcoatRoughness, l.specularIntensity, l.roughness];
const ZELLIGE = 'marazzi-zellige-neo-undulated-glossy', WHEEL = 'daltile-color-wheel-classic-glossy';

test('a deep hand-made glaze sends back less of the room than one clear glaze would, from the front and at a slant', () => {
  for (const cos of [1, 0.5, 0.25]) { const { before, after } = looks(ZELLIGE, 'Petrolio'), one = 0.04 + 0.96 * (1 - cos) ** 5; assert.ok(veil(before, cos) > 1.5 * one); assert.ok(veil(after, cos) < one && veil(after, cos) > 0.5 * one, `${veil(after, cos)} of ${one}: still a glaze`); }
});
test('its lamps are softer than before, and still mirrored', () => {
  const { before, after } = looks(ZELLIGE, 'Petrolio'); assert.ok(after.clearcoatRoughness > before.clearcoatRoughness && after.clearcoatRoughness < 0.13); assert.ok(after.clearcoat > 0.5 && after.specularIntensity > 0);
});
test('white glaze and tile without glaze stay exactly as they were, and colors between get a part of it', () => {
  for (const [p, i] of [[WHEEL, 'White, 4'], [ZELLIGE, 'Gesso'], ['daltile-color-wheel-classic-matte', 'Matte Almond'], ['daltile-brickwork-matte-2-25-x-8', 'Terrace'], ['marazzi-cotto-revival-matte-1-8-in-joint', 'Ash, 2 x 9']]) { const { before, after } = looks(p, i); assert.deepEqual(values(after), values(before), i); }
  const at = (c: string) => veil(looks(WHEEL, 'White, 4', c).after, 0.4), run = ['#101010', '#7a7a7a', '#a5a5a5', '#ffffff'].map(at); assert.ok(run.every((v, i) => !i || v >= run[i - 1]) && run[2] > run[0] && run[2] < run[3], `${run}`);
});
test('every tile mesh of a job is known by its name, with the color of its own tile, and nothing else is', () => {
  const job = readJob(readFileSync(new URL('../samples/curtain-powder-room.json', import.meta.url), 'utf8')), built = buildScene(job, true, 16), all = built.scene.children.filter((o): o is Mesh => o instanceof Mesh), found = new Set<string>();
  for (const o of all) { const c = tileOf(job, o.name); assert.equal(c !== null, /^[^/]+\/[^/]+\/tile/.test(o.name), o.name); if (c) found.add(c); }
  for (const c of ['#214e57', '#c08b2d']) assert.ok(found.has(c), `${[...found]}`); built.dispose();
});
