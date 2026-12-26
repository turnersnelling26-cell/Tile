// A picture the client likes, in the real app: brought in, its walls and floor shown by a tap, and real tile laid in these colors.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { app, shot } from './browser.ts';

const ours = readFileSync(new URL('../src/assets/samples/hill-country-shower.webp', import.meta.url)); // made by this app
test('a picture is brought, the floor is shown by a tap, and the designs follow', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } }), button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
  const ready = async () => { await page.waitForFunction(() => { const l = document.querySelector('.ideas-list'); return l?.getAttribute('aria-busy') === 'false' && l.querySelectorAll('article:not(.waiting)').length > 0 && [...l.querySelectorAll('article')].every(a => a.querySelector('.scene:not(.laying) img')); }, null, { timeout: 90000 }); await page.waitForTimeout(400); };
  await button(/marble bathroom/i).first().click(); await button('Compare designs').click(); await button('Suggest designs').click();
  await page.getByLabel('Picture the client likes').setInputFiles({ name: 'theirs.webp', mimeType: 'image/webp', buffer: ours });
  const part = page.getByRole('region', { name: 'Colors from your picture' }); await part.waitFor(); await ready(); await shot(page, 'like');
  assert.ok(await page.locator('.ideas-list .like-line').count() > 0); const before = await page.locator('.ideas-list li b').allTextContents();
  // The floor is shown somewhere else, so other tile is laid.
  await part.getByRole('button', { name: /^Floor/ }).click(); const box = (await part.locator('.frame').boundingBox())!; await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.12);
  assert.equal(await part.locator('.mark.now b').textContent(), 'Floor'); await part.getByLabel('Floor: made of').selectOption('wood'); await ready();
  assert.notDeepEqual(await page.locator('.ideas-list li b').allTextContents(), before); await shot(page, 'like-floor'); await page.locator('.choices-page').evaluate(e => e.scrollTo(0, 620)); await shot(page, 'like-lower');
  // Something white, then left out again; and back to no picture.
  await page.locator('.choices-page').evaluate(e => e.scrollTo(0, 0)); await part.getByRole('button', { name: /^Something white/ }).click(); await part.locator('.frame').press('ArrowUp'); await part.getByText('The light in the picture is taken out').waitFor(); await part.getByRole('button', { name: 'Leave out: Something white' }).click();
  await part.getByRole('button', { name: 'Without a picture' }).click(); await part.waitFor({ state: 'detached' }); await ready(); assert.equal(await page.locator('.ideas-list .like-line').count(), 0);
});
test('on a phone in the dark, and a file that is no picture is refused in words', async () => {
  const page = await app({ viewport: { width: 390, height: 844 }, colorScheme: 'dark' }), button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
  await button(/kitchen/i).first().click(); await button('Compare designs').click(); await button('Suggest designs').click();
  await page.getByLabel('Picture the client likes').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('no picture') }); await page.getByRole('alert').getByText('notes.txt is not a picture').waitFor();
  await page.getByLabel('Picture the client likes').setInputFiles({ name: 'theirs.webp', mimeType: 'image/webp', buffer: ours }); await page.getByRole('region', { name: 'Colors from your picture' }).waitFor(); await page.waitForTimeout(3000); await shot(page, 'like-phone');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
});
