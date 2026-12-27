// Six designs for a customer without an AI (ui/SessionForm.tsx): what was said is read at once, picks are settled by pressing, and the designs are laid beside the screen and shown. The space is the one start_session builds.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright-core';
import { Client } from '../server/client.ts';
import { Eyes } from '../server/eyes.ts';
import { startServer } from '../server/server.ts';
import { makeTools } from '../server/tools.ts';
import { readCatalog } from '../src/core/catalog.ts';
import { designs } from '../src/core/choices.ts';
import { readJob, writeJob } from '../src/core/job.ts';
import { joinCatalog } from '../src/core/products.ts';
import { beginSession, elsewhere, type RoundSpot } from '../src/core/session.ts';
import { dist, ending, jobs } from './home.ts';

const server = await startServer({ port: 0, jobs, dist, version: 't' }), browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' }));
ending.push(() => server.close(), () => browser.close());
const mcp = new Client(server.url, 'mcp:t'), eyes = new Eyes(server.url), tools = makeTools({ client: mcp, eyes, open: () => {} }); ending.push(() => eyes.close());
const dir = new URL('../src/catalog/', import.meta.url), catalog = joinCatalog(readdirSync(dir).filter(f => f.endsWith('.json')).sort().map(f => readCatalog(JSON.parse(readFileSync(new URL(f, dir), 'utf8')))));
const open = async (width: number, height: number) => { const page = await (await browser.newContext({ viewport: { width, height }, colorScheme: process.env.DARK ? 'dark' : 'light' })).newPage(); page.on('pageerror', e => { throw e; }); page.setDefaultTimeout(60000); await page.goto(server.url); return page; };
type Page = Awaited<ReturnType<typeof open>>;
const shot = (page: Page, name: string) => process.env.SCREENSHOTS ? page.screenshot({ path: join(process.env.SCREENSHOTS, `${name}.png`) }) : null;

test('the form and start_session build the same space and the same wishes from the same words', async () => {
  for (const [place, sizes, words] of [['shower', 'about 5 by 3, eight foot ceiling', 'Warm, with a niche'], ['shower', '1.5 m by 90 cm', 'no curb'], ['tub', 'a normal tub', 'Calm'], ['backsplash', 'ten feet of counter', 'White oak cabinets and a 36 inch range']] as [RoundSpot, string, string][]) {
    const name = `Same ${place} ${sizes.length}`, picks = ['the calligo in almond', 'bee hive medley in purple'], text = await tools.find(t => t.name === 'start_session')!.run({ place, name, sizes, words, picks }) as { text: string }, id = /\(id ([a-z0-9-]+)\)/.exec(text.text)![1];
    const theirs = readJob((await mcp.read(id)).text), ours = readJob(writeJob(beginSession(catalog, { spot: place, name, sizes, words, picks }).job)); assert.deepEqual({ ...ours, id: '', history: [] }, { ...theirs, id: '', history: [] }, `${place}: ${sizes}`);
  }
  assert.deepEqual(['a patio with a pool', 'warm by the fireplace', 'match the bathroom floor', 'green, floor to ceiling'].map(elsewhere), ['patio', 'fireplace', 'bathroom floor', null]);
});

test('a customer’s words become six designs on screen, and what is not known is said', async () => {
  const page = await open(1440, 900), form = page.getByRole('dialog', { name: 'Six designs for a customer' }), heard = form.getByRole('region', { name: 'What was understood' }); await shot(page, 'start');
  await page.getByRole('button', { name: 'Six designs for a customer' }).click(); await heard.getByText('The usual size, until you say').waitFor(); await shot(page, 'form-empty');
  await form.getByLabel('How large?').fill('5 by 3 feet, 8 foot ceiling'); await heard.getByText(/Width along the back wall 60 in|Width along the back wall 5'/).waitFor(); await heard.getByText(/tile goes up to the ceiling/i).waitFor();
  await form.getByLabel('What do they want').fill('Green and brass, nothing gray. Handmade, with a niche, and there is a window. The bathroom floor later.'); await form.getByLabel('Tile they picked').fill('the calligo in almond\nbee hive medley in purple\nsome Fireclay green');
  await heard.getByText('Daltile Calligo, Almond').waitFor(); await heard.getByText('Not in the catalogs').waitFor(); await heard.getByText('Which one is it?').waitFor(); await heard.getByText(/niche 12 x 24 in the right wall/).waitFor(); await heard.getByText(/a window 24 x 36 in the back wall, its sill 44 in over the floor/).waitFor(); await heard.getByText(/speak of the bathroom floor too/).waitFor(); await shot(page, 'form-full');
  assert.doesNotMatch(await form.innerText(), /\$|price|start_session|lay_tile|put_in_wall/i);
  await heard.getByRole('button', { name: /^Daltile Bee Hive Medley.*Black/ }).click(); await heard.getByText('Which one is it?').waitFor({ state: 'detached' }); await shot(page, 'form-settled');
  // Nothing typed is lost by closing.
  await page.keyboard.press('Escape'); await form.waitFor({ state: 'detached' }); await page.getByRole('button', { name: 'Six designs for a customer' }).click(); assert.equal(await form.getByLabel('How large?').inputValue(), '5 by 3 feet, 8 foot ceiling'); await heard.getByText('Daltile Calligo, Almond').waitFor();
  const start = Date.now(); await form.getByRole('button', { name: 'Lay six designs' }).click(); await form.getByText('Laying the first design').waitFor(); await shot(page, 'laying');
  // The page goes on while they are laid: no frame waits long.
  const slow = page.evaluate(async () => { let worst = 0, last = performance.now(); while (document.querySelector('.session .line')) { await new Promise(r => requestAnimationFrame(r)); const now = performance.now(); worst = Math.max(worst, now - last); last = now; } return worst; });
  await form.getByText('The first is ready').waitFor(); const first = Date.now() - start; const firstName = await form.locator('.laying h2').innerText(); await form.locator('figure img').waitFor(); await shot(page, 'laying-first');
  const round = page.getByRole('dialog', { name: 'Designs for you' }), see = form.getByRole('button', { name: 'See the designs' }); await see.or(round).first().waitFor({ timeout: 120000 }); const all = Date.now() - start; if (await see.isVisible()) { await shot(page, 'ready'); await see.click(); }
  await round.getByRole('heading', { name: '6 designs for you' }).waitFor(); console.log(`first after ${first} ms, all after ${all} ms, longest frame ${Math.round(await slow)} ms`);
  await page.waitForFunction(() => document.querySelectorAll('.round .view img').length === 6, null, { timeout: 120000 }); await shot(page, 'shown');
  const id = /#job=([a-z0-9-]+)/.exec(page.url())![1], job = readJob((await mcp.read(id)).text), all6 = designs(job); assert.equal(all6.length, 6); assert.ok(all6.every(d => d.job.layers.length && d.name)); assert.ok(all6.some(d => d.name === firstName), `“${firstName}”, shown while the others were laid, is one of the six`);
  assert.deepEqual([job.name, job.wishes!.sizes, job.wishes!.picks.map(p => p.state)], ['Shower', '5 by 3 feet, 8 foot ceiling', ['sure', 'sure', 'missing']]); assert.ok(all6.some(d => d.job.layers.some(l => l.type === 'field' && /Calligo/.test(d.job.materials.find(m => m.id === l.material)!.name))), 'a picked tile lies in one of them');
  // What the customer says there is kept.
  await round.getByRole('button', { name: 'Love it' }).first().click(); for (let i = 0; i < 60 && !readJob((await mcp.read(id)).text).choices!.some(c => c.said); i++) await new Promise(r => setTimeout(r, 250)); assert.ok(readJob((await mcp.read(id)).text).choices!.some(c => c.said?.answer === 'love'));
  await page.context().close();
});

test('a phone and a tablet show all of the form, and other places than walls get their designs from it too', async () => {
  for (const [w, h, name] of [[1024, 768, 'tablet'], [390, 844, 'phone']] as const) {
    const page = await open(w, h), form = page.getByRole('dialog', { name: 'Six designs for a customer' }); await page.getByRole('heading', { name: 'What are you tiling?' }).waitFor(); await shot(page, `start-${name}`); await page.getByRole('button', { name: 'Six designs for a customer' }).click();
    await form.getByLabel('How large?').fill('a normal tub'); await form.getByText('Tub', { exact: true }).click(); await form.getByLabel('Tile they picked').fill('white star and cross\nbee hive medley in purple'); await form.getByText('Which one is it?').first().waitFor(); await shot(page, `form-${name}`);
    assert.ok(await page.evaluate(() => { const s = document.querySelector('.session')!; return s.scrollWidth <= s.clientWidth; }), `nothing runs off a ${name}`); await form.evaluate(e => e.scrollTo(0, 99999)); await shot(page, `form-${name}-end`);
    // Stopped, the wish is still there, and is read again.
    await form.getByRole('button', { name: 'Lay six designs' }).click(); await form.getByRole('button', { name: 'Stop' }).click(); await form.getByText('Which one is it?').first().waitFor(); assert.equal(await form.getByLabel('How large?').inputValue(), 'a normal tub');
    const [place, sizes, words, heard] = name === 'tablet' ? ['Patio', '16 by 12 feet', 'Warm sand, nothing gray', /16'|192 in/] as const : ['Entry', '8 by 6 feet', 'Terracotta', /8'|96 in/] as const;
    await form.getByLabel('Tile they picked').fill(''); await form.getByText(place, { exact: true }).click(); await form.getByLabel('How large?').fill(sizes); await form.getByLabel('What do they want').fill(words); await form.getByRole('region', { name: 'What was understood' }).getByText(heard).first().waitFor(); await shot(page, `other-${name}`);
    const round = page.getByRole('dialog', { name: 'Designs for you' }), see = form.getByRole('button', { name: 'See the designs' }); await form.getByRole('button', { name: 'Lay six designs' }).click(); await see.or(round).first().waitFor({ timeout: 120000 }); if (await see.isVisible()) await see.click();
    await round.getByRole('heading', { name: '6 designs for you' }).waitFor(); await page.waitForFunction(() => document.querySelectorAll('.round .view img').length === 6, null, { timeout: 120000 }); await shot(page, `other-shown-${name}`);
    const job = readJob((await mcp.read(/#job=([a-z0-9-]+)/.exec(page.url())![1])).text); assert.equal(designs(job).length, 6); assert.ok(designs(job).every(d => d.job.layers.length && d.name)); assert.equal(job.wishes!.words, words);
    await page.context().close();
  }
});
