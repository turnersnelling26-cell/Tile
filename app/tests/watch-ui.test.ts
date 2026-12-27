// Watching the AI work, in the real app: the view waits, opens what is worked on by itself, tells each step, lets tile arrive, and plays the design again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { calling, Client } from '../server/client.ts';
import { startServer } from '../server/server.ts';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { dist, ending, jobs } from './home.ts';

test('a customer follows a design from the empty wall to the replay', async () => {
  const server = await startServer({ port: 0, jobs, dist, version: 'test' }), { url } = server, browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' })); ending.push(async () => { await browser.close(); await server.close(); });
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage(), shot = (n: string) => process.env.SCREENSHOTS ? page.screenshot({ path: join(process.env.SCREENSHOTS, `${n}.png`) }) : null; page.setDefaultTimeout(60000); const broke: string[] = []; page.on('pageerror', e => broke.push(e.message));
  // As mcp.ts does it: each call of a tool under its name and number.
  const ai = new Client(url, 'mcp:test'); let calls = 0; const tool = <T>(name: string, run: () => Promise<T>) => calling.run(`${name}:${++calls}`, run);
  const full = readJob(readFileSync(new URL('../samples/walk-in-shower.json', import.meta.url), 'utf8')), bare: Job = { ...full, layers: [], client: 'Pat Lane', notes: 'Slow to pay' };
  const write = (id: string, name: string, how: (j: Job) => Job) => tool(name, async () => { const { text, rev } = await ai.read(id); await ai.write(id, writeJob(how(readJob(text))), rev); });

  await page.goto(url); await page.getByRole('button', { name: /^Watch the AI work/ }).click(); await page.getByRole('heading', { name: 'The wall is ready.' }).waitFor(); assert.equal(new URL(page.url()).hash, '#watch'); await shot('watch-1');
  await ai.doing('find_products', ''); await page.getByRole('status').getByText('Looking through real tile').waitFor(); await ai.doing('done', ''); await page.getByRole('status').getByText('Thinking about the next step').waitFor();
  const { id } = await tool('create_job', () => ai.create(writeJob({ ...bare, surfaces: [], things: [], views: [] }))), caption = page.locator('.caption'), list = page.getByRole('complementary', { name: 'Steps' }).locator('ol').getByRole('listitem');
  await caption.getByText('Started a new design').waitFor(); await ai.why(id, 'Calm stone below, light above.'); await caption.getByText('Calm stone below, light above.').waitFor();
  await write(id, 'add_space', j => ({ ...j, surfaces: bare.surfaces })); await caption.getByText(/^Drew the space: three walls/).waitFor(); await page.locator('.watch[data-seen]').waitFor(); await shot('watch-2');
  await write(id, 'lay_tile', j => ({ ...j, materials: full.materials, layers: full.layers })); await page.locator('canvas[data-arriving]').waitFor(); await shot('watch-3'); await page.locator('canvas:not([data-arriving]):not([data-painting])').waitFor(); await shot('watch-4');
  // What it is made of, by name.
  assert.match(await page.getByRole('region', { name: 'What it is made of' }).innerText(), /hexagon[\s\S]*Grout/i);
  assert.equal(await list.count(), 3); assert.match(await list.last().innerText(), /Laid /); assert.match(await list.nth(1).innerText(), /Calm stone below/);
  // What a customer has no business with moves nothing here, and is nowhere on the screen.
  await write(id, 'price_job', j => ({ ...j, notes: 'Add 40%' })); await write(id, 'edit_job', j => ({ ...j, lighting: { ...j.lighting, brightness: j.lighting.brightness * 1.2 } })); await caption.getByText('Changed the light in the room').waitFor(); assert.equal(await list.count(), 4); assert.doesNotMatch(await page.locator('.watch').innerText(), /Pat Lane|Slow to pay|40%/);

  await page.getByRole('button', { name: 'Look round freely' }).click(); await page.getByRole('button', { name: 'Follow again' }).click(); await page.getByRole('button', { name: 'Look round freely' }).waitFor();
  // The same job once more from its steps; what comes in meanwhile only offers to go back.
  await page.goto(`${url}#watch=${id}`); await page.reload(); await caption.getByText('Started a new design').waitFor(); await page.getByRole('button', { name: '4×' }).click(); await caption.getByText(/^Drew the space/).waitFor(); await caption.getByText(/^Laid /).waitFor(); await shot('watch-5'); assert.equal(await list.count(), 4);
  await page.getByRole('button', { name: 'Play again' }).waitFor(); await page.getByRole('region', { name: 'The design', exact: true }).waitFor();
  await ai.why(id, 'One more look.'); await page.getByRole('button', { name: /watch it live/ }).click(); await caption.getByText('Changed the light in the room').waitFor();
  // Whoever looks on sees that there are other designs, and not for whom they are, until the names are asked for.
  { const other = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage(); await other.route('**/api/steps', r => r.fulfill({ json: null })); await other.goto(`${url}#watch`); await other.getByRole('button', { name: 'See how a design was made' }).click(); const all = other.locator('.waiting'); await all.getByText(/^Design of /).first().waitFor(); assert.ok(!(await all.innerText()).includes(bare.name)); if (process.env.SCREENSHOTS) await other.screenshot({ path: join(process.env.SCREENSHOTS, 'watch-pick.png') }); await other.getByRole('button', { name: 'Show the names of the jobs' }).click(); await all.getByText(bare.name).first().waitFor(); await other.close(); }
  // Tile laid anew lands on the old, which stays till then.
  const anew = full.layers.find(l => l.type === 'field')!, dark = { ...full.materials.find(m => m.id === anew.material)!, id: 'dark', color: '#24525a' }, back = page.locator('canvas:not([data-arriving]):not([data-painting])'); await back.waitFor();
  await write(id, 'change_look', j => ({ ...j, materials: [...j.materials, dark], layers: j.layers.map(l => l.type === 'field' && l.material === anew.material ? { ...l, material: dark.id } : l) })); await page.locator('canvas[data-arriving]').waitFor(); await page.waitForTimeout(200); await shot('watch-anew'); await back.waitFor(); await shot('watch-anew-done');
  // A sheet of its own that the AI tries something on does not take the room off the screen, until there is a room on it too.
  { const scratch = await tool('create_job', () => ai.create(writeJob({ ...bare, id: 'scratch', name: 'Scratch', surfaces: [], things: [] }))); await page.waitForTimeout(800); assert.ok(await page.locator('.watch[data-seen]').isVisible()); assert.doesNotMatch(await page.locator('.watch header').innerText(), /Scratch/);
    await write(scratch.id, 'add_space', j => ({ ...j, surfaces: bare.surfaces })); await page.locator('.watch header').getByText('Scratch').waitFor(); await write(id, 'edit_job', j => ({ ...j, layers: j.layers.map(l => l.type === 'field' && l.material === dark.id ? { ...l, material: anew.material } : l) })); await page.locator('.watch header').getByText(full.name).waitFor(); }
  await page.setViewportSize({ width: 390, height: 844 }); await shot('watch-phone'); assert.ok(await page.locator('.watch').evaluate(e => e.scrollWidth <= e.clientWidth), 'nothing is off to the side on a phone');
  // For whom moving pictures are too much, the room is there at once.
  await page.emulateMedia({ reducedMotion: 'reduce' }); await write(id, 'lay_tile', j => ({ ...j, layers: [] })); await caption.getByText(/^Took the tile off/).waitFor(); assert.equal(await page.locator('canvas[data-arriving]').count(), 0);
  await page.getByRole('button', { name: 'Close' }).click(); await page.getByRole('heading', { name: 'What are you tiling?' }).waitFor(); assert.deepEqual(broke, []);
});
