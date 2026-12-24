// "My usual" in the real app: kept from one job, offered on the next, put in with one click and taken back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { app, save, shot, stored } from './browser.ts';

test('how one job is built is kept, and the next job gets it with one click', async () => {
  const page = await app(), step = (name: string) => page.getByRole('button', { name, exact: true }).click(), own = page.getByRole('region', { name: 'My usual' });
  await page.getByRole('button', { name: /kitchen backsplash/ }).click();
  await page.getByRole('navigation').getByRole('button', { name: 'Setting' }).waitFor(); assert.equal(await page.locator('.way-line').count(), 0, 'nothing is offered before something is kept');
  await step('Setting'); await step('Choose a system');
  await page.getByRole('button', { name: /^LATICRETE/ }).click();
  await page.getByLabel('Grout', { exact: true }).selectOption('laticrete-spectralock-pro');
  await page.getByText('Trowels: as the app starts').click(); await page.getByLabel('Trowel, tile up to 8 in').selectOption('1/4 x 3/8');
  await page.getByText('Trowels: my own').waitFor(); await page.getByText(/1\/4 x 3\/8 in trowel, your own choice/).first().waitFor();
  await shot(page, 'ways-build'); await step('Put it all into the job');
  await own.getByRole('button', { name: 'Keep how this job is built' }).click();
  await own.getByLabel('Name of this way').fill('Epoxy backsplash'); await own.getByLabel('Showers and tubs').check(); await shot(page, 'ways-keep');
  await own.getByRole('button', { name: 'Keep it' }).click(); await own.getByText('Epoxy backsplash is kept.', { exact: false }).waitFor(); await own.getByRole('button', { name: /Epoxy backsplash LATICRETE/ }).waitFor();

  // Another job, with nothing behind its tile yet: one line offers it over the drawing.
  await page.reload(); await page.getByRole('button', { name: /walk-in shower/ }).click();
  const line = page.locator('.way-line'); await line.getByText('Epoxy backsplash').waitFor(); await shot(page, 'ways-line');
  await line.getByRole('button', { name: 'Use it' }).click();
  await own.getByText('Epoxy backsplash is in this job.').waitFor(); await own.getByText(/Taken as usual, so check on site/).waitFor(); await shot(page, 'ways-used');
  await save(page);
  const job = readJob(await stored(page)); assert.equal(job.build!.system, 'laticrete'); assert.equal(job.build!.groutLine, 'laticrete-spectralock-pro'); assert.deepEqual(job.build!.trowels, ['1/4 x 3/8', '1/4 x 3/8', '1/2 x 1/2']);
  assert.ok(job.layers.some(l => job.materials.find(m => m.id === l.grout)!.product === 'laticrete-spectralock-pro')); assert.ok(job.parts.length > 3); assert.ok(job.offer.labor.length > 3);
  await page.getByRole('button', { name: 'Undo' }).click(); await own.getByText('Epoxy backsplash is in this job.').waitFor({ state: 'detached' });

  // Only part of it, from the card; and it can be taken off.
  await own.getByRole('button', { name: /Epoxy backsplash/ }).click(); await own.getByLabel('System, boards, mortar and grout').uncheck(); await own.getByLabel('Rates and conditions').uncheck(); await shot(page, 'ways-open');
  await own.getByRole('button', { name: 'Use it in this job' }).click(); await own.getByText('Epoxy backsplash is in this job.').waitFor();
  await page.getByText('Everything behind the tile, from one system').waitFor();
  await own.getByRole('button', { name: /Epoxy backsplash/ }).click(); await own.getByRole('button', { name: 'Remove', exact: true }).click(); await own.waitFor({ state: 'detached' });
});
