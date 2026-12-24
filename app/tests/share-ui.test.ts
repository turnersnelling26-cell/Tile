// The Client and On site tabs in the real app: a presentation with a picture and a price, an approval, a change after it, and the site record.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('a job is presented, approved, changed, and its site record kept', async () => {
  const page = await app({ acceptDownloads: true }), tab = (name: string) => page.getByRole('button', { name, exact: true }).click();
  page.setDefaultTimeout(20000);
  await page.addInitScript(() => { window.print = () => { ((window.top as any).printed ??= []).push(document.title); window.dispatchEvent(new Event('afterprint')); }; });
  await page.reload();
  await page.getByRole('button', { name: /kitchen backsplash sample/ }).click();
  await save(page);
  await tab('Client');
  const sheet = page.frameLocator('iframe[title="Presentation"]'), card = page.getByRole('group', { name: 'Approval by Ann Client' });
  await sheet.locator('svg.surface').first().waitFor();
  await type(page, 'Client', 'Ann Client');
  await page.getByLabel('Words at the start').fill('First line\nSecond line');
  await page.getByLabel('Show a price').check();
  // The lines of the price are made under Estimate.
  await tab('Estimate');
  await page.getByRole('button', { name: 'Add an amount' }).click();
  await type(page, 'Price line', 'Labor'); await type(page, 'Amount for Labor', '1200');
  await tab('Client');
  await sheet.getByText('1,200.00').first().waitFor();

  await page.getByText('Record an approval').click();
  assert.equal(await page.getByLabel('Approved by').inputValue(), 'Ann Client');
  await page.getByRole('button', { name: 'Record approval' }).click();
  await card.getByText(/^As approved: Range wall, Window wall\.$/).waitFor();
  await sheet.getByText(/As approved: Range wall, Window wall/).waitFor();
  await shot(page, 'client');
  await save(page);

  // A change after the approval shows on the drawing, with the approval, and in the history.
  await tab('Drawing');
  assert.equal(await page.getByText(/Changed since Ann Client/).count(), 0);
  await page.getByLabel('Joint', { exact: true }).first().fill('1/4');
  await page.keyboard.press('Enter');
  await page.getByText(/^Changed since Ann Client approved it on \d{4}-\d\d-\d\d\. See Client\.$/).waitFor();
  await save(page);
  await tab('Client');
  await card.getByText(/^Changed since approval: Range wall\.$/).waitFor();
  await card.getByText(/^1 change in the job since$/).click();
  await card.getByText(/joint .* → 1\/4 in$/).waitFor();
  const [approved] = await Promise.all([page.waitForEvent('download'), card.getByRole('button', { name: 'Save the approved version' }).click()]), chunks: Buffer[] = [];
  for await (const c of await approved.createReadStream()) chunks.push(c as Buffer);
  const then = readJob(Buffer.concat(chunks).toString('utf8'));

  // Undo takes back the change, not the history.
  await tab('Drawing');
  await page.getByRole('button', { name: 'Undo' }).click();
  assert.equal(await page.getByText(/Changed since Ann Client/).count(), 0);
  await page.getByRole('button', { name: 'Redo' }).click();

  await tab('On site');
  await type(page, 'Measured, Corner 1 to 2', '119 3/4');
  await page.getByLabel('Done by').fill('Sam');
  await page.getByLabel('What was done').fill('Tile set');
  await page.getByRole('button', { name: /^Add, for Range wall$/ }).first().click();
  await page.getByLabel('Add a lot for').selectOption({ index: 1 });
  await type(page, 'Lot', 'B-77');
  await page.getByLabel('Still to do').fill('Chip by the outlet');
  await page.getByLabel('Still to do').press('Enter');
  await page.getByRole('heading', { name: 'Punch list: 1 open' }).waitFor();
  await shot(page, 'site');
  await page.getByLabel('Done: Chip by the outlet').check();
  await page.getByRole('heading', { name: 'Punch list: all done' }).waitFor();
  await page.getByRole('button', { name: 'Print the as-built record' }).click();
  await page.waitForFunction(() => (window as any).printed?.length === 1);
  await save(page);

  const job = readJob(await stored(page));
  assert.deepEqual([job.site.sizes[0].check, job.site.work[0].what, job.site.work[0].by, job.site.work[0].surface, job.site.lots[0].lot], ['side 1', 'Tile set', 'Sam', job.surfaces[0].id, 'B-77']);
  assert.match(job.site.punch[0].done!, /^\d{4}-\d\d-\d\d$/);
  assert.equal(job.offer.intro, 'First line\nSecond line');
  assert.equal(job.history.length, 4);
  assert.deepEqual(job.history[0].changes, ['First saved.']);
  assert.ok(job.history[1].changes.some(c => c.startsWith('Approval by Ann Client')));
  assert.equal(job.history[2].changes.length, 1);
  assert.notDeepEqual(then.layers, job.layers);
  assert.ok(job.approvals[0].total! >= 1200);

  // A job opened again goes on with its history.
  await tab('Close');
  await page.getByRole('button', { name: 'Open a job file' }).click();
  await page.getByRole('button', { name: 'Save as' }).waitFor(); // the start page has a box for a job name too
  await type(page, 'Job name', 'Renamed');
  await save(page);
  assert.deepEqual(readJob(await stored(page)).history.map(h => h.changes.length > 0), Array(5).fill(true));
  assert.match(readJob(await stored(page)).history[4].changes[0], /^Job: name “.*” → “Renamed”$/);
});
