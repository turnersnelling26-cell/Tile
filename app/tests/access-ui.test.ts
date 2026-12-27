// The accessible bathroom in the real app: asked for under Setting, compared, kept in the job, and taken out again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { app, save, shot, stored } from './browser.ts';

test('a walk-in shower is compared with the limits, and the kind is kept', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } }); page.setDefaultTimeout(60000);
  await page.getByRole('button', { name: 'Open the walk-in shower' }).click(); await page.getByRole('navigation').getByRole('button', { name: 'Setting', exact: true }).click();
  const part = page.getByRole('region', { name: 'Accessible bathroom' }); await part.scrollIntoViewIfNeeded(); assert.equal(await part.getByRole('listitem').count(), 0); await shot(page, 'access-off');
  await part.getByRole('button', { name: 'Compare it' }).click(); const kind = part.getByLabel('Kind of accessible shower'); assert.equal(await kind.inputValue(), 'alternate');
  const entry = part.getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'Entry', exact: true }) }); assert.match(await entry.innerText(), /Does not fit[\s\S]*35 1\/2 in stays open beside the fixed glass/); await part.getByText('It is no code review.').waitFor();
  assert.equal(await entry.getByRole('link').getAttribute('href'), 'https://www.access-board.gov/ada/#ada-608_2_3');
  await part.evaluate(e => e.scrollIntoView()); await shot(page, 'access-light'); await kind.selectOption('roll-in'); await part.getByText(/more has to stay open/).waitFor();
  await part.getByText(/^What fits already/).click(); await part.getByRole('heading', { name: 'Fall of the shower floor' }).waitFor(); await part.getByRole('button', { name: /access sheet/ }).first().waitFor();
  await save(page); assert.equal(readJob(await stored(page)).access, 'roll-in');
  await kind.selectOption({ label: 'Not asked for in this job' }); await part.getByRole('button', { name: 'Compare it' }).waitFor(); await save(page); assert.equal(readJob(await stored(page)).access, undefined);
});

test('on a phone, in the dark, nothing runs out of the window; a backsplash asks for nothing', async () => {
  const page = await app({ viewport: { width: 390, height: 844 }, colorScheme: 'dark' }); page.setDefaultTimeout(60000);
  await page.getByRole('button', { name: 'Open the walk-in shower' }).click(); await page.getByRole('navigation').getByRole('button', { name: 'Setting', exact: true }).click();
  const part = page.getByRole('region', { name: 'Accessible bathroom' }); await part.getByRole('button', { name: 'Compare it' }).click(); await part.getByText('It is no code review.').waitFor(); await part.evaluate(e => e.scrollIntoView()); await shot(page, 'access-phone');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing runs out of the window'); await page.setViewportSize({ width: 1440, height: 900 }); await part.evaluate(e => e.scrollIntoView()); await shot(page, 'access-dark');
  const other = await app(); other.setDefaultTimeout(60000); await other.getByRole('button', { name: 'Open the kitchen backsplash' }).click(); await other.getByRole('navigation').getByRole('button', { name: 'Setting', exact: true }).click(); await other.getByRole('heading', { name: 'For the whole job' }).waitFor(); assert.equal(await other.getByRole('region', { name: 'Accessible bathroom' }).count(), 0);
});
