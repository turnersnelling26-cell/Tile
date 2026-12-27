// Veined stone on the drawing of an inlay, and another drawing of the same kind from the library.
import test from 'node:test';
import assert from 'node:assert/strict';
import { designSize } from '../src/core/inlayDesign.ts';
import { readJob, writeJob, type InlayLayer } from '../src/core/job.ts';
import { newJob, newSurface } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { app, save, shot, stored } from './browser.ts';

test('blooms are laid from the library in another drawing, and the drawing shows their marble', async () => {
  const job = newJob('blooms', 'Blooms', 'in'); job.surfaces = [newSurface('wall', 'Feature wall', 'wall', inches(48), inches(40))];
  const page = await app(); page.setDefaultTimeout(60000);
  await page.evaluate(t => (window as any).store('job.json', t), writeJob(job)); await page.getByRole('button', { name: 'Open a job file' }).click();
  await page.getByRole('button', { name: 'Add inlay' }).click();
  const library = page.getByRole('dialog', { name: 'Design library' }), first = library.locator('.art-card').first();
  // The slow ones have a picture ready, those drawn on the spot are in stone too, not in flat color.
  await page.waitForFunction(() => { const i = document.querySelector<HTMLImageElement>('.art-card img'); return !!i && i.complete && i.naturalWidth > 0; }); assert.equal(await first.locator('img').count(), 1);
  await library.locator('.art-card svg image').first().waitFor({ state: 'attached' });
  await library.locator('[data-design=peony-wall]').click();
  const drawn = () => library.getByLabel('Chosen design').locator('svg path').last().getAttribute('d'), one = await drawn();
  await library.getByRole('button', { name: 'Draw it another way' }).click(); await library.getByText(/^2 of \d+$/).waitFor(); assert.notEqual(await drawn(), one);
  await library.getByLabel('Chosen design').locator('svg image').waitFor({ state: 'attached' }); await shot(page, 'blooms-library');
  await library.getByRole('button', { name: 'Place it' }).click();
  const stone = page.locator('.drawing .inlay image.faces'); await stone.waitFor({ state: 'attached' }); await shot(page, 'blooms-drawing');
  // By hand: 48 x 40 in less 1/8 in all round, and the engine leaves half a joint more.
  const [w, h] = [Number(await stone.getAttribute('width')), Number(await stone.getAttribute('height'))]; assert.ok(Math.abs(w - inches(47.75)) < 6 && Math.abs(h - inches(39.75)) < 6, `${w} x ${h}`);
  await save(page); const layer = readJob(await stored(page)).layers[0] as InlayLayer;
  assert.equal(layer.design.id, 'peony-wall'); assert.deepEqual(designSize(layer.design), [47.75, 39.75]); assert.equal(layer.grout, 'grout-charcoal', 'a dark joint, which reads as the drawn line');
});
