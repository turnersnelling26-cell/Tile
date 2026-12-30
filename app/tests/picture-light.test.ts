// Quick pictures against realistic ones: white tile is white in a room lit by its lamps alone, keeps its joints by open daylight, a dark room stays dark, and ribs a few points wide are even and calm. The numbers are of 2026-12-27.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Page } from 'playwright-core';
import { readJob, writeJob, type Job, type Material } from '../src/core/job.ts';
import { beginSession } from '../src/core/session.ts';
import { buildSpace, newShape } from '../src/core/spaces.ts';
import { newField, startedJob } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { photo, wholeRoom, type Look } from '../src/view/camera.ts';
import { handedOn } from '../src/view/light.ts';
import { litFor, moodLight } from '../src/view/moods.ts';
import { catalog } from '../server/catalog.ts';
import { app, shot } from './browser.ts';

const W = 800, H = 700, WHITE = '#f1f0ea', GREEN = '#2f5a48';
/** Brightness (0 to 255) of a part of the quick picture, how much it differs along ten points of a row, and from one row to the next. */
async function seen(page: Page, job: Job, look: Look, name: string, [x, y, w, h]: number[]) {
  await page.evaluate(([j, a]) => (window as any).shot(j, a), [writeJob(job), { what: '3d', width: W, height: H, look }] as const); await shot(page, `light-${name}`);
  const png = await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: W, height: H } });
  return page.evaluate(async ({ data, x, y, w, h }) => {
    const image = await createImageBitmap(await (await fetch('data:image/png;base64,' + data)).blob()), c = new OffscreenCanvas(w, h).getContext('2d')!; c.drawImage(image, -x, -y); const d = c.getImageData(0, 0, w, h).data, at = (i: number, j: number) => { const k = 4 * (j * w + i); return 0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2]; };
    let tone = 0, along = 0, down = 0, n = 0; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { tone += at(i, j) / w / h; if (j) down += Math.abs(at(i, j) - at(i, j - 1)) / w / (h - 1); if (i < w - 10) { const run = Array.from({ length: 10 }, (_, k) => at(i + k, j)); along += Math.max(...run) - Math.min(...run); n++; } }
    return { tone, along: along / n, down };
  }, { data: png.toString('base64'), x, y, w, h });
}
const open = async () => { const page = await app(); await page.goto(`${page.url()}#shot`); await page.reload(); await page.waitForFunction(() => (window as any).shot); return page; };
const laid = (job: Job, color: string): Job => { const t = job.materials.find(m => m.type === 'tile')!, g = job.materials.find(m => m.type === 'grout')!; return { ...job, materials: job.materials.map(m => m === t ? { ...t, color } : m), layers: job.surfaces.map((s, i) => newField(`l${i}`, 'Field', s.id, t.id, g.id)) }; };
/** A bath tiled on all four walls, without a window. */
const bath = (color: string): Job => laid({ ...startedJob('bath', 'Bath', 'in'), surfaces: buildSpace({ name: 'Bath', place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: { ...newShape('room', 'in'), width: inches(96), depth: inches(84), height: inches(48), walls: { back: true, left: true, right: true, front: true } } } as Parameters<typeof buildSpace>[0]).surfaces }, color);
const MIDDLE = [280, 315, 240, 140];

test('light goes on oftener in a pale room than in a dark one', () => { assert.ok(handedOn(0.75) > 1.4 && handedOn(0.75) <= 1.6); assert.ok(Math.abs(handedOn(0.61) - 1) < 0.01); assert.ok(handedOn(0.42) < 0.6); assert.equal(handedOn(0.05), 0.4); });

test('white tile is white under lamps alone and has joints by day, and deep green stays deep', async t => {
  const page = await open(), white = litFor(bath(WHITE)), green = litFor(bath(GREEN)), shower = laid(beginSession(catalog(), { spot: 'shower', sizes: '5 by 3 feet', words: '' }).job, WHITE);
  const a = await seen(page, white, wholeRoom(white, W / H), 'lamps-white', MIDDLE), b = await seen(page, green, wholeRoom(green, W / H), 'lamps-green', MIDDLE), c = await seen(page, shower, photo(shower, 'front', W / H)!, 'day-white', MIDDLE); t.diagnostic(JSON.stringify([a, b, c]));
  assert.ok(a.tone > 178 && a.tone < 222, `under lamps ${a.tone.toFixed(0)}, before 150, realistic 211`); assert.ok(b.tone < 72, `green ${b.tone.toFixed(0)}, before 70, realistic 54`);
  assert.ok(c.tone > 222 && c.tone < 240, `by open daylight ${c.tone.toFixed(0)}, before 244`); assert.ok(c.down > 0.8, `joints ${c.down.toFixed(2)}`);
});

test('ribs a few points wide are calm, and close by they keep their form', async t => {
  const job = readJob(readFileSync(new URL('../samples/emerald-shower.json', import.meta.url), 'utf8')), walls = new Set(job.surfaces.filter(s => s.type === 'wall' || s.id.includes('niche')).map(s => s.id)), base = job.materials.find(m => m.type === 'tile')!;
  const plain: Material = { ...base }; delete plain.motif; job.materials.push({ ...plain, id: 'ribbed', name: 'Ribbed', color: GREEN, shape: 'rectangle', size: [inches(3), inches(12)], bumps: 'flutes', relief: { height: 4, spacing: 15 }, thickness: 10, finish: 'gloss' });
  for (const l of job.layers) if (l.type === 'field' && walls.has(l.surface)) Object.assign(l, { material: 'ribbed', pattern: { type: 'grid' }, rotationDeg: 0, swaps: [] });
  job.lighting = moodLight(job, 'day'); const page = await open(), far = await seen(page, job, photo(job, 'front', W / H)!, 'ribs-far', [440, 320, 100, 120]), near = await seen(page, job, photo(job, 'close', W / H)!, 'ribs-close', [560, 300, 200, 120]); t.diagnostic(JSON.stringify([far, near]));
  assert.ok(far.along < 38 && far.along > 15, `from the door ${far.along.toFixed(1)}, before 46`); assert.ok(near.along > 25, `close by ${near.along.toFixed(1)}`);
});
