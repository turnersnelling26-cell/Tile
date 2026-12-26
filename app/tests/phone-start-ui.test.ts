// A job is started on a phone: the form of a new space has room beside its picture, and what it builds is seen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { app, shot, stored } from './browser.ts';
import { readJob } from '../src/core/job.ts';

for (const [kind, field, size] of [['Shower', 'Width', "4' 6"], ['Patio', 'Width', "14'"], ['Backsplash', 'Height', '20']] as const) test(`${kind}: sizes are typed and the job is made at 390 x 844`, async () => {
  const page = await app({ viewport: { width: 390, height: 844 }, hasTouch: true });
  await page.getByRole('button', { name: new RegExp(`^${kind}`) }).first().click(); await page.locator('canvas.live[data-seen]').waitFor();
  const input = page.locator('aside .row', { hasText: field }).first().locator('input'); await input.scrollIntoViewIfNeeded(); await input.fill(size); await input.press('Enter');
  const seen = async (l: ReturnType<typeof page.locator>) => (await l.boundingBox())!, form = await seen(page.locator('aside').first()), room = await seen(page.locator('canvas.live')); await shot(page, `phone-start-${kind}`);
  assert.ok(form.height > 300 && room.height > 200 && room.y + room.height <= form.y + 1, `the picture ${JSON.stringify(room)} stands over the form ${JSON.stringify(form)}`);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  await page.getByRole('button', { name: /^Add \d+ surface/ }).click();
  await page.getByRole('navigation').getByRole('button', { name: '3D view', exact: true }).click(); await page.locator('canvas.live[data-drawn]').waitFor(); await page.waitForTimeout(800); await shot(page, `phone-start-${kind}-3d`);
  await page.getByRole('button', { name: 'Save', exact: true }).click(); await page.waitForFunction(() => document.querySelector('header .status')?.textContent === 'Saved.'); /* the word itself has no room on a phone */ assert.ok(readJob(await stored(page)).surfaces.length >= 1);
});
