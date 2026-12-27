// Making inlay tiles in clay, in the real app: from the shrinkage test to the files.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { clayPlan, clayFiles, slabDxf } from '../src/make/clay.ts';
import { cutPlan } from '../src/make/nest.ts';
import { zip } from '../src/make/zip.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('a stone of the mural becomes a glaze, with cutters and a slab for a machine', async () => {
  const page = await app({ acceptDownloads: true });
  page.setDefaultTimeout(60000);
  await page.getByRole('button', { name: /mural wall sample/ }).click();
  await page.getByRole('button', { name: 'Materials' }).click();
  await page.locator('button.material', { hasText: 'Thassos white' }).click();
  const make = page.getByLabel('I make this tile myself, from clay');
  assert.equal(await make.count(), 0, 'stone is not made of clay');
  await page.getByLabel('Direction in an inlay').selectOption('upright');
  await page.getByLabel('Material kind').selectOption('tile');
  await make.check();
  await type(page, 'Material name', 'White glaze');
  // Without the test there are no files, and the material is no longer arranged on stone.
  await page.getByRole('button', { name: 'Cutting' }).click();
  await page.getByText('Enter how much this clay shrinks under Materials').waitFor();
  assert.equal(await page.getByRole('button', { name: 'Cutters (ZIP)' }).count(), 0);
  await page.getByRole('button', { name: 'Materials' }).click();
  await page.locator('button.material', { hasText: 'White glaze' }).click();
  await type(page, 'After firing, along', '101');
  await page.getByText('Clay shrinks, but not to less than half').waitFor();
  await type(page, 'After firing, along', '88'); await type(page, 'After firing, across', '90');
  await page.getByText('It shrinks 12.0% along and 10.0% across.').waitFor();
  await shot(page, 'clay-material');
  const get = async (name: string) => {
    const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name, exact: true }).first().click()]), chunks: Buffer[] = [];
    for await (const c of await d.createReadStream()) chunks.push(c as Buffer);
    return { name: d.suggestedFilename(), data: Buffer.concat(chunks) };
  };
  await page.getByRole('button', { name: 'Cutting' }).click();
  const row = page.locator('tr', { hasText: 'White glaze' });
  await row.getByRole('button', { name: 'Show' }).click();
  await page.getByRole('img', { name: 'White glaze, plate 1', exact: true }).getByText(/^B-/).first().waitFor();
  await shot(page, 'clay-cutters');
  const cutters = await get('Cutters (ZIP)');
  await page.getByLabel('Formed with').selectOption('machine');
  await type(page, 'Spare tiles', '50');
  await page.getByRole('button', { name: 'All files (ZIP)' }).waitFor();
  await shot(page, 'clay-slabs');
  await page.getByRole('img', { name: 'White glaze, slab 1', exact: true }).waitFor();
  const slabs = await get('All files (ZIP)'), dxf = await get('DXF');
  await page.getByRole('button', { name: 'Buying list' }).click();
  await page.locator('tr', { hasText: 'White glaze' }).getByText('Made in clay by you').waitFor();
  await save(page);
  const job = readJob(await stored(page)), files = (j: typeof job) => Buffer.from(zip(clayFiles(j, clayPlan(j, cutPlan(j).clays[0])!)));
  assert.deepEqual([job.clay.way, job.clay.spares], ['machine', 50]);
  assert.equal(slabs.name, 'sample-mural-wall-clay-white-glaze.zip'); assert.equal(slabs.data.length, files(job).length);
  assert.equal(cutters.data.length, files({ ...job, clay: { ...job.clay, way: 'cutters', spares: 20 } }).length);
  // The browser and Node can round the last digit of a sine another way, so the numbers are compared and not the bytes.
  const [a, b] = [dxf.data.toString('utf8'), slabDxf(job, clayPlan(job, cutPlan(job).clays[0])!)].map(t => t.split('\n'));
  assert.equal(a.length, b.length); a.forEach((line, i) => assert.ok(line === b[i] || Math.abs(+line - +b[i]) < 0.0011, `line ${i}: ${line} is not ${b[i]}`));
  // It is counted by its finished area, with waste, and is not stone to buy.
  const { items } = jobTakeoff(job), line = items.find(i => i.material.name === 'White glaze')!;
  assert.deepEqual([line.unit, line.packs, line.cost], ['area', null, null]); assert.ok(Math.abs(line.need / line.used - 1.1) < 1e-9);
  assert.ok(!cutPlan(job).stones.some(s => s.material === line.material));
});
