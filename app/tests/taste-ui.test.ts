// What the program learned from customers, on the start page of the real app: every answer that is used can be seen, left out and switched off.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { chromium, type Browser } from 'playwright-core';
import { addChoice } from '../src/core/choices.ts';
import { readJob, writeJob } from '../src/core/job.ts';
import { withAnswer, withSaid } from '../src/core/said.ts';
import { readLearning } from '../src/core/taste.ts';
import { startServer, type Running } from '../server/server.ts';
import { dist, ending, jobs } from './home.ts';

let server: Running, browser: Browser;
before(async () => {
  server = await startServer({ port: 0, jobs, dist, version: 'v' });
  browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' }));
  ending.push(() => server.close(), () => browser.close());
});

test('the answers of customers are listed, one job is left out, and learning is switched off', async () => {
  let job = addChoice(readJob(readFileSync(new URL('../samples/green-kitchen.json', import.meta.url), 'utf8')), 'Quieter'); const [one, two] = job.choices!.map(c => c.id);
  job = withSaid(withAnswer(withAnswer(job, one, 'love', '2026-12-27'), two, 'no', '2026-12-27'), one, { about: ['color'], note: 'Exactly our green' }); server.store.create(writeJob({ ...job, name: 'Kitchen on the lake' }), 'app:9');
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(), part = page.getByRole('region', { name: 'What customers liked' }); page.setDefaultTimeout(60000); page.on('pageerror', e => { throw e; });
  const shot = async (name: string) => { if (process.env.SCREENSHOTS) { await part.scrollIntoViewIfNeeded(); await page.screenshot({ path: join(process.env.SCREENSHOTS, name + '.png') }); } };
  await page.goto(server.url); await part.getByRole('button', { name: 'What it learned' }).click(); await part.getByText('Exactly our green').waitFor(); await part.getByText('2 answers from 1 job in use.').waitFor(); await shot('taste-open');
  const learn = async () => { const { text } = server.store.shared('learning'); return text === null ? null : readLearning(text); }, until = async (yes: (l: Awaited<ReturnType<typeof learn>>) => boolean) => { for (let i = 0; i < 100 && !yes(await learn()); i++) await page.waitForTimeout(50); assert.ok(yes(await learn())); };
  await part.getByRole('button', { name: 'Leave out the answers of Kitchen on the lake' }).click(); await part.getByText('0 answers from 0 jobs in use.').waitFor(); await until(l => l?.forgotten.length === 1); await shot('taste-left-out');
  await part.getByRole('button', { name: 'Use the answers of Kitchen on the lake again' }).click(); await part.getByText('Exactly our green').waitFor(); await until(l => l?.forgotten.length === 0);
  await part.getByLabel('Learn from what my customers say').uncheck(); await part.getByText('New designs do not look at what customers said before.').waitFor(); await until(l => l?.on === false);
  await page.setViewportSize({ width: 390, height: 844 }); await shot('taste-phone'); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
});
