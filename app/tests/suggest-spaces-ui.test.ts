// Suggested designs for a patio, front steps and a fireplace in the real app: four that differ, one tile changed before taking the design, and what the tile costs.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { buildSpace, newShape, type Shape } from '../src/core/spaces.ts';
import { startedJob } from '../src/core/starter.ts';
import { app, save, shot, stored } from './browser.ts';

const space = (name: string, shape: Shape): Job => ({ ...startedJob('trial', name, 'in'), surfaces: buildSpace({ name, place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape }).surfaces });
const patio = space('Patio', { ...newShape('room', 'in'), outdoors: true, width: 4876.8, depth: 3657.6 } as Shape), steps = space('Front steps', { ...newShape('steps', 'in'), width: 1524, count: 4, landing: 1219.2, sides: { left: true, right: true } } as Shape);
const fire = space('Fireplace', { kind: 'fireplace', width: 1676.4, height: 1524, projection: 406.4, opening: { across: 381, up: 0, width: 914.4, height: 762, depth: 0 }, hearth: { width: 1676.4, depth: 508, height: 203.2 }, mantel: null });
const cards = (page: Page) => page.locator('.ideas-list article:not(.waiting)');
async function ideas(job: Job, options: Parameters<typeof app>[0]): Promise<Page> {
  const page = await app(options); await page.evaluate(t => (window as any).store('job.json', t), writeJob(job));
  await page.getByRole('button', { name: /^Open/ }).first().click(); await page.getByRole('button', { name: 'Suggest designs', exact: true }).click(); await ready(page); return page;
}
const ready = async (page: Page) => { await page.waitForFunction(() => document.querySelectorAll('.ideas-list .scene img').length === 4, null, { timeout: 90000 }); await page.waitForTimeout(500); };

test('a patio and steps get designs of their own, on a large and a small window', async () => {
  const page = await ideas(patio, { viewport: { width: 1440, height: 900 } }); await shot(page, 'patio');
  assert.equal(new Set(await cards(page).locator('h2').allTextContents()).size, 4); assert.equal(await page.getByText('No price yet for any of this tile').count(), 1);
  await page.locator('.choices-page').evaluate(e => e.scrollTo(0, 640)); await shot(page, 'patio-lower');
  const names = await cards(page).locator('h2').allTextContents(); await page.getByRole('button', { name: 'Show others' }).click(); await ready(page); assert.ok((await cards(page).locator('h2').allTextContents()).every(n => !names.includes(n)));
  await page.setViewportSize({ width: 1440, height: 1700 }); await page.waitForTimeout(300); await shot(page, 'patio-others');
  // Since Emser is in the catalog there is blue tile for outdoors. Of green there is little: that is said, with the reason.
  await page.getByRole('button', { name: 'Blue', exact: true }).click(); await ready(page); await shot(page, 'patio-blue');
  await page.getByRole('button', { name: 'Green', exact: true }).click(); await page.getByText(/^(?:No|Only \S+) designs? here: .*DCOF/).waitFor({ timeout: 60000 }); await page.waitForTimeout(1500); await shot(page, 'patio-green');
  const small = await ideas(steps, { viewport: { width: 1024, height: 700 }, colorScheme: 'dark' }); await shot(small, 'steps-small');
  assert.deepEqual(new Set(await small.locator('.ideas-list li span > small:first-child').allTextContents()), new Set(['Risers', 'Treads']));
  await small.setViewportSize({ width: 1440, height: 1700 }); await small.waitForTimeout(300); await shot(small, 'steps-all');
  await small.getByRole('button', { name: 'Show others' }).click(); await ready(small); await shot(small, 'steps-others');
});

test('in a fireplace one tile is changed, seen at once, and taken; prices stand beside the designs that have them', async () => {
  const page = await ideas(fire, { viewport: { width: 1440, height: 900 } }); await shot(page, 'fire');
  const card = cards(page).nth(1), was = (await card.locator('li b').first().textContent())!, picture = () => card.locator('.scene img').getAttribute('src'), first = await picture();
  await card.getByRole('button', { name: 'Another tile: Fireplace face' }).click(); const others = card.getByRole('group', { name: 'Tile that could go here' }); await others.getByRole('button').nth(3).waitFor();
  await page.waitForTimeout(500); await card.locator('ul').scrollIntoViewIfNeeded(); await shot(page, 'fire-others');
  assert.equal(await others.getByRole('button', { pressed: true }).count(), 1); const pick = others.getByRole('button', { pressed: false }).nth(1), words = (await pick.locator('b').textContent())!; await pick.click();
  await card.locator('li b').first().filter({ hasText: words }).waitFor({ timeout: 60000 }); assert.notEqual(await card.locator('li b').first().textContent(), was);
  await page.waitForFunction(src => { const i = document.querySelectorAll('.ideas-list article')[1].querySelector('.scene img'); return i && i.getAttribute('src') !== src; }, first, { timeout: 60000 }); await page.waitForTimeout(400); await card.scrollIntoViewIfNeeded(); await shot(page, 'fire-changed');
  await page.setViewportSize({ width: 1024, height: 700 }); await page.waitForTimeout(300); await card.locator('ul').scrollIntoViewIfNeeded(); await shot(page, 'fire-small'); await page.setViewportSize({ width: 1440, height: 900 });
  const line = (await card.locator('li b').first().textContent())!; await card.getByRole('button', { name: 'Use this design' }).click(); await save(page);
  const job = readJob(await stored(page)), face = job.layers.find(l => l.surface === 'fireplace-front')!, tile = job.materials.find(m => m.id === (face as { material: string }).material)!; assert.ok(line.includes(tile.sku!));
  const more = await ideas(fire, { viewport: { width: 1440, height: 1700 } }); await shot(more, 'fire-all'); await more.getByRole('button', { name: 'Show others' }).click(); await ready(more); await shot(more, 'fire-more');
  // The same tile with a price in the job: that design says what it costs, the others that they have none.
  const priced = await ideas({ ...fire, materials: [...fire.materials, { ...tile, price: { amount: 9.5, per: 'sqft' } }] }, { viewport: { width: 1440, height: 900 } }), p = cards(priced).nth(1);
  await p.getByRole('button', { name: 'Another tile: Fireplace face' }).click(); await p.getByRole('group', { name: 'Tile that could go here' }).getByRole('button').filter({ hasText: words }).click();
  await p.locator('.tile-cost b').waitFor({ timeout: 60000 }); assert.match((await p.locator('.tile-cost').textContent())!, /^\$\d+\.\d\d for the tile with waste, without /); await p.scrollIntoViewIfNeeded(); await shot(priced, 'fire-price');
});
