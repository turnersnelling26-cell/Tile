// The user's library and ratings in the jobs folder: moved there from the browser once, seen by another browser, and changed by others while they show.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, type Browser, type Page } from 'playwright-core';
import { readMaterials, writeMaterials } from '../src/core/library.ts';
import { readAllRatings } from '../src/core/ratings.ts';
import { newMaterial } from '../src/core/starter.ts';
import { Client } from '../server/client.ts';
import { startServer, type Running } from '../server/server.ts';
import { dist, ending, jobs } from './home.ts';

let server: Running, browser: Browser;
before(async () => {
  server = await startServer({ port: 0, jobs, dist, version: 'v' });
  browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' }));
  ending.push(() => server.close(), () => browser.close());
});
const tile = (id: string, name: string) => ({ ...newMaterial('tile'), id, name, source: 'Measured' }), names = () => readMaterials(server.store.shared('materials').text!).map(m => m.name);
/** A browser of its own, which may still hold what the app kept in it before. */
const app = async (old: Record<string, string> = {}): Promise<Page> => {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  page.setDefaultTimeout(60000); page.on('pageerror', e => { throw e; }); page.on('dialog', d => d.accept());
  await page.goto(server.url); await page.evaluate(o => { for (const [k, v] of Object.entries(o)) localStorage.setItem(k, v); }, old); await page.reload();
  return page;
};
const materials = async (page: Page) => { await page.getByRole('button', { name: 'Open the kitchen backsplash' }).click(); await page.getByRole('navigation').getByRole('button', { name: 'Materials', exact: true }).click(); return page.getByRole('list', { name: 'Library' }); };
const until = async (what: () => boolean, words: string) => { for (let i = 0; i < 100; i++) { if (what()) return; await new Promise(d => setTimeout(d, 100)); } assert.fail(words); };

test('the library of a browser moves into the jobs folder once, and every browser and the assistant see it', async () => {
  const first = await app({ 'tile-materials': writeMaterials([tile('a', 'Slate 8 x 8')]) }), list = await materials(first);
  await list.getByText('Slate 8 x 8').waitFor(); assert.deepEqual(names(), ['Slate 8 x 8']);
  assert.deepEqual(await first.evaluate(() => [localStorage.getItem('tile-materials'), localStorage.getItem('tile-materials-moved') !== null]), [null, true]);
  // Another browser has something else under the same id: both stay.
  const second = await app({ 'tile-materials': writeMaterials([tile('a', 'Marble 4 x 4')]) }), other = await materials(second);
  await other.getByText('Marble 4 x 4').waitFor(); await other.getByText('Slate 8 x 8').waitFor(); await list.getByText('Marble 4 x 4').waitFor();
  // Taken out in one window, it goes from the other.
  await first.getByRole('button', { name: 'Remove Slate 8 x 8 from the library' }).click(); await until(() => names().join() === 'Marble 4 x 4', 'not removed'); await other.getByText('Slate 8 x 8').waitFor({ state: 'detached' });
  // The assistant adds one while it shows.
  const client = new Client(server.url, 'mcp:test'), { text, rev } = await client.shared('materials');
  await client.setShared('materials', writeMaterials([...readMaterials(text!), tile('b', 'Limestone')]), rev); await list.getByText('Limestone').waitFor();
});

test('a damaged library is left alone until the user says so, and then put away', async () => {
  const { rev } = server.store.shared('materials'), client = new Client(server.url, 'mcp:test'); await client.setShared('materials', writeMaterials([]), rev);
  const page = await app({ 'tile-materials': '{ broken' }); await materials(page);
  await page.getByText(/Your library could not be read, and was left as it is/).waitFor(); assert.equal(await page.evaluate(() => localStorage.getItem('tile-materials')), '{ broken');
  await page.getByRole('button', { name: 'Save a copy and start again' }).click(); await page.getByText('Kept in the jobs folder on this PC').waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('tile-materials-moved')), '{ broken');
});

test('ratings go into the jobs folder too, and typing keeps every letter', async () => {
  const page = await app({ 'tile-ratings': JSON.stringify({ 'batch-001': { overall: 'From before', ratings: {} } }) });
  await page.getByRole('button', { name: 'Rate the designs' }).click(); await page.getByRole('button', { name: 'Almost' }).click();
  await page.getByLabel('Note on this design').pressSequentially('Fewer clouds, more sky'); assert.equal(await page.getByLabel('Note on this design').inputValue(), 'Fewer clouds, more sky');
  await until(() => Object.values(readAllRatings(server.store.shared('ratings').text ?? '{}')).some(b => Object.values(b.ratings).some(r => r.note === 'Fewer clouds, more sky')), 'the note was not kept');
  assert.equal(readAllRatings(server.store.shared('ratings').text!)['batch-001'].overall, 'From before'); await page.getByText('Your ratings are kept in the jobs folder').waitFor();
});
