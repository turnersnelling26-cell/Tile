// A ready-made niche picked from pictures on the drawing, and a build-up brought up to date with one button.
import test from 'node:test';
import assert from 'node:assert/strict';
import { liveParts } from '../src/core/amounts.ts';
import { bounds } from '../src/core/geometry.ts';
import { readJob } from '../src/core/job.ts';
import { inches } from '../src/core/units.ts';
import { app, save, shot, stored } from './browser.ts';

test('a niche in a wall is picked ready-made from pictures, and undo gives back the one built on site', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } });
  await page.getByRole('button', { name: /Open the Marble bathroom/i }).first().click(); await page.getByRole('button', { name: 'Shower right wall' }).click();
  const b = (await page.locator('svg.drawing').boundingBox())!, status = page.locator('header .status'), job = async () => { await save(page); return readJob(await stored(page)); }, wallOf = (j: Awaited<ReturnType<typeof job>>) => j.surfaces.find(s => s.id === 'shower-right-wall')!;
  await page.getByRole('button', { name: 'Put in a niche' }).click(); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await status.getByText(/Niche added with back/).waitFor();
  await page.getByRole('button', { name: 'Use a ready-made niche' }).click(); const own = page.getByRole('group', { name: /Ready-made niches of/ }).first(); assert.match((await own.textContent())!, /Schluter your system/); assert.equal(await page.getByRole('group', { name: /Ready-made niches of/ }).count(), 3); await own.scrollIntoViewIfNeeded(); await shot(page, 'niche-ready-pick');
  await own.getByRole('button', { name: /12 x 20/ }).click(); await status.getByText(/KERDI-BOARD-SN, item KB 12 SN 305 508 A1. It is on the buying list/).waitFor();
  let now = await job(); const box = bounds([wallOf(now).openings[0].outline]); assert.ok(Math.abs(box.y1 - box.y0 - inches(20)) < 0.1); assert.equal(liveParts(now).find(p => p.role === 'ready-niche')!.count, 1);
  assert.equal(await page.getByRole('button', { name: /Size it for whole tile/ }).count(), 0); await page.getByText(/hole in the board is 16 x 24 in/).scrollIntoViewIfNeeded(); await shot(page, 'niche-ready');
  await page.getByRole('button', { name: 'Undo' }).first().click(); now = await job(); assert.equal(wallOf(now).openings[0].ready, undefined); assert.equal(now.parts.filter(p => p.role === 'ready-niche').length, 0);
  await page.context().close();
});

test('what was drawn after the build-up is said under the drawing and on the buying list, and one button counts it', async () => {
  const page = await app({ viewport: { width: 1024, height: 700 }, colorScheme: 'dark' });
  await page.getByRole('button', { name: /Open the Hill Country/i }).first().click(); await page.getByRole('button', { name: 'Shower right wall' }).click();
  assert.equal(await page.locator('.late').count(), 0);
  await page.getByRole('button', { name: 'Buying list' }).click(); await page.getByRole('button', { name: /Remove .*PS/ }).first().click();
  await page.getByText(/not counted yet:/).waitFor(); await page.locator('.late').scrollIntoViewIfNeeded(); await shot(page, 'behind-list');
  await page.getByRole('button', { name: 'Drawing', exact: true }).click(); await page.locator('.way-line.late').waitFor(); await shot(page, 'behind-drawing');
  await page.getByRole('button', { name: 'Bring it up to date' }).click(); await page.locator('.late').waitFor({ state: 'detached' }); await page.locator('header .status').getByText(/up to date/).waitFor();
  await page.getByRole('button', { name: 'Buying list' }).click(); assert.ok(await page.getByRole('button', { name: /Remove .*PS/ }).count() > 0);
  await page.getByRole('button', { name: /Remove .*PS/ }).first().click(); await page.getByRole('button', { name: 'Leave out' }).click(); await page.locator('.late').waitFor({ state: 'detached' }); await page.waitForTimeout(900); assert.equal(await page.locator('.late').count(), 0);
  await page.context().close();
});
