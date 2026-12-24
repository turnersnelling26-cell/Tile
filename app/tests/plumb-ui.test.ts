// A wall found out of plumb, and a faucet with its hole, in the real app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { inches } from '../src/core/units.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('a reading with the level is recorded, leans the wall when asked, and the next wall is cut to it', async () => {
  const page = await app(), tab = (name: string) => page.getByRole('button', { name, exact: true }).click();
  page.setDefaultTimeout(20000);
  await page.getByRole('button', { name: /walk-in shower sample/ }).click();
  await save(page);
  const before = readJob(await stored(page));
  await page.getByRole('button', { name: /^Shower back wall/ }).first().click();
  await tab('On site');
  await page.getByText(/In the drawing: plumb over 72 in\./).waitFor();
  await type(page, 'Out of plumb', '9');
  await page.getByRole('alert').getByText(/too far to be a wall out of plumb/).waitFor();
  await type(page, 'Out of plumb', '1/4');
  await page.getByLabel('Which way it leans').selectOption('away from the room');
  await page.getByRole('button', { name: 'Add reading' }).click();
  await page.getByText('Top leans 1/4 in away from the room over 72 in').waitFor();
  await page.getByRole('button', { name: 'Lean the wall in the drawing' }).click();
  await page.getByRole('status').getByText(/^Shower back wall now stands as it was found\. Cut to it where they meet: Shower left wall, Shower right wall, .* Moved along with it: Shower niche/).waitFor();
  await page.getByText('as in the drawing').waitFor();
  await shot(page, 'plumb');
  await save(page);
  const job = readJob(await stored(page)), at = (j: typeof job, id: string) => j.surfaces.find(s => s.id === id)!;
  assert.deepEqual(job.site.level.map(r => r.type === 'plumb' && [r.surface, r.length, r.lean]), [['shower-back-wall', inches(72), -inches(0.25)]]);
  // 1/4 in over 72 makes the top of the side wall that much longer for its height.
  const wide = (j: typeof job) => Math.max(...at(j, 'shower-left-wall').outline.map(p => p[0])), z = Math.max(...at(job, 'shower-left-wall').outline.map(p => p[1])) - Math.min(...at(before, 'shower-back-wall').outline.map(p => p[1])) + at(job, 'shower-left-wall').place.z - at(before, 'shower-back-wall').place.z;
  assert.ok(Math.abs(wide(job) - wide(before) - z / 288) < 0.05, `${wide(job) - wide(before)} for ${z}`);
  // A floor has no plumb to read.
  await page.getByRole('button', { name: /^Bathroom floor/ }).first().click();
  await page.getByText('Flat and level: Bathroom floor').waitFor(); assert.equal(await page.getByLabel('Out of plumb').count(), 0);
});

test('a hand shower and a hinged door are added, and the door is turned open', async () => {
  const page = await app();
  page.setDefaultTimeout(20000);
  await page.getByRole('button', { name: /walk-in shower sample/ }).click();
  await page.getByRole('button', { name: /^Shower left wall/ }).first().click();
  await page.getByRole('button', { name: '3D view' }).click();
  await page.locator('canvas.live[data-drawn]').waitFor();
  await page.getByText('In the room', { exact: true }).click();
  const choice = page.getByLabel('What to add');
  await choice.selectOption('Hand shower on a bar'); await page.getByRole('button', { name: 'Add at Shower left wall' }).click();
  await type(page, 'Thing y', '-12');
  await page.getByRole('button', { name: 'Cut its hole in Shower left wall' }).click();
  await page.getByText(/Its hole is an opening of Shower left wall/).waitFor();
  await choice.selectOption('Shower door, hinged glass'); await page.getByRole('button', { name: 'Add at Shower left wall' }).click();
  await type(page, 'Thing x', '4'); await type(page, 'Thing y', '-42');
  await page.getByRole('button', { name: 'Turn a quarter' }).click();
  await page.waitForTimeout(500);
  await shot(page, 'fittings');
  await save(page);
  const job = readJob(await stored(page)), door = job.things.find(t => t.kind === 'glass-door')!, hand = job.things.find(t => t.kind === 'hand-shower')!;
  assert.equal(door.turnDeg, 180); assert.ok(job.surfaces.find(s => s.id === 'shower-left-wall')!.openings.some(o => o.id === `for-${hand.id}`));
});
