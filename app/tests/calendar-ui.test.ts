// The calendar over all jobs in the real app with a jobs folder: two jobs on the same days, one moved with a press and put back, a day off that moves the work, and the file for a phone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { startServer } from '../server/server.ts';
import { booked, clashes } from '../src/core/calendar.ts';
import { dateAt, dayWords, newPlan, TASK_WORDS, tasksOf, withTime } from '../src/core/days.ts';
import { readJob, writeJob, type Job, type WorkPlan } from '../src/core/job.ts';
import { today } from '../src/ui/today.ts';
import { readUsual } from '../src/core/price.ts';
import { dist, ending, jobs } from './home.ts';

const read = (n: string) => readJob(readFileSync(new URL(`../samples/${n}.json`, import.meta.url), 'utf8'));
function made(sample: string, id: string, name: string, client: string, start: string | null, share: number): Job {
  const job = read(sample); let plan: WorkPlan = { ...newPlan(), start }; for (const [task, amount] of tasksOf(job)) plan = withTime(plan, task, TASK_WORDS[task].by === 'area' ? amount! / share : TASK_WORDS[task].by === 'clock' ? 24 : 5);
  return { ...job, id, name, client, plan };
}
test('the calendar of all jobs', async () => {
  const server = await startServer({ port: 0, jobs, dist, version: 'test' }), { url } = server, browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' })); ending.push(async () => { await browser.close(); await server.close(); });
  const send = async (job: Job) => assert.ok((await fetch(`${url}api/jobs`, { method: 'POST', body: writeJob(job), headers: { 'X-Tile-By': 'app:test' } })).ok), kept = async (id: string) => readJob(await (await fetch(`${url}api/jobs/${id}`)).text());
  const now = today(), monday = dateAt(now, 8 - (new Date(`${now}T00:00:00Z`).getUTCDay() || 7)); // the next one
  await send(made('walk-in-shower', 'smith', 'Smith shower', 'Ann Smith', monday, 1.5)); await send(made('kitchen-backsplash', 'lane', 'Lane kitchen', 'Joe Lane', dateAt(monday, 2), 1)); await send(made('entryway', 'ortiz', 'Ortiz entry', '', null, 2)); await send({ ...read('mural-wall'), id: 'idea', name: 'Mural idea', plan: undefined });
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(), shot = (n: string) => process.env.SCREENSHOTS ? page.screenshot({ path: join(process.env.SCREENSHOTS, `${n}.png`) }) : null; page.setDefaultTimeout(60000); const broke: string[] = []; page.on('pageerror', e => broke.push(e.message));
  await page.goto(url); await page.getByRole('button', { name: 'Calendar of all jobs' }).click(); const cal = page.getByRole('dialog', { name: 'Calendar' }), side = cal.getByRole('complementary'), told = cal.locator('footer');
  await cal.locator('.bar', { hasText: 'Smith shower' }).first().waitFor(); assert.ok(await cal.locator('.bar.dries').count() > 0, 'days on which something dries are seen'); await side.getByRole('heading', { name: 'Two places at once' }).waitFor(); await side.getByText('Without a work plan, and not agreed to yet: Mural idea.').waitFor(); await shot('cal-1');
  // Free days are shown first; choosing one moves the kitchen out of the way, and Undo puts it back.
  const was = (await kept('lane')).plan!.start; await side.getByRole('button', { name: 'Find another day for Lane kitchen' }).first().click(); await told.getByText('Lane kitchen could begin on:').waitFor(); assert.equal((await kept('lane')).plan!.start, dateAt(monday, 2), 'looking moves nothing'); await shot('cal-free'); await told.getByRole('button', { name: /, done / }).first().click(); await told.getByText(/^Lane kitchen now begins on/).waitFor(); await side.getByRole('heading', { name: 'Two places at once' }).waitFor({ state: 'detached' });
  const [a, b] = [booked(await kept('smith'))!, booked(await kept('lane'))!]; assert.notEqual(b.start, was); assert.deepEqual(clashes([a, b], 1, now), []); await told.getByRole('button', { name: 'Undo' }).click(); await told.getByText('Put back as it was.').waitFor(); assert.equal((await kept('lane')).plan!.start, was);
  await side.getByRole('button', { name: 'Find another day for Lane kitchen' }).first().click(); await told.getByText('Lane kitchen could begin on:').waitFor(); assert.equal((await kept('lane')).plan!.start, dateAt(monday, 2), 'looking moves nothing'); await shot('cal-free'); await told.getByRole('button', { name: /, done / }).first().click(); await told.getByText(/^Lane kitchen now begins on/).waitFor();
  // The job without a first day gets the first one that is free.
  await side.locator('li', { hasText: 'Ortiz entry' }).getByRole('button', { name: 'Find free days' }).click(); await told.getByRole('button', { name: /, done / }).first().click(); await told.getByText(/^Ortiz entry now begins on/).waitFor(); const all = [a, booked(await kept('lane'))!, booked(await kept('ortiz'))!]; assert.ok(all[2].first); assert.deepEqual(clashes(all, 1, now), []);
  // A day off in the middle of the shower: nobody is there then, and it is kept for later jobs.
  const day = a.days.find(d => d.crew && d.date > a.first!)!.date; await cal.getByRole('button', { name: dayWords(day), exact: true }).click({ position: { x: 14, y: 14 } }); await side.getByRole('region', { name: 'This day' }).getByText('Smith shower').waitFor(); await shot('cal-2'); await side.getByRole('button', { name: 'Make it a day off' }).click(); await told.getByText(/^Nobody works then\. [^]*Smith shower is done on [^]* instead of /).waitFor();
  const after = await kept('smith'); assert.deepEqual(after.plan!.off, [day]); assert.ok(booked(after)!.days.every(d => d.date !== day)); assert.deepEqual(readUsual(await (await fetch(`${url}api/shared/usual`)).text()).calendar, { off: [day], crews: 1 }); await cal.getByRole('button', { name: `${dayWords(day)}, day off` }).waitFor(); await shot('cal-3');
  // Undo of the day off leaves the number of crews, changed since, as it is.
  const crews = side.getByLabel('Crews that work at once'); await crews.fill('3'); await crews.blur(); const said = async () => readUsual(await (await fetch(`${url}api/shared/usual`)).text()).calendar; for (let n = 0; n < 50 && (await said())?.crews !== 3; n++) await page.waitForTimeout(100); await told.getByRole('button', { name: 'Undo' }).click(); await told.getByText('Put back as it was.').waitFor(); assert.deepEqual(await said(), { off: [], crews: 3 }); assert.ok(!('off' in (await kept('smith')).plan!)); await crews.fill('1'); await crews.blur(); for (let n = 0; n < 50 && (await said())?.crews !== 1; n++) await page.waitForTimeout(100);
  // By keyboard: one stop for all days, arrows between them, Esc back to where one came from.
  const at = cal.locator(`[data-day="${day}"]`); await at.focus(); await page.keyboard.press('ArrowRight'); await cal.locator(`[data-day="${dateAt(day, 1)}"]:focus`).waitFor(); assert.equal(await cal.locator('.day[tabindex="0"]').count(), 1); await side.getByLabel('Away from').press('Escape'); assert.ok(await cal.isVisible(), 'Esc in a date box stays here'); await at.focus(); await page.keyboard.press('Escape'); await cal.waitFor({ state: 'detached' }); assert.ok(await page.getByRole('button', { name: 'Calendar of all jobs' }).evaluate(e => e === document.activeElement)); await page.getByRole('button', { name: 'Calendar of all jobs' }).click(); await cal.locator('.bar').first().waitFor();
  const file = page.waitForEvent('download'); await cal.getByRole('button', { name: 'Save for my phone (.ics)' }).click(); const text = await readFile(await (await file).path(), 'utf8'); assert.match(text, /SUMMARY:Smith shower: /); assert.match(text, /UID:smith-work-1@tile/);
  await page.emulateMedia({ colorScheme: 'dark' }); await shot('cal-dark'); await page.emulateMedia({ colorScheme: 'light' }); await page.setViewportSize({ width: 390, height: 844 }); await shot('cal-phone'); assert.ok(await cal.evaluate(e => e.scrollWidth <= e.clientWidth), 'nothing is off to the side on a phone');
  await page.setViewportSize({ width: 1024, height: 700 }); await shot('cal-small'); await side.getByRole('button', { name: 'Smith shower' }).first().click(); await cal.waitFor({ state: 'detached' }); await page.getByRole('navigation', { name: 'Show as' }).getByRole('button', { name: 'Install', exact: true }).click();
  // Seen from one job: its work plan says where the crew is on those days, and takes the first free one.
  await page.getByRole('button', { name: /^Work plan/ }).first().click(); const mine = page.getByRole('region', { name: 'How you work' }), lane = booked(await kept('lane'))!.first!; await mine.getByLabel('First day').fill(lane); await mine.getByLabel('First day').blur(); await mine.getByText(/you are at [^.]*Lane kitchen/).first().waitFor(); await shot('cal-job');
  await mine.getByRole('button', { name: 'Take the first free day' }).click(); await mine.getByText(/you are at/).first().waitFor({ state: 'detached' }); assert.deepEqual(broke, []);
});
