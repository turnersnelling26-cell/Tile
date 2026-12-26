// The buying list on the screen: what goes for many lines is said once, nothing is said to cost $0.00, and the second box of an epoxy grout stands beside the first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readJob, writeJob } from '../src/core/job.ts';
import { asMaterial } from '../src/core/products.ts';
import { catalog } from '../server/catalog.ts';
import { app, shot } from './browser.ts';

test('remarks are said once, there is no total without a price, and a typed price for the other half of a grout stays', async () => {
  const all = catalog(), p = all.products.find(x => x.id === 'custom-ceg-lite')!, grout = asMaterial(all, p, p.items.find(i => i.color)!, 'epoxy'), job = readJob(readFileSync(new URL('../samples/rose-wall-bath.json', import.meta.url), 'utf8'));
  const page = await app(); page.setDefaultTimeout(30000); await page.evaluate(t => (window as any).store('job.json', t), writeJob(readJob(JSON.stringify({ ...job, materials: [...job.materials, grout], layers: job.layers.map(l => l.type === 'field' ? { ...l, grout: 'epoxy' } : l) })))); await page.getByRole('button', { name: 'Open a job file' }).click(); await page.getByRole('navigation').getByRole('button', { name: 'Buying list', exact: true }).click();
  const list = page.locator('.buying'), once = list.getByRole('list', { name: 'For several lines' }); await once.waitFor();
  assert.equal(await list.getByText('No price entered.').count(), 1); assert.match(await once.innerText(), /Every line: No price entered/); assert.doesNotMatch(await list.innerText(), /\$0\.00/); assert.match(await list.locator('tfoot').innerText(), /No total yet/);
  const half = list.getByRole('row', { name: /CEG-Lite Part B/ }); assert.match(await half.innerText(), /1 pail/); await half.getByLabel(/^Price/).fill('55'); await half.getByLabel(/^Price/).press('Enter');
  await list.locator('tfoot').getByText('$55.00').waitFor(); assert.equal(await half.count(), 1); await shot(page, 'buying-once');
});
