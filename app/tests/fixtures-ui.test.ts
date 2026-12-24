// Choosing fixtures in the real app: a metal, a swap by picture, one left out, one added, and all of it in the job, the 3D view and the papers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { familyOf } from '../src/core/fixtures.ts';
import { readJob } from '../src/core/job.ts';
import { app, save, shot, stored } from './browser.ts';

test('a shower gets its fixtures', async () => {
  const page = await app(), tab = (name: string) => page.getByRole('navigation').getByRole('button', { name, exact: true }).click(), row = (slot: string) => page.locator(`[data-slot="${slot}"]`);
  page.setDefaultTimeout(15000);
  await page.getByRole('button', { name: 'Open the walk-in shower' }).click();
  await tab('Materials'); await page.getByRole('button', { name: 'Choose fixtures and glass' }).click();
  await row('valve').waitFor(); await shot(page, 'fixtures');
  await page.getByRole('group', { name: 'Metal' }).getByRole('button', { name: 'Black' }).click(); await row('valve').getByText('Black').first().waitFor();
  // Swapped by its picture; the valve behind the wall goes with it.
  const was = await row('valve').locator('.what b').innerText(); await row('valve').getByRole('button', { name: 'Swap' }).click(); await shot(page, 'fixtures-swap');
  await row('valve').locator('.tray button[aria-pressed=false]').first().click(); await row('valve').getByText('Your choice.').waitFor(); assert.notEqual(await row('valve').locator('.what b').innerText(), was);
  await row('valve').getByRole('button', { name: 'Close' }).click();
  await row('shower-door').getByRole('button', { name: 'Leave out' }).click(); await row('shower-door').getByRole('button', { name: 'Use it' }).waitFor();
  await page.getByRole('button', { name: '+ Robe hook' }).click(); await row('hook').waitFor();
  await page.getByRole('button', { name: 'Put them all into the job' }).click(); await page.getByRole('button', { name: 'Change the fixtures' }).waitFor();
  await save(page);
  const job = readJob(await stored(page)), slot = (s: string) => job.parts.find(p => p.fixture?.slot === s);
  assert.equal(slot('shower-door'), undefined); assert.ok(slot('hook')); assert.ok(slot('rough-valve') || !slot('valve')!.fixture!.needs.length);
  if (slot('valve')!.fixture!.needs.length) assert.ok(slot('valve')!.fixture!.needs.includes(slot('rough-valve')!.product)); assert.equal(job.things.find(t => t.kind === 'shower-valve')!.part, slot('valve')!.id); assert.equal(familyOf(slot('valve')!.fixture!.finish), 'black');
  await tab('Buying list'); await page.getByRole('row', { name: new RegExp(slot('valve')!.sku) }).first().waitFor();
  await tab('3D view'); await page.waitForTimeout(3000); await shot(page, 'fixtures-room'); await page.getByText('In the room', { exact: true }).click(); await page.getByRole('button', { name: 'Choose real fixtures' }).click(); await row('valve').getByText('Your choice.').waitFor(); assert.ok(await row('shower-door').getByRole('button', { name: 'Use it' }).isVisible());
});
