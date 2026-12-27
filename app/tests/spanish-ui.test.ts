// The language of the job-site sheets, chosen once on the screen and kept for the next sheet and the next visit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { app, shot } from './browser.ts';

test('the package is shown, printed and saved in Spanish, and the choice holds for the other sheets', async () => {
  const page = await app({ acceptDownloads: true, viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(60000);
  await page.addInitScript(() => { window.print = () => { ((window.top as any).printed ??= []).push(document.title); window.dispatchEvent(new Event('afterprint')); }; });
  await page.reload();
  await page.getByRole('button', { name: /walk-in shower sample/ }).click();
  await page.getByRole('button', { name: 'Install', exact: true }).click();
  const sheet = page.frameLocator('iframe[title="Job package"]'), language = page.getByLabel('Language of the sheets');
  await sheet.getByRole('heading', { name: 'To settle before work starts' }).waitFor(); assert.equal(await page.locator('.spoken').count(), 0);
  await language.selectOption('es');
  await sheet.getByRole('heading', { name: 'Por resolver antes de empezar' }).waitFor(); assert.match(await page.locator('.spoken').innerText(), /No Spanish-speaking tile setter has read it yet/);
  await shot(page, 'spanish');
  await page.getByRole('button', { name: 'Print the package' }).click();
  await page.waitForFunction(() => (window as any).printed?.length === 1); assert.match((await page.evaluate(() => (window as any).printed))[0], /paquete de la obra$/);
  const [saved] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save it as a web page' }).click()]); assert.match(saved.suggestedFilename(), /-package-es\.html$/);
  await language.selectOption('both');
  await sheet.locator('h3 .en', { hasText: 'To settle before work starts' }).waitFor();
  await page.getByRole('navigation', { name: 'Sheets of the package' }).getByRole('button').nth(1).click(); await shot(page, 'spanish-both');
  // The work plan asks the same question and already has the answer, also after the app was closed.
  await page.getByRole('button', { name: 'Work plan', exact: true }).click(); assert.equal(await language.inputValue(), 'both');
  await page.reload();
  await page.getByRole('button', { name: /walk-in shower sample/ }).click(); await page.getByRole('button', { name: 'Install', exact: true }).click(); assert.equal(await language.inputValue(), 'both');
});
