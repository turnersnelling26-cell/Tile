// A client picks other stones for a design from small pictures in the library, and it is placed in them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob, writeJob, type InlayLayer } from '../src/core/job.ts';
import { newJob, newSurface } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { app, save, shot, stored } from './browser.ts';

const open = async (options: Parameters<typeof app>[0] = {}) => {
  const job = newJob('ways', 'Ways', 'in'); job.surfaces = [newSurface('wall', 'Feature wall', 'wall', inches(72), inches(60))];
  const page = await app(options); page.setDefaultTimeout(60000);
  await page.evaluate(t => (window as any).store('job.json', t), writeJob(job)); await page.getByRole('button', { name: 'Open a job file' }).click();
  await page.getByRole('button', { name: 'Add inlay' }).click();
  const library = page.getByRole('dialog', { name: 'Design library' }), colors = library.getByRole('group', { name: 'Stone colors' });
  return { page, library, colors, pick: (id: string) => library.locator(`[data-design=${id}]`).click() };
};

test('a vine is seen in other stones and placed in them', async () => {
  const { page, library, colors, pick } = await open({ viewport: { width: 1440, height: 900 } });
  await pick('vine-blue-court'); await colors.waitFor();
  const own = colors.getByRole('button', { name: 'As drawn' }), night = colors.getByRole('button', { name: 'Night' });
  assert.equal(await own.getAttribute('aria-pressed'), 'true'); assert.equal(await colors.getByRole('button', { name: 'Blue-gray' }).count(), 0, 'its own colors are not offered twice'); assert.equal(await colors.getByRole('button').count(), 8);
  await shot(page, 'ways-own'); await night.click(); await library.getByText('in other stones: white flowers, tan vine, dark gray ground.').waitFor(); assert.equal(await night.getAttribute('aria-pressed'), 'true');
  await page.waitForTimeout(1500); await shot(page, 'ways-night');
  // Another drawing of it keeps the colors; another design starts with its own.
  await library.getByRole('button', { name: 'Draw it another way' }).click(); await library.getByText('2 of 9').waitFor(); assert.equal(await night.getAttribute('aria-pressed'), 'true');
  await library.getByRole('button', { name: 'Place it' }).click(); await page.locator('.inlay path.tiles').first().waitFor({ state: 'attached' }); await save(page);
  const kept = readJob(await stored(page)), layer = kept.layers[0] as InlayLayer, used = new Set(Object.values(layer.design.stones)); assert.ok(used.has('graphite') && used.has('petal') && !used.has('bluestone'), [...used].join()); assert.ok(kept.materials.some(m => m.id === 'stone-graphite'));
  // Laid already, it changes with one click, and back with undo.
  const beside = page.getByRole('group', { name: 'Stone colors' }), stones = async () => { await save(page); return new Set(Object.values((readJob(await stored(page)).layers[0] as InlayLayer).design.stones)); };
  await beside.scrollIntoViewIfNeeded(); await shot(page, 'ways-laid'); await beside.getByRole('button', { name: 'Cream' }).click(); const cream = await stones(); assert.ok(cream.has('ivory') && !cream.has('graphite'), [...cream].join());
  await page.locator('.inlay path.tiles').first().waitFor({ state: 'attached' }); await page.waitForTimeout(1500); await shot(page, 'ways-laid-cream'); await page.getByRole('button', { name: 'Undo' }).click(); assert.ok((await stones()).has('graphite'));
  await page.getByRole('button', { name: 'Add inlay' }).click(); await pick('vine-blue-court'); await night.click(); await pick('twelve-star-court'); await own.waitFor(); assert.equal(await own.getAttribute('aria-pressed'), 'true'); await colors.getByRole('button', { name: 'Limestone and iron' }).click(); await page.waitForTimeout(1500); await shot(page, 'ways-star');
  await page.getByRole('button', { name: 'Cancel' }).click(); await page.getByRole('button', { name: 'Add border' }).click(); await page.getByRole('radio', { name: /blue court/i }).click(); await page.getByRole('button', { name: /^(Add|Lay|Use|Place)/ }).last().click();
  const band = page.getByRole('group', { name: 'Stone colors' }).last(); await band.getByRole('button', { name: 'Forest' }).click(); await save(page); const edge = readJob(await stored(page)).layers.find(l => l.type === 'border')!; assert.ok(edge.type === 'border' && edge.fill.type === 'inlay' && Object.values(edge.fill.design.repeat.stones).includes('verde')); await page.waitForTimeout(2500); await shot(page, 'ways-border');
  await page.getByRole('button', { name: 'Add inlay' }).click();
  // Water is blue for a reason.
  await pick('koi-current'); await library.getByText(/About \d+ pieces/).waitFor(); assert.equal(await colors.count(), 0);
});
test('a border is seen in other stones before it is placed, its corners too', async () => {
  const { page } = await open({ viewport: { width: 1440, height: 900 } }); await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'Add border' }).click(); await page.getByRole('radio', { name: /blue court/i }).click();
  const colors = page.getByRole('group', { name: 'Stone colors' }); await colors.getByRole('button', { name: 'Night' }).click(); await page.getByRole('radio', { name: /blue court/i }).getByRole('img').waitFor(); await colors.scrollIntoViewIfNeeded(); await shot(page, 'ways-border');
  await page.getByRole('button', { name: 'Place it' }).click(); await page.locator('[data-layer=border] path.tiles').first().waitFor({ state: 'attached' }); await save(page);
  const l = readJob(await stored(page)).layers.find(l => l.type === 'border')!; assert.ok(l.type === 'border' && l.fill.type === 'inlay'); const { repeat, corner, turn } = l.fill.design;
  for (const d of [repeat, corner, turn]) if (d) assert.ok(Object.values(d.stones).includes('graphite') && !Object.values(d.stones).includes('bluestone'), `${d.id}: ${Object.values(d.stones)}`);
});
test('on a phone and in the dark the pictures stay large enough to press, and nothing runs out of the window', async () => {
  const { page, colors, pick } = await open({ viewport: { width: 390, height: 844 }, colorScheme: 'dark' });
  await pick('garden-rose'); await colors.waitFor(); await colors.getByRole('button', { name: 'Storm' }).click(); await page.waitForTimeout(1500); await shot(page, 'ways-phone');
  for (const b of await colors.getByRole('button').all()) { const r = (await b.boundingBox())!; assert.ok(r.width >= 44 && r.height >= 44 && r.x >= 0 && r.x + r.width <= 390, JSON.stringify(r)); }
});
