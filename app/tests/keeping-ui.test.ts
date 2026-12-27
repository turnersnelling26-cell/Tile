// The catalog kept up to date, in the real app: what a maker changed is seen, taken in while the app is open, and a job is told about a tile that is gone.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Browser, type Page } from 'playwright-core';
import type { CatalogFile } from '../src/core/catalog.ts';
import { readJob, writeJob } from '../src/core/job.ts';
import { joinCatalog, useProduct } from '../src/core/products.ts';
import { newJob } from '../src/core/starter.ts';
import { bundledFiles } from '../server/catalog.ts';
import { Keeper } from '../server/readers/keeper.ts';
import { MAKERS } from '../server/readers/makers.ts';
import type { Get } from '../server/readers/polite.ts';
import { startServer, type Running } from '../server/server.ts';
import { dist, ending, jobs } from './home.ts';

const PAGE = readFileSync(new URL('fixtures/daltile/size-page.html', import.meta.url), 'utf8'), ROOT = 'https://www.daltile.com/products/wall/artcrafted/';
const pages = new Map<string, { changed: string; html: string }>(['Aloe', 'Coconut', 'Cotto', 'Dune', 'Fern', 'Tide', 'Moss', 'Rain'].map((name, n) => [`${ROOT}${name.toLowerCase()}`, { changed: '2026-01-01', html: PAGE.replaceAll('AC25', `ZZ${n + 10}`).replaceAll('Aloe', name) }]));
const get: Get = async url => { const say = (status: number, text = '') => ({ status, body: Buffer.from(text) }); if (url.endsWith('robots.txt')) return say(200); if (url.endsWith('sitemap.xml')) return say(200, [...pages].map(([u, p]) => `<url><loc>${u}</loc><lastmod>${p.changed}</lastmod></url>`).join('')); const p = pages.get(url); return p ? say(200, p.html) : say(404); };
let server: Running, browser: Browser, keeper: Keeper;
before(async () => {
  const day = new Date().toISOString().slice(0, 10), folder = join(jobs, '_catalog'), make = (tell?: () => void) => new Keeper({ folder, makers: MAKERS.filter(m => m.id === 'daltile'), bundled: () => bundledFiles().filter(f => f.name !== 'daltile.json'), get, now: () => day, pause: 0, sleep: async () => {}, tell, shipped: join(folder, 'none') });
  await make().take('daltile', true); // as if it had been read before
  server = await startServer({ port: 0, jobs, dist, version: 'v', keeper: tell => keeper = make(tell) });
  browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' })); ending.push(() => server.close(), () => browser.close());
});
const shot = (page: Page, name: string) => process.env.SCREENSHOTS ? page.screenshot({ path: join(process.env.SCREENSHOTS, `${name}.png`) }) : null;

test('what a maker changed is seen and taken in, and the job says which tile is gone and what could replace it', async () => {
  const c = joinCatalog([keeper.file('daltile') as CatalogFile]), p = c.products.find(p => p.kind === 'tile')!, { job } = useProduct(newJob('gone', 'Gone tile', 'in'), c, p, p.items.find(i => i.name.startsWith('Aloe'))!), { id } = server.store.create(writeJob(job), 'app');
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); page.setDefaultTimeout(60000); page.on('pageerror', e => { throw e; });
  await page.goto(server.url); await page.getByRole('button', { name: /Gone tile/ }).first().click(); await page.getByRole('navigation').getByRole('button', { name: 'Materials', exact: true }).click();
  const mine = page.getByRole('button', { name: /Artcrafted.*Aloe/ }); await mine.waitFor(); assert.equal(await page.getByText('Perhaps discontinued').count(), 0);
  // The maker drops Aloe and brings out Clay.
  pages.delete(`${ROOT}aloe`); pages.set(`${ROOT}clay`, { changed: '2026-02-01', html: PAGE.replaceAll('AC25', 'ZZ40').replaceAll('Aloe', 'Clay') });
  await page.getByRole('button', { name: 'Find real products' }).click(); await page.getByRole('button', { name: /Up to date/ }).click(); await page.getByRole('button', { name: 'Check now' }).click();
  const card = page.getByRole('article', { name: 'Daltile' }); await card.getByText('1 new page, 1 page gone').waitFor(); await page.getByText(/may not be asked|no longer there/).first().waitFor(); await shot(page, 'keeping');
  await card.getByRole('button', { name: 'Take in the changes' }).click(); await card.getByText(/1 new, 1 gone, 0 changed/).waitFor(); await card.locator('summary').click(); await card.getByText(/Clay, 3 x 12/).waitFor();
  await page.getByRole('button', { name: '← Products' }).click(); await page.getByLabel('Search products').fill('clay 3 x 12 artcrafted'); await page.getByRole('list', { name: 'Results' }).getByText('Artcrafted', { exact: false }).first().waitFor(); // found without a restart
  await page.getByRole('button', { name: '← Materials in this job' }).click(); await page.getByText('Perhaps discontinued').waitFor(); await mine.click(); await page.getByText(/ask before ordering/).waitFor(); await shot(page, 'keeping-gone');
  assert.match(readJob(server.store.read(id).text).materials.at(-1)!.name, /Aloe/, 'nothing changed by itself');
  await page.getByRole('button', { name: /^Use / }).first().click(); await page.getByText('Perhaps discontinued').waitFor({ state: 'detached' });
  for (let i = 0; i < 100 && /Aloe/.test(readJob(server.store.read(id).text).materials.at(-1)!.name); i++) await new Promise(d => setTimeout(d, 100)); assert.doesNotMatch(readJob(server.store.read(id).text).materials.at(-1)!.name, /Aloe/);
  await page.getByRole('button', { name: 'Find real products' }).click(); await page.getByRole('button', { name: /Up to date/ }).click(); await page.getByLabel('Do this by itself').click(); for (let i = 0; i < 50 && keeper.state().on; i++) await new Promise(d => setTimeout(d, 50)); assert.equal(keeper.state().on, false);
});
