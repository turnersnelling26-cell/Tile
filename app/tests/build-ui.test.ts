// The build-up screen in the real app: a system is chosen, a product swapped, a line left out, and all of it goes into the job and the buying list.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { app, save, shot, stored } from './browser.ts';

test('a shower is built up from a system and bought', async () => {
  const page = await app(), tab = (name: string) => page.getByRole('navigation').getByRole('button', { name, exact: true }).click(), role = (name: string) => page.locator(`[data-role="${name}"]`);
  page.setDefaultTimeout(10000);
  await page.getByRole('button', { name: 'Open the walk-in shower' }).click();
  await tab('Setting'); await page.getByRole('button', { name: 'Choose a system' }).click();
  await role('tray').getByText('KERDI-SHOWER').first().waitFor(); await shot(page, 'build-up');
  await page.getByRole('button', { name: /^LATICRETE/ }).click();
  await role('drain').locator('b', { hasText: 'HYDRO BAN Linear Drain trough' }).waitFor(); assert.equal(await role('tray').count(), 0);
  await role('wall-screws').getByText(/You need about \d+ of them/).waitFor();
  // Other walls, another system: boards go away and come back.
  await page.getByRole('button', { name: /^Custom Building/ }).click(); await role('wall-board').locator('b', { hasText: 'WonderBoard' }).waitFor();
  await page.getByLabel('Behind wet walls').selectOption('cement-board'); await role('wall-board').waitFor({ state: 'detached' });
  await page.getByLabel('Behind wet walls').selectOption('studs'); await role('wall-board').waitFor();
  await page.getByLabel('Swap: Cement board').selectOption({ index: 1 }); await role('wall-board').getByText('Your choice.').waitFor();
  await page.getByLabel('Use: Fabric or band in the corners').uncheck(); await role('corner-band').getByText('Left out').waitFor(); await shot(page, 'build-up-custom');
  const count = await role('wall-board').locator('.number').innerText();
  await page.getByRole('button', { name: 'Put it all into the job' }).click();
  await page.getByRole('button', { name: 'Look at it or change it' }).waitFor(); await shot(page, 'build-up-done');
  await save(page);
  const job = readJob(await stored(page)), board = job.parts.find(p => p.role === 'wall-board')!;
  assert.equal(job.build!.system, 'custom'); assert.deepEqual(job.build!.skip, ['corner-band']); assert.equal(`${board.count} sheets`, count); assert.ok(board.counts);
  await tab('Buying list'); const row = page.getByRole('row', { name: new RegExp(board.name.slice(0, 12)) }).first(); await row.getByText('Counted from the drawing').waitFor(); await shot(page, 'build-up-buying');
  // It remembers what was chosen.
  await tab('Setting'); await page.getByRole('button', { name: 'Look at it or change it' }).click(); await role('wall-board').getByText('Your choice.').waitFor();
  assert.equal(await page.getByLabel('Use: Fabric or band in the corners').isChecked(), false);
});
