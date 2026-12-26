// The room saved as a GLB file for another program: its true size, parts by name, and the saved views as cameras.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { app, shot } from './browser.ts';

type Gltf = { asset: { version: string }; nodes: { name: string; mesh?: number; camera?: number; matrix?: number[]; rotation?: number[]; scale?: number[]; translation?: number[] }[]; meshes: { primitives: { attributes: { POSITION: number }; material: number }[] }[]; accessors: { min: number[]; max: number[] }[]; materials: { pbrMetallicRoughness?: { baseColorTexture?: object } }[]; cameras: object[]; images: { mimeType: string }[] };
/** Metres across a part along the axes of its own surface; the scale from millimetres is in its node. */
function sizeOf(g: Gltf, name: string): number[] {
  const n = g.nodes.find(n => n.name === name)!, { min, max } = g.accessors[g.meshes[n.mesh!].primitives[0].attributes.POSITION], m = n.matrix, k = m ? [0, 4, 8].map(i => Math.hypot(m[i], m[i + 1], m[i + 2])) : n.scale ?? [1, 1, 1];
  return max.map((v, i) => (v - min[i]) * k[i]);
}

test('the room is saved as one GLB file at its true size, with veins, names and cameras', async () => {
  const page = await app(); page.setDefaultTimeout(60000);
  await page.getByRole('button', { name: 'Open the Hill Country shower' }).click();
  await page.getByRole('navigation').getByRole('button', { name: '3D view', exact: true }).click();
  await page.getByText('3D file for others').click(); const came = page.waitForEvent('download'); await page.getByRole('button', { name: 'Save 3D file (GLB)' }).click();
  const file = await came, b = await readFile(await file.path()); assert.match(file.suggestedFilename(), /\.glb$/);
  await page.getByText(/MB: \d+ parts, 2 saved views as cameras/).waitFor(); await shot(page, 'model');
  // The head of a GLB: "glTF", version 2, its length; then the first part, which is JSON.
  assert.equal(b.toString('latin1', 0, 4), 'glTF'); assert.equal(b.readUInt32LE(4), 2); assert.equal(b.readUInt32LE(8), b.length); assert.equal(b.toString('latin1', 16, 20), 'JSON');
  const g = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12))) as Gltf;
  // By hand: the pan is 60 x 42 in and its grout stops 1/8 in from every wall, so it is 59.75 x 41.75 in; along the slope of its floor a hair more.
  const [w, h] = sizeOf(g, 'shower-floor/shower-floor-tile/grout').slice(0, 2).map(v => v / 0.0254); assert.ok(Math.abs(w - 59.75) < 0.05 && Math.abs(h - 41.75) < 0.1, `${w} x ${h}`);
  assert.equal(g.cameras.length, 2); assert.ok(g.nodes.some(n => n.camera !== undefined && n.name.startsWith('From the room')));
  const tile = g.nodes.find(n => n.name === 'shower-back-wall/shower-back-wall-tile/tile')!, look = g.materials[g.meshes[tile.mesh!].primitives[0].material]; assert.ok(look.pbrMetallicRoughness?.baseColorTexture, 'limestone keeps its markings'); assert.ok(g.images.length);
  assert.ok(!g.nodes.some(n => n.name.startsWith('cut:')), 'nothing that the app only shows for itself');
});
