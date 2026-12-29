// How watching ends, in the real app: the closing view with the design, its idea and the others of the job; before and after a change that was asked for; and the short film.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { calling, Client } from '../server/client.ts';
import { startServer } from '../server/server.ts';
import { sayWhy } from '../server/steps.ts';
import { addChoice, changeChoice, openChoice, settleOn } from '../src/core/choices.ts';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { dist, ending, jobs } from './home.ts';

test('a design ends with a view that sums it up, and goes on when the AI does', async () => {
  const server = await startServer({ port: 0, jobs, dist, version: 'test' }), { url } = server, browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' })); ending.push(async () => { await browser.close(); await server.close(); });
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(), shot = (n: string) => process.env.SCREENSHOTS ? page.screenshot({ path: join(process.env.SCREENSHOTS, `${n}.png`) }) : null, /** Only for a picture that is worth looking at. */ still = (ms: number) => process.env.SCREENSHOTS ? page.waitForTimeout(ms) : null; page.setDefaultTimeout(60000); const broke: string[] = []; page.on('pageerror', e => broke.push(e.message));
  const ai = new Client(url, 'mcp:test'), why = sayWhy(ai); let calls = 0; const tool = <T>(name: string, run: () => Promise<T>) => calling.run(`${name}:${++calls}`, run);
  const full = readJob(readFileSync(new URL('../samples/hill-country-shower.json', import.meta.url), 'utf8')), bare: Job = { ...full, layers: [], things: [], parts: [], pictures: [], client: 'Pat Lane', notes: 'Slow to pay', offer: { ...full.offer, markupPercent: 37 } };
  const write = (name: string, how: (j: Job) => Job) => tool(name, async () => { const { text, rev } = await ai.read(id); await ai.write(id, writeJob(how(readJob(text))), rev); });
  const say = (words: string, asked?: string) => why.run({ job: id, words, ...asked ? { asked } : {} } as never);
  const end = page.getByRole('region', { name: 'The design', exact: true }), caption = page.locator('.caption'), list = page.getByRole('complementary', { name: 'Steps' }).locator('ol').getByRole('listitem'), calm = page.locator('canvas:not([data-arriving]):not([data-painting])');

  await page.goto(`${url}#watch`); await page.getByRole('heading', { name: 'The wall is ready.' }).waitFor();
  const { id } = await tool('create_job', () => ai.create(writeJob({ ...bare, surfaces: [] }))); await say('The hills at dusk: warm stone low, pale sky above.'); await write('add_space', j => ({ ...j, surfaces: bare.surfaces }));
  await write('lay_tile', j => ({ ...j, layers: full.layers })); await write('choose_fixtures', j => ({ ...j, things: full.things, parts: full.parts })); await caption.getByText(/^Chose the fittings/).waitFor();
  // One design, handed over: it stands alone, with its idea and what it is made of.
  await ai.show(id); await end.waitFor(); await page.locator('.watch[data-seen]').waitFor(); await calm.waitFor(); await still(1500); await shot('end-1-one');
  const words = await page.locator('.watch').innerText(); assert.match(words, /warm stone low, pale sky above/); assert.match(words, /Made of/i); assert.match(words, /Ready to look at/); assert.doesNotMatch(words, /Also to choose from|Pat Lane|Slow to pay|37|\$/); assert.equal(await list.count(), 0);

  // The user asks for something else: the end goes away, the wish is said, and the room before it can be seen.
  const field = full.layers.find(l => l.type === 'field' && full.surfaces.find(s => s.id === l.surface)!.type === 'wall') as { material: string }, sage = { ...full.materials.find(m => m.id === field.material)!, id: 'sage', name: 'Cloe, glossy, 2 1/2 x 8, Green', color: '#6f8a72' }, green = (j: Job): Job => ({ ...j, materials: [...j.materials, sage], layers: j.layers.map(l => l.type === 'field' && l.material === field.material ? { ...l, material: 'sage' } : l) });
  await say('The walls take the green of the live oaks.', 'something greener'); await caption.getByText('You asked for: something greener').waitFor(); assert.equal(await end.count(), 0);
  await write('change_look', green); await page.locator('.before.aside').waitFor(); await still(1500); await shot('end-2-before-after'); await page.locator('.before').waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'See before' }).click(); await page.locator('.before.held').waitFor(); await shot('end-3-before'); await page.getByRole('button', { name: 'Back to after' }).click(); assert.equal(await page.locator('.before').count(), 0);
  assert.match(await list.last().innerText(), /You asked for: something greener/);

  // Two more designs; the end names them all and says which one is open, and which was chosen once it is.
  await write('choices', j => changeChoice(addChoice(j, 'Dusk'), 'choice-1', { name: 'Live oak' })); await write('change_look', j => ({ ...j, materials: j.materials.map(m => m.id === 'sage' ? { ...m, color: '#b5765a' } : m) }));
  await write('choices', j => addChoice(j, 'Limestone')); await write('change_look', j => ({ ...j, materials: j.materials.map(m => m.id === 'sage' ? { ...m, color: '#e4dccb' } : m) })); await write('choices', j => changeChoice(openChoice(j, 'choice-1'), 'choice-1', { note: 'Quiet green that makes the stone look warmer.' }));
  await page.waitForTimeout(300); await ai.show(id); await end.getByText('Also to choose from').waitFor(); assert.match(await end.innerText(), /One of three designs\s+Live oak\s+Quiet green/); await end.locator('.others img').nth(1).waitFor(); await calm.waitFor(); await still(1500); await shot('end-4-three');
  for (const [w, h] of [[1024, 700], [390, 844]] as const) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(700); await shot(`end-4-three-${w}`); assert.ok(await page.locator('.watch').evaluate(e => e.scrollWidth <= e.clientWidth), `nothing is off to the side at ${w}`); }
  await end.evaluate(e => e.scrollTo(0, 9999)); await shot('end-4-three-390-foot'); await page.setViewportSize({ width: 1440, height: 900 });
  // Put away by hand, it stays away until something is new.
  await page.getByRole('button', { name: 'Back to the steps' }).click(); await list.first().waitFor(); assert.equal(await end.count(), 0);
  await write('choices', j => settleOn(j, 'choice-1')); await caption.getByText('Chose “Live oak”').waitFor(); await write('edit_job', j => ({ ...j, lighting: { ...j.lighting, brightness: j.lighting.brightness * 1.1 } })); await caption.getByText('Changed the light in the room').waitFor(); await ai.show(id); await end.getByText('The chosen design').waitFor(); await still(2500); await shot('end-4b-chosen'); await end.getByText('Set aside').waitFor();

  // Played again: the decisions, not every step, and the same end. All steps are one press away.
  await page.getByRole('button', { name: 'See how it was made' }).click(); await list.first().waitFor(); /* The steps from before stay until the film is read, and the choice of its length comes with it. */ const all = Number(/All (\d+) steps/.exec(await page.getByRole('group', { name: 'Length of the film' }).innerText())![1]), few = await list.count(); assert.ok(few >= 6 && few <= 8 && all > few, `${few} of ${all}`); await still(6000); await shot('end-5-film');
  await page.getByRole('button', { name: '4×' }).click(); await page.locator('.before.aside').waitFor(); await end.waitFor(); assert.match(await end.innerText(), /Live oak/);
  await page.getByRole('button', { name: `Play all ${all} steps` }).click(); await list.nth(all - 1).waitFor(); assert.equal(await list.count(), all);

  // Who comes when the AI has long been silent sees the end too, but nobody says that it was handed over. Without motion as well.
  await page.close(); const late = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })).newPage(); late.setDefaultTimeout(60000); late.on('pageerror', e => broke.push(e.message));
  await late.route('**/api/steps', r => r.fulfill({ json: { id, at: new Date(Date.now() - 300_000).toISOString() } })); await late.goto(`${url}#watch`); await late.getByRole('region', { name: 'The design', exact: true }).getByText('Live oak').first().waitFor(); assert.match(await late.getByRole('status').innerText(), /Resting/); assert.deepEqual(broke, []);
});
