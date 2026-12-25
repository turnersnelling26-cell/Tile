// The floor under the tile in the real app: joists judged, heights typed from mark to mark, self-leveler put on the buying list, and the sheet to print.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { app, save, shot, stored } from './browser.ts';

test('a floor is looked at under Setting, and its leveler stands on the buying list and in the estimate', async () => {
  const page = await app(), step = (name: string) => page.getByRole('navigation').getByRole('button', { name, exact: true }).click(), kept = async () => { await save(page); return readJob(await stored(page)); };
  page.setDefaultTimeout(10000);
  await page.getByRole('button', { name: 'Open the entryway' }).click(); await step('Setting');
  await page.getByRole('button', { name: 'Check the floor' }).click(); await page.getByRole('button', { name: /^Look at / }).click();
  // The sample says that it lies on a slab.
  await page.locator('[data-check="cracks"].ask').waitFor(); await page.getByLabel('Under the floor').selectOption('wood'); await page.locator('[data-check="joists"].ask').waitFor();
  await page.getByLabel('Joist size').selectOption('2x8'); await page.getByLabel('Wood of the joists').selectOption('spf'); await page.getByLabel('Free span of the joists').fill(`13'`); await page.keyboard.press('Enter');
  await page.locator('[data-check="joists"].fix').waitFor(); await page.getByLabel('Joist size').selectOption('2x12'); await page.getByLabel('Joists doubled').check(); await page.locator('[data-check="joists"].ok').waitFor();
  await page.getByLabel('Subfloor', { exact: true }).selectOption('plywood'); await page.getByLabel('Subfloor, thick').fill('23/32'); await page.keyboard.press('Enter');
  // One height after the other, as a laser types them.
  const boxes = page.getByRole('table', { name: 'Heights' }).locator('input'), many = await boxes.count(); assert.ok(many >= 9, `${many} marks`); await boxes.first().click();
  for (let i = 0; i < many; i++) { await page.keyboard.type(i === Math.floor(many / 2) ? '36 5/8' : i % 3 ? '36' : '36 1/16'); await page.keyboard.press('Enter'); await page.waitForTimeout(15); }
  await page.locator('[data-check="flat"].fix').waitFor(); await page.locator('[data-worst]').waitFor(); const p = (await kept()).prep![0]; assert.equal(p.readings.length, many); assert.equal(Math.max(...p.readings.map(r => r.down)), 930.275); assert.equal(p.joists.span, 3962.4);
  await page.locator('.prep .sum').evaluate(e => e.scrollIntoView()); await shot(page, 'prep-dip');
  await page.getByRole('button', { name: 'Level it with self-leveler' }).click(); await page.locator('[data-check="flat"].ok').waitFor(); await page.getByRole('list', { name: 'On the buying list' }).getByText(/LevelQuik RS/).waitFor();
  await page.locator('.prep .sum').evaluate(e => e.scrollIntoView()); await shot(page, 'prep'); await page.getByRole('list', { name: 'On the buying list' }).evaluate(e => e.scrollIntoView({ block: 'center' })); await shot(page, 'prep-pour');
  await page.getByLabel('Self-leveler', { exact: true }).selectOption('laticrete-nxt-level-plus'); await page.getByRole('list', { name: 'On the buying list' }).getByText(/PRIME-N-BOND/).waitFor(); assert.deepEqual((await kept()).parts.filter(x => x.counts?.floor).map(x => x.counts!.by), ['leveler', 'leveler-primer']);
  await page.setViewportSize({ width: 1024, height: 700 }); await page.emulateMedia({ colorScheme: 'dark' }); await page.locator('.prep .sum').evaluate(e => e.scrollIntoView()); await shot(page, 'prep-small'); await page.getByRole('table', { name: 'Heights' }).evaluate(e => e.scrollIntoView()); await shot(page, 'prep-small-heights');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'nothing runs off the screen'); await page.emulateMedia({ colorScheme: 'light' }); await page.setViewportSize({ width: 1440, height: 900 });
  if (process.env.SCREENSHOTS) { const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save as a web page' }).click()]), sheet = await page.context().newPage(); await file.saveAs(`${process.env.SCREENSHOTS}/prep.html`); await sheet.setViewportSize({ width: 820, height: 1160 }); await sheet.goto(`file:///${process.env.SCREENSHOTS.replaceAll('\\', '/')}/prep.html`); await sheet.screenshot({ path: `${process.env.SCREENSHOTS}/prep-sheet.png`, fullPage: true }); await sheet.close(); }
  await page.getByRole('button', { name: '← Setting' }).click(); await page.getByText(/still to look at|to put right before tile/).waitFor(); await shot(page, 'prep-setting');
  await step('Buying list'); await page.getByText(/NXT Level Plus/).first().waitFor(); await step('Estimate'); await page.getByRole('button', { name: 'Start the estimate' }).click(); await page.getByLabel('Rate: Prime and pour self-leveler').waitFor();
});
