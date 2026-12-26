// The ground floor of a house in the app itself: rooms joined by doorways are one floor when the tile is moved there, as they are for the MCP tools.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob, writeJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { doorsOf, putDoor } from '../src/core/doorways.ts';
import { throughProblems, throughs } from '../src/core/through.ts';
import { app, save, shot, stored } from './browser.ts';
import { bounds, signedArea } from '../src/core/geometry.ts';
import { newJob } from '../src/core/starter.ts';
import { house, laid, room } from './houseJob.ts';

const wrong = (job: Job) => job.surfaces.flatMap(s => throughProblems(job, s)), starts = (job: Job) => job.layers.map(l => (l as FieldLayer).origin);
const open = async (job: Job) => { const page = await app(); await page.evaluate(t => (window as any).store('job.json', t), writeJob(job)); await page.getByRole('button', { name: 'Open a job file' }).click(); await page.locator('svg.drawing').waitFor(); return page; };

test('moving the tile of one room takes the rooms behind its doorways along, in one step to undo', async () => {
  const job = laid(), page = await open(job); await page.getByRole('button', { name: /Hall floor/ }).first().click(); await page.getByRole('button', { name: 'Move tile', exact: true }).click();
  await page.getByRole('button', { name: 'Side to side: full tile at the left' }).click(); await page.getByText(/Moved with it, because the tile runs on through the doorways: Great room floor/).waitFor(); await shot(page, 'house-moved'); await save(page);
  const moved = readJob(await stored(page)); assert.deepEqual(wrong(moved), []); assert.ok(starts(moved).every((o, i) => o.some((n, k) => Math.abs(n - starts(job)[i][k]) > 0.1)), 'all four rooms moved');
  await page.getByRole('button', { name: 'Undo' }).click(); await save(page); assert.deepEqual(starts(readJob(await stored(page))), starts(job));
});

test('a doorway said to lead to tile that runs on joins the two rooms', async () => {
  // Nobody has said yet what lies behind the doorways of the powder room and the one of the hall that leads there.
  let job = laid(house()); const t = throughs(job).find(t => t.a.id === 'powder-floor')!, other = throughs(job).find(x => x.a.id === 'hall-floor' && x.b.id === 'powder-floor')!;
  for (const [s, id] of [[t.a, t.door.id], [t.b, other.door.id]] as const) { const now = job.surfaces.find(x => x.id === s.id)!, x = doorsOf(now).find(d => d.door.id === id)!, next = putDoor(now, x, { side: x.side.side, door: { ...x.door, next: 'unknown' } }); job = { ...job, surfaces: job.surfaces.map(y => y === now ? next : y) }; }
  job = { ...job, layers: job.layers.map(l => l.surface === 'powder-floor' ? { ...l, origin: [(l as FieldLayer).origin[0] + 31, (l as FieldLayer).origin[1] + 17] } as FieldLayer : l) }; const before = throughs(job).length;
  const page = await open(job); await page.getByRole('navigation').getByRole('button', { name: 'Setting', exact: true }).click(); await page.getByRole('button', { name: /Powder floor/ }).first().click();
  await page.getByLabel(/^Floor past /).first().selectOption('tile'); await page.waitForTimeout(300); await shot(page, 'house-joined'); await save(page);
  const made = readJob(await stored(page)); assert.equal(throughs(made).length, before + 2); assert.deepEqual(wrong(made), []);
});

test('a room is added behind a doorway in the form, without typing where it lies', async () => {
  const bare = room(newJob('h', 'House', 'in'), 'Hall', 120, 96, [['back', 30, 36, 'tile']]), page = await open(bare);
  await page.getByRole('button', { name: 'Add a surface or space' }).click(); await page.getByRole('button', { name: 'Add another space' }).click(); await page.getByLabel('Space kind').selectOption('room'); await page.getByLabel('Space name').fill('Bath');
  assert.match(await page.getByLabel('It lies').locator('option:checked').innerText(), /^Behind Hall floor, /); await page.getByLabel('It lies').scrollIntoViewIfNeeded(); await page.waitForFunction(() => !/(Loading|Building) the 3D view/.test(document.body.innerText)); await page.waitForTimeout(300); await shot(page, 'house-behind-form');
  await page.getByRole('button', { name: /^Add \d+ surface/ }).click(); await save(page);
  const made = readJob(await stored(page)), ways = throughs(made), bath = made.surfaces.find(s => s.name === 'Bath floor')!;
  assert.equal(ways.length, 2); assert.ok(Math.abs(ways.find(t => t.a.id === bath.id)!.gap) < 0.1, 'the floor lies in the doorway too');
  // 36 in wide under a wall of 4 1/2 in.
  const area = (s: typeof bath) => { const b = bounds([s.outline]); return Math.abs(signedArea(s.outline)) - (b.x1 - b.x0) * (b.y1 - b.y0 - 114.3); }; assert.ok(Math.abs(area(bath) - 36 * 4.5 * 645.16) < 10, String(area(bath)));
  await page.getByRole('button', { name: 'Undo' }).click(); await save(page); assert.equal(readJob(await stored(page)).surfaces.length, bare.surfaces.length);
});
