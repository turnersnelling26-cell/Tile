// A neo-angle shower on screen: chosen by its shape, typed, drawn, and added in either corner.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('a neo-angle shower goes from the form to the drawing', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } });
  await page.getByRole('button', { name: /^Shower/ }).first().click();
  const form = page.getByRole('form', { name: 'Shower' }); await form.waitFor();
  await form.getByLabel('Shower shape').selectOption('neo');
  assert.equal(await form.getByLabel('Shower width').inputValue(), '38 in'); assert.equal(await form.getByLabel('Left wall', { exact: true }).count(), 0); assert.equal(await form.getByLabel('Bench', { exact: true }).count(), 0);
  await type(page, 'Shower width', '42'); await type(page, 'Shower depth', '42'); await form.getByText(/The entrance is ≈? ?36 \d+\/\d+ in along the floor/).waitFor();
  // The drain goes along to where it is as far from the entrance as from the walls: (42 + 16) / (2 + 1.414) = 16.99 in.
  const at = await form.getByLabel('Drain from left').inputValue(); assert.equal(at, await form.getByLabel('Drain from back').inputValue()); assert.match(at, /^≈ 17 in$/);
  await shot(page, 'neo-form');
  await form.getByLabel('Corner it stands in').selectOption('right'); assert.match(await form.getByLabel('Drain from left').inputValue(), /25 in$/);
  await type(page, 'Front run', '42'); await form.getByRole('alert').getByText('must be shorter than the floor').waitFor(); await type(page, 'Front run', '16');
  await form.getByRole('button', { name: /^Add \d+ surfaces/ }).click(); await page.getByRole('navigation').getByRole('button', { name: '3D view' }).click(); await page.waitForTimeout(2500); await shot(page, 'neo-3d');
  await save(page); const names = readJob(await stored(page)).surfaces.map(s => s.name); for (const name of ['Shower floor, entrance', 'Shower curb front, top', 'Shower curb side, outside', 'Shower right wall']) assert.ok(names.includes(name), names.join()); assert.ok(!names.includes('Shower left wall'));
  await page.context().close();
});
