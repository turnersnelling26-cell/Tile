// The camera of realistic pictures: upright lines stay upright, and what the view was aimed at stays where it was. And what is done to a picture afterwards: white and brightness.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { PerspectiveCamera, Vector3 } from 'three';
import { readJob } from '../src/core/job.ts';
import { aim, photograph, shiftOf, toScene, wholeRoom, type Look } from '../src/view/camera.ts';
import { balance, develop, readLight, toLinear, toScreen, type Light } from '../src/view/develop.ts';

const folder = new URL('../samples/', import.meta.url), samples = readdirSync(folder).filter(f => f.endsWith('.json')).map(f => ({ f, job: readJob(readFileSync(new URL(f, folder), 'utf8')) }));
const tilt = ({ from, to }: Look) => Math.atan2(from.z - to.z, Math.hypot(to.x - from.x, to.y - from.y)) * 180 / Math.PI;
const at = (put: typeof aim, look: Look, p: { x: number; y: number; z: number }, aspect = 1.5): Vector3 => { const c = new PerspectiveCamera(); put(c, look, aspect); return toScene([p.x, p.y, p.z]).project(c); };

test('upright lines stay upright in a picture from a camera that looks down a little', () => {
  for (const down of [-250, -100, 200, 500]) {
    const look: Look = { from: { x: 200, y: -2500, z: 1500 }, to: { x: 900, y: 0, z: 1500 - down }, fovDeg: 60 };
    for (const x of [-300, 900, 1900]) {
      const [low, high] = [600, 1900].map(z => at(photograph, look, { x, y: 0, z }));
      assert.ok(Math.abs(low.x - high.x) < 1e-6, `leans by ${low.x - high.x}`);
    }
    const [low, high] = [600, 1900].map(z => at(aim, look, { x: 1900, y: 0, z })); assert.ok(Math.abs(low.x - high.x) > 0.002, 'the live camera does lean');
    const middle = at(photograph, look, look.to); assert.ok(Math.hypot(middle.x, middle.y) < 1e-6, 'what was aimed at stays in the middle');
    // And it is as large as before: a short way to the side is as far on the picture.
    const beside = { x: look.to.x + 50, y: look.to.y, z: look.to.z }; assert.ok(Math.abs(at(photograph, look, beside).x / at(aim, look, beside).x - 1) < 0.01);
  }
});

test('a camera that is level, or looks steeply down, takes the picture as before', () => {
  for (const to of [{ x: 0, y: 0, z: 1300 }, { x: 0, y: -1800, z: 0 }, { x: 0, y: -2500.2, z: 0 }]) {
    const look: Look = { from: { x: 0, y: -2500, z: 1300 }, to, fovDeg: 50 }, [a, b] = [aim, photograph].map(put => { const c = new PerspectiveCamera(); put(c, look, 1.4); return [...c.projectionMatrix.elements, ...c.matrixWorldInverse.elements]; });
    a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9));
  }
  for (let d = -90; d < 90; d += 0.25) assert.ok(Math.abs(shiftOf(d + 0.25) - shiftOf(d)) < 0.4 && Math.abs(shiftOf(d)) <= Math.abs(d), `no jump at ${d}`);
  assert.equal(shiftOf(10), 10); assert.equal(shiftOf(-10), -10); assert.equal(Math.abs(shiftOf(30)), 0);
});

test('saved views and first views of the samples keep what they show', () => {
  let straightened = 0;
  for (const { f, job } of samples) for (const [name, look] of [...job.views.map(v => [v.name, v] as const), ['first', wholeRoom(job, 1.5)] as const]) {
    if (Math.abs(shiftOf(tilt(look))) > 1) straightened++;
    // Points of the job that were well inside the picture are still in it.
    for (const s of job.surfaces) for (const [u, v] of s.outline) {
      const t = s.place.tiltDeg * Math.PI / 180, a = s.place.turnDeg * Math.PI / 180, p = { x: s.place.x + u * Math.cos(a) - v * Math.cos(t) * Math.sin(a), y: s.place.y + u * Math.sin(a) + v * Math.cos(t) * Math.cos(a), z: s.place.z + v * Math.sin(t) };
      const was = at(aim, look, p), now = at(photograph, look, p);
      if (was.z < 1 && Math.max(Math.abs(was.x), Math.abs(was.y)) < 0.8) assert.ok(Math.max(Math.abs(now.x), Math.abs(now.y)) < 1, `${f}, ${name}: ${s.name} goes from ${was.y.toFixed(2)} to ${now.y.toFixed(2)}`);
    }
  }
  assert.ok(straightened >= 6, `${straightened}`);
});

/** A picture of patches of known color under one light, as the app shows it: with the tone curve, and in sRGB. */
function shot(colors: number[][], light: number[]) {
  const seen = colors.flatMap(c => { const lit = c.map((v, i) => toLinear(v / 255) * light[i]), low = Math.min(...lit), less = low < 0.08 ? low - 6.25 * low * low : 0.04; return [...lit.map(v => Math.round(255 * toScreen(Math.min(1, v - less)))), 255]; });
  return readLight(seen, colors.flatMap(c => [...c, 255]));
}
const room = [[235, 232, 225], [240, 240, 238], [150, 120, 90], [200, 180, 150], [90, 110, 95]];

test('the light in a picture is read from the known colors of what it shows', () => {
  const warm = shot(room, [0.55, 0.5, 0.42])!; assert.ok(Math.abs(warm.level - 0.5) < 0.02, `${warm.level}`);
  for (const [i, v] of [0.55, 0.5, 0.42].entries()) assert.ok(Math.abs(warm.tint[i] * warm.level / v - 1) < 0.03);
  assert.equal(shot([[8, 8, 9], [12, 10, 10]], [0.5, 0.5, 0.5]), null, 'black tells nothing');
  assert.ok(shot([[200, 150, 80], [60, 140, 90]], [0.6, 0.5, 0.4])!.tint.every(v => Math.abs(v - 1) < 0.02), 'without anything white or grey the white is left alone');
});

test('a picture is only set a little: warm light stays warm, and good light is left alone', () => {
  const fine = develop({ level: 0.7, tint: [1, 1, 1] }); assert.deepEqual(fine, { longer: 1, white: [1, 1, 1] }); assert.deepEqual(develop(null), fine);
  const warm = develop({ level: 0.7, tint: [1.03, 1, 0.94] }).white; assert.ok(warm[0] < 1 && warm[2] > 1); assert.ok(1.03 * warm[0] > 0.94 * warm[2], 'still on the warm side');
  for (const tint of [[1.6, 0.9, 0.4], [0.7, 1, 1.5]] as Light['tint'][]) assert.ok(develop({ level: 0.6, tint }).white.every(v => Math.abs(v - 1) < 0.12));
  const dim = develop({ level: 0.3, tint: [1, 1, 1] }).longer; assert.ok(dim > 1.3 && dim <= 1.5); assert.ok(0.3 * dim < 0.5, 'an evening stays an evening');
  assert.equal(develop({ level: 1.4, tint: [1, 1, 1] }).longer, 1, 'never darker');
});

test('white stays white when a picture is balanced, and grey takes the correction', () => {
  const px = (v: number) => { const d = new Uint8ClampedArray(16 * 4 * 4).fill(v); balance(d, 8, [0.96, 1, 1.05]); return [0, 1, 2].map(k => d.filter((_, i) => i % 4 === k).reduce((t, x) => t + x, 0) / 64); };
  const white = px(255), grey = px(150); assert.ok(white.every(v => v > 254)); assert.ok(grey[0] < 149 && grey[2] > 151 && Math.abs(grey[1] - 150) < 0.6, `${grey}`);
  const same = new Uint8ClampedArray([10, 20, 30, 255]); balance(same, 1, [1, 1, 1]); assert.deepEqual([...same], [10, 20, 30, 255]);
});
