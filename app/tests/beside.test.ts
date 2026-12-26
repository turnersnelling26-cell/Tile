// Slabs painted beside the screen: the scene that ends up on screen is the one that is built all at once, and a worker paints the same bytes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { Mesh, type BufferGeometry, type MeshPhysicalMaterial, type Texture } from 'three';
import { readJob, type Job } from '../src/core/job.ts';
import { buildBeside } from '../src/view/beside.ts';
import { buildScene, type Built } from '../src/view/scene.ts';
import { COARSE, keptSlab, paintSlab, slabKey, type Faced } from '../src/view/slab.ts';

const sample = (name: string): Job => readJob(readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8'));
const hash = (a: ArrayBufferView) => createHash('sha1').update(new Uint8Array(a.buffer, a.byteOffset, a.byteLength)).digest('hex').slice(0, 12);
/** Everything a renderer reads of each mesh. */
function seen({ scene }: Built): string[] {
  return scene.children.filter(o => o instanceof Mesh).map(o => {
    const { geometry: g, material: m, name } = o as Mesh<BufferGeometry, MeshPhysicalMaterial>, map = (t: Texture | null) => { const i = t?.image as { data: Uint8Array; width: number } | undefined; return i ? [i.width, hash(i.data), ...t!.repeat.toArray(), t!.colorSpace] : null; };
    return JSON.stringify([name, o.matrix.elements, ...Object.keys(g.attributes).sort().map(k => [k, hash(g.getAttribute(k).array as Float32Array)]), g.index && hash(g.index.array as Uint32Array), m.color.getHexString(), m.roughness, m.metalness, m.clearcoat, m.normalScale.toArray(), m.clearcoatNormalScale.toArray(),
      ...[m.map, m.normalMap, m.roughnessMap, m.clearcoatNormalMap, m.clearcoatRoughnessMap].map(map)]);
  });
}

test('a scene whose slabs came later is the same as one built at once, and the first look has stand-ins', async () => {
  for (const name of ['rose-wall-bath', 'mosaic-panel', 'marble-bathroom']) {
    const job = sample(name); let rough: string[] | null = null, better = 0;
    // One that is lighter than its slab allows, and one with a glazed edge: the first is held back in place, the second needs another scene.
    const [a, b] = job.materials.filter(m => m.veins.amount && job.layers.some(l => JSON.stringify(l).includes(`"${m.id}"`)));
    a.variation = 40; if (b) Object.assign(b, { variation: 40, type: 'ceramic', finish: 'gloss', surface: 'handmade' });
    const built = await buildBeside(job, true, COARSE, () => false, r => { rough = seen(r); }, () => { better++; });
    const direct = seen(buildScene(job, true, COARSE));
    assert.ok(better > 0 && rough, name); assert.notDeepEqual(rough, direct); assert.equal((rough as string[]).length, direct.length);
    assert.deepEqual(seen(built!), direct);
  }
});

test('nothing is asked for twice, and what nobody wants any more is dropped', async () => {
  const job = sample('rose-wall-bath'); let rough = 0; await buildBeside(job, true, COARSE, () => false);
  assert.ok(await buildBeside(job, true, COARSE, () => false, () => { rough++; })); assert.equal(rough, 0);
  const other = { ...job, materials: job.materials.map(m => ({ ...m, id: m.id, veins: { ...m.veins, spacing: m.veins.spacing + 1 } })) }; let stop = false;
  assert.equal(await buildBeside(other, true, COARSE, () => stop, () => { stop = true; }), null);
});

test('a worker of the browser paints the same bytes as the screen, and as Node', { timeout: 120000 }, async () => {
  const stones = sample('rose-wall-bath').materials.filter(m => m.veins.amount).slice(0, 3) as Faced[], tiled = sample('marble-bathroom').materials.find(m => m.relief.height && !keptSlab(m, 7)) as Faced;
  const all = [...stones, ...tiled ? [tiled] : []];
  const server = await createServer({ root: fileURLToPath(new URL('..', import.meta.url)), logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false } }); await server.listen();
  const browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' }));
  try {
    const page = await browser.newPage(); await page.goto(server.resolvedUrls!.local[0]);
    const got = await page.evaluate(async all => {
      const { paintSlab } = await import(/* @vite-ignore */ '/src/view/slab.ts' as string) as typeof import('../src/view/slab.ts'), w = new Worker('/src/view/slabWorker.ts?worker_file&type=module', { type: 'module' });
      const sum = async (d?: Uint8Array) => d ? [...new Uint8Array(await crypto.subtle.digest('SHA-1', d as BufferSource))].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 12) : null, say = async (s: import('../src/view/slab.ts').Slab) => [await sum(s.color?.data), s.color?.lightest ?? null, s.color?.world ?? null, await sum(s.relief?.data), s.relief?.steepest ?? null];
      const out = []; for (const m of all) { const there = await new Promise<import('../src/view/slab.ts').Slab>((ok, no) => { w.onmessage = e => ok(e.data); w.onerror = e => no(new Error(e.message)); w.postMessage({ m, px: 1024 }); }); out.push({ worker: await say(there), screen: await say(paintSlab(m, 1024)) }); }
      return out;
    }, all);
    all.forEach((m, i) => { const s = paintSlab(m, COARSE), node = [s.color && hash(s.color.data), s.color?.lightest ?? null, s.color?.world ?? null, s.relief && hash(s.relief.data), s.relief?.steepest ?? null]; assert.deepEqual(got[i].worker, got[i].screen, slabKey(m, COARSE)); assert.deepEqual(got[i].worker, node); });
  } finally { await browser.close(); await server.close(); }
});
