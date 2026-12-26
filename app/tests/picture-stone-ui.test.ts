// A picture of the user's own, brought in from the design library: seen in stone beside itself, changed with the sliders, and laid.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob, writeJob, type InlayLayer } from '../src/core/job.ts';
import { newJob, newSurface } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { app, save, shot, stored } from './browser.ts';

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 40"><rect width="60" height="40" fill="#2f4a48"/><path d="M0 34C20 30 40 30 60 12" fill="none" stroke="#6b4a35" stroke-width="2"/><path d="M30 24C18 22 14 14 17 6C26 8 30 14 30 24Z" fill="#f3e3e0"/><path d="M30 24C42 22 46 14 43 6C34 8 30 14 30 24Z" fill="#e3b8b8"/><circle cx="50" cy="32" r="4" fill="#d9a441"/></svg>`;
test('a picture is brought in, seen in stone, changed and laid', async () => {
  const job = newJob('own', 'Own', 'in'); job.surfaces = [newSurface('wall', 'Feature wall', 'wall', inches(60), inches(48))];
  const page = await app(); page.setDefaultTimeout(30000);
  await page.evaluate(t => (window as any).store('job.json', t), writeJob(job)); await page.getByRole('button', { name: 'Open a job file' }).click();
  await page.getByRole('button', { name: 'Add inlay' }).click(); const library = page.getByRole('dialog', { name: 'Design library' });
  await library.getByRole('button', { name: /^Bring your own picture/ }).waitFor(); await shot(page, 'picstone-entry'); await library.getByRole('button', { name: /^Bring your own picture/ }).click(); await shot(page, 'picstone-start');
  await library.getByLabel('Your picture', { exact: true }).setInputFiles({ name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('no') }); await library.getByText(/note\.txt is not a picture/).waitFor();
  await library.getByLabel('Your picture', { exact: true }).setInputFiles({ name: 'magnolia.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(SVG) });
  const stone = library.getByLabel('In stone'), lay = library.getByRole('button', { name: 'Lay it' }), said = library.getByText(/^\d+ pieces of \d+ stones/);
  await said.waitFor(); await stone.locator('svg path').first().waitFor({ state: 'attached' }); const first = await said.textContent(); await shot(page, 'picstone-made');
  // As wide as the wall allows, in its own shape.
  assert.match(await library.getByLabel('Picture width').inputValue(), /59 3\/4/); assert.match(await library.getByLabel('Picture height').inputValue(), /39 27\/32/);
  await library.getByRole('slider', { name: 'How many stones' }).fill('3'); await stone.getByText('Drawing again…').waitFor(); assert.ok(await lay.isDisabled()); await said.waitFor(); assert.match((await said.textContent())!, /of 3 stones/); assert.notEqual(await said.textContent(), first);
  await library.getByRole('slider', { name: 'How much detail' }).fill('0'); await library.getByText('Large pieces').waitFor(); await said.waitFor();
  // In a narrow window the two pictures stay side by side, and everything can be reached.
  await page.setViewportSize({ width: 820, height: 1100 }); await page.emulateMedia({ colorScheme: 'dark' }); await lay.scrollIntoViewIfNeeded(); await shot(page, 'picstone-narrow'); const [a, b] = [await library.getByAltText('Your picture: magnolia').boundingBox(), await stone.boundingBox()]; assert.ok(a!.x + a!.width <= b!.x + 1 && b!.x + b!.width <= 821);
  await page.setViewportSize({ width: 1400, height: 850 }); await lay.click();
  await page.locator('.inlay path.tiles').first().waitFor({ state: 'attached' }); await shot(page, 'picstone-laid'); await save(page);
  const l = readJob(await stored(page)).layers[0] as InlayLayer; assert.equal(l.type, 'inlay'); assert.equal(l.design.id, 'my-picture'); assert.equal(new Set(Object.values(l.design.stones)).size, 3);
});
