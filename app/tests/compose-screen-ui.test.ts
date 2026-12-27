// A shower composed by hand: tones and a ready picture are chosen, sliders are moved, and it is kept as one step or put back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { compose, driftedFrom } from '../src/core/compose.ts';
import { readCatalog } from '../src/core/catalog.ts';
import { readJob, writeJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { cover } from '../src/core/lay.ts';
import { joinCatalog, useProduct } from '../src/core/products.ts';
import { tonesOf } from '../src/core/readyCompositions.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { newSurface, startedJob } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { app, save, shot, stored } from './browser.ts';

const dir = new URL('../src/catalog/', import.meta.url), catalog = joinCatalog(readdirSync(dir).filter(f => f.endsWith('.json')).map(f => readCatalog(JSON.parse(readFileSync(new URL(f, dir), 'utf8')))));
const WALLS = ['shower-left-wall', 'shower-back-wall', 'shower-right-wall'];
function lay(job: Job, on: string[], product: string, item: string, how: object): Job {
  const p = catalog.products.find(p => p.id === product)!, { job: next, id } = useProduct(job, catalog, p, p.items.find(i => i.name === item)!), tile = next.materials.find(m => m.id === id)!, grout = next.materials.find(m => m.type === 'grout')!.id;
  return on.reduce((j, s) => cover(j, j.surfaces.find(x => x.id === s)!, tile, { grout, ...how }).job, next);
}
const shower = (product = 'marazzi-zellige-neo-handcrafted-glossy', item = 'Cielo, 3 x 12') => { const s = newShower('in', 2), size = { ...s, width: inches(60), depth: inches(36), height: inches(96) }; return lay({ ...startedJob('hand', 'By hand', 'in'), surfaces: buildShower(size).surfaces, layers: [] }, WALLS, product, item, { pattern: 'running-bond', turned: 90 }); };
const kitchen = () => lay({ ...startedJob('hand', 'By hand', 'in'), surfaces: [newSurface('wall', 'Kitchen wall', 'wall', inches(96), inches(48))], layers: [] }, ['wall'], 'daltile-color-wheel-retro-glossy-3d-cube-mosaic-2-x-3', 'Waterfall, 2 x 3 mosaic', { pattern: 'cubes' });
type Page = Awaited<ReturnType<typeof app>>;
const load = async (job: Job, options = {}, wall: RegExp | null = /back wall/i) => { const page = await app(options); page.setDefaultTimeout(20000); await page.evaluate(t => (window as any).store('job.json', t), writeJob(job)); await page.getByRole('button', { name: /^Open/ }).first().click(); if (wall) await page.getByRole('button', { name: wall }).first().click(); return page; };
const tray = (page: Page) => page.locator('.compose-wall'), drawn = (page: Page) => page.waitForFunction(() => { const all = [...document.querySelectorAll('.compose-pictures img')] as HTMLImageElement[]; return all.length > 0 && all.length === document.querySelectorAll('.compose-pictures li').length && all.every(i => i.complete); });
/** Moves a slider as a key does. */
const slide = async (page: Page, name: string, to: 'End' | 'Home') => { await tray(page).getByRole('slider', { name, exact: true }).focus(); await page.keyboard.press(to); await page.waitForTimeout(500); };

test('a shower becomes one picture by hand, kept as one step; Cancel leaves it as it was', async () => {
  const page = await load(shower()); await page.evaluate(() => { const w = window as any; w.long = []; new PerformanceObserver(l => { for (const e of l.getEntries()) w.long.push(Math.round(e.duration)); }).observe({ type: 'longtask' }); });
  const enter = page.getByRole('button', { name: 'Compose this wall' }), t = tray(page); await enter.click(); await drawn(page); await page.waitForTimeout(300); await shot(page, 'hand-fade');
  assert.deepEqual(await t.getByRole('group', { name: 'Walls in the picture' }).getByRole('button', { pressed: true }).allTextContents(), ['Left wall', 'Back wall', 'Right wall']);
  assert.equal(await t.locator('.compose-pictures li').count(), 7, 'all but the turned figures');
  await t.getByRole('button', { name: 'Cancel' }).click(); await t.waitFor({ state: 'detached' }); assert.equal(await page.getByRole('button', { name: 'Undo', exact: true }).isDisabled(), true, 'nothing was changed');
  await enter.click(); await drawn(page);
  for (const name of ['Glow', 'Waves', 'Hills', 'Drift', 'Rays', 'Border']) { await t.getByRole('button', { name, exact: true }).click(); await page.waitForTimeout(350); await shot(page, `hand-${name.toLowerCase()}`); }
  await t.getByRole('button', { name: 'Fade', exact: true }).click(); await slide(page, 'Height', 'End'); await t.getByRole('button', { name: 'Mix it differently' }).click();
  await t.getByRole('button', { name: /tone 1 of 4/ }).click(); await t.getByRole('button', { name: 'Take it out' }).click(); await t.getByRole('button', { name: /tone 1 of 3/ }).waitFor();
  await t.getByRole('button', { name: 'Add a tone' }).click(); await t.getByRole('list', { name: 'Colors of this tile' }).getByRole('button').first().click(); await t.getByRole('button', { name: /tone 4 of 4/ }).waitFor();
  await t.getByRole('button', { name: 'Turn round' }).click(); await page.waitForTimeout(500);
  await t.getByRole('button', { name: 'Keep' }).click(); await t.waitFor({ state: 'detached' });
  const long: number[] = await page.evaluate(() => (window as any).long); /* About 0.1 s when nothing else runs; here other tests do. */ assert.ok(Math.max(0, ...long) < 1000, `the screen stood still for ${long} ms`);
  await save(page); const job = readJob(await stored(page)), [kept] = job.composed!; assert.equal(job.composed!.length, 1); assert.deepEqual(kept.surfaces, WALLS); assert.equal(tonesOf(kept).length, 4); assert.ok(tonesOf(kept).every(id => job.materials.find(m => m.id === id)!.product === 'marazzi-zellige-neo-handcrafted-glossy'));
  for (const w of WALLS) assert.ok((job.layers.find(l => l.surface === w) as FieldLayer).swaps.length > 20, w); assert.deepEqual(driftedFrom(job), { surfaces: [], why: null });
  // It opens where it was left.
  await page.getByRole('button', { name: 'Change the picture' }).click(); await drawn(page); assert.equal(await t.getByRole('slider', { name: 'Height', exact: true }).inputValue(), '85'); assert.equal(await t.getByRole('button', { name: 'Keep' }).isDisabled(), true, 'nothing is changed yet'); await page.keyboard.press('Escape'); await t.waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Undo', exact: true }).click(); await enter.waitFor(); await save(page); const back = readJob(await stored(page)); assert.equal(back.composed?.length ?? 0, 0); assert.equal(back.materials.length, shower().materials.length, 'one step back takes the tiles along');
});
test('with tile on one wall of a shower only, the bare walls beside it are offered and laid too; one that is switched off stays bare', async () => {
  const all = shower(), page = await load({ ...all, layers: all.layers.filter(l => l.surface === WALLS[1]) }), t = tray(page); await page.getByRole('button', { name: 'Compose this wall' }).click(); await drawn(page);
  const walls = t.getByRole('group', { name: 'Walls in the picture' }); assert.deepEqual(await walls.getByRole('button', { pressed: true }).allTextContents(), ['Left wall', 'Back wall', 'Right wall']); await walls.getByRole('button', { name: 'Right wall' }).click();
  await t.getByRole('button', { name: 'Glow', exact: true }).click(); await page.waitForTimeout(600); await shot(page, 'hand-bare-walls'); await t.getByRole('button', { name: 'Keep' }).click(); await t.waitFor({ state: 'detached' }); await save(page);
  const job = readJob(await stored(page)); assert.deepEqual(job.layers.map(l => l.surface).sort(), [WALLS[1], WALLS[0]].sort()); assert.ok(job.layers.every(l => (l as FieldLayer).swaps.length > 20)); assert.deepEqual(job.composed![0].surfaces, WALLS.slice(0, 2));
});
test('the picture an AI made opens in the same place: its tiles can be changed, and another can take its place', async () => {
  let job = shower(); const p = catalog.products.find(p => p.id === 'marazzi-zellige-neo-handcrafted-glossy')!, own = (job.layers.find(l => l.surface === WALLS[1]) as FieldLayer).material; const deep = useProduct(job, catalog, p, p.items.find(i => i.name === 'Petrolio, 3 x 12')!); job = compose(deep.job, { surfaces: WALLS, unit: 25.4, tiles: { deep: deep.id, pale: own }, paint: [{ tiles: ['deep', 'pale'], tone: 'smooth(20, 60, x + y / 3)', spread: 1 }] }).job;
  const page = await load(job), t = tray(page); await page.getByRole('button', { name: 'Change the picture' }).click(); await drawn(page); await t.getByText(/composed for this job with rules of its own/).waitFor(); await shot(page, 'hand-own');
  assert.equal(await t.getByRole('button', { name: 'Keep' }).isDisabled(), true); await t.getByRole('button', { name: /tone 2 of 2/ }).click(); await t.getByRole('button', { name: 'Gesso' }).click(); await page.waitForTimeout(500); await t.getByRole('button', { name: 'Keep' }).click();
  await save(page); let now = readJob(await stored(page)); assert.equal(now.composed![0].paint[0].tone, 'smooth(20, 60, x + y / 3)'); assert.match(now.materials.find(m => m.id === tonesOf(now.composed![0])[1])!.name, /Gesso/); assert.deepEqual(driftedFrom(now), { surfaces: [], why: null });
  await page.getByRole('button', { name: 'Change the picture' }).click(); await drawn(page); await t.getByRole('button', { name: 'Hills', exact: true }).click(); await page.waitForTimeout(500); await t.getByRole('button', { name: 'Keep' }).click(); await save(page); now = readJob(await stored(page)); assert.equal(now.composed!.length, 1); assert.match(now.composed![0].paint[0].tone!, /cloud/);
});
for (const [name, options] of [['phone', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }], ['small', { viewport: { width: 1024, height: 700 }, colorScheme: 'dark' }]] as const) test(`the tray fits a ${name} window and a finger`, async () => {
  const page = await load(shower(), options, null), t = tray(page); if (name === 'small') await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  const enter = page.getByRole('button', { name: 'Compose this wall' }).first(); if (!await enter.isVisible()) await page.getByRole('button', { name: /back wall/i }).first().click(); await enter.click(); await drawn(page); await page.waitForTimeout(300); await shot(page, `hand-${name}`);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); const box = (await t.boundingBox())!, view = page.viewportSize()!; assert.ok(box.y > 150 && box.y + box.height <= view.height + 1, JSON.stringify(box));
  if (name === 'phone') for (const b of await t.getByRole('button').all()) { const s = await b.boundingBox(); assert.ok(!s || s.height >= 40, `${await b.textContent()}: ${s?.height}`); }
  /* On a phone one thing at a time stands below the room. */ const turn = async (to: string) => { if (name === 'phone') await t.getByRole('tab', { name: to }).click(); };
  await t.getByRole('button', { name: 'Hills', exact: true }).click(); await turn('Adjust'); await slide(page, 'Rise and fall', 'End'); await shot(page, `hand-${name}-hills`); await turn('Tile'); await t.getByRole('button', { name: /tone 1 of/ }).click(); await shot(page, `hand-${name}-tones`); await t.getByRole('button', { name: 'Keep' }).click(); await t.waitFor({ state: 'detached' });
});
test('tile of one color says so and leads to tile there is more of', async () => {
  const page = await load(readJob(readFileSync(new URL('../samples/kitchen-backsplash.json', import.meta.url), 'utf8')), {}, /Window wall/), t = tray(page); await page.getByRole('button', { name: 'Compose this wall' }).first().click(); await t.getByText(/lay one that comes in more/).waitFor(); assert.equal(await t.locator('.compose-pictures li').count(), 0); await shot(page, 'hand-one'); await t.getByRole('button', { name: 'Choose tile' }).click(); await page.getByRole('region', { name: 'Choose from pictures' }).waitFor(); assert.equal(await t.count(), 0);
});
test('cubes on a kitchen wall, large in the room, and half moons that are turned', async () => {
  const page = await load(kitchen(), { viewport: { width: 1440, height: 900 } }, null), t = tray(page); await page.getByRole('button', { name: 'Compose this wall' }).click(); await drawn(page); for (const n of ['Fade', 'Glow', 'Waves', 'Hills', 'Drift', 'Rays', 'Border']) { await t.getByRole('button', { name: n, exact: true }).click(); await page.waitForTimeout(400); await shot(page, `cubes-${n.toLowerCase()}`); }
  const moons = await load(lay({ ...shower(), layers: [] }, WALLS, 'daltile-stencil-half-moon-matte', 'Indigo, 4 x 12', { pattern: 'grid' }), { viewport: { width: 1440, height: 900 } }), m = tray(moons); await moons.getByRole('button', { name: 'Compose this wall' }).click(); await drawn(moons); await moons.waitForTimeout(300); assert.equal(await m.getByRole('button', { name: 'Rows', exact: true }).getAttribute('aria-pressed'), 'true', 'full circles first'); await shot(moons, 'moons');
  await m.getByRole('button', { name: 'Columns', exact: true }).click(); await m.getByRole('button', { name: 'Keep' }).click(); await save(moons); const one = readJob(await stored(moons)); assert.deepEqual(one.composed![0].turn, [{ turn: 'columns' }]); assert.deepEqual(one.composed![0].paint, []); assert.ok(!one.materials.some(x => /Stencil, matte/.test(x.name)), 'the plain tile is not used, so it is not in the job');
  await moons.getByRole('button', { name: 'Change the picture' }).click(); await drawn(moons); assert.equal(await m.getByRole('button', { name: 'Columns', exact: true }).getAttribute('aria-pressed'), 'true'); await m.getByRole('button', { name: 'Rows', exact: true }).click(); await slide(moons, 'Thins out upward', 'End'); await shot(moons, 'moons-thin'); await m.getByRole('button', { name: 'Keep' }).click(); await save(moons); assert.equal(readJob(await stored(moons)).composed![0].paint.length, 2);
});
