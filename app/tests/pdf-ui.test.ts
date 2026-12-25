// “Save as PDF” in the real app with its own server: the installer's package, the client's presentation and the closing file.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium, type Page } from 'playwright-core';
import { readPlan } from '../server/readers/plan.ts';
import { Client } from '../server/client.ts';
import { Eyes } from '../server/eyes.ts';
import { startServer } from '../server/server.ts';
import { makeTools } from '../server/tools.ts';
import { readJob } from '../src/core/job.ts';
import { versionOf } from '../src/share/stamp.ts';
import { dist, ending, jobs } from './home.ts';

const server = await startServer({ port: 0, jobs, dist, version: 't' }), browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' }));
ending.push(() => server.close(), () => browser.close());
const shot = (page: Page, name: string) => process.env.SCREENSHOTS ? page.screenshot({ path: join(process.env.SCREENSHOTS, `${name}.png`) }) : null;

test('papers are saved as PDFs from the app', async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }); page.on('pageerror', e => { throw e; }); page.on('dialog', d => d.accept());
  await page.goto(server.url); await page.getByRole('button', { name: /marble bathroom/i }).first().click();
  const step = (name: string) => page.getByRole('button', { name, exact: true }).click();
  const save = async () => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.getByRole('button', { name: 'Save as PDF', exact: true }).first().click()]); const { sheet } = await readPlan('a.pdf', readFileSync(await d.path())); return { name: d.suggestedFilename(), pages: sheet.pages, text: sheet.words.map(w => w.s).join(' ') }; };
  await step('Install'); await page.frameLocator('iframe').getByRole('heading', { name: 'At the saw' }).waitFor(); await shot(page, 'pdf-install');
  assert.equal(await page.getByRole('button', { name: 'Save it as a web page' }).count(), 0, 'only where there is no server');
  const pack = await save(); assert.match(pack.name, /marble-bathroom-package\.pdf$/); assert.ok(pack.pages > 20); assert.match(pack.text, /Version \w{3}-\w{3}, .* Page 1 of \d+/);
  await page.getByRole('button', { name: 'Save as PDF' }).waitFor(); await shot(page, 'pdf-saved');
  await step('Client'); const shown = await save(); assert.match(shown.name, /-presentation\.pdf$/); assert.match(shown.text, /marble bathroom/i);
  await page.emulateMedia({ colorScheme: 'dark' }); await page.setViewportSize({ width: 1024, height: 700 }); await shot(page, 'pdf-client-dark');
  await step('On site'); await step('Closing file for the client'); assert.match((await save()).name, /-closing-file\.pdf$/);
});

test('the whole job is saved as one book, in a copy for its reader', async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }); page.on('pageerror', e => { throw e; }); await page.goto(server.url); await page.getByRole('button', { name: /marble bathroom/i }).first().click();
  const save = async () => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.getByRole('button', { name: 'Save the book as PDF' }).click()]); const { sheet } = await readPlan('a.pdf', readFileSync(await d.path())); return { name: d.suggestedFilename(), text: sheet.words.map(w => w.s).join(' ') }; };
  await page.getByRole('button', { name: 'Install', exact: true }).click(); const crew = await save(); assert.match(crew.name, /-book-installer\.pdf$/); assert.match(crew.text, /Installer’s copy.*Draft, not approved/); await shot(page, 'book-install');
  await page.getByRole('button', { name: 'Client', exact: true }).click(); assert.match((await save()).name, /-book-client\.pdf$/); await shot(page, 'book-client');
  await page.getByLabel('Whose copy').selectOption('complete'); const all = await save(); assert.match(all.name, /-book\.pdf$/); assert.match(all.text, /Complete book/);
});

test('a PDF that cannot be made says why and can be tried again', async () => {
  const page = await browser.newPage(); await page.goto(server.url); await page.getByRole('button', { name: /marble bathroom/i }).first().click();
  await page.route('**/api/pdf', r => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"A PDF needs Edge or Chrome on this PC, and neither could be started."}' }), { times: 1 });
  await page.getByRole('button', { name: 'Install', exact: true }).click(); await page.getByRole('button', { name: 'Save as PDF' }).click();
  await page.getByRole('alert').getByText('needs Edge or Chrome').waitFor(); await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.getByRole('button', { name: 'Save as PDF' }).click()]); assert.equal(await page.getByRole('alert').count(), 0);
});

test('save_package writes the same papers of a full shower into its folder', async () => {
  const client = new Client(server.url, 'mcp:t'), eyes = new Eyes(server.url); ending.push(() => eyes.close());
  const { id } = await client.create(readFileSync(new URL('../samples/marble-bathroom.json', import.meta.url), 'utf8')), save = makeTools({ client, eyes, open: () => {} }).find(t => t.name === 'save_package')!;
  const { text } = await save.run({ job: id }), names = readdirSync(join(jobs, id, 'package')).sort(); assert.deepEqual(names, ['backer-board.pdf', 'book-buyer.pdf', 'book-client.pdf', 'book-installer.pdf', 'book.pdf', 'buying-list.csv', 'buying-list.pdf', 'installer-package.pdf', 'labels.pdf', 'presentation.pdf', 'waterproofing.pdf']);
  const version = versionOf(readJob((await client.read(id)).text)); assert.ok(text.includes(`version ${version}`), text);
  for (const f of names) if (f.endsWith('.pdf')) { const { sheet } = await readPlan(f, readFileSync(join(jobs, id, 'package', f))); assert.ok(text.includes(`${f} (${sheet.pages} pages)`), `${f}: ${sheet.pages} in ${text}`); assert.ok(sheet.words.some(w => w.s.includes(version)), f); }
});
