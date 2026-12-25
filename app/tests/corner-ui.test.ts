// A corner shower from the form: an open side gets its curb without being asked for.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { app, save, shot, stored } from './browser.ts';

test('taking a side wall away runs the curb along that side, and it can be left out', async () => {
  const page = await app();
  page.setDefaultTimeout(10000);
  await page.getByRole('region', { name: 'Start a job' }).getByRole('button', { name: /^Shower/ }).click();
  const form = page.getByRole('form', { name: 'Shower' });
  await form.getByLabel(/right/i).first().uncheck();
  const along = form.getByLabel('Curb along the open right side too');
  assert.equal(await along.isChecked(), true);
  await shot(page, 'corner-form');
  await along.uncheck(); await along.check();
  await form.getByRole('button', { name: /^Add \d+ surfaces?$/ }).click();
  await page.getByRole('navigation').getByRole('button', { name: '3D view' }).click();
  await page.waitForTimeout(3000); await shot(page, 'corner-3d');
  await save(page);
  const names = readJob(await stored(page)).surfaces.map(s => s.name);
  assert.ok(names.some(n => /curb right/i.test(n)), names.join()); assert.ok(!names.some(n => /right wall/i.test(n)));
});
