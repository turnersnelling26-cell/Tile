// Sign-in in the real app: the owner turns it on and adds a designer, who chooses their own password; being signed out in the middle of work loses nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { readJob, writeJob } from '../src/core/job.ts';
import { newJob } from '../src/core/starter.ts';
import { Eyes } from '../server/eyes.ts';
import { keyOf } from '../server/people.ts';
import { startServer } from '../server/server.ts';
import { dist, ending, jobs } from './home.ts';

test('turn it on, add a designer, sign in as them, and go on after being signed out', async () => {
  const server = await startServer({ port: 0, jobs, dist, version: 'v' }), browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' })); ending.push(() => server.close(), () => browser.close());
  server.store.create(writeJob({ ...newJob('lake', 'Lake bath', 'in'), client: 'Ortiz' }), 'app:9');
  const open = async (width = 1440, height = 900) => { const page = await (await browser.newContext({ viewport: { width, height } })).newPage(); page.setDefaultTimeout(60000); page.on('pageerror', e => { throw e; }); page.on('dialog', d => void d.accept()); await page.goto(server.url); return page; };
  const own = await open(), other = await open(), part = own.getByRole('region', { name: 'People', exact: true }), shot = async (page: typeof own, name: string) => { if (process.env.SCREENSHOTS) await page.screenshot({ path: join(process.env.SCREENSHOTS, name + '.png') }); };
  await other.getByText('What are you tiling?').waitFor();
  await part.getByText('Anybody at this PC can open Ceramic Studio.').waitFor(); await part.getByRole('button', { name: 'Turn on sign-in' }).click(); const form = part.locator('form');
  await form.getByLabel('Your name').fill('Sam Lee'); await form.getByLabel('Your password').fill('short'); await form.getByRole('button', { name: 'Turn on sign-in' }).click(); await part.getByText(/at least 10 characters\. A few words are/).first().waitFor();
  await form.getByLabel('Your password').fill('four white tiles'); await form.getByRole('button', { name: 'Turn on sign-in' }).click(); await part.getByText('Sign-in is on for one person.').waitFor();
  // The other window is asked who it is, by itself, and shows nothing of the jobs.
  const door = other.getByRole('dialog', { name: 'Sign in' }); await door.waitFor(); await other.keyboard.press('Escape'); await other.keyboard.press('Escape'); assert.ok(await door.isVisible());

  await part.getByLabel('Name', { exact: true }).fill('Ana Ruiz'); await part.getByLabel('First password').fill('grout and sponge'); await part.getByRole('button', { name: 'Add', exact: true }).click(); await part.getByText(/Ana Ruiz can sign in now/).waitFor(); await part.scrollIntoViewIfNeeded(); await shot(own, 'people-owner');
  await other.reload(); await door.waitFor(); await shot(other, 'people-door');
  await door.getByLabel('Name').fill('Ana Ruiz'); await door.getByLabel('Password').fill('not this one'); await door.getByRole('button', { name: 'Sign in' }).click(); await door.getByText('That name and password do not go together.').waitFor();
  await door.getByLabel('Password').fill('grout and sponge'); await door.getByRole('button', { name: 'Sign in' }).click(); const first = other.getByRole('dialog', { name: 'Choose your password' });
  await first.getByText('Welcome, Ana Ruiz').waitFor(); await shot(other, 'people-first'); await first.getByLabel('Your new password').fill('my own long words'); await first.getByRole('button', { name: 'Save and go on' }).click();
  const list = other.getByRole('region', { name: 'Your jobs', exact: true }); await list.getByText('Lake bath').waitFor(); assert.equal(await other.getByRole('button', { name: /off this list/ }).count(), 0); assert.equal(await other.getByRole('region', { name: 'People', exact: true }).count(), 0);
  assert.equal(await own.getByRole('button', { name: 'Take Lake bath off this list' }).count(), 1);

  // The owner gives a new password while Ana works: she signs in again, over her own work, and it is saved.
  await list.getByRole('button', { name: /Lake bath/ }).first().click(); const title = other.getByLabel('Job name'); await title.waitFor();
  await part.getByRole('button', { name: 'New password' }).click(); await part.getByLabel('New password for Ana Ruiz').fill('bucket of thinset'); await part.getByRole('button', { name: 'Give it' }).click(); await part.getByText(/Tell Ana Ruiz the new password/).waitFor();
  const again = other.getByRole('dialog', { name: 'Sign in' }); await again.getByText(/Your work is still here/).waitFor(); await again.getByLabel('Name').fill('ana ruiz'); await again.getByLabel('Password').fill('bucket of thinset'); await again.getByRole('button', { name: 'Sign in' }).click();
  await first.getByLabel('Your new password').fill('my second long words'); await first.getByRole('button', { name: 'Save and go on' }).click(); await first.waitFor({ state: 'detached' });
  await title.fill('Lake shower'); await title.press('Enter'); for (let i = 0; i < 100 && readJob(server.store.read('lake').text).name !== 'Lake shower'; i++) await other.waitForTimeout(100); assert.equal(readJob(server.store.read('lake').text).name, 'Lake shower');

  // Pictures for the assistant are still made, in a browser without a person.
  const eyes = new Eyes(server.url, () => keyOf(jobs)); ending.push(() => eyes.close()); const sheet = await eyes.sheet([{ jpeg: Buffer.from(await other.screenshot({ type: 'jpeg' })), title: 'a' }], { width: 100, height: 80 }, 1); assert.ok(sheet.length > 500);
  await own.getByRole('button', { name: 'Sam Lee' }).click(); await shot(own, 'people-me'); await own.getByRole('button', { name: 'Sign out' }).click(); await own.getByRole('dialog', { name: 'Sign in' }).waitFor(); assert.equal(await own.getByText('Lake').count(), 0);
  const phone = await open(390, 844); await phone.getByRole('dialog', { name: 'Sign in' }).waitFor(); assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= 390)); await shot(phone, 'people-phone');
});
