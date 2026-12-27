// The camera out of doors is set for the light on the ground, so that grey tile is grey in the picture and not blue.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DataUtils } from 'three';
import { newLighting } from '../src/core/job.ts';
import { SUNNY } from '../src/core/starter.ts';
import { openSky, type OpenSky } from '../src/view/light.ts';

/** What falls on level ground from the sky picture and the sun, by color. */
function onGround(sky: OpenSky): number[] {
  const { around, sun } = openSky({ ...newLighting(), ...SUNNY }, sky), { width: w, height: h } = around.image, data = around.image.data as unknown as Uint16Array, sum = [0, 0, 0];
  for (let j = h / 2; j < h; j++) { const up = ((j + 0.5) / h - 0.5) * Math.PI; for (let i = 0; i < w; i++) for (const n of [0, 1, 2]) sum[n] += DataUtils.fromHalfFloat(data[(j * w + i) * 4 + n]) * Math.sin(up) * Math.cos(up) * (Math.PI / h) * (2 * Math.PI / w); }
  if (sun) { const steep = sun.position.clone().normalize().y; [sun.color.r, sun.color.g, sun.color.b].forEach((v, n) => sum[n] += v * sun.intensity * steep); }
  return sum;
}

for (const sky of ['sun', 'even'] as const) test(`light on level ground is neutral ${sky === 'sun' ? 'in the sun' : 'under an even sky'}`, () => {
  const [r, g, b] = onGround(sky); assert.ok(g > 0); for (const v of [r, b]) assert.ok(Math.abs(v / g - 1) < 0.02, `${r} ${g} ${b}`);
});

test('the last hour of sun is warm but not orange, comes from low, and brings about as much light as is asked for', () => {
  const [r, g, b] = onGround('low'), noon = onGround('sun'), { sun } = openSky({ ...newLighting(), ...SUNNY }, 'low');
  assert.ok(r / g > 1.05 && r / g < 1.6, `${r / g}`); assert.ok(b / g < 0.95 && b / g > 0.4, `${b / g}`);
  const steep = Math.asin(sun!.position.clone().normalize().y) * 180 / Math.PI; assert.ok(steep > 5 && steep < 20, `${steep}`);
  assert.ok(g / noon[1] > 0.6 && g / noon[1] < 1.5, `${g / noon[1]}`);
});
