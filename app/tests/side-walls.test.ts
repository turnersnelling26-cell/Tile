// The side walls of a shower in the quick picture, which is what customers judge a design by: the same tile has the same color there as on the back wall, and its joints are lines and not dashes.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Page } from 'playwright-core';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { lab } from '../src/core/wear.ts';
import { photo } from '../src/view/camera.ts';
import { app, shot } from './browser.ts';

const W = 600, H = 750, read = (name: string) => readJob(readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8'));
type Box = [x0: number, x1: number, y0: number, y1: number];
/** The picture as `look` and `first_round` take it, in brightness and mean color of some places. */
async function seen(page: Page, job: Job, name: string, boxes: Box[]) {
  await page.evaluate(([j, a]) => (window as any).shot(j, a), [writeJob(job), { what: '3d', width: W, height: H, look: photo(job, 'front', W / H)! }] as const); await shot(page, name);
  const png = await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: W, height: H } });
  return page.evaluate(async ({ data, boxes }) => {
    const image = await createImageBitmap(await (await fetch('data:image/png;base64,' + data)).blob()), c = new OffscreenCanvas(image.width, image.height).getContext('2d')!; c.drawImage(image, 0, 0);
    return boxes.map(([x0, x1, y0, y1]) => {
      const w = x1 - x0, h = y1 - y0, d = c.getImageData(x0, y0, w, h).data, sum = [0, 0, 0], at = (x: number, y: number) => { const i = 4 * (y * w + x); return 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; }; let jumps = 0;
      for (let i = 0; i < d.length; i++) if (i % 4 < 3) sum[i % 4] += d[i];
      for (let x = 0; x < w; x++) for (let y = 1; y < h - 1; y++) jumps += Math.abs(2 * at(x, y) - at(x, y - 1) - at(x, y + 1));
      return { color: '#' + sum.map(v => Math.round(v / w / h).toString(16).padStart(2, '0')).join(''), /** How much brightness jumps from point to point down the wall. */ dashes: jumps / w / (h - 2) };
    });
  }, { data: png.toString('base64'), boxes });
}
/** The left and the right side wall and the back wall between them, clear of fittings, as the front view of the emerald shower has them. */
const LEFT: Box = [102, 130, 480, 600], RIGHT: Box = [470, 498, 480, 600], BACK: Box = [150, 260, 480, 600];

test('deep green tile is as green and as deep on the side walls as on the back wall', async () => {
  const page = await app(); await page.goto(`${page.url()}#shot`); await page.reload(); await page.waitForFunction(() => (window as any).shot);
  const [left, right, back] = await seen(page, read('emerald-shower'), 'side-walls-green', [LEFT, RIGHT, BACK]), [L, a, b] = lab(back.color), much = Math.hypot(a, b);
  for (const [name, s] of [['left', left], ['right', right]] as const) {
    const [l, p, q] = lab(s.color); // pale gray before: 88 against 56, and two thirds of the color
    assert.ok(Math.abs(l - L) < 10, `${name}: as light as ${l.toFixed(0)} against ${L.toFixed(0)}`); assert.ok(Math.hypot(p, q) > 0.75 * much, `${name}: color ${Math.hypot(p, q).toFixed(1)} against ${much.toFixed(1)}`);
  }
});

test('light joints on a dark wall seen at a slant are lines, not dashes', async t => {
  const page = await app(); await page.goto(`${page.url()}#shot`); await page.reload(); await page.waitForFunction(() => (window as any).shot);
  const job = read('emerald-shower'), walls = new Set(job.surfaces.filter(s => s.type !== 'floor').map(s => s.id)), grouts = new Set(job.layers.flatMap(l => l.type === 'field' && walls.has(l.surface) ? [l.grout] : []));
  for (const m of job.materials) if (grouts.has(m.id)) m.color = '#f2ead8';
  for (const l of job.layers) if (l.type === 'field' && walls.has(l.surface)) { const m = job.materials.find(m => m.id === l.material)!; if (m.type === 'tile') m.size = [304.8, 76.2]; Object.assign(l, { pattern: { type: 'herringbone' }, rotationDeg: 45, joint: 3.175, swaps: [] }); }
  const [left, right] = await seen(page, job, 'side-walls-joints', [LEFT, RIGHT]); t.diagnostic(`${left.dashes.toFixed(1)} and ${right.dashes.toFixed(1)}`);
  // Drawn point by point 24 and 26; as the mean of four points 14 and 9.
  assert.ok(Math.max(left.dashes, right.dashes) < 19, `${left.dashes.toFixed(1)} and ${right.dashes.toFixed(1)}`);
});

test('without a window or lamps, as in the first six designs, both side walls are nearly as light as the back wall', async t => {
  const page = await app(); await page.goto(`${page.url()}#shot`); await page.reload(); await page.waitForFunction(() => (window as any).shot);
  for (const [name, color] of [['white', '#f1f0ea'], ['green', '#2f5a48']] as const) {
    const job = read('emerald-shower'); Object.assign(job.lighting, { daylight: 600, daylightFromDeg: -60, brightness: 1, whiteBalance: 6500, lamps: [] }); delete job.lighting.throughWindow;
    for (const m of job.materials) if (m.type === 'tile') m.color = color;
    const [left, right, back] = (await seen(page, job, `side-walls-day-${name}`, [LEFT, RIGHT, BACK])).map(s => lab(s.color)); t.diagnostic(`${name}: ${[left, right, back].map(c => c[0].toFixed(1)).join(', ')}`);
    assert.ok(back[0] - right[0] < 7 && Math.abs(left[0] - right[0]) < 7, `${name}: ${left[0].toFixed(1)}, ${right[0].toFixed(1)} and ${back[0].toFixed(1)}`);
    if (name === 'white') assert.ok(back[0] > 92 && back[0] < 98.5, `white is ${back[0].toFixed(1)}`);
  }
});

test('a glass door lays no gray film over deep tile, and no window that is not there turns one side of the wall gray', async t => {
  const page = await app(); await page.goto(`${page.url()}#shot`); await page.reload(); await page.waitForFunction(() => (window as any).shot);
  const job = read('emerald-shower'); Object.assign(job.lighting, { daylight: 600, daylightFromDeg: -60, brightness: 1, whiteBalance: 6500, lamps: [] }); delete job.lighting.throughWindow;
  const bare = { ...job, things: job.things!.filter(x => !x.kind.startsWith('glass')) }; assert.equal(bare.things.length, job.things!.length - 1);
  const places: Box[] = [BACK, [340, 450, 200, 330]], of = async (j: Job, name: string) => (await seen(page, j, name, places)).map(s => lab(s.color)), [behind] = await of(job, 'side-walls-glass'), [open, upper] = await of(bare, 'side-walls-no-glass');
  t.diagnostic(`behind glass ${behind[0].toFixed(1)}, without ${open[0].toFixed(1)}, upper right ${upper[0].toFixed(1)}`);
  // Before: 47 behind glass against 34 without, and 44 at the upper right.
  assert.ok(behind[0] - open[0] < 7, `${behind[0].toFixed(1)} against ${open[0].toFixed(1)}`); assert.ok(upper[0] - open[0] < 9, `${upper[0].toFixed(1)} against ${open[0].toFixed(1)}`);
});
