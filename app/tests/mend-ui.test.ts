// The setting screen offers what is drawn better now than when an older job was made, one button each, and Undo takes it back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob, writeJob } from '../src/core/job.ts';
import { inches } from '../src/core/units.ts';
import { mends } from '../src/core/mend.ts';
import { app, save, shot, stored, type } from './browser.ts';
import { older } from './older.ts';

test('an older bathroom: three buttons, each used once, with the wall as thick as typed', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } }), tab = (name: string) => page.getByRole('navigation').getByRole('button', { name, exact: true }).click(); page.setDefaultTimeout(60000);
  await page.evaluate(t => (window as any).store('job.json', t), writeJob(older())); await page.getByRole('button', { name: 'Open a job file' }).click();
  await tab('Setting'); const part = page.getByLabel('Drawn better now', { exact: true }); await part.waitFor(); assert.equal(await part.getByRole('button').count(), 3); await shot(page, 'mend');
  await page.setViewportSize({ width: 1024, height: 700 }); await page.emulateMedia({ colorScheme: 'dark' }); await shot(page, 'mend-dark'); await page.setViewportSize({ width: 1440, height: 900 }); await page.emulateMedia({ colorScheme: 'light' });
  const wall = part.getByLabel('Thickness of the wall with its boards'); assert.equal(await wall.inputValue(), '4 1/2 in'); await wall.fill('5 in'); await page.keyboard.press('Enter');
  await part.getByRole('button', { name: 'Give the wall its thickness' }).click(); await part.getByText('Bathroom floor now ends 5 in from the face inside Shower right wall').waitFor(); assert.equal(await part.getByRole('button').count(), 2);
  await part.getByRole('button', { name: 'Fit the sill between the sides' }).click(); await part.getByText('Between their sides now').waitFor();
  await part.getByRole('button', { name: 'Make the hole square' }).click(); await part.getByText('Square now: Shower valve trim').waitFor(); await shot(page, 'mend-done');
  await save(page); const job = readJob(await stored(page)); assert.deepEqual(mends(job), []); assert.ok(job.surfaces.find(s => s.id === 'bathroom-floor')!.outline.some(p => Math.abs(p[0] - 5 * 25.4 - 1524) < 0.01));
  await page.keyboard.press('Control+z'); await part.getByRole('button', { name: 'Make the hole square' }).waitFor(); assert.equal(await part.getByRole('button').count(), 1);
});

test('a new tub in a room asks how thick its free wall is, and the floor ends at the outer face', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } }), button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' }); page.setDefaultTimeout(60000);
  await page.getByLabel('Job name').fill('Bath'); await button('Create job').click(); await button('Add another space').click(); await page.getByLabel('Space kind').selectOption('room');
  await type(page, 'Width', '96'); await type(page, 'Depth', '60'); await button('Add 1 surface').click(); await button('Add a surface or space').click(); await button(/Add another space|Add space/).first().click(); await page.getByLabel('Space kind').selectOption('tub');
  const thick = page.getByLabel('Thickness of the wall that stands out into the room'); await page.getByLabel('Against the').waitFor(); assert.equal(await thick.count(), 0, 'the tub fills the left wall');
  await page.getByLabel('Against the').selectOption('back'); await thick.waitFor(); assert.equal(await thick.inputValue(), '4 1/2 in'); await page.getByText(/ends at the outer face of that wall, counted as 4 1\/2 in thick/).waitFor(); await page.waitForTimeout(500); await thick.scrollIntoViewIfNeeded(); await shot(page, 'wall-thickness');
  await type(page, 'Thickness of the wall that stands out into the room', '5'); await button('Add 3 surfaces').click(); await save(page);
  const floor = readJob(await stored(page)).surfaces.find(s => s.type === 'floor')!; assert.ok(floor.outline.some(p => Math.abs(p[0] - inches(65)) < 0.01 && p[1] < inches(40)), 'a tub 60 in long and a wall of 5 in');
});
