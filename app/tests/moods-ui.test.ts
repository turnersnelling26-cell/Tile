// The ready light in the real app, and whether a known color comes out as itself in a realistic picture.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { straightOn } from '../src/view/camera.ts';
import { moodLight } from '../src/view/moods.ts';
import { startedJob, starterMaterials, newSurface } from '../src/core/starter.ts';
import { backsplash } from '../samples/kitchen-backsplash.ts';
import { save, shot, stored } from './browser.ts';
import { canRender, keep, open3d, still } from './room.ts';

test('a ready light and a place are one click each, and saved', async () => {
  const j = backsplash(), page = await open3d(j);
  await page.getByText('Light', { exact: true }).click();
  const ready = page.getByRole('group', { name: 'Ready light' }), evening = ready.getByRole('button', { name: 'Evening, lamps on' });
  assert.equal(await ready.getByRole('button').count(), 4); assert.equal(await evening.getAttribute('aria-pressed'), 'false');
  await evening.click();
  assert.equal(await evening.getAttribute('aria-pressed'), 'true');
  await page.getByRole('group', { name: 'Places for a picture' }).getByRole('button', { name: 'Front' }).click();
  await shot(page, 'moods-evening');
  await save(page);
  assert.deepEqual(readJob(await stored(page)).lighting, readJob(JSON.stringify({ ...j, lighting: moodLight(j, 'evening') })).lighting);
  await page.setViewportSize({ width: 1024, height: 700 }); await shot(page, 'moods-small');
});

/** Tiles of known colors side by side on a wall, without shine, seen square on. */
const COLORS = ['#c8c8c8', '#808080', '#b9886a', '#5f7f6a', '#5a6e96', '#d8c9a8'];
function chart(): Job {
  const j = startedJob('chart', 'Color chart', 'mm'), base = starterMaterials().find(m => m.type === 'tile')!, backs = backsplash().layers[0] as FieldLayer, grout = starterMaterials().find(m => m.type === 'grout')!;
  const plain = { ...base, finish: 'matte' as const, variation: 0, size: [300, 300] as [number, number], shape: 'rectangle' as const, point: 0, sheet: null };
  j.materials = [grout, ...COLORS.map((color, i) => ({ ...plain, id: `c${i}`, name: `Color ${i}`, color }))];
  j.surfaces = COLORS.map((_, i) => ({ ...newSurface(`w${i}`, `W${i}`, 'panel', 300, 300), place: { x: i * 300, y: 0, z: 1000, turnDeg: 0, tiltDeg: 90 } }));
  j.layers = COLORS.map((_, i) => ({ ...backs, id: `l${i}`, name: `L${i}`, surface: `w${i}`, material: `c${i}`, grout: grout.id, mortar: null, region: null, origin: [0, 0], mix: null, soldAs: null, swaps: [], trim: null, pattern: { type: 'grid' } as FieldLayer['pattern'] }));
  j.views = COLORS.map((_, i) => ({ id: `v${i}`, name: `See ${i}`, ...straightOn(j.surfaces[i], 1) }));
  j.lighting = moodLight(j, 'even');
  return j;
}
/** How far a color may be off: about twice what an eye notices side by side. Under a warm light it is much more, as in a real room. */
const MOST = 5;
test('under the even light a tile comes out in its own color', async t => {
  const j = chart(), page = await open3d(j); if (!await canRender(page)) return t.skip('this PC has no WebGPU');
  const seen: { a: number; b: number; L: number }[] = [], own = COLORS.map(c => lab([1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))));
  for (let i = 0; i < COLORS.length; i++) {
    const png = await still(page, `See ${i}`, 160, 160, 'Clean, fast'); keep(`chart-${i}`, png);
    seen.push(lab(await page.evaluate(async data => { const c = new OffscreenCanvas(1, 1).getContext('2d')!; c.drawImage(await createImageBitmap(await (await fetch('data:image/png;base64,' + data)).blob(), 50, 50, 60, 60, { resizeWidth: 1, resizeHeight: 1, resizeQuality: 'high' }), 0, 0); return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3); }, png.toString('base64'))));
  }
  // Hue and strength of the color, by the distance in a and b of CIE Lab. How light it is depends on the exposure, which is one for the whole chart.
  const off = own.map((o, i) => Math.hypot(o.a - seen[i].a, o.b - seen[i].b)), lighter = own.map((o, i) => seen[i].L - o.L);
  t.diagnostic(`off in color: ${off.map(v => v.toFixed(1)).join(', ')}; lighter by ${lighter.map(v => v.toFixed(1)).join(', ')}`);
  assert.ok(Math.max(...off) < MOST, `off by ${off.map(v => v.toFixed(1)).join(', ')}`);
});
function lab(rgb: number[]) {
  const [r, g, b] = rgb.map(v => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }), f = (t: number) => t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116;
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return { L: 116 * y - 16, a: 500 * (x - y), b: 200 * (y - z) };
}
