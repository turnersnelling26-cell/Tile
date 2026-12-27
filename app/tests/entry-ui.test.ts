// The entrance of a shower without a curb, chosen beside the build-up: it goes into the job at once, and can be taken back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { inches } from '../src/core/units.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('how the floors meet and how far the membrane runs are chosen in the build-up panel', async () => {
  const page = await app(); page.setDefaultTimeout(60000); const job = async () => { await save(page); return readJob(await stored(page)); };
  await page.getByRole('button', { name: 'Open the walk-in shower' }).click(); await page.getByRole('navigation').getByRole('button', { name: 'Setting', exact: true }).click(); await page.getByRole('button', { name: 'Choose a system' }).click();
  await page.getByLabel('How the floors meet at the entrance').selectOption('subfloor-between'); await type(page, 'What was agreed about the floor', '1 5/8 in, with the framer');
  await page.getByLabel('How far the membrane runs into the room').selectOption('part'); await type(page, 'Membrane past the entrance', '36 in'); await shot(page, 'entry');
  const { entry } = await job(); assert.equal(entry?.floor, 'subfloor-between'); assert.equal(entry?.note, '1 5/8 in, with the framer'); assert.ok(Math.abs((entry!.membrane as number) - inches(36)) < 0.01);
  await page.getByLabel('How far the membrane runs into the room').selectOption('whole'); assert.equal((await job()).entry?.membrane, 'whole');
});
