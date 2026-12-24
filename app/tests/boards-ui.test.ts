// Backer board in the real app: HardieBacker is asked for, its sheets show under Cutting, and the way they lie and the studs are changed there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { boardsOf } from '../src/install/boardSheet.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('a shower gets HardieBacker, and its sheets are laid out to cut from', async () => {
  const page = await app(), tab = (name: string) => page.getByRole('navigation').getByRole('button', { name, exact: true }).click(), face = page.locator('.board-face').first();
  page.setDefaultTimeout(10000);
  await page.getByRole('button', { name: 'Open the walk-in shower' }).click();
  // Nothing is there yet: the way to the board is one click.
  await tab('Cutting'); await page.getByRole('button', { name: 'Choose the board' }).click();
  await page.getByLabel('Board on the studs').selectOption('hardie-backer'); await page.locator('[data-role="wall-board"] b', { hasText: 'Hardie' }).first().waitFor(); await page.locator('[data-role="membrane"]').getByText('KERDI', { exact: false }).first().waitFor(); await shot(page, 'boards-choose');
  await page.getByRole('button', { name: 'Put it all into the job' }).click();
  await tab('Cutting'); await face.waitFor(); await shot(page, 'boards');
  const state = async () => { await save(page); const job = readJob(await stored(page)); return { job, plan: boardsOf(job)[0] }; }, before = await state();
  assert.equal(before.plan.product, 'hardie-backer'); assert.equal(await page.getByRole('table', { name: 'Board pieces' }).locator('tbody tr').count(), before.plan.pieces.length);
  await page.getByText(new RegExp(`^${before.plan.sheets.length} sheets of`)).waitFor();
  const wall = before.plan.surfaces[0].surface.name;
  await page.getByLabel(`Sheets on ${wall}`).selectOption('up'); await type(page, `First stud on ${wall}`, '10 in');
  const after = await state(); assert.deepEqual(after.job.build!.boards, [{ surface: before.plan.surfaces[0].surface.id, way: 'up', first: 254 }]); assert.equal(after.plan.surfaces[0].way, 'up'); assert.ok(Math.abs(after.plan.surfaces[0].studs[0] - 254) < 1);
  await shot(page, 'boards-up'); await page.locator('.board-sheets').first().scrollIntoViewIfNeeded(); await shot(page, 'boards-sheets');
  await page.getByLabel(`Sheets on ${wall}`).selectOption('best'); await type(page, `First stud on ${wall}`, '10 in');
  await page.setViewportSize({ width: 1024, height: 700 }); await page.emulateMedia({ colorScheme: 'dark' }); await page.locator('.buying').evaluate(e => e.scrollTo(0, 0)); await page.waitForTimeout(200); await shot(page, 'boards-small');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'nothing runs off the screen');
  await tab('Install'); await page.frameLocator('iframe').getByRole('heading', { name: 'Backer board' }).waitFor();
});
