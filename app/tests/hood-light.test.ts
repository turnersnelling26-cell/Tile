// Lamplight and exposure of realistic pictures: the wall under a hood is lit, lamplight does not turn oak and pale paint olive, too much light is taken back, and an upright picture is as light as a wide one. Measured without a browser.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { readJob, type Job } from '../src/core/job.ts';
import { brightest, develop, sharesOf } from '../src/view/develop.ts';
import { fixtures, hoodLamps } from '../src/view/light.ts';
import { moodLight } from '../src/view/moods.ts';

const kitchen = (name: string, mood: 'day' | 'evening'): Job => { const job = readJob(readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8')); return { ...job, lighting: moodLight(job, mood) }; };

test('in the evening a range hood has its two lamps, under it and over the range, and a box of plaster has none', () => {
  const job = kitchen('painted-kitchen', 'evening'), lamps = hoodLamps(job), hood = job.things.find(t => t.kind === 'hood')!; assert.equal(lamps.length, 2);
  for (const l of lamps) { assert.ok(l.at.z < hood.at.z && l.at.z > hood.at.z - 10); assert.ok(l.at.x > hood.at.x && l.at.x < hood.at.x + hood.size[0]); assert.ok(l.at.y < hood.at.y && l.at.y > hood.at.y - hood.size[1], 'in front of the wall'); }
  assert.equal(fixtures({ ...job.lighting, lamps }).length, 2); assert.deepEqual(hoodLamps(kitchen('green-kitchen', 'evening')), []);
});
test('a hood that is turned with its wall has them under it too', () => {
  const job = kitchen('painted-kitchen', 'evening'), hood = job.things.find(t => t.kind === 'hood')!, turned = { ...job, things: [{ ...hood, turnDeg: 90 }] };
  for (const l of hoodLamps(turned)) { assert.ok(l.at.x > hood.at.x && l.at.x < hood.at.x + hood.size[1]); assert.ok(l.at.y > hood.at.y && l.at.y < hood.at.y + hood.size[0]); }
});
test('none by day, none without a hood, and none where the job has a lamp there itself', () => {
  assert.deepEqual(hoodLamps(kitchen('painted-kitchen', 'day')), []); assert.deepEqual(hoodLamps(kitchen('golden-string-bar', 'evening')), []);
  const job = kitchen('painted-kitchen', 'evening'), own = hoodLamps(job)[0]; assert.deepEqual(hoodLamps({ ...job, lighting: { ...job.lighting, lamps: [...job.lighting.lamps, own] } }), []);
});
test('what is taken out of lamplight is its own color and no green is given for it', () => {
  const tint: [number, number, number] = [1.21, 0.967, 0.712], { white } = develop({ level: 0.42, tint }), part = white.map((w, i) => Math.log(w) / -Math.log(tint[i])), [r, g, b] = tint.map((t, i) => t * white[i]);
  assert.ok(white[2] > 1.05 && white[0] < 0.97, `${white}`); assert.ok(Math.abs(white[0] / white[1] - (tint[0] / tint[1]) ** -(Math.log(white[2] / white[1]) / -Math.log(tint[2] / tint[1]))) < 1e-9, `the same share of every color: ${part}`);
  assert.ok(r > g && g > b && Math.log(g / r) / Math.log(b / r) > 0.25, 'and what stays has the color of a lamp');
});
test('light that was set far too strong is taken back, and white does not run out into yellow', () => {
  const light = { level: 1.6, tint: [1.02, 1, 0.93] as [number, number, number] }; assert.ok(develop(light, { plain: true, bright: 3, third: 2.4 }).longer < 0.35); assert.ok(develop(light, { plain: true, bright: 3, third: 0.7 }).longer === 1);
});
test('a square or upright picture of the same place is exposed as the wide one', () => {
  // A bright hood in the middle of a wall: a tenth of a wide picture is much more of the middle of it.
  const seen = (width: number, height: number) => { const px: number[] = [], own: number[] = []; for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const lit = Math.abs(x - width / 2) < 9 && Math.abs(y - 20) < 6.4; px.push(...Array(3).fill(lit ? 250 : 130), 255); own.push(...Array(3).fill(230), 255); } return brightest(px, own, sharesOf(width, height).sparks); };
  assert.equal(seen(150, 100), seen(100, 100)); assert.ok(seen(150, 60) > seen(150, 100), 'a patch that is really large still counts');
  assert.deepEqual(sharesOf(1500, 1000), sharesOf(1920, 800), 'and wide ones are measured as ever');
});
