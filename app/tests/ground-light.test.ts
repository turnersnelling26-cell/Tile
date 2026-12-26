// The camera out of doors is set for the light on the ground, so that grey tile is grey in the picture and not blue.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DataUtils } from 'three';
import { newLighting } from '../src/core/job.ts';
import { SUNNY } from '../src/core/starter.ts';
import { openSky } from '../src/view/light.ts';

/** What falls on level ground from the sky picture and the sun, by color. */
function onGround(sunny: boolean): number[] {
  const { around, sun } = openSky({ ...newLighting(), ...SUNNY }, sunny), { width: w, height: h } = around.image, data = around.image.data as unknown as Uint16Array, sum = [0, 0, 0];
  for (let j = h / 2; j < h; j++) { const up = ((j + 0.5) / h - 0.5) * Math.PI; for (let i = 0; i < w; i++) for (const n of [0, 1, 2]) sum[n] += DataUtils.fromHalfFloat(data[(j * w + i) * 4 + n]) * Math.sin(up) * Math.cos(up) * (Math.PI / h) * (2 * Math.PI / w); }
  if (sun) { const steep = sun.position.clone().normalize().y; [sun.color.r, sun.color.g, sun.color.b].forEach((v, n) => sum[n] += v * sun.intensity * steep); }
  return sum;
}

for (const sunny of [true, false]) test(`light on level ground is neutral ${sunny ? 'in the sun' : 'under an even sky'}`, () => {
  const [r, g, b] = onGround(sunny); assert.ok(g > 0); for (const v of [r, b]) assert.ok(Math.abs(v / g - 1) < 0.02, `${r} ${g} ${b}`);
});
