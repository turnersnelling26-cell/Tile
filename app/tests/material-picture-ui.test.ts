// The chosen material as a large picture, what is not checked said once and ticked off, the room on the front of a presentation, and pictures on the cards of jobs nobody opened here.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { chromium } from 'playwright-core';
import { readJob, writeJob } from '../src/core/job.ts';
import { startServer } from '../server/server.ts';
import { dist, ending, jobs } from './home.ts';

const sample = (name: string) => readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8');
const server = await startServer({ port: 0, jobs, dist, version: 'v' }), browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' }));
ending.push(() => server.close(), () => browser.close());
const open = async (width = 1440, height = 900) => { const page = await (await browser.newContext({ viewport: { width, height } })).newPage(); page.setDefaultTimeout(60000); page.on('pageerror', e => { throw e; }); await page.goto(server.url); return page; };

test('a material is shown large, unchecked ones are counted once and ticked off, and the presentation opens with the room', async () => {
  const page = await open(), step = (name: string) => page.getByRole('navigation').getByRole('button', { name, exact: true }).click();
  await page.getByRole('button', { name: 'Open the kitchen backsplash' }).click(); await step('Materials');
  const picture = page.locator('figure.likeness'); await picture.getByText(/not the maker’s picture/).waitFor(); await picture.locator('.lit[data-lit] img').waitFor();
  assert.ok((await picture.boundingBox())!.width > 400);
  assert.equal(await page.getByText('Not checked', { exact: true }).count(), 0);
  await page.locator('section[aria-label=Material]').evaluate(s => { s.scrollTop = 500; }); assert.ok((await picture.boundingBox())!.y >= 40, 'it stays in sight');
  const line = page.getByRole('group', { name: 'Not checked yet' }); await line.getByText('None of the 7 checked yet').waitFor();
  await step('Buying list'); assert.equal(await page.getByRole('checkbox', { name: /^I checked/ }).count(), 0);
  await line.getByRole('button', { name: 'Check them off' }).click(); await page.getByRole('checkbox', { name: 'I checked White gloss 3 x 6 against the real product' }).click();
  await line.getByText('6 of 7 not checked yet').waitFor();
  await step('Client'); await page.frameLocator('iframe[title=Presentation]').locator('.cover + figure img').waitFor();
  await page.getByRole('button', { name: 'Keep it in the job' }).click(); await page.getByLabel('Picture name').waitFor();
});

test('a job that was never opened here gets a picture on its card, once', async () => {
  const id = server.store.create(writeJob({ ...readJob(sample('entryway')), id: 'hall', name: 'Hall' }), 'mcp:test').id; assert.equal(server.store.picture(id), null);
  const page = await open(), card = page.getByRole('region', { name: 'Your jobs' }).getByRole('button', { name: /^Hall/ }); await card.locator('img').waitFor();
  for (let i = 0; i < 100 && !server.store.picture(id); i++) await new Promise(d => setTimeout(d, 100));
  const made = server.store.list().find(j => j.id === id)!.picture; assert.ok(made);
  await page.reload(); await card.locator('img').waitFor(); await page.waitForTimeout(1500); assert.equal(server.store.list().find(j => j.id === id)!.picture, made, 'it is not drawn again');
});
