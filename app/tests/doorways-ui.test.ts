// Doorways in the real app: a door put into a room without tiled walls, what lies past it said under Setting, and its strip on the buying list.
import test from 'node:test';
import assert from 'node:assert/strict';
import { doorsOf } from '../src/core/doorways.ts';
import { readJob, writeJob } from '../src/core/job.ts';
import { cover } from '../src/core/lay.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('a laundry floor gets its doors and the strips that go there', async () => {
  const page = await app(), button = (name: string) => page.getByRole('button', { name, exact: true }); page.setDefaultTimeout(60000);
  await page.getByLabel('Job name').fill('Laundry'); await button('Create job').click(); await button('Add another space').click(); await page.getByLabel('Space kind').selectOption('room');
  assert.ok(await button('Add window').isDisabled(), 'no wall is tiled'); await button('Add door').click(); await page.getByLabel('Opening 1 wall').selectOption('front'); await type(page, 'Opening 1 from left', '12'); await type(page, 'Opening 1 width', '36'); await shot(page, 'doorways-form');
  await button('Add 1 surface').click(); await save(page); const bare = readJob(await stored(page)), [first] = doorsOf(bare.surfaces[0]); assert.equal(first.door.next, 'unknown'); assert.ok(Math.abs(first.door.from - (first.side.length - 48 * 25.4)) < 0.1);
  // The same floor with tile, opened as a file: laying is tested elsewhere.
  const tiled = cover(bare, bare.surfaces[0], bare.materials.find(m => m.id === 'charcoal-matte-12x24')!, { grout: 'grout-grey' }).job, next = await app({ viewport: { width: 1440, height: 900 } }), part = next.getByRole('region', { name: 'Doorways' }); next.setDefaultTimeout(60000);
  await next.evaluate(t => (window as any).store('job.json', t), writeJob(tiled)); await next.getByRole('button', { name: 'Open a job file' }).click(); await next.locator('g.doorway[data-open]').waitFor({ state: 'attached' });
  await next.getByRole('navigation').getByRole('button', { name: 'Setting', exact: true }).click(); await part.getByText(/nobody has said what floor is on the other side/).waitFor();
  await part.getByLabel('Floor past Door', { exact: true }).selectOption('wood'); await part.getByText(/nobody has said how much higher or lower/).waitFor(); await part.getByLabel('Height of the floor past Door', { exact: true }).selectOption('lower');
  await part.getByLabel('Transition in Door').waitFor(); assert.equal(await part.locator('.problem').count(), 0); assert.equal(await part.getByLabel('Transition in Door').inputValue(), 'schluter-reno-u-anodized|Satin anodized aluminum'); assert.equal(await part.getByLabel('Door, from the left end').inputValue(), '12 in');
  await part.getByRole('button', { name: 'Add a doorway' }).click(); await part.getByLabel('Floor past Door 2', { exact: true }).selectOption('tile'); await part.getByText('The tile goes on through this door').waitFor();
  await part.getByLabel('Transition in Door').selectOption('schluter-reno-u-metal|Brushed stainless steel 304');
  await part.getByLabel('Floor past Door 2', { exact: true }).selectOption('outside'); await part.getByText(/which sill or threshold it meets there is not settled/).waitFor(); assert.equal(await part.getByLabel('Height of the floor past Door 2', { exact: true }).count(), 0);
  await part.getByLabel('Kind of Door 2').selectOption('open'); assert.equal(await part.getByLabel('Kind of Door 2').inputValue(), 'open'); assert.equal(await part.getByLabel('Kind of Door', { exact: true }).inputValue(), 'door');
  await part.evaluate(e => e.scrollIntoView()); await next.waitForTimeout(200); await shot(next, 'doorways');
  await save(next); const made = readJob(await stored(next)); assert.deepEqual(made.materials.filter(m => m.type === 'strip').map(m => m.sku), ['EBU 80']); assert.equal(doorsOf(made.surfaces[0]).length, 2); // 5/16 in tile
  await next.getByRole('navigation').getByRole('button', { name: 'Buying list', exact: true }).click(); await next.getByText('RENO-U, stainless steel and brass, Brushed stainless steel 304, 5/16 in').first().waitFor();
  await next.getByRole('navigation').getByRole('button', { name: 'Setting', exact: true }).click(); await next.setViewportSize({ width: 1024, height: 700 }); await next.emulateMedia({ colorScheme: 'dark' }); await part.evaluate(e => e.scrollIntoView()); await next.waitForTimeout(200); await shot(next, 'doorways-small');
  assert.equal(await next.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'nothing runs off the screen');
});
