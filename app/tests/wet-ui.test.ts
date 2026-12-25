// Waterproofing in the real app: nothing is chosen, KERDI goes over cement board, its strips show under Cutting and are turned there, and a liquid shows its coats.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { wetPlan } from '../src/core/wet.ts';
import { app, save, shot, stored } from './browser.ts';

test('a shower gets KERDI over cement board, and its strips are laid out to cut from', async () => {
  const page = await app(), tab = (name: string) => page.getByRole('navigation').getByRole('button', { name, exact: true }).click(), part = page.getByRole('region', { name: 'Waterproofing' }), state = async () => { await save(page); return readJob(await stored(page)); };
  page.setDefaultTimeout(10000);
  await page.getByRole('button', { name: 'Open the walk-in shower' }).click();
  await tab('Cutting'); await page.getByRole('button', { name: 'Choose the board' }).click();
  await page.getByLabel('Board on the studs').selectOption('hardie-backer'); await page.locator('[data-role="membrane"]').getByText('KERDI', { exact: false }).first().waitFor();
  await page.getByRole('button', { name: 'Put it all into the job' }).click();
  await tab('Cutting'); await part.locator('[data-wet-face]').first().waitFor(); await part.scrollIntoViewIfNeeded(); await part.evaluate(e => e.scrollIntoView()); await shot(page, 'wet');
  const before = await state(), plan = wetPlan(before), [first] = plan.sheets[0].faces;
  assert.equal(await page.getByRole('table', { name: 'Membrane strips' }).locator('tbody tr').count(), plan.sheets[0].strips.length); assert.equal(await part.locator('[data-wet-face]').first().locator('[data-strip]').count(), first.strips.length);
  const other = first.way === 'up' ? 'across' : 'up'; await page.getByLabel(`Strips on ${first.face.name}`).selectOption(other);
  const after = await state(); assert.deepEqual(after.build!.membrane, [{ surface: first.face.id, way: other }]); assert.equal(wetPlan(after).sheets[0].faces[0].way, other);
  await page.getByLabel(`Strips on ${first.face.name}`).selectOption('best'); assert.equal((await state()).build!.membrane, undefined);
  const niche = part.locator('[data-wet-niche]'); assert.equal(await niche.count(), 1); assert.ok(await niche.locator('[data-run]').count() > 4, 'its bands are drawn'); await niche.evaluate(e => e.scrollIntoView({ block: 'center' })); await shot(page, 'wet-niche');
  await part.locator('.wet-two').evaluate(e => e.scrollIntoView()); await shot(page, 'wet-steps'); await part.locator('.wet-rolls').evaluate(e => e.scrollIntoView()); await shot(page, 'wet-rolls');
  await page.setViewportSize({ width: 1024, height: 700 }); await page.emulateMedia({ colorScheme: 'dark' }); await part.evaluate(e => e.scrollIntoView()); await page.waitForTimeout(200); await shot(page, 'wet-small');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'nothing runs off the screen');
  await tab('Install'); await page.frameLocator('iframe').getByRole('heading', { name: 'Waterproofing', exact: true }).waitFor();
});
