// A realistic picture taken from outside a room whose only daylight comes in at a window: the wall with the window is left out, and its light must not go with it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Scene } from 'three';
import type { Page } from 'playwright-core';
import { readJob } from '../src/core/job.ts';
import { buildScene } from '../src/view/scene.ts';
import { canRender, keep, open3d, still } from './room.ts';

const marble = readJob(readFileSync(new URL('../samples/marble-bathroom.json', import.meta.url), 'utf8'));
/** How light a picture is on average, 0 to 255. */
const light = (page: Page, png: Buffer): Promise<number> => page.evaluate(async data => {
  const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob()), c = new OffscreenCanvas(image.width, image.height).getContext('2d')!; c.drawImage(image, 0, 0);
  const { data: d } = c.getImageData(0, 0, image.width, image.height); let sum = 0; for (let i = 0; i < d.length; i += 4) sum += 0.3 * d[i] + 0.6 * d[i + 1] + 0.1 * d[i + 2]; return sum / (d.length / 4);
}, png.toString('base64'));

test('every window that lights a room knows the mesh that shows it', () => {
  const own = structuredClone(marble), back = own.surfaces.find(s => s.id === marble.surfaces.find(x => x.name === 'Shower back wall')!.id)!; // and one in the wall of a surface of the job
  back.openings.push({ id: 'light', name: 'Window', type: 'window', outline: [[100, 1700], [600, 1700], [600, 2100], [100, 2100]] } as never);
  for (const job of [marble, own]) {
    const { scene, dispose } = buildScene(job), names = new Set((scene as Scene).children.map(o => o.name)), windows = scene.userData.windows as { userData: { pane: string } }[];
    assert.ok(windows.length > 0); for (const w of windows) assert.ok(names.has(w.userData.pane), w.userData.pane); dispose();
  }
});
test('a room seen from outside is as light as from its door', async t => {
  const from = { id: 'outside', name: 'Outside', from: { x: 3660, y: -2130, z: 1520 }, to: { x: 610, y: -460, z: 1070 }, fovDeg: 50 }, page = await open3d({ ...marble, views: [...marble.views, from] });
  if (!await canRender(page)) return t.skip('this PC has no WebGPU');
  const [door, outside] = [await still(page, marble.views[0].name, 480, 320), await still(page, 'Outside', 480, 320)]; keep('outside', outside);
  const [a, b] = [await light(page, door), await light(page, outside)]; assert.ok(b > a * 0.75 && b < a * 1.35, `from the door ${a.toFixed(0)}, from outside ${b.toFixed(0)}`);
});
