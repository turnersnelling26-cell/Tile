// Veins and relief in the real app: the live view and a realistic picture show the same stone, lit from the same side.
import test from 'node:test';
import assert from 'node:assert/strict';
import { inches } from '../src/core/units.ts';
import { rect, type Point } from '../src/core/geometry.ts';
import { readJob, type Job, type Material } from '../src/core/job.ts';
import { LOOKS, newField, newJob, newMaterial, newSurface } from '../src/core/starter.ts';
import { straightOn } from '../src/view/camera.ts';
import { app, save, shot, stored, type } from './browser.ts';
import { brightness } from './pixels.ts';
import { canRender, keep, live, open3d, still } from './room.ts';

function panel(more: Partial<Material>): Job {
  const j = newJob('t', 'T', 'mm'), s = { ...newSurface('s', 'Panel', 'panel', 600, 450), outline: rect(0, 0, 600, 450) };
  s.place.z = 900;
  j.surfaces = [s];
  j.materials.push({ ...newMaterial('tile'), id: 'stone', size: [300, 225], variation: 0, ...more });
  j.layers = [{ ...newField('l', 'L', 's', 'stone', 'grout-grey'), pattern: { type: 'grid' }, joint: 2, edgeJoint: 0 }];
  // A strip just above the panel, so relief is lit from the top.
  j.lighting = { ...j.lighting, daylight: 100, lamps: [{ id: 'a', name: 'A', at: { x: 300, y: -150, z: 1550 }, size: [600, 60], turnDeg: 0, lumens: 1500, kelvin: 5500 }] };
  j.views = [{ id: 'v', name: 'Face on', ...straightOn(s, 600 / 450) }];
  return j;
}
/** How alike two lists are: 1 is the same pattern, 0 is unrelated, -1 is its negative. Slow changes across the panel are taken out. */
function alike(a: number[], b: number[], columns: number): number {
  const local = (v: number[]) => v.map((x, i) => { let t = 0, n = 0; for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const c = i % columns + dx, k = i + dy * columns + dx; if (c >= 0 && c < columns && k >= 0 && k < v.length) { t += v[k]; n++; } } return x - t / n; });
  const p = local(a), q = local(b), sum = (f: (i: number) => number) => p.reduce((t, _, i) => t + f(i), 0);
  return sum(i => p[i] * q[i]) / Math.sqrt(sum(i => p[i] ** 2) * sum(i => q[i] ** 2));
}

for (const [name, more] of [
  ['veins', { type: 'stone', color: '#ecebe8', finish: 'matte', ...LOOKS.marble.look }],
  ['relief', { type: 'stone', color: '#8c9296', finish: 'textured', veins: { amount: 0, clouds: 0, spacing: 60, color: '#000000' }, relief: { height: 3, spacing: 60 } }],
] as [string, Partial<Material>][]) test(`${name} are the same in the live view and in a picture`, async t => {
  const page = await open3d(panel(more));
  if (!await canRender(page)) return t.skip('this PC has no WebGPU');
  const a = await live(page, 'Face on'), png = await still(page, 'Face on', 900, 675);
  keep(`look-${name}-live`, a.png); keep(`look-${name}-still`, png);
  // The same points of the panel in both, whatever the shape of the canvas: the view fits the panel's height or width.
  const columns = 90, rows = 60, grid = (w: number, h: number, dx = 0, dy = 0): Point[] => {
    const per = h / 675; // both show the same height at the same angle
    return Array.from({ length: columns * rows }, (_, i) => [w / 2 + ((i % columns - columns / 2) * 7 + dx) * per, h / 2 + ((Math.floor(i / columns) - rows / 2) * 7 + dy) * per]);
  };
  const seen = await brightness(page, a.png, grid(a.width, a.height)), picture = await brightness(page, png, grid(900, 675)), moved = await brightness(page, png, grid(900, 675, 40, 25));
  const same = alike(seen, picture, columns), off = alike(seen, moved, columns);
  t.diagnostic(`alike ${same.toFixed(2)}, moved aside ${off.toFixed(2)}`);
  assert.ok(same > 0.6, `only ${same.toFixed(2)} alike`);
  assert.ok(Math.abs(off) < 0.3, `moved aside they are still ${off.toFixed(2)} alike`);
  // Smoothing the grain away must not take the stone with it.
  const clean = await still(page, 'Face on', 900, 675, 'Clean, fast'), smoothed = alike(seen, await brightness(page, clean, grid(900, 675)), columns);
  keep(`look-${name}-clean`, clean);
  t.diagnostic(`smoothed: alike ${smoothed.toFixed(2)}`);
  assert.ok(smoothed > same - 0.03, `only ${smoothed.toFixed(2)} alike when smoothed, ${same.toFixed(2)} before`);
});

test('markings and relief are set in the Materials tab and saved in the job', async () => {
  const page = await app();
  page.setDefaultTimeout(60000);
  await page.getByRole('button', { name: /backsplash sample/ }).click();
  await page.getByRole('button', { name: 'Materials', exact: true }).click();
  await page.getByRole('button', { name: /White gloss 3 x 6/ }).click();
  const face = page.getByRole('img', { name: 'One tile' }), drawn = () => face.evaluate(c => (c as HTMLCanvasElement).toDataURL());
  const flat = await drawn();
  assert.equal(await page.getByLabel('Marking color').count(), 0);
  await page.getByLabel('Look').selectOption('Veined marble');
  assert.equal(await page.getByLabel('Veins').inputValue(), '75%');
  const veined = await drawn();
  assert.notEqual(veined, flat);
  await shot(page, 'look-settings');
  await type(page, 'Veins', '40');
  await type(page, 'Marking spacing', '4');
  await type(page, 'Relief height', '1/32');
  await type(page, 'Relief spacing', '2');
  assert.equal(await page.getByLabel('Look').inputValue(), 'own');
  assert.notEqual(await drawn(), veined);
  await type(page, 'Veins', '140');
  assert.equal(await page.getByLabel('Veins').getAttribute('aria-invalid'), 'true');
  await page.keyboard.press('Escape');
  await save(page);
  const m = readJob(await stored(page)).materials.find(x => x.id === 'white-gloss-3x6')!;
  assert.deepEqual(m.veins, { ...LOOKS.marble.look.veins, amount: 40, spacing: inches(4) });
  assert.deepEqual(m.relief, { height: inches(1 / 32), spacing: inches(2) });
});
