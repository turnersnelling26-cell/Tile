// Glass over a tub in the real app: found from the walls of the surround, typed from the tape and the level, and on the sheet for the glass shop.
import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BrowserContextOptions } from 'playwright-core';
import { readJob, writeJob } from '../src/core/job.ts';
import { buildSpace, newShape } from '../src/core/spaces.ts';
import { newField, newJob } from '../src/core/starter.ts';
import { newThing } from '../src/core/things.ts';
import { inches } from '../src/core/units.ts';
import { glassHtml } from '../src/install/package.ts';
import { app, save, shot, stored } from './browser.ts';

const { surfaces } = buildSpace({ name: 'Tub', place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: newShape('tub', 'in') }), start = newJob('bath', 'Hall bath', 'in'), id = (type: string) => start.materials.find(m => m.type === type)!.id;
const laid = { ...start, surfaces, layers: surfaces.map((s, i) => newField(`l${i}`, 'Field tile', s.id, id('tile'), id('grout'))) }, job = { ...laid, things: [newThing(laid, 'shower-head', surfaces.find(s => s.name === 'Tub left wall'))] };
async function open(options: BrowserContextOptions) {
  const page = await app(options); page.setDefaultTimeout(15000); await page.evaluate(t => (window as any).store('job.json', t), writeJob(job)); await page.getByRole('button', { name: 'Open a job file' }).click();
  await page.getByRole('navigation').getByRole('button', { name: 'Materials', exact: true }).click(); await page.getByRole('button', { name: 'Choose fixtures and glass' }).click();
  const part = page.getByRole('region', { name: 'Glass made to measure' }); await part.getByRole('button', { name: 'Have glass made' }).click(); const card = part.getByRole('article', { name: 'Bathtub' }); await card.scrollIntoViewIfNeeded();
  const fill = async (label: string, text: string) => { await card.getByLabel(`Bathtub: ${label}`, { exact: true }).fill(text); await page.keyboard.press('Enter'); };
  return { page, part, card, fill };
}

test('a fixed screen on the rim of a tub', async () => {
  const { page, card, fill } = await open({ viewport: { width: 1440, height: 900 } }); await card.getByLabel('Bathtub: what stands here').selectOption('fixed'); await card.getByText('The width of the front rim of the tub is not measured').waitFor(); await card.scrollIntoViewIfNeeded(); await shot(page, 'tub-open');
  await fill('height', '58'); await fill('width of the glass', '34'); await fill('from the left', '0'); await fill('width at the bottom', '59 1/4'); await fill('left wall out of plumb', '1/4'); await fill('width of the rim', '3'); await fill('out of level, end to end', '1/8'); await card.getByLabel('Bathtub: out of level, end to end, which way').selectOption('less'); await fill('out of level, front to back', '1/8');
  assert.equal(await card.getByText('front rim of the tub is not measured').count(), 0); assert.equal(await card.getByText('The end with the shower head is not known.').count(), 0, 'read off the drawing');
  await card.evaluate(e => e.scrollIntoView()); await shot(page, 'tub-typed'); await card.getByText('All sizes, and where each comes from').click(); assert.match(await card.getByRole('row', { name: /^Rim of the tub, from left to right/ }).innerText(), /1\/8 in higher at the left\s+taped on site/); await card.getByRole('table').scrollIntoViewIfNeeded(); await shot(page, 'tub-sizes');
  await page.getByRole('button', { name: '← Materials' }).click(); await save(page); const kept = readJob(await stored(page)), [g] = kept.glass!; assert.deepEqual([g.use, g.height, g.pane, g.from, g.rim, g.rise, g.fall], ['fixed', inches(58), inches(34), 0, inches(3), -inches(0.125), inches(0.125)]);
  if (process.env.SCREENSHOTS) { const f = join(process.env.SCREENSHOTS, 'tub.html'); writeFileSync(f, glassHtml(kept, 'December 26, 2026')); const paper = await page.context().newPage(); await paper.setViewportSize({ width: 820, height: 1400 }); await paper.goto(`file:///${f.replaceAll('\\', '/')}`); await shot(paper, 'tub-sheet'); }
});

test('on a phone, in the dark, nothing runs out of the window', async () => {
  const { page, card } = await open({ viewport: { width: 390, height: 844 }, colorScheme: 'dark' }); await card.getByLabel('Bathtub: what stands here').selectOption('slider'); await card.evaluate(e => e.scrollIntoView()); await shot(page, 'tub-phone'); await card.getByText('Rim of the tub', { exact: true }).first().scrollIntoViewIfNeeded(); await card.getByLabel('Bathtub: metal').scrollIntoViewIfNeeded(); await shot(page, 'tub-phone-2');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
});
