// Steps in the real app: sizes typed step by step, a nosing put on every tread under Setting, and the heights with the tile on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob, writeJob } from '../src/core/job.ts';
import { cover } from '../src/core/lay.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('steps get a nosing and tell how high each one is', async () => {
  const page = await app(), button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' }), part = page.getByRole('region', { name: 'Steps', exact: true });
  page.setDefaultTimeout(10000);
  await page.getByLabel('Job name').fill('Porch'); await button('Create job').click(); await button('Add another space').click();
  await page.getByLabel('Space kind').selectOption('steps'); await type(page, 'Landing on top', '48');
  await page.getByLabel('Each step measured').check(); await type(page, 'Step 2 rises', '7 1/4'); await page.getByLabel('Left side is open and tiled').check(); await page.waitForTimeout(400); await shot(page, 'stairs-form');
  await button('Add 7 surfaces').click();
  // Tile on every face, through the job itself: laying is tested elsewhere.
  await save(page); let job = readJob(await stored(page)); assert.equal(job.surfaces.length, 7); assert.equal(job.surfaces.filter(s => s.type === 'floor').length, 3);
  await page.getByRole('navigation').getByRole('button', { name: 'Setting', exact: true }).click(); await part.getByText('Lay tile on the treads first').waitFor(); assert.ok(await part.getByRole('button', { name: /^Put it on every tread/ }).isDisabled());
  assert.equal(await part.locator('svg [data-rise]').count(), 3);
  await type(page, 'Floor at the foot gets higher by', '1/2'); await save(page); job = readJob(await stored(page)); assert.equal(job.stairs!.foot, 12.7);
  await page.keyboard.press('Control+z'); await save(page); assert.equal(readJob(await stored(page)).stairs, undefined);
  // The same steps with tile on every face, opened as a file.
  const bare = readJob(await stored(page)), tiled = bare.surfaces.reduce((j, s) => cover(j, s, j.materials.find(m => m.id === 'charcoal-matte-12x24')!, { grout: 'grout-grey' }).job, bare);
  const next = await app({ viewport: { width: 1440, height: 900 } }), steps = next.getByRole('region', { name: 'Steps', exact: true }); next.setDefaultTimeout(10000);
  await next.evaluate(t => (window as any).store('job.json', t), writeJob(tiled)); await next.getByRole('button', { name: 'Open a job file' }).click();
  await next.getByRole('navigation').getByRole('button', { name: 'Setting', exact: true }).click();
  await steps.getByRole('button', { name: /^Put it on every tread/ }).click(); await steps.getByText(/TREP-E.*on 3 treads/).waitFor(); assert.equal(await steps.locator('svg [data-nosing]').count(), 3);
  await steps.getByText(/With the tile on, the steps are not even/).waitFor(); await steps.evaluate(e => e.scrollIntoView()); await shot(next, 'stairs');
  await steps.getByLabel('Nosing', { exact: true }).selectOption('schluter-trep-s'); await steps.getByLabel('Finish or color of the nosing').selectOption('Black'); await steps.getByText(/TREP-S.*Black.*on 3 treads/).waitFor();
  await save(next); const made = readJob(await stored(next)); assert.equal(made.materials.filter(m => m.product?.startsWith('schluter-')).length, 1); assert.ok(made.surfaces.filter(s => s.type === 'floor').every(s => s.edges.some(e => typeof e.laps === 'number' && e.laps > 25)));
  await next.setViewportSize({ width: 1024, height: 700 }); await next.emulateMedia({ colorScheme: 'dark' }); await steps.evaluate(e => e.scrollIntoView()); await next.waitForTimeout(200); await shot(next, 'stairs-small');
  assert.equal(await next.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'nothing runs off the screen');
});
