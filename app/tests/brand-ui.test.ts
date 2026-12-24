// A price list brought into the real app: read, put right, kept, laid, and its prices in the job.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Browser, type Page } from 'playwright-core';
import { readBrands } from '../src/core/brand.ts';
import { readJob, writeJob } from '../src/core/job.ts';
import { newJob } from '../src/core/starter.ts';
import { startServer, type Running } from '../server/server.ts';
import { dist, ending, jobs } from './home.ts';

let server: Running, browser: Browser;
before(async () => { server = await startServer({ port: 0, jobs, dist, version: 'v' }); browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' })); ending.push(() => server.close(), () => browser.close()); });
const list = (name: string) => fileURLToPath(new URL(`fixtures/lists/${name}`, import.meta.url)), shot = (page: Page, name: string) => process.env.SCREENSHOTS ? page.screenshot({ path: join(process.env.SCREENSHOTS, `${name}.png`) }) : null;
const start = async (id: string, size = { width: 1440, height: 900 }) => { const page = await (await browser.newContext({ viewport: size })).newPage(); page.setDefaultTimeout(20000); page.on('pageerror', e => { throw e; }); await page.goto(server.url); await page.getByRole('button', { name: new RegExp(id) }).first().click(); return page; }, materials = (page: Page) => page.getByRole('navigation').getByRole('button', { name: 'Materials', exact: true }).click();
const kept = () => { const { text } = server.store.shared('brands'); return text ? readBrands(text) : []; };

test('a PDF from a showroom becomes products with prices, and a newer list says what moved', async () => {
  const { id } = server.store.create(writeJob(newJob('showroom', 'Showroom job', 'in')), 'app'), page = await start('Showroom job'); await materials(page);
  await page.getByRole('button', { name: 'Find real products' }).click(); await page.getByRole('button', { name: /^Your price lists/ }).click(); await shot(page, 'lists-empty');
  await page.getByLabel('Price list', { exact: true }).setInputFiles(list('scanned.pdf')); await page.getByText(/only pictures of pages/).waitFor(); assert.equal(kept().length, 0);
  await page.getByLabel('Price list', { exact: true }).setInputFiles(list('ridgeline.pdf')); const table = page.getByRole('table', { name: 'What was read' }); await table.getByText('Blanco Ridge, matte: Ivory Dune, 12 x 24').waitFor();
  assert.ok(await page.getByRole('button', { name: 'Keep 17 items' }).isDisabled(), 'whose products they are has to be said'); await page.getByLabel('Maker', { exact: true }).fill('Ridgeline'); await shot(page, 'lists-check');
  // The other price column, and back; then one size put right by hand.
  await page.getByLabel('Column List $/SF').selectOption('price'); await table.getByText('5.98 per square foot').first().waitFor(); await page.getByLabel('Column Your Price $/SF').selectOption('price'); await table.getByText('3.59 per square foot').first().waitFor();
  await page.getByLabel('Color, page 1, line 6').fill('Ivory Sand'); await table.getByText('Ivory Sand, 12 x 24').waitFor(); await page.getByRole('button', { name: 'Keep 17 items' }).click(); await page.getByText(/^Kept\. Ridgeline is in the catalog with 17 new items, and 14 prices/).waitFor(); await shot(page, 'lists-kept');
  assert.equal(kept()[0].maker, 'Ridgeline'); assert.equal(kept()[0].catalog!.products[0].items[0].name, 'Ivory Sand, 12 x 24');
  await page.getByRole('button', { name: 'Show its products' }).click(); await page.getByRole('list', { name: 'Results' }).getByRole('button', { name: /Blanco Ridge, matte Matte/ }).click(); await page.getByText('Your price, from ridgeline.pdf').waitFor(); await page.getByText('Brought by you').waitFor(); await shot(page, 'lists-product');
  await page.getByRole('button', { name: 'Add to this job' }).click(); const read = () => readJob(server.store.read(id).text).materials.find(m => m.maker === 'Ridgeline'); for (let i = 0; i < 100 && !read(); i++) await new Promise(d => setTimeout(d, 100)); assert.deepEqual(read()!.price, { amount: 3.59, per: 'sqft' });
  // The next edition: read the same way without being told, and compared with the last.
  await page.getByRole('button', { name: 'Find real products' }).click(); await page.getByRole('button', { name: /^Your price lists/ }).click(); await page.getByLabel('Price list', { exact: true }).setInputFiles(list('ridgeline.pdf')); await page.getByText(/0 new, 0 gone; no price moved/).waitFor(); assert.equal(await page.getByLabel('Maker', { exact: true }).inputValue(), 'Ridgeline'); await page.getByRole('button', { name: 'Keep 17 items' }).click(); await page.getByText(/^Kept\./).waitFor(); assert.equal(kept().length, 1);
  await page.getByRole('button', { name: 'Remove' }).click(); await page.getByText(/was taken out/).waitFor(); assert.equal(kept().length, 0); assert.ok(read(), 'the job keeps its tile');
});

test('a dealer’s prices for a maker the catalog has fill the empty prices of a job when asked, and rows that do not say enough wait for an answer', async () => {
  const job = { ...readJob(readFileSync(new URL('../samples/hill-country-shower.json', import.meta.url), 'utf8')), id: 'dealer', name: 'Dealer job' }, grout = job.materials.find(m => m.sku && m.type === 'grout')!, { id } = server.store.create(writeJob(job), 'app'), file = join(jobs, 'dealer.csv');
  writeFileSync(file, `Item No.,Description,Size,Pcs/Ctn,SF/Ctn,Net,Unit\n${grout.sku},PRISM,,,,31.50,BAG\nZZ-900,SHOWROOM TILE BLUE,6x6,40,10,3.25,SF\n`);
  const page = await start('Dealer job', { width: 1024, height: 700 }); await page.emulateMedia({ colorScheme: 'dark' }); await materials(page); await page.getByRole('button', { name: 'Find real products' }).click(); await page.getByRole('button', { name: /^Your price lists/ }).click(); await page.getByLabel('Price list', { exact: true }).setInputFiles(file);
  await page.getByLabel('Maker', { exact: true }).fill(grout.maker); await page.getByText('What it is made of is not said', { exact: false }).waitFor(); await page.getByRole('button', { name: 'Keep 1 item' }).waitFor(); await shot(page, 'lists-check-small');
  await page.getByLabel('Made of').selectOption('ceramic'); await page.getByRole('button', { name: 'Keep 2 items' }).click(); await page.getByText(/^Kept\./).waitFor(); assert.equal(readJob(server.store.read(id).text).materials.find(m => m.id === grout.id)!.price, null, 'the job does not change by itself');
  await page.getByRole('navigation').getByRole('button', { name: 'Buying list', exact: true }).click(); await page.getByText('Your price lists have 1 price this job lacks.').waitFor(); await shot(page, 'lists-buying'); await page.getByRole('button', { name: 'Fill it in' }).click(); await page.getByText(/31\.50 per (bag|pail|box)/).first().waitFor();
  for (let i = 0; i < 100 && !readJob(server.store.read(id).text).materials.find(m => m.id === grout.id)!.price; i++) await new Promise(d => setTimeout(d, 100)); assert.deepEqual(readJob(server.store.read(id).text).materials.find(m => m.id === grout.id)!.price, { amount: 31.5, per: 'pack' }); assert.ok(readFileSync(file).length);
});
