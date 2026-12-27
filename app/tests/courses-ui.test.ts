// Laying one tile on all walls of a shower at once in the real app, and lining its rows up again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { courseProblems } from '../src/core/courses.ts';
import { readJob, writeJob } from '../src/core/job.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { newField, newJob } from '../src/core/starter.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('one tile goes on every wall at the same height, and rows that were moved are lined up again', async () => {
  const job = newJob('bath', 'Bath', 'in');
  job.surfaces = buildShower({ ...newShower('in', 2), bench: null }).surfaces;
  const back = job.surfaces.find(s => /back-wall/.test(s.id))!;
  job.layers = [newField('field', 'White tile', back.id)];
  const page = await app();
  page.setDefaultTimeout(60000);
  await page.evaluate(t => (window as any).store('job.json', t), writeJob(job));
  await page.getByRole('button', { name: 'Open a job file' }).click();
  await page.getByRole('button', { name: back.name, exact: true }).click();
  const pick = page.getByLabel('Also lay it on'), words = await pick.locator('option[value="*walls"]').innerText(), count = Number(/\((\d+)\)/.exec(words)![1]);
  assert.ok(count >= 2); await pick.selectOption('*walls');
  await page.getByText(/^Also laid on .*,/).waitFor();
  assert.equal(await page.locator('footer').getByText(/rows do not meet/).count(), 0);
  await type(page, 'Start up', '1');
  await page.locator('footer').getByText(/White tile: its rows do not meet those on .* 1 in apart/).first().waitFor();
  await shot(page, 'rows-off');
  await page.getByRole('button', { name: 'Line up the rows round the corners' }).click();
  await page.getByText(/^Moved the rows on \d+ other walls\.$/).waitFor();
  assert.equal(await page.locator('footer').getByText(/rows do not meet/).count(), 0);
  await page.getByRole('button', { name: '3D view' }).click(); await page.locator('canvas.live[data-drawn]').waitFor(); await shot(page, 'rows-room');
  await save(page);
  const saved = readJob(await stored(page)); assert.equal(saved.layers.length, count + 1);
  for (const s of saved.surfaces) assert.deepEqual(courseProblems(saved, s), [], s.name);
});
