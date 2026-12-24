// The work plan in the real app: entered once, shown by day, kept for the next job.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { app, save, shot, stored } from './browser.ts';

test('times that are entered become days, and speeds are there on the next job', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } }), step = (name: string) => page.getByRole('navigation').getByRole('button', { name, exact: true }).click(), cal = page.getByRole('region', { name: 'Work plan' });
  const enter = async (label: string, text: string) => { await page.getByLabel(label, { exact: true }).fill(text); await page.getByLabel(label, { exact: true }).press('Tab'); };
  await page.getByRole('button', { name: /hill country/i }).first().click(); await step('Install'); await page.getByRole('button', { name: 'Work plan', exact: true }).click();
  await cal.getByText(/No time is entered for: tear out and prepare/).waitFor(); await shot(page, 'days-empty'); assert.ok(await page.getByRole('button', { name: 'Print the days for the client' }).isDisabled());
  await enter('First day', '2027-01-07'); await enter('Time: Set wall tile', '50'); await page.getByRole('button', { name: 'Keep my speeds for the next job' }).click(); await page.getByText('Kept. The next work plan starts with these speeds.').waitFor();
  for (const [what, n] of [['Tear out and prepare', '6'], ['Hang backer board', '200'], ['Slope the shower floor', '5'], ['Waterproof', '150'], ['Water test', '24'], ['Tile benches, curbs and sills', '20'], ['Set shower floor tile', '30'], ['Grout', '150'], ['Seal corners and joints', '3'], ['Fixtures, glass and clean up', '5']]) await enter(`Time: ${what}`, n);
  await cal.getByRole('heading', { name: /^\d+ days of work, done \w+, January \d+\. Water in the shower from/ }).waitFor(); await cal.getByText('Thursday, January 7').waitFor(); assert.equal(await cal.locator('.caution').count(), 0);
  await cal.getByText(/On site that morning/).first().click(); await cal.getByText(/rough valve body, without stops/).waitFor(); assert.ok(await page.getByRole('button', { name: 'Print the days for the client' }).isEnabled()); await shot(page, 'days-full');
  await page.setViewportSize({ width: 1024, height: 700 }); await page.emulateMedia({ colorScheme: 'dark' }); await shot(page, 'days-small'); await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('button', { name: 'Sheets', exact: true }).click(); await page.frameLocator('iframe[title="Job package"]').getByRole('heading', { name: 'Work plan' }).waitFor();
  await save(page); const { plan } = readJob(await stored(page)); assert.equal(plan!.start, '2027-01-07'); assert.equal(plan!.times.length, 11);
  await page.reload(); await page.getByRole('button', { name: /kitchen backsplash/ }).click(); await step('Install'); await page.getByRole('button', { name: 'Work plan', exact: true }).click(); await page.waitForFunction(() => (document.querySelector('[aria-label="Time: Set wall tile"]') as HTMLInputElement)?.value === '50');
});
