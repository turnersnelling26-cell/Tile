// What goes with a tile, on the page of the catalog: opened from the tile, in groups with pictures and reasons, one press into the job, and usable on a phone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob, writeJob } from '../src/core/job.ts';
import { newJob } from '../src/core/starter.ts';
import { app, save, shot, stored } from './browser.ts';

test('a tile that is open names its floor, niche, trim, grout, metal and similar tile, and puts one into the job', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } }), goes = page.getByRole('region', { name: 'What goes with it' }), detail = page.getByRole('complementary', { name: 'Product' }), group = (name: string) => goes.getByRole('region', { name, exact: true });
  await page.evaluate(t => (window as any).store('job.json', t), writeJob(newJob('bath', 'Bath', 'in')));
  await page.getByRole('button', { name: 'Open a job file' }).click();
  await page.getByRole('navigation').getByRole('button', { name: 'Materials', exact: true }).click(); await page.getByRole('button', { name: 'Find real products' }).click();
  await page.getByLabel('Search products').fill('mythology chronos'); await page.getByRole('list', { name: 'Results' }).getByRole('button').first().click();
  // Longest stop of the page while it is worked out: that happens beside it.
  await page.evaluate(() => { const w = window as any; w.longest = 0; let last = performance.now(); const beat = () => { const now = performance.now(); w.longest = Math.max(w.longest, now - last); last = now; setTimeout(beat, 4); }; beat(); });
  await detail.getByRole('button', { name: 'What goes with it' }).click();
  for (const name of ['Floor', 'Niche and accent', 'Trim', 'Grout', 'Metal', 'Similar tile']) await group(name).waitFor();
  await goes.locator('li .laid svg, li svg.laid').nth(8).waitFor(); await page.waitForTimeout(900); await shot(page, 'goes-with-wide');
  if (process.env.SCREENSHOTS) console.log('longest stop, ms', await page.evaluate(() => (window as any).longest));
  assert.ok(await group('Floor').getByRole('listitem').count() >= 2); assert.doesNotMatch(await goes.innerText(), /\{"|\$|undefined|null/);
  for (const text of await goes.locator('li:not(.notes li) .words p').allInnerTexts()) assert.match(text, /^[A-Z].*\.$/);

  // One press, and the page stays, so that the next can be added.
  const first = group('Floor').getByRole('button', { name: /^Add / }).first(), called = (await first.getAttribute('aria-label'))!; await first.press('Enter');
  await goes.getByRole('status').getByText('is in this job').waitFor(); await group('Floor').getByText('In this job').first().waitFor();
  await group('Grout').getByRole('button', { name: /^Add / }).first().click(); await group('Grout').getByText('In this job').waitFor();
  await save(page); const job = readJob(await stored(page)), series = called.replace(/^Add /, '').split(', ')[0]; assert.ok(job.materials.some(m => m.product && m.name.startsWith(series)), called); assert.ok(job.materials.some(m => m.type === 'grout' && m.product === 'custom-prism'));

  // From one tile on to the next.
  await goes.getByRole('button', { name: /see what goes with it/ }).last().click(); await page.waitForFunction(() => document.querySelector('.goes')?.getAttribute('aria-busy') === 'false');

  // On a phone nothing runs off the page, and the way back is there.
  await page.setViewportSize({ width: 390, height: 800 }); await page.waitForTimeout(300); await shot(page, 'goes-with-phone');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.goes *')].every(e => e.closest('svg') || e.getBoundingClientRect().right <= innerWidth + 1)));
  if (process.env.SCREENSHOTS) for (const theme of ['dark', 'light']) for (const [w, h] of [[390, 800], [1440, 900]]) { await page.setViewportSize({ width: w, height: h }); await page.evaluate(t => { document.documentElement.dataset.theme = t; }, theme); for (const y of [0, 700, 1500]) { await page.evaluate(y => document.querySelector('.goes')!.scrollTo(0, y), y); await page.waitForTimeout(150); await shot(page, `goes-${theme}-${w}-${y}`); } }
  await goes.getByRole('button', { name: /All tile/ }).click(); await goes.waitFor({ state: 'detached' }); assert.ok(await page.evaluate(() => document.activeElement?.classList.contains('to-goes')));
});
