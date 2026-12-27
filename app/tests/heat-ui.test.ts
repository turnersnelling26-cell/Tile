// Floor warming in the real app: put under a floor, its cable led round a vanity, the thermostat hung with a click, printed, and taken out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { app, save, shot, stored } from './browser.ts';

test('a floor is warmed under Cutting, and the cable follows what stands on it', async () => {
  const page = await app(), part = page.getByRole('region', { name: 'Floor warming' }), kept = async () => { await save(page); return readJob(await stored(page)); };
  page.setDefaultTimeout(60000);
  await page.getByRole('button', { name: 'Open the entryway' }).click(); await page.getByRole('navigation').getByRole('button', { name: 'Cutting', exact: true }).click();
  await part.getByRole('button', { name: /^Warm / }).first().click(); await part.locator('[data-cable]').first().waitFor();
  const first = (await kept()), one = first.heat![0]; assert.equal(first.heat!.length, 1); assert.ok(one.cables.length > 0 && first.parts.some(p => p.sku === one.cables[0].sku) && first.parts.some(p => p.sku === one.thermostat));
  assert.equal(first.materials.find(m => m.id === first.surfaces.find(s => s.id === one.surface)!.waterproofing)!.product, 'schluter-ditra-heat');
  await part.getByRole('button', { name: '+ Cabinets' }).click(); await part.locator('[data-zone="cabinet"]').first().waitFor();
  const with1 = await kept(); assert.equal(with1.heat![0].keep.length, 1); assert.ok(with1.heat![0].cables[0].length < one.cables.reduce((t, c) => t + c.length, 0), 'a shorter cable goes round the cabinets');
  await part.getByLabel('Cabinets, width').fill(`6' 2"`); await page.keyboard.press('Enter'); assert.equal((await kept()).heat![0].keep[0].size[0], 1879.6);
  // Near the right wall, half way up.
  const floor = (await part.locator('[data-floor]').boundingBox())!; await page.mouse.click(floor.x + floor.width - 4, floor.y + floor.height * 0.5); await page.waitForTimeout(200);
  assert.notDeepEqual((await kept()).heat![0].wall, one.wall); const hung = (await part.locator('[data-thermostat]').boundingBox())!; assert.ok(Math.abs(hung.x + hung.width / 2 - floor.x - floor.width) < 6, 'it hangs on the right wall');
  await part.getByLabel(/^Volts for/).selectOption('240'); assert.match((await kept()).heat![0].cables[0].sku, /240/);
  await part.getByLabel(/^System for/).selectOption('laticrete'); await page.getByText(/ohms$/).first().waitFor(); assert.match((await kept()).heat![0].cables[0].sku, /^0804-\d+-4$/); await part.evaluate(e => e.scrollIntoView()); await page.waitForTimeout(200); await shot(page, 'heat-laticrete'); await part.getByLabel(/^System for/).selectOption('schluter');
  await part.evaluate(e => e.scrollIntoView()); await page.waitForTimeout(200); await shot(page, 'heat');
  await page.setViewportSize({ width: 1024, height: 700 }); await page.emulateMedia({ colorScheme: 'dark' }); await part.evaluate(e => e.scrollIntoView()); await page.waitForTimeout(200); await shot(page, 'heat-small');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'nothing runs off the screen');
  await page.getByRole('navigation').getByRole('button', { name: 'Buying list', exact: true }).click(); await page.getByRole('row', { name: /DHE HK 240/ }).waitFor();
  await page.getByRole('navigation').getByRole('button', { name: 'Cutting', exact: true }).click(); await part.getByRole('button', { name: 'Take the floor warming out' }).click(); await part.locator('[data-cable]').first().waitFor({ state: 'detached' });
  const after = await kept(); assert.equal(after.heat ?? undefined, undefined); assert.ok(after.parts.every(p => !p.heat));
});
