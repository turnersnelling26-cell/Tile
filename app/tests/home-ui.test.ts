// Jobs in the folder on this PC, in the real app: saved by themselves, listed, and changed by others while they are open.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Browser, type Page } from 'playwright-core';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { Client } from '../server/client.ts';
import { startServer, type Running } from '../server/server.ts';
import { dist, ending, jobs } from './home.ts';

let server: Running, browser: Browser;
before(async () => {
  server = await startServer({ port: 0, jobs, dist, version: 'v' });
  browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' }));
  ending.push(() => server.close(), () => browser.close());
});
const app = async (hash = ''): Promise<Page> => {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  page.setDefaultTimeout(60000);
  page.on('pageerror', e => { throw e; }); page.on('dialog', d => d.accept());
  await page.goto(server.url + hash);
  return page;
};
const shot = (page: Page, name: string) => process.env.SCREENSHOTS ? page.screenshot({ path: join(process.env.SCREENSHOTS, name + '.png') }) : null;
const kept = (id: string): Job => readJob(server.store.read(id).text), status = (page: Page, words: string | RegExp) => page.locator('header .status').getByText(words).waitFor();
const type = async (page: Page, label: string, text: string) => { await page.getByLabel(label, { exact: true }).fill(text); await page.keyboard.press('Enter'); };
const until = async (what: () => boolean | Promise<boolean>, words: string) => { for (let i = 0; i < 100; i++) { if (await what()) return; await new Promise(d => setTimeout(d, 100)); } assert.fail(words); };
/** Changes a job as an LLM does. */
const other = async (id: string, change: (j: Job) => Job, by = 'mcp:test') => { const c = new Client(server.url, by), { text, rev } = await c.read(id); await c.write(id, writeJob(change(readJob(text))), rev); };

test('a job saves itself, is on the start page with a picture, and opens again after a reload', async () => {
  const page = await app();
  await page.getByRole('region', { name: 'Start a job' }).getByRole('button', { name: /^Tub surround/ }).click();
  await page.waitForTimeout(900);
  assert.deepEqual(server.store.list(), [], 'looking at an empty form makes no job');
  await page.getByRole('form', { name: 'Space' }).getByRole('button', { name: /^Add \d+ surfaces?$/ }).click();
  await status(page, 'All changes saved');
  assert.equal(kept('tub-surround').surfaces.length > 2, true);
  await page.getByRole('button', { name: 'Add field tile' }).click();
  await type(page, 'Surface name', 'Long wall');
  await until(() => kept('tub-surround').surfaces.some(s => s.name === 'Long wall') && kept('tub-surround').layers.length === 1, 'the last change was not saved');
  // One entry for the first save and one that grows, not one for each change.
  await type(page, 'Job name', 'Hall bath');
  await until(() => kept('tub-surround').name === 'Hall bath', 'the name was not saved');
  assert.equal(kept('tub-surround').history.length, 2);
  assert.match(JSON.stringify(kept('tub-surround').history[1]), /Long wall.*|Hall bath/);
  await until(() => server.store.picture('tub-surround') !== null, 'no picture was made');
  assert.match(page.url(), /#job=tub-surround$/);
  await page.reload();
  await page.getByLabel('Job name').waitFor();
  assert.equal(await page.getByLabel('Job name').inputValue(), 'Hall bath');
  await page.getByRole('button', { name: 'Close' }).click();
  const list = page.getByRole('region', { name: 'Your jobs' }), card = list.getByRole('button', { name: /^Hall bath/ });
  assert.ok(await card.locator('img').evaluate(async i => { await (i as HTMLImageElement).decode(); return (i as HTMLImageElement).naturalWidth > 100; }));
  await shot(page, 'home-start');
  await card.click();
  await page.locator('#save').waitFor();
  assert.equal(await page.getByRole('button', { name: 'Save as' }).count(), 0);
  await page.getByRole('button', { name: 'Close' }).click();
  await list.getByRole('listitem').hover();
  await list.getByRole('button', { name: 'Take Hall bath off this list' }).click();
  await list.waitFor({ state: 'detached' });
  assert.deepEqual(server.store.list(), []);
  await page.context().close();
});

test('what an LLM changes shows in the open job, can be undone, and does not cost the user a change', async () => {
  const page = await app();
  await page.getByRole('button', { name: 'Open the kitchen backsplash sample' }).click();
  await type(page, 'Surface name', 'Stove wall');
  await status(page, 'All changes saved');
  const id = server.store.list()[0].id;
  await other(id, j => ({ ...j, client: 'Ann', layers: j.layers.map((l, i) => i ? l : { ...l, name: 'New tile' }) }));
  await status(page, /^Changed by the assistant: .*Undo brings back/);
  await page.getByRole('complementary', { name: 'Layout' }).getByText('New tile', { exact: true }).first().waitFor();
  await shot(page, 'home-changed');
  await page.getByRole('button', { name: 'Undo' }).click();
  await until(() => kept(id).client === '' && kept(id).layers[0].name !== 'New tile', 'undo was not saved');
  await page.getByRole('button', { name: 'Redo' }).click();
  await until(() => kept(id).client === 'Ann', 'redo was not saved');

  // Both at the same moment: the window's save is held up until the other change is there.
  let held = 0;
  await page.route(`**/api/jobs/${id}`, async r => { if (r.request().method() === 'PUT' && !held++) await other(id, j => ({ ...j, notes: 'from the LLM' })); await r.continue(); });
  await type(page, 'Surface name', 'My wall');
  await until(() => kept(id).notes === 'from the LLM' && kept(id).surfaces.some(s => s.name === 'My wall'), 'one of two changes made at once was lost');
  assert.equal(await page.getByLabel('Surface name').inputValue(), 'My wall');
  await page.unroute(`**/api/jobs/${id}`);

  // Earlier versions: the newest is the one before the LLM's last change.
  await status(page, /saved|Changed/);
  await page.getByRole('button', { name: 'Earlier versions' }).click();
  const box = page.getByRole('dialog', { name: 'Earlier versions' });
  await box.getByText('before the assistant changed it').first().waitFor();
  await box.getByRole('listitem').first().getByText('Name of My wall').waitFor(); await box.getByRole('listitem').getByText('Notes').first().waitFor(); // it says what was changed, not only when
  assert.match(await page.getByRole('button', { name: 'Undo' }).getAttribute('title') ?? '', /^Undo: .+ \(Ctrl\+Z\)$/);
  await page.waitForTimeout(300); await shot(page, 'home-versions');
  await box.getByRole('listitem').last().getByRole('button').click();
  await until(() => kept(id).client === '' && kept(id).notes !== 'from the LLM', 'the earlier version was not put back');
  await page.getByRole('button', { name: 'Undo' }).click();
  await until(() => kept(id).notes === 'from the LLM', 'going back could not be undone');
  // Shown on request, but not over the work of somebody busy with another job.
  const c = new Client(server.url, 'mcp:test'), made = await c.create(writeJob({ ...kept(id), id: 'second', name: 'Second' }));
  assert.equal((await c.show(made.id)).windows, 1);
  await page.getByText('The assistant is showing').waitFor();
  assert.equal(await page.getByLabel('Surface name').inputValue(), 'My wall');
  await page.getByRole('button', { name: 'Open it' }).click();
  await until(async () => await page.getByLabel('Job name').inputValue() === 'Second', 'the job was not opened');
  await page.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('region', { name: 'Your jobs' }).waitFor();
  await c.show(id);
  await page.locator('#save').waitFor();
});

test('nothing is lost when the app’s server stops, and it goes on when it is back', async () => {
  const { id } = await new Client(server.url, 'mcp:test').create(readFileSync(new URL('../samples/kitchen-backsplash.json', import.meta.url), 'utf8')), page = await app(`#job=${id}`);
  await page.getByLabel('Surface name').waitFor();
  const { port } = server;
  await server.close();
  await type(page, 'Surface name', 'Typed meanwhile');
  await status(page, /^Not saved\. Ceramic Studio was stopped/);
  await shot(page, 'home-stopped');
  server = await startServer({ port, jobs, dist, version: 'v' });
  await until(() => kept(id).surfaces.some(s => s.name === 'Typed meanwhile'), 'it was not saved after the server came back');
  await status(page, 'All changes saved');
  // Stopped again, and the window closed: the browser kept the work, and it goes back into its own job.
  await server.close();
  await type(page, 'Surface name', 'Typed at the end');
  await status(page, /^Not saved/);
  await page.waitForTimeout(2000);
  server = await startServer({ port, jobs, dist, version: 'v' });
  const again = await page.context().newPage();
  await page.close({ runBeforeUnload: false });
  await again.goto(server.url);
  if (!kept(id).surfaces.some(s => s.name === 'Typed at the end')) {
    await again.getByRole('region', { name: 'Work that was not saved' }).getByRole('button', { name: 'Continue' }).click();
    await until(() => kept(id).surfaces.some(s => s.name === 'Typed at the end'), 'the work kept by the browser did not go back');
  }
  assert.equal(server.store.list().filter(j => j.name === kept(id).name).length <= 2, true);
});

test('the start page says what suppliers still have to bring, over all jobs, the late ones first', async () => {
  const sample = readJob(readFileSync(new URL('../samples/kitchen-backsplash.json', import.meta.url), 'utf8')), line = (name: string, came: number) => ({ key: `part/${name.toLowerCase()}`, name, maker: '', sku: '', count: 4, unit: 'box', came: came ? [{ on: '2026-12-02', count: came, lot: '', note: '' }] : [] });
  const add = (name: string, to: string, need: string | null, sent: string | null, lines: ReturnType<typeof line>[]) => server.store.create(writeJob({ ...sample, id: name.toLowerCase().replace(' ', '-'), name, supply: [{ id: 'order-1', number: 1, to, on: '2026-12-01', sent, need, ship: '', note: '', lines }] }), 'app').id;
  add('Patio', 'Stone yard', '2099-01-01', null, [line('Pavers', 0)]); add('Kitchen two', 'Showroom', '2020-01-01', '2026-12-01', [line('Subway', 3), line('Trim', 0), line('Grout', 4)]); add('All here', 'Supply house', '2020-01-01', '2026-12-01', [line('Mortar', 4)]);
  const page = await app(), part = page.getByRole('region', { name: 'Still to come from suppliers' }); await part.getByRole('heading', { name: 'Still to come from suppliers1 late' }).waitFor(); const rows = await part.getByRole('listitem').allInnerTexts();
  assert.equal(rows.length, 2, 'what is all here is not listed'); assert.match(rows[0], /Showroom[^]*Kitchen two: Subway and 1 more[^]*was needed 2020-01-01[^]*On its way/); assert.match(rows[1], /Stone yard[^]*needed 2099-01-01[^]*Not sent/); await part.scrollIntoViewIfNeeded(); await shot(page, 'coming');
  // A supplier written once is offered in every other job.
  await part.getByRole('button', { name: /Patio/ }).click(); await page.getByRole('button', { name: 'Buying list', exact: true }).click(); await page.locator('#suppliers option[value="Showroom"]').waitFor({ state: 'attached' });
});

test('the start page says what clients still have to pay, over all jobs, the late ones first', async () => {
  const bill = (number: number, amount: number, due: string | null, paid = 0) => ({ id: `b${number}`, number, name: `2026-${number}`, on: '2026-12-01', due, text: 'Tile set', amount, tax: 0, order: null, note: '', agreed: null, before: 0, paid: paid ? [{ id: 'p', on: '2026-12-02', amount: paid, how: '' }] : [] });
  const sample = readJob(readFileSync(new URL('../samples/kitchen-backsplash.json', import.meta.url), 'utf8')), add = (name: string, bills: Job['bills']) => server.store.create(writeJob({ ...sample, id: name.toLowerCase(), name, client: 'Ann', bills }), 'app').id;
  const ids = [add('Paidup', [bill(1, 100, '2020-01-01', 100)]), add('Later', [bill(2, 250.5, '2099-01-01')]), add('Overdue', [bill(3, 400, '2020-01-01', 150)])], page = await app(), owed = page.getByRole('region', { name: 'Not paid yet' });
  await owed.getByRole('heading', { name: 'Not paid yet: $500.50$250.00 of it late' }).waitFor(); const rows = await owed.getByRole('listitem').allInnerTexts(); assert.equal(rows.length, 2); assert.match(rows[0], /Overdue[^]*was due 2020-01-01[^]*\$250\.00/); assert.match(rows[1], /Later[^]*due 2099-01-01[^]*\$250\.50/);
  await owed.scrollIntoViewIfNeeded(); await shot(page, 'owed');
  const [file] = await Promise.all([page.waitForEvent('download'), owed.getByRole('button', { name: 'All invoices for the bookkeeper' }).click()]); assert.match(file.suggestedFilename(), /^invoices-\d{4}-\d\d-\d\d\.csv$/); const table = readFileSync(await file.path(), 'utf8').trim().split('\r\n'); assert.equal(table.length, 4, 'paid ones too'); assert.match(table[3], /2026-3,Overdue,Ann,Tile set,400,0,150,250,2020-01-01,late,2026-12-02/);
  const pays = (j: Job): Job => ({ ...j, bills: [bill(3, 400, '2020-01-01', 400)] }); await assert.rejects(other('overdue', pays), /Only a person can record/); assert.equal(kept('overdue').bills![0].paid[0].amount, 150);
  await other('overdue', pays, 'app:other-window'); await owed.getByText('Overdue').waitFor({ state: 'detached' }); // paid in another window
  await owed.getByRole('button', { name: /Later/ }).click(); await until(() => /#job=later$/.test(page.url()), 'the job did not open');
  await page.context().close(); for (const id of ids) server.store.remove(id);
});
