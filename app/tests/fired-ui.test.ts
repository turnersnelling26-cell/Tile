// Writing down in the real app how a test tile came out, and seeing the painted tile in the fired colors, on a wide screen, in the dark and on a phone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { readMyKiln } from '../src/core/myKiln.ts';
import { app, save, shot, stored, type } from './browser.ts';

const open = async (options: Parameters<typeof app>[0]) => { const page = await app(options); await page.waitForTimeout(500); await page.getByRole('button', { name: 'Open the painted kitchen sample' }).click(); await page.getByLabel('Layer name').first().waitFor({ state: 'attached' }); const part = page.getByRole('region', { name: 'Picture on the tile: Lemon tree' }), tests = part.locator('.tests'); await tests.scrollIntoViewIfNeeded(); return { page, part, tests }; };
const wide = (page: Awaited<ReturnType<typeof app>>) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), over = (page: Awaited<ReturnType<typeof app>>) => page.locator('.print').evaluate(el => [...el.querySelectorAll('.tests *')].filter(x => x.getBoundingClientRect().right > el.getBoundingClientRect().right + 1).length);

test('a test tile is written down, kept with the kiln, and shows the drawing as it was fired', async () => {
  const { page, tests } = await open({ viewport: { width: 1440, height: 900 } }), picture = () => page.locator('.printed image').first().getAttribute('href').then(url => page.evaluate(async u => (await fetch(u!)).text(), url));
  const before = await picture(), show = tests.getByLabel('Show it as it came out of my kiln'); assert.ok(await show.isDisabled()); await tests.getByText(/colors still need a good test/).waitFor(); await shot(page, 'fired-start');
  const drawn = (await tests.locator('.test-list small').first().innerText()).trim(); assert.match(drawn, /^#[0-9a-f]{6}$/);
  await tests.getByRole('button', { name: `Write down a test of ${drawn}` }).click(); await tests.getByRole('button', { name: 'Keep this test' }).click(); await tests.getByText(/Type the name of the color/).waitFor();
  assert.equal(await page.getByLabel('Test: color it was meant to be', { exact: true }).inputValue(), drawn); assert.equal(await page.getByLabel('Test: cone', { exact: true }).inputValue(), '06');
  await type(page, 'Test: name of the color', 'Leaf green'); await type(page, 'Test: maker', 'Mayco'); await type(page, 'Test: number', 'SC-26'); await type(page, 'Test: color that came out', '#aa22cc'); await type(page, 'Test: in words', 'far too purple'); await page.getByLabel('Test: good or not').selectOption('yes'); await tests.locator('.test-form').scrollIntoViewIfNeeded(); await shot(page, 'fired-form');
  await tests.getByRole('button', { name: 'Keep this test' }).click(); await tests.getByText(/came out #aa22cc, far too purple\. Good\./).waitFor(); assert.equal(await picture(), before, 'as drawn until it is asked for');
  await show.check(); await tests.getByText('Shown as fired, not as drawn.').waitFor(); const fired = await picture(); assert.ok(fired.includes('#aa22cc') && !fired.includes(drawn)); await shot(page, 'fired-shown'); assert.equal(await over(page), 0);
  await save(page); assert.ok(!(await stored(page)).includes('aa22cc'), 'nothing of it is in the job'); readJob(await stored(page));
  await show.uncheck(); await page.waitForTimeout(200); assert.equal(await picture(), before);
  const kept = readMyKiln((await page.evaluate(() => localStorage.getItem('tile-kiln')))!); assert.deepEqual([kept.tests.length, kept.tests[0].number, kept.tests[0].meant, kept.tests[0].good], [1, 'SC-26', drawn, true]);
  // Not good any more: said in red, and nothing to show.
  await tests.getByText('All my test tiles: 1').click(); await tests.getByRole('button', { name: /Change the test of Leaf green/ }).click(); await page.getByLabel('Test: good or not').selectOption('no'); await tests.getByRole('button', { name: 'Keep this test' }).click(); await tests.getByText(/did not come out well: Leaf green/).waitFor(); assert.ok(await show.isDisabled());
  await tests.getByRole('button', { name: /Forget the test of Leaf green/ }).click(); await tests.getByText('All my test tiles: 0').waitFor();
});
test('too hot for the blank, in the dark and on a phone', async () => {
  const { page, part } = await open({ viewport: { width: 390, height: 800 }, colorScheme: 'dark' }); await part.getByLabel('Cone of firing 1').selectOption('6'); await part.getByText(/hotter than the blank may be fired: cone 04/).waitFor(); await part.getByText(/hotter than the blank may be fired/).scrollIntoViewIfNeeded(); await shot(page, 'fired-hot-phone');
  await part.locator('.test-list').scrollIntoViewIfNeeded(); await part.getByRole('button', { name: /Write down a test of/ }).first().click(); await shot(page, 'fired-list-phone'); await part.locator('.test-form').scrollIntoViewIfNeeded(); await shot(page, 'fired-form-phone'); assert.ok(await wide(page)); assert.equal(await over(page), 0);
  await part.getByLabel('Cone of firing 1').selectOption('04'); await part.getByText(/hotter than the blank may be fired/).waitFor({ state: 'detached' });
});
