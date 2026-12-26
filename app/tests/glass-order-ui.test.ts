// Glass made to measure in the real app: read from a drawn pane, typed like a tape says it, and printed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { inches } from '../src/core/units.ts';
import { app, save, shot, stored } from './browser.ts';

test('the glass of a shower without a curb is typed in and kept', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } }), tab = (name: string) => page.getByRole('navigation').getByRole('button', { name, exact: true }).click(); page.setDefaultTimeout(15000);
  await page.getByRole('button', { name: 'Open the walk-in shower' }).click(); await tab('Materials'); await page.getByRole('button', { name: 'Choose fixtures and glass' }).click();
  const part = page.getByRole('region', { name: 'Glass made to measure' }), card = part.getByRole('article', { name: 'Shower entrance' }); await card.scrollIntoViewIfNeeded(); await card.getByText('The height of the glass is not decided.').waitFor(); await shot(page, 'glass-open');
  const fill = async (label: string, text: string) => { await card.getByLabel(`Shower entrance: ${label}`, { exact: true }).fill(text); await page.keyboard.press('Enter'); };
  await card.getByLabel('Shower entrance: what stands here').selectOption('door'); await card.getByLabel('Shower entrance: hinges').selectOption('left');
  await fill('height', `6' 6"`); await fill('width of the glass', '28'); await fill('width at the bottom', `4' 1 3/4"`); await fill('left wall out of plumb', '3/8'); await card.getByLabel('Shower entrance: right wall out of plumb, which way').selectOption('away'); await fill('right wall out of plumb', '1/4');
  await card.locator('[data-hinge=left]').waitFor({ state: 'attached' }); assert.equal(await card.getByText('The height of the glass is not decided.').count(), 0);
  await fill('height', 'tall'); assert.equal(await card.getByLabel('Shower entrance: height', { exact: true }).getAttribute('aria-invalid'), 'true'); await fill('height', '78');
  await card.scrollIntoViewIfNeeded(); await shot(page, 'glass-typed'); await card.getByText('All sizes, and where each comes from').click(); assert.match(await card.getByRole('row', { name: /^Width at the bottom/ }).innerText(), /49 3\/4 in\s+taped on site/); await shot(page, 'glass-sizes');
  await part.getByRole('button', { name: /glass sheet/ }).first().waitFor(); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing runs out of the window');
  await part.getByLabel('Price of the glass').fill('1850'); await page.keyboard.press('Enter'); await part.getByLabel('Price of the glass').scrollIntoViewIfNeeded(); await shot(page, 'glass-price');
  await page.getByRole('button', { name: '← Materials' }).click(); await save(page); assert.deepEqual(readJob(await stored(page)).offer.lines.filter(l => /Glass/.test(l.text)).map(l => l.amount), [1850]);
  const [g] = readJob(await stored(page)).glass!; assert.equal(g.use, 'door'); assert.equal(g.height, inches(78)); assert.equal(g.widths!.bottom, inches(49.75)); assert.deepEqual(g.lean, { left: 9.525, right: -6.35 });
});

test('a shower with a ready door asks for nothing until somebody wants glass made', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' }); page.setDefaultTimeout(15000);
  await page.getByRole('button', { name: /hill country/i }).first().click(); await page.getByRole('navigation').getByRole('button', { name: 'Materials', exact: true }).click(); await page.getByRole('button', { name: /fixtures/i }).first().click();
  const part = page.getByRole('region', { name: 'Glass made to measure' }); await part.getByText('A ready door is chosen').waitFor(); assert.equal(await part.getByRole('article').count(), 0); await part.getByRole('button', { name: 'Have glass made' }).click();
  const card = part.getByRole('article', { name: 'Shower curb' }); await card.getByLabel('Shower curb: what stands here').selectOption('fixed'); await part.getByText('A ready door is on the buying list too').waitFor(); await card.scrollIntoViewIfNeeded(); await shot(page, 'glass-dark');
  await card.getByLabel('Shower curb: what stands here').selectOption({ label: 'Not decided' }); await part.getByText('A ready door is chosen').waitFor();
});
