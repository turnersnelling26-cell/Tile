// The composer finds tile by its color: by swatch, by word or freely. The tile chosen brings its other tones and a picture, and is kept, or taken back, as one step.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { readCatalog } from '../src/core/catalog.ts';
import { driftedFrom } from '../src/core/compose.ts';
import { readJob, type FieldLayer } from '../src/core/job.ts';
import { joinCatalog } from '../src/core/products.ts';
import { tonesOf, waresOf } from '../src/core/readyCompositions.ts';
import { colorGap } from '../src/core/wear.ts';
import { tilesByColor } from '../src/ui/ComposeByColor.ts';
import { app, save, shot, stored } from './browser.ts';

const dir = new URL('../src/catalog/', import.meta.url), catalog = joinCatalog(readdirSync(dir).filter(f => f.endsWith('.json')).map(f => readCatalog(JSON.parse(readFileSync(new URL(f, dir), 'utf8')))));
type Page = Awaited<ReturnType<typeof app>>;
const tray = (page: Page) => page.locator('.compose-wall'), near = (page: Page) => page.getByRole('list', { name: 'Tile near this color' }).getByRole('button'), kept = (page: Page) => tray(page).getByRole('button', { name: 'Keep' }), dark = (page: Page) => page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
const bare = async (page: Page) => { page.setDefaultTimeout(20000); await page.getByRole('region', { name: 'Start a job' }).getByRole('button', { name: /^Shower/ }).click(); await page.getByRole('button', { name: /^Add \d+ surfaces/ }).click(); await page.getByRole('region', { name: 'Compose the walls' }).getByRole('button', { name: /^By color/ }).click(); await tray(page).getByRole('group', { name: 'Colors' }).waitFor(); };

test('every tile offered for a color comes in tones that differ, the nearest first, and can be laid', () => {
  for (const color of ['#a3ac91', '#b5714f', '#c08a3c', '#26364f', '#f1efe9']) {
    const all = tilesByColor(catalog, color, true); assert.ok(all.length >= 6, `${color}: ${all.length}`); assert.equal(new Set(all.map(t => t.family.id)).size, all.length);
    assert.ok(colorGap(all[0].m.color, color) < 25, color);
    for (const { family: f, m } of all) { const wares = waresOf(catalog, f)!; assert.ok(wares && wares.length >= 3, f.id); assert.ok(wares.every(w => w.p.wet === 'yes')); assert.ok(f.tones.some(t => t[1] === m.color), `${f.id} has the color asked for`); f.tones.slice(1).forEach((t, i) => assert.ok(colorGap(t[1], f.tones[i][1]) >= 4, `${f.id}: ${t[0]}`)); }
  }
});
test('on bare walls: a color, a tile near it, a picture, one step back', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } }), t = tray(page); await bare(page); await page.waitForTimeout(300); await shot(page, 'color-ask');
  await t.getByRole('button', { name: 'Sage', exact: true }).click(); await near(page).first().waitFor(); await page.waitForTimeout(900); await shot(page, 'color-sage'); assert.equal(await kept(page).count(), 0, 'nothing is laid yet');
  await near(page).first().click(); await kept(page).and(page.locator(':enabled')).waitFor(); await page.waitForTimeout(900); await shot(page, 'color-sage-on'); assert.equal(await near(page).and(page.locator('[aria-pressed=true]')).count(), 1); assert.equal(await page.locator('.work button.main:visible').count(), 1);
  // The keyboard goes on from the tile that was pressed.
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter'); await page.waitForTimeout(900); const name = (await near(page).and(page.locator('[aria-pressed=true]')).locator('b').textContent())!; assert.equal(await near(page).nth(1).getAttribute('aria-pressed'), 'true'); assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-pressed')), 'true');
  await t.getByRole('button', { name: 'Choose the picture' }).click(); await t.locator('.compose-pictures img').first().waitFor(); await page.waitForTimeout(900); await shot(page, 'color-pictures'); assert.ok(await t.getByRole('button', { name: new RegExp(`^${name}, `) }).first().getAttribute('aria-pressed') === 'true', 'it stands among the ready colors');
  await t.getByRole('button', { name: 'Hills', exact: true }).click(); await page.waitForTimeout(500); await kept(page).click(); await t.waitFor({ state: 'detached' }); await save(page);
  const job = readJob(await stored(page)), tones = tonesOf(job.composed![0]).map(id => job.materials.find(m => m.id === id)!); assert.ok(tones.length >= 3); assert.ok(tones.some(m => m.name.includes(name))); assert.equal(new Set(tones.map(m => m.product)).size, 1); assert.deepEqual(driftedFrom(job), { surfaces: [], why: null }); assert.ok(job.layers.some(l => (l as FieldLayer).swaps.length > 20));
  assert.equal(new Set(job.materials.filter(m => m.type === 'tile' && m.product).map(m => m.product)).size, 1, 'tile that was only looked at is not in the job');
  await page.getByRole('button', { name: 'Undo', exact: true }).click(); await page.getByRole('region', { name: 'Compose the walls' }).waitFor();
});
test('over tile that lies there: a word finds it, Escape goes back one step, and Now puts back what was', async () => {
  const page = await app({ viewport: { width: 1024, height: 700 } }), t = tray(page); await bare(page); await dark(page); await shot(page, 'color-ask-small-dark'); await t.getByRole('button', { name: 'Navy', exact: true }).click(); await near(page).first().click(); await kept(page).and(page.locator(':enabled')).waitFor(); await kept(page).click(); await t.waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Change the picture' }).click(); await t.getByRole('button', { name: /^By color/ }).click(); await t.getByLabel('A color in words').fill('terracotta'); await near(page).first().waitFor(); await page.waitForTimeout(700); await near(page).nth(1).click(); await page.waitForTimeout(900); await shot(page, 'color-small-dark');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await t.getByLabel('A color in words').fill('xyzzy'); await t.getByText(/No color goes by that name/).waitFor();
  await page.keyboard.press('Escape'); await t.locator('.compose-pictures').waitFor(); await t.getByRole('button', { name: /^Now/ }).click(); await page.waitForTimeout(400); assert.equal(await kept(page).isDisabled(), true); await page.keyboard.press('Escape'); await t.waitFor({ state: 'detached' });
});
test('on a phone colors and tiles are pushed along with a thumb, and the room keeps most of the screen', async () => {
  const page = await app({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), t = tray(page); await bare(page); await page.waitForTimeout(300); await shot(page, 'color-phone-ask'); await t.getByRole('button', { name: 'Clay', exact: true }).click(); await near(page).first().click(); await kept(page).and(page.locator(':enabled')).waitFor(); await page.waitForTimeout(900); await shot(page, 'color-phone');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); for (const b of await t.getByRole('button').all()) { const s = await b.boundingBox(); assert.ok(!s || s.height >= 43, `${await b.textContent()}: ${s?.height}`); }
  const room = (await page.locator('canvas.live').boundingBox())!, end = (await kept(page).boundingBox())!; assert.ok(room.height > 0.4 * 844, `${room.height}`); assert.ok(end.y > 560 && end.y + end.height < 844); await t.getByRole('button', { name: 'Back to the pictures' }).click(); await t.getByRole('tab', { name: 'Tile' }).click(); await shot(page, 'color-phone-tile'); await kept(page).click(); await t.waitFor({ state: 'detached' });
});
