// The Install tab in the real app: seen, saved and printed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { packageHtml } from '../src/install/package.ts';
import { templateDxf } from '../src/make/cutfile.ts';
import { sheets } from '../src/install/package.ts';
import { entryway } from '../samples/entryway.ts';
import { app, shot, type } from './browser.ts';

test('the job package is shown, follows the job, and is saved and printed', async () => {
  const page = await app({ acceptDownloads: true });
  page.setDefaultTimeout(15000);
  await page.addInitScript(() => { window.print = () => { ((window.top as any).printed ??= []).push(document.title); window.dispatchEvent(new Event('afterprint')); }; });
  await page.reload();
  await page.getByRole('button', { name: /entryway floor sample/ }).click();
  await page.getByRole('button', { name: 'Install', exact: true }).click();
  const sheet = page.frameLocator('iframe[title="Job package"]');
  await sheet.getByRole('heading', { name: 'Sample: entryway floor' }).waitFor();
  await page.getByRole('navigation', { name: 'Sheets of the package' }).getByRole('button', { name: /^1 ?Entry floor/ }).click();
  await sheet.locator('svg.surface').waitFor();
  await shot(page, 'install');
  const get = async (button: ReturnType<typeof page.getByRole>) => {
    const [d] = await Promise.all([page.waitForEvent('download'), button.click()]), chunks: Buffer[] = [];
    for await (const c of await d.createReadStream()) chunks.push(c as Buffer);
    return { name: d.suggestedFilename(), text: Buffer.concat(chunks).toString('utf8') };
  };
  const job = entryway(), [s] = sheets(job), saved = await get(page.getByRole('button', { name: 'Save it as a web page' }));
  assert.equal(saved.name, 'sample-entryway-floor-package.html');
  assert.equal(saved.text, packageHtml(job, /Job package, (.*?)\.</.exec(saved.text)![1]));
  const dxf = await get(page.getByRole('button', { name: 'DXF' }));
  assert.equal(dxf.text, templateDxf(job, 'Entry floor', s.cuts.cuts.filter(c => c.kind === 'shaped')));

  await page.getByRole('button', { name: 'Print the package' }).click();
  await page.waitForFunction(() => (window as any).printed?.length === 1);
  await page.getByRole('button', { name: /^Print \d+ labels$/ }).click();
  await page.waitForFunction(() => (window as any).printed?.length === 2);
  assert.deepEqual(await page.evaluate(() => (window as any).printed), ['Sample: entryway floor: job package', 'Sample: entryway floor: labels']);
  assert.equal(await page.locator('iframe').count(), 1, 'nothing is left behind after printing');

  // A change in the job is on the sheet at once.
  await page.getByRole('button', { name: 'Drawing', exact: true }).click();
  await type(page, 'Surface name', 'Front hall');
  await page.getByRole('button', { name: 'Install', exact: true }).click();
  await sheet.getByRole('heading', { name: '1. Front hall' }).waitFor();
});
