// From the start page to a composed shower without a choice that needs an eye for color, and what is said about narrow cuts before it is kept.
import test from 'node:test';
import assert from 'node:assert/strict';
import { driftedFrom } from '../src/core/compose.ts';
import { readJob, writeJob, type FieldLayer } from '../src/core/job.ts';
import { app, shot, stored } from './browser.ts';

type Page = Awaited<ReturnType<typeof app>>;
const WALLS = ['shower-left-wall', 'shower-back-wall', 'shower-right-wall'], tray = (page: Page) => page.locator('.compose-wall'), fields = (job: ReturnType<typeof readJob>) => job.layers.filter((l): l is FieldLayer => l.type === 'field');
const keep = async (page: Page) => { await tray(page).getByRole('button', { name: 'Keep' }).click(); await tray(page).waitFor({ state: 'detached' }); }, saved = async (page: Page) => { await page.getByRole('button', { name: 'Save', exact: true }).click(); await page.waitForFunction(() => document.querySelector('header .status')?.textContent === 'Saved.'); return readJob(await stored(page)); };
/** Three presses: what is tiled, its size as it is offered, a color. */
const begin = async (page: Page, color: RegExp) => { page.setDefaultTimeout(20000); await page.getByRole('region', { name: 'Start a job' }).getByRole('button', { name: /^Shower/ }).click(); await page.getByRole('button', { name: /^Add \d+ surfaces/ }).click(); await page.getByRole('region', { name: 'Compose the walls' }).getByRole('button', { name: color }).click(); await tray(page).getByRole('button', { name: 'Keep' }).and(page.locator(':enabled')).waitFor(); };

test('a shower is composed in four presses, on all its walls; another tile keeps what was chosen by hand', async () => {
  const page = await app(), t = tray(page); await begin(page, /^River/); assert.equal(await t.getByRole('button', { name: 'Waves', exact: true }).getAttribute('aria-pressed'), 'true'); assert.equal(await t.getByRole('group', { name: 'Walls in the picture' }).getByRole('button', { pressed: true }).count(), 3);
  assert.equal(await page.locator('.work button.main:visible').count(), 1, 'one filled button only'); await shot(page, 'first-river');
  await t.getByRole('button', { name: 'Drift', exact: true }).click(); await t.getByRole('button', { name: /^Lagoon/ }).click(); await page.waitForTimeout(500); assert.equal(await t.getByRole('button', { name: 'Drift', exact: true }).getAttribute('aria-pressed'), 'true'); assert.match(await t.getByRole('status').textContent() ?? '', /No cut under/);
  await keep(page); const job = await saved(page); assert.deepEqual(fields(job).map(l => l.surface).sort(), [...WALLS].sort()); assert.deepEqual(job.composed![0].surfaces, WALLS); assert.deepEqual(driftedFrom(job), { surfaces: [], why: null });
  assert.ok(job.materials.every(m => m.product !== 'daltile-keystones-matte-straight-joint-mosaic-2-x-2'), 'tile that was only looked at is not in the job');
  await page.getByRole('button', { name: 'Undo', exact: true }).click(); await page.getByRole('region', { name: 'Compose the walls' }).waitFor();
});
test('narrow cuts are said beside Keep, and one press moves the tile; a wall that is left out keeps its own', async () => {
  const page = await app(), t = tray(page); await begin(page, /^Lagoon/); await keep(page); const job = await saved(page), off = { ...job, layers: job.layers.map(l => l.type === 'field' ? { ...l, origin: [l.origin[0], l.origin[1] + 40] as [number, number] } : l) };
  await page.evaluate(x => (window as any).store('job.json', x), writeJob(off)); await page.getByRole('button', { name: 'Close', exact: true }).click(); await page.getByRole('button', { name: /^Open/ }).first().click(); await page.getByRole('button', { name: /back wall/i }).first().click(); await page.getByRole('button', { name: 'Change the picture' }).click();
  await t.getByText(/Cuts down to/).waitFor(); await shot(page, 'first-narrow'); assert.equal(await t.getByRole('button', { name: 'Keep' }).isDisabled(), true); await t.getByRole('button', { name: /^Move the tile/ }).click(); await t.getByText(/No cut under/).waitFor(); await page.waitForTimeout(400); await keep(page);
  const now = await saved(page); assert.ok(fields(now).every((l, i) => l.origin[1] !== fields(off)[i].origin[1])); assert.deepEqual(driftedFrom(now), { surfaces: [], why: null }); assert.deepEqual(now.composed![0].paint, off.composed![0].paint);
  await page.getByRole('button', { name: 'Change the picture' }).click(); await t.getByRole('button', { name: /^Forest/ }).click(); await t.getByRole('button', { name: 'Right wall' }).click(); await page.waitForTimeout(700); await keep(page); const two = await saved(page), tile = (j: typeof now, s: string) => { const l = fields(j).find(l => l.surface === s)!; return j.materials.find(m => m.id === l.material)!.product; };
  assert.match(tile(two, WALLS[1])!, /remedy/); assert.equal(tile(two, WALLS[2]), tile(now, WALLS[2])); assert.deepEqual(two.composed!.at(-1)!.surfaces, WALLS.slice(0, 2));
});
test('on a phone the room keeps its height while sliders are moved, and Keep stays under the thumb', async () => {
  const page = await app({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), t = tray(page); await begin(page, /^Desert/);
  for (const part of ['Tile', 'Picture', 'Adjust', 'Walls']) { await t.getByRole('tab', { name: part }).click(); await page.waitForTimeout(150); const room = (await page.locator('canvas.live').boundingBox())!, end = (await t.getByRole('button', { name: 'Keep' }).boundingBox())!; assert.ok(room.height > 0.45 * 844, `${part}: the room is ${room.height} high`); assert.ok(end.y > 560 && end.y + end.height < 844, `${part}: ${end.y}`); await shot(page, `first-phone-${part.toLowerCase()}`); }
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await keep(page);
});
test('a kept picture stays with its sliders when another color is tried, and the 3D view opens it again', async () => {
  const page = await app({ viewport: { width: 1366, height: 768 } }), t = tray(page), on = (name: string) => t.getByRole('button', { name, exact: true }).getAttribute('aria-pressed'), sky = () => t.getByRole('slider').first(), change = page.getByRole('button', { name: 'Change the picture' }); await begin(page, /^Desert/); assert.equal(await on('Hills'), 'true');
  await sky().focus(); await page.keyboard.press('End'); await page.waitForTimeout(500); const far = await sky().inputValue(); await keep(page); const was = await saved(page); assert.equal(await change.count(), 1, 'one button, not one more beside it'); await shot(page, 'again-3d');
  await change.click(); await t.getByRole('button', { name: /^Clay/ }).click(); await page.waitForTimeout(600); assert.equal(await on('Hills'), 'true', 'Clay alone would begin with Glow'); assert.equal(await sky().inputValue(), far); await shot(page, 'again-clay');
  await t.getByRole('button', { name: /^Moons/ }).click(); await t.getByText(/^Hills cannot be made with this tile/).waitFor(); await page.waitForTimeout(600); await shot(page, 'again-moons');
  await t.getByRole('button', { name: /^Now/ }).click(); await page.waitForTimeout(400); assert.equal(await on('Hills'), 'true'); assert.equal(await t.getByText(/cannot be made/).count(), 0); assert.equal(await t.getByRole('button', { name: 'Keep' }).isDisabled(), true, 'back at what is there, nothing is changed');
  await t.getByRole('button', { name: /^Clay/ }).click(); await page.waitForTimeout(600); await keep(page); const now = await saved(page); assert.deepEqual(now.composed!.at(-1)!.surfaces, was.composed![0].surfaces); assert.notDeepEqual(fields(now)[0].material, fields(was)[0].material); await change.click(); await t.waitFor(); assert.equal(await on('Hills'), 'true'); assert.equal(await sky().inputValue(), far);
});
test('on a phone the 3D view says Kept and has the way back to the picture, clear of the other controls', async () => {
  const page = await app({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), t = tray(page), change = page.getByRole('button', { name: 'Change the picture' }); await begin(page, /^River/); await keep(page); await page.locator('.picture-line').getByText('Kept').waitFor(); await page.waitForTimeout(300); await shot(page, 'again-phone');
  const b = (await change.boundingBox())!; assert.ok(b.height >= 44 && b.y > 0 && b.y + b.height <= 844, JSON.stringify(b));
  const over = await change.evaluate(e => { const r = e.getBoundingClientRect(); return [...document.querySelectorAll('button, input, summary')].filter(x => x !== e && x.checkVisibility()).map(x => ({ x, b: x.getBoundingClientRect() })).filter(({ b }) => b.width && b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top).map(({ x }) => x.textContent); }); assert.deepEqual(over, []);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await change.click(); await t.waitFor(); assert.equal(await t.getByRole('button', { name: 'Waves', exact: true }).getAttribute('aria-pressed'), 'true');
});
