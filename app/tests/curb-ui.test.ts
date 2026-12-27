// The build-up screen offers to draw the curb as it is bought: ticked for a new build-up, and one Undo takes it back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bases } from '../src/core/base.ts';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { newField, newJob } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { app, save, shot, stored } from './browser.ts';

test('a new build-up draws the curb of the shower as it is bought', async () => {
  const { surfaces } = buildShower(newShower('in', 2)), start = newJob('curb', 'Curb', 'in'), job: Job = { ...start, surfaces, layers: surfaces.map((s, i) => newField(`l${i}`, 'Field tile', s.id)) };
  const page = await app({ viewport: { width: 1440, height: 900 } }), tab = (name: string) => page.getByRole('navigation').getByRole('button', { name, exact: true }).click(); page.setDefaultTimeout(60000);
  await page.evaluate(t => (window as any).store('job.json', t), writeJob(job)); await page.getByRole('button', { name: 'Open a job file' }).click();
  await tab('Setting'); await page.getByRole('button', { name: 'Choose a system' }).click();
  const tick = page.getByLabel('Draw the curb as it is bought'); await tick.waitFor(); assert.equal(await tick.isChecked(), true); assert.match(await tick.locator('..').innerText(), /4 1\/2 in \(drawn 5 in\) wide.*The shower goes up by/s); await shot(page, 'curb-as-bought');
  await page.getByRole('button', { name: 'Put it all into the job' }).click(); await save(page);
  const [b] = bases(readJob(await stored(page))); assert.ok(Math.abs(b.curb!.wide - inches(4.5)) < 0.5); assert.ok(Math.abs(b.curb!.inside + b.high! - inches(6)) < 0.5);
  // Once it is drawn so, nothing is offered; another choice of base brings it back, not ticked.
  await page.getByRole('button', { name: 'Look at it or change it' }).click(); await page.locator('[data-role="curb"]').waitFor(); assert.equal(await tick.count(), 0);
  await page.getByLabel('Shower floor', { exact: true }).selectOption('mortar'); await tick.waitFor(); assert.equal(await tick.isChecked(), false);
});
