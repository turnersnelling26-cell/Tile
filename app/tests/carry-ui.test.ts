// By hand: after a wall is composed, the rest of the room is offered in three ways, and one press lays it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { driftedFrom } from '../src/core/compose.ts';
import { readJob, writeJob, type FieldLayer } from '../src/core/job.ts';
import { readdirSync, readFileSync } from 'node:fs';
import { readCatalog } from '../src/core/catalog.ts';
import { startedJob } from '../src/core/starter.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { joinCatalog } from '../src/core/products.ts';
import { composeReady, laidOf, layFamily, READY, startValues, TILE_FAMILIES, wallsToCompose } from '../src/core/readyCompositions.ts';
import { inches } from '../src/core/units.ts';
import { app, save, shot, stored } from './browser.ts';

type Page = Awaited<ReturnType<typeof app>>;
const WALLS = ['shower-left-wall', 'shower-back-wall', 'shower-right-wall'], tray = (page: Page) => page.locator('.compose-wall'), rest = (page: Page) => page.getByRole('region', { name: 'The rest of the room' }), ways = (page: Page) => rest(page).getByRole('listitem').getByRole('button');
const start = async (page: Page, color: RegExp) => { page.setDefaultTimeout(60000); await page.getByRole('region', { name: 'Start a job' }).getByRole('button', { name: /^Shower/ }).click(); await page.getByRole('button', { name: /^Add \d+ surfaces/ }).click(); await page.getByRole('region', { name: 'Compose the walls' }).getByRole('button', { name: color }).click(); await tray(page).getByRole('button', { name: 'Keep' }).and(page.locator(':enabled')).waitFor(); };
const keep = async (page: Page) => { await tray(page).getByRole('button', { name: 'Keep' }).click(); await tray(page).waitFor({ state: 'detached' }); };
const drawn = (page: Page) => page.waitForFunction(() => { const all = [...document.querySelectorAll('.carry img')] as HTMLImageElement[]; return all.length === 3 && all.every(i => i.complete && i.naturalWidth > 0); });
/* On a phone that word is not shown. */ const job = async (page: Page) => { await page.getByRole('button', { name: 'Save', exact: true }).click(); await page.waitForFunction(() => document.querySelector('header .status')?.textContent === 'Saved.'); return readJob(await stored(page)); }, laidOn = (j: ReturnType<typeof readJob>) => [...new Set(j.layers.map(l => l.surface))].sort(), undo = (page: Page) => page.getByRole('button', { name: 'Undo', exact: true });

test('after Keep the rest of the room is laid with one press, another way takes its place, and Undo takes it back in one step', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } }); await start(page, /^River/); await page.waitForTimeout(500); await shot(page, 'river'); await keep(page); await drawn(page); await page.waitForTimeout(500); await shot(page, 'offer');
  assert.deepEqual((await ways(page).locator('b').allTextContents()), ['One depth', 'Quiet ground', 'Light ground']); const before = await job(page); assert.deepEqual(laidOn(before), [...WALLS].sort());
  await ways(page).nth(0).click(); await page.waitForFunction(() => document.querySelector('.carry [aria-pressed=true]')); await page.waitForTimeout(700); await shot(page, 'laid-deep');
  const deep = await job(page), on = laidOn(deep), pan = (j: typeof deep) => j.materials.find(m => m.id === j.layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === 'shower-floor')!.material)!; for (const id of ['shower-floor', 'shower-curb-top', 'shower-curb-inside', 'shower-curb-outside']) assert.ok(on.includes(id), id);
  assert.equal(pan(deep).showerFloor, 'yes'); assert.deepEqual(deep.layers.filter(l => WALLS.includes(l.surface)), before.layers, 'the wall itself stays'); assert.deepEqual(driftedFrom(deep), { surfaces: [], why: null });
  await undo(page).click(); assert.deepEqual((await job(page)).layers, before.layers, 'one step'); assert.equal(await rest(page).locator('[aria-pressed=true]').count(), 0);
  await ways(page).nth(0).click(); await page.waitForTimeout(300); await ways(page).nth(2).click(); await page.waitForTimeout(700); await shot(page, 'laid-light'); const light = await job(page); assert.notEqual(pan(light).id, pan(deep).id); assert.ok(!light.materials.some(m => m.id === pan(deep).id), 'tile of a way that was only looked at is not in the job'); assert.equal(await ways(page).nth(2).getAttribute('aria-pressed'), 'true');
  // Closed, it is found again beside the settings of the wall.
  await rest(page).getByRole('button', { name: /^Close/ }).click(); await rest(page).waitFor({ state: 'detached' }); await shot(page, 'closed'); const again = page.locator('.composed').getByRole('button', { name: 'The rest of the room' }); await again.click(); await rest(page).getByText(/takes the place of the tile/).waitFor(); assert.equal(await again.getAttribute('aria-expanded'), 'true');
  // What lies on the wall now is shown in all its colors.
  await page.getByRole('button', { name: 'Change the picture' }).click(); assert.equal(await rest(page).count(), 0); const now = tray(page).getByRole('button', { name: 'Now' }).locator('.family-strip > i'); assert.ok(await now.count() >= 4, `${await now.count()} colors`); await shot(page, 'now');
  await tray(page).getByRole('button', { name: 'Cancel' }).click();
  // Opened again, the job stands at its composed wall.
  await page.getByRole('button', { name: 'Close', exact: true }).click(); await page.getByRole('button', { name: /^Open/ }).first().click(); await page.locator('.composed').waitFor(); await page.getByRole('button', { name: /back wall/i }).and(page.locator('[aria-current], [aria-pressed=true], .on, [aria-selected=true]')).first().waitFor(); await shot(page, 'opened');
});
test('ready colors leave no cut under an inch in the usual shower, and warm tile gets its room too', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' }); await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await start(page, /^Desert/); await tray(page).getByText(/No cut under/).waitFor(); await page.waitForTimeout(400); await shot(page, 'desert-dark'); await keep(page); await drawn(page); await ways(page).nth(1).click(); await page.waitForTimeout(800); await shot(page, 'laid-dark'); assert.ok(laidOn(await job(page)).includes('shower-floor'));
});
for (const theme of ['light', 'dark'] as const) test(`on a phone the room stays in sight above the three ways (${theme})`, async () => {
  const page = await app({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, colorScheme: theme }); await page.evaluate(t => { document.documentElement.dataset.theme = t; }, theme); await start(page, /^Lagoon/); await keep(page); await drawn(page); await page.waitForTimeout(500); await shot(page, `phone-${theme}`);
  const room = (await page.locator('canvas.live').boundingBox())!, box = (await rest(page).boundingBox())!; assert.ok(room.height > 240, `the room is ${room.height} high`); assert.ok(box.y + box.height <= 845, JSON.stringify(box)); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  for (const b of await rest(page).getByRole('button').all()) assert.ok((await b.boundingBox())!.height >= 44);
  await ways(page).nth(0).click(); await page.waitForTimeout(700); await shot(page, `phone-laid-${theme}`); assert.ok(laidOn(await job(page)).includes('shower-floor'));
});
test('a second job that nobody named gets a number', async () => {
  const page = await app(); page.setDefaultTimeout(60000); const shower = () => page.getByRole('region', { name: 'Start a job' }).getByRole('button', { name: /^Shower/ }).click();
  await shower(); await page.getByRole('button', { name: /^Add \d+ surfaces/ }).click(); await save(page); assert.equal(readJob(await stored(page)).name, 'Shower'); await page.getByRole('button', { name: 'Close', exact: true }).click(); await page.getByRole('region', { name: 'Recent jobs' }).waitFor();
  await shower(); await page.getByRole('button', { name: /^Add \d+ surfaces/ }).click(); await save(page); assert.equal(readJob(await stored(page)).name, 'Shower 2');
});
test('a niche that is still bare gets the picture, and a pan with four slopes and a bench are laid too', async () => {
  const dir = new URL('../src/catalog/', import.meta.url), catalog = joinCatalog(readdirSync(dir).filter(f => f.endsWith('.json')).map(f => readCatalog(JSON.parse(readFileSync(new URL(f, dir), 'utf8'))))), plain = newShower('in', 2);
  const surfaces = buildShower({ ...plain, drain: { type: 'point', fromLeft: inches(30), fromBack: inches(18), size: inches(4.25) }, bench: { along: 'left', depth: inches(12), height: inches(18) }, niches: [{ wall: 'back', across: inches(24), up: inches(14), width: inches(16), height: inches(12), depth: inches(3.5) }] }).surfaces;
  const f = TILE_FAMILIES.find(f => f.id === 'moss')!, first = layFamily({ ...startedJob('big', 'Big', 'in'), surfaces, layers: [] }, catalog, f, 'shower-back-wall'), { job: all, on } = wallsToCompose(first.job, first.layer), ready = READY.find(r => r.id === f.ready)!;
  const bare = { ...all, layers: all.layers.filter(l => on.includes(l.surface)) }, made = composeReady(bare, first.layer, { ready: f.ready, values: startValues(ready, laidOf(bare, first.layer)), walls: on, tones: first.tones }).job;
  const page = await app({ viewport: { width: 1440, height: 900 } }); page.setDefaultTimeout(60000); await page.evaluate(t => (window as any).store('job.json', t), writeJob(made)); await page.getByRole('button', { name: /^Open/ }).first().click(); await page.locator('.composed').getByRole('button', { name: 'The rest of the room' }).click(); await drawn(page); await page.waitForTimeout(300); await shot(page, 'big-drawing');
  await page.getByRole('button', { name: '3D view' }).click(); await drawn(page); await ways(page).nth(0).click(); await page.waitForTimeout(900); await shot(page, 'big-laid'); const now = await job(page); assert.ok(now.composed!.at(-1)!.along?.some(id => /niche-back/.test(id)), 'the picture runs on into the niche'); assert.deepEqual(surfaces.filter(s => /floor|curb|niche/.test(s.id) && s.type !== 'countertop' && !now.layers.some(l => l.surface === s.id)).map(s => s.id), []);
});
