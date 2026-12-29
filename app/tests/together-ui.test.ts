// Two people with one job open, in two browsers: each sees the other, changes of both arrive, Undo takes back only one's own, and what both changed is not lost.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Page } from 'playwright-core';
import { readJob, writeJob } from '../src/core/job.ts';
import { Client } from '../server/client.ts';
import { keyOf } from '../server/people.ts';
import { startServer } from '../server/server.ts';
import { dist, ending, jobs } from './home.ts';

test('two people work in one job at the same time', async () => {
  const server = await startServer({ port: 0, jobs, dist, version: 'v' }), browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' })); ending.push(() => server.close(), () => browser.close());
  const { id } = server.store.create(writeJob({ ...readJob(readFileSync(new URL('../samples/star-entry.json', import.meta.url), 'utf8')), name: 'Hall', client: '' }), 'app:9'), kept = () => readJob(server.store.read(id).text);
  const until = async (is: () => boolean, words: string) => { for (let i = 0; i < 150 && !is(); i++) await new Promise(d => setTimeout(d, 100)); assert.ok(is(), words); };
  const enter = async (name: string, password: string, path: string, more: object) => { const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); page.setDefaultTimeout(60000); page.on('pageerror', e => { throw e; }); await page.goto(server.url); await page.evaluate(async ([p, b]) => { const a = await fetch(`/api/${p}`, { method: 'POST', headers: { 'X-Tile-By': 'app:t' }, body: b }); if (!a.ok) throw new Error(await a.text()); }, [path, JSON.stringify({ name, password, ...more })]); return page; };
  const sam = await enter('Sam', 'four white tiles', 'people/start', {}); await sam.evaluate(() => fetch('/api/people', { method: 'POST', headers: { 'X-Tile-By': 'app:t' }, body: JSON.stringify({ name: 'Ana', role: 'designer', password: 'grout and sponge' }) }));
  const ana = await enter('Ana', 'grout and sponge', 'me/in', {}); await ana.evaluate(() => fetch('/api/me/password', { method: 'PUT', headers: { 'X-Tile-By': 'app:t' }, body: JSON.stringify({ now: 'grout and sponge', next: 'my own long words' }) }));
  const open = async (p: Page) => { await p.goto(`${server.url}#job=${id}`); await p.reload(); await p.getByLabel('Job name').waitFor(); }, title = (p: Page) => p.getByLabel('Job name'), units = (p: Page) => p.getByRole('combobox', { name: 'Units' });
  await open(sam); await open(ana); await sam.getByRole('note').getByText('Ana').waitFor(); await ana.getByRole('note').getByText('Sam').waitFor();

  await title(ana).fill('Star hall'); await title(ana).press('Enter'); await until(() => kept().name === 'Star hall', 'saved'); await sam.getByRole('status').getByText(/^Changed by Ana/).waitFor(); assert.equal(await title(sam).inputValue(), 'Star hall');
  if (process.env.SCREENSHOTS) await sam.screenshot({ path: join(process.env.SCREENSHOTS, 'together.png') });
  // Sam changes something else, then Ana again; Sam's Undo takes back Sam's change and not Ana's.
  await units(sam).selectOption('mm'); await until(() => kept().units === 'mm', 'units'); await ana.getByRole('status').getByText(/^Changed by Sam/).waitFor(); await title(ana).fill('Star entry'); await title(ana).press('Enter'); await until(() => kept().name === 'Star entry', 'renamed');
  await until(() => true, ''); for (let i = 0; i < 100 && await title(sam).inputValue() !== 'Star entry'; i++) await sam.waitForTimeout(50);
  await sam.getByRole('button', { name: 'Undo', exact: true }).click(); await until(() => kept().units === 'in', 'undone'); assert.equal(kept().name, 'Star entry');

  // Both change the name at once: Sam is cut off while Ana saves.
  await sam.route('**/api/jobs/**', r => r.abort()); await title(sam).fill('Sam’s hall'); await title(sam).press('Enter'); await title(ana).fill('Ana’s hall'); await title(ana).press('Enter'); await until(() => kept().name === 'Ana’s hall', 'Ana'); await sam.waitForTimeout(1000); await sam.unroute('**/api/jobs/**');
  await until(() => kept().name === 'Sam’s hall', 'Sam'); await sam.getByRole('status').getByText(/You both changed the name of the job: yours is in the job, theirs under Earlier versions/).waitFor(); assert.ok(server.store.versions(id).some(v => readJob(server.store.version(id, v.version)).name === 'Ana’s hall'), 'nothing is lost');
  await ana.getByRole('button', { name: 'Earlier versions' }).click(); await ana.getByRole('dialog', { name: 'Earlier versions' }).getByText(/before Sam changed it/).first().waitFor(); if (process.env.SCREENSHOTS) { await ana.waitForTimeout(800); await ana.screenshot({ path: join(process.env.SCREENSHOTS, 'together-versions.png') }); }
  // The assistant's change is still taken back by Undo, as before.
  const ai = new Client(server.url, 'mcp:t', null, () => keyOf(jobs)), was = await ai.read(id); await ai.write(id, writeJob({ ...readJob(was.text), notes: 'by the assistant' }), was.rev); await sam.getByRole('status').getByText(/^Changed by the assistant.*Undo brings back/).waitFor();
  await sam.getByRole('button', { name: 'Undo', exact: true }).click(); await until(() => kept().notes !== 'by the assistant', 'Undo');
  // Ana leaves, and Sam is told. The start page names who was last.
  await ana.goto('about:blank'); await sam.getByRole('note').waitFor({ state: 'detached' }); await sam.goto(server.url); await sam.getByRole('region', { name: 'Your jobs', exact: true }).getByText(/by Sam/).waitFor();
});
