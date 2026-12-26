// A mural of ours is chosen from its picture, laid on a backsplash, and given other colors, in the real app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('a mural is chosen from its picture, laid, and changed', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } }), button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' }), now = async () => { await save(page); return readJob(await stored(page)); };
  await button(/kitchen backsplash/).click(); await page.getByLabel('Layer name').first().waitFor({ state: 'attached' });
  await button('Murals').first().click(); const box = page.getByRole('dialog', { name: 'Murals' }); await box.locator('[data-mural="hill-country"]').click(); await box.getByRole('img', { name: /Hill country creek/ }).waitFor(); await page.waitForTimeout(500); await shot(page, 'murals');
  await type(page, 'Width of the mural', '36'); await page.waitForTimeout(300); await box.getByRole('button', { name: 'Put it on the tile' }).click(); const part = page.getByRole('region', { name: 'Picture on the tile: Hill country creek' }); await part.waitFor(); await page.locator('svg.drawing [data-print]').first().waitFor({ state: 'attached' });
  let job = await now(); assert.equal(job.prints!.length, 1); assert.ok(Math.abs(job.prints![0].size[0] - 914.4) < 160, String(job.prints![0].size)); await page.waitForTimeout(500); await shot(page, 'mural-laid');
  await part.getByRole('button', { name: 'Change the mural' }).click(); await box.locator('[data-mural="koi-pond"]').click(); await box.getByRole('button', { name: 'Blue and white' }).click(); await page.waitForTimeout(300); await box.getByRole('button', { name: 'Change the mural' }).click(); await page.getByRole('region', { name: 'Picture on the tile: Koi pond' }).waitFor();
  job = await now(); assert.equal(job.prints!.length, 1); assert.equal(job.artworks!.length, 1); assert.match(job.artworks![0].source, /Koi pond, Blue and white/);
  await button('3D view').click(); await page.waitForFunction(() => { const c = document.querySelector('canvas'); return c?.dataset.drawn && !c.dataset.painting; }); await page.waitForTimeout(700); await shot(page, 'mural-3d');
  // On a phone the same picker fits the screen.
  const phone = await app({ viewport: { width: 390, height: 800 }, colorScheme: 'dark' }); await phone.getByRole('button', { name: /kitchen backsplash/ }).click(); const open = phone.getByRole('button', { name: 'Murals', exact: true }).first(); await open.waitFor({ state: 'attached' }); await open.evaluate(b => (b as HTMLElement).click());
  const small = phone.getByRole('dialog', { name: 'Murals' }); await small.locator('[data-mural="wisteria"]').click(); await small.getByRole('button', { name: 'Put it on the tile' }).waitFor(); await phone.waitForTimeout(400); await shot(phone, 'murals-phone'); assert.ok(await small.evaluate(d => d.scrollWidth <= innerWidth + 1), 'nothing sticks out at the side');
});
