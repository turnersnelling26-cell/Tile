// What was read of a customer's words is shown part by part and put right by hand before the six designs are laid (ui/SessionSpace.tsx); the job is then the one start_session makes of the same `understood`.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright-core';
import { Client } from '../server/client.ts';
import { startServer } from '../server/server.ts';
import { readCatalog } from '../src/core/catalog.ts';
import { bounds } from '../src/core/geometry.ts';
import { readJob, writeJob } from '../src/core/job.ts';
import { joinCatalog } from '../src/core/products.ts';
import { beginSession } from '../src/core/session.ts';
import { dist, ending, jobs } from './home.ts';

const server = await startServer({ port: 0, jobs, dist, version: 't' }), browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' })); ending.push(() => server.close(), () => browser.close());
const mcp = new Client(server.url, 'mcp:t'), dir = new URL('../src/catalog/', import.meta.url), catalog = joinCatalog(readdirSync(dir).filter(f => f.endsWith('.json')).sort().map(f => readCatalog(JSON.parse(readFileSync(new URL(f, dir), 'utf8')))));
const open = async (width: number, height: number, colorScheme: 'light' | 'dark') => { const page = await (await browser.newContext({ viewport: { width, height }, colorScheme })).newPage(); page.on('pageerror', e => { throw e; }); page.setDefaultTimeout(30000); await page.goto(server.url); await page.getByRole('button', { name: 'Six designs for a customer' }).click(); const form = page.getByRole('dialog', { name: 'Six designs for a customer' }); return { page, form, drawn: form.getByRole('region', { name: 'What we draw' }), heard: form.getByRole('region', { name: 'What was understood' }) }; };
const WORDS = 'Warm and calm. We love a niche in the back wall, and a bench on the left.';

test('a misread part is taken out, a missed one put in, a size and a wall changed, and the designs are laid in that space', async () => {
  const { page, form, drawn, heard } = await open(1440, 900, 'light'), shot = (name: string) => process.env.SCREENSHOTS ? page.screenshot({ path: join(process.env.SCREENSHOTS, `fields-${name}.png`) }) : null;
  await form.getByLabel('How large?').fill('5 by 3 feet, 8 foot ceiling'); await form.getByLabel('What do they want').fill(WORDS); await drawn.getByText('Bench', { exact: true }).waitFor(); await shot('read');
  assert.deepEqual([await drawn.getByLabel('Width', { exact: true }).inputValue(), await drawn.getByLabel('Tile height').inputValue(), await drawn.getByLabel('Niche, where').inputValue(), await drawn.getByLabel('Bench, where').inputValue(), await drawn.getByLabel('Niche, height').inputValue()], ['60 in', '96 in', 'back', 'left', '24 in']);
  await drawn.getByRole('button', { name: 'Remove: Bench' }).click(); await drawn.getByLabel('Bench, where').waitFor({ state: 'detached' }); await drawn.getByLabel('Niche, where').selectOption('right'); await drawn.getByLabel('Niche, height').fill('20 in'); await page.keyboard.press('Enter');
  await drawn.getByRole('button', { name: 'Add: Window' }).click(); await drawn.getByLabel('Window, where').selectOption('back'); await drawn.getByLabel('Width', { exact: true }).fill('5\' 6"'); await page.keyboard.press('Tab'); await drawn.getByLabel('Entrance').selectOption('flat');
  await heard.getByText(/window 24 x 36 in the back wall/).waitFor(); await heard.getByText(/niche 12 x 20 in the right wall/).waitFor(); await form.getByRole('button', { name: 'Lay six designs' }).waitFor(); assert.equal(await drawn.getByLabel('Width', { exact: true }).inputValue(), '5\' 6"'); await shot('right');
  // What cannot be is said, and nothing breaks.
  await drawn.getByLabel('Width', { exact: true }).fill('5'); await page.keyboard.press('Tab'); await form.getByRole('alert').getByText(/width: 5 in is too small/).waitFor(); await shot('small'); await drawn.getByLabel('Width', { exact: true }).fill('66 in'); await page.keyboard.press('Tab'); await form.getByRole('alert').waitFor({ state: 'detached' });
  // The words may still change: what was put right stays.
  await form.getByLabel('What do they want').fill(`${WORDS} Something green.`); await heard.getByText(/green/i).first().waitFor(); assert.equal(await drawn.getByLabel('Bench, where').count(), 0);
  // A tile that is still open lies below the fold: one press brings it up.
  await form.getByLabel('Tile they picked').fill('bee hive medley in purple'); await form.getByRole('button', { name: /Choose it/ }).click(); await shot('choose'); const black = heard.getByRole('button', { name: /^Daltile Bee Hive Medley.*Black/ }), at = (await black.boundingBox())!, go = (await form.getByRole('button', { name: 'Lay six designs' }).boundingBox())!; assert.ok(at.y > 0 && at.y + at.height <= go.y, `${at.y} above ${go.y}`); await form.getByLabel('Tile they picked').fill('');
  await form.getByRole('button', { name: 'Lay six designs' }).click(); const round = page.getByRole('dialog', { name: 'Designs for you' }), see = form.getByRole('button', { name: 'See the designs' }); await see.or(round).first().waitFor({ timeout: 120000 }); if (await see.isVisible()) await see.click(); await round.getByRole('heading', { name: '6 designs for you' }).waitFor();
  const job = readJob((await mcp.read(/#job=([a-z0-9-]+)/.exec(page.url())![1])).text), same = readJob(writeJob(beginSession(catalog, { spot: 'shower', name: 'Shower', sizes: '5 by 3 feet, 8 foot ceiling', words: `${WORDS} Something green.`, understood: { width: '66 in', curb: false, bench: false, corner_seat: false, niches: [{ wall: 'right', height: '20 in' }], windows: [{ wall: 'back' }] } }).job));
  const walls = (j: typeof job) => j.surfaces.filter(s => /-wall$/.test(s.id)).map(s => [s.id, bounds([s.outline]), s.openings.map(o => o.type).filter(t => t !== 'pipe') /* those of the fittings come with a design */]); assert.deepEqual(walls(job), walls(same)); assert.ok(!job.surfaces.some(s => /bench|curb/.test(s.id))); assert.ok(job.surfaces.some(s => /right-wall$/.test(s.id) && s.openings.some(o => o.type === 'niche'))); assert.ok(job.surfaces.some(s => /back-wall$/.test(s.id) && s.openings.some(o => o.type === 'window')));
  await page.context().close();
});

test('on a phone and in the dark it is all there to press, another place starts afresh, and changes can be undone', async () => {
  const { page, form, drawn } = await open(390, 844, 'dark'), shot = (name: string) => process.env.SCREENSHOTS ? page.screenshot({ path: join(process.env.SCREENSHOTS, `fields-${name}.png`), fullPage: false }) : null;
  await form.getByLabel('What do they want').fill('A niche in the back wall, a corner seat, a small window on the right, half wall on the left'); await drawn.getByLabel('Corner seat, where').waitFor(); await drawn.scrollIntoViewIfNeeded(); await drawn.evaluate(e => e.scrollIntoView()); await shot('phone');
  assert.ok(await page.evaluate(() => { const s = document.querySelector('.session')!; return s.scrollWidth <= s.clientWidth; }), 'nothing runs off'); assert.deepEqual(await drawn.evaluate(e => [...e.querySelectorAll('button, input, select')].filter(x => x.getBoundingClientRect().height < 43.5).map(x => x.outerHTML.slice(0, 80))), [], 'large enough to press');
  assert.doesNotMatch(await form.innerText(), /understood|put_in_wall|seat_or_shelf|add_space|undefined/i);
  await drawn.getByRole('button', { name: 'Remove: Half wall' }).click(); await drawn.getByLabel('Half wall, where').waitFor({ state: 'detached' }); await drawn.getByRole('button', { name: 'Undo my changes' }).click(); await drawn.getByLabel('Half wall, where').waitFor();
  await form.getByText('Backsplash', { exact: true }).click(); await form.getByLabel('What do they want').fill('sink under the window, 30 inch range on the left'); await drawn.getByLabel('Range, where').waitFor(); assert.equal(await drawn.getByLabel('Range, width').inputValue(), '30 in'); await drawn.getByLabel('Range, where').selectOption('right'); await drawn.evaluate(e => e.scrollIntoView()); await shot('phone-kitchen');
  await drawn.getByRole('button', { name: 'Remove: Window' }).click(); await drawn.getByLabel('Window, width').waitFor({ state: 'detached' }); assert.equal(await drawn.getByLabel('Sink, where').count(), 1);
  // Before a tub that stands free it is the wall that is measured, and there is no width of a tub to type.
  await form.getByText('Tub', { exact: true }).click(); await form.getByLabel('What do they want').fill('a freestanding tub'); await drawn.getByLabel('Wall width').waitFor(); assert.equal(await drawn.getByLabel(/^Tub/).count(), 0); await form.getByLabel('What do they want').fill('white tile'); await drawn.getByLabel('Tub length').waitFor(); assert.equal(await drawn.getByLabel('Tub width').count(), 1);
  await form.getByText('Steps', { exact: true }).click(); await drawn.getByLabel('Number of steps').fill('5'); await drawn.evaluate(e => e.scrollIntoView()); await form.getByText(/5 steps|Undo my changes/).first().waitFor(); await shot('phone-steps');
  await page.context().close();
});
