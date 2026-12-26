// The saw list on the Cutting screen: every cut by size, ticked off, kept on the device and never in the job.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { benchCount, benchOf, benchWords } from '../src/install/bench.ts';
import { app, shot } from './browser.ts';
import { laid } from './houseJob.ts';

const sample = (name: string) => readJob(readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8'));
const open = async (job: Job, options = {}) => { const page = await app(options); await page.evaluate(t => (window as any).store('job.json', t), writeJob(job)); await page.getByRole('button', { name: 'Open a job file' }).click(); await page.getByRole('navigation').getByRole('button', { name: 'Cutting', exact: true }).click(); await page.getByRole('region', { name: 'Saw list' }).waitFor(); return page; };

test('every cut piece is on the list once, and notches that are alike share a line', () => {
  const job = sample('walk-in-shower'), bench = benchOf(job), cut = job.surfaces.reduce((n, s) => n + layoutSurface(job, s.id).layers.filter(l => l.layer.type === 'field' && !l.sheets).reduce((k, l) => k + l.pieces.filter(p => p.cut).length, 0), 0);
  assert.equal(benchCount(bench), cut); const lines = bench.flatMap(t => t.lines); assert.equal(new Set(lines.map(l => l.id)).size, lines.length); assert.ok(lines.some(l => l.cut), 'some need a picture');
  assert.match(benchWords(bench[0].lines[0]), /^(To length|To width|Straight across): .+ in, \d+ pieces? \(\d+-\d+/);
});

test('lines are ticked off, stay so after the app is opened again, and open again when the drawing changes', async () => {
  const job = laid(), page = await open(job), list = page.getByRole('region', { name: 'Saw list' }), lines = benchOf(job)[0].lines; await list.scrollIntoViewIfNeeded(); await shot(page, 'saw-list');
  const boxes = list.locator('li input'); assert.equal(await boxes.count(), lines.length); await boxes.nth(0).check(); await boxes.nth(4).check(); await list.getByText(`2 of ${lines.length}`).waitFor();
  await list.locator('.saw-cards').scrollIntoViewIfNeeded(); await list.locator('.saw-cards input').first().check(); await shot(page, 'saw-cards');
  await list.getByLabel('Only what is still to cut').check(); assert.equal(await boxes.count(), lines.length - 3); await list.getByLabel('Only what is still to cut').uncheck();
  assert.ok(await page.getByRole('button', { name: 'Save', exact: true }).isDisabled(), 'the job itself is not changed');
  await page.getByRole('navigation').getByRole('button', { name: 'Drawing', exact: true }).click(); await page.getByRole('navigation').getByRole('button', { name: 'Cutting', exact: true }).click(); await list.getByText(`3 of ${lines.length}`).waitFor();
  const now = benchOf({ ...job, layers: job.layers.map(l => l.type === 'field' ? { ...l, origin: [l.origin[0] + 20, l.origin[1]] } : l) }).flatMap(t => t.lines.map(l => l.id)); assert.ok(!now.includes(lines[0].id));
  await list.getByRole('button', { name: 'Start over' }).click(); await list.getByText(`0 of ${lines.length}`).waitFor();
});

test('on a phone and in the dark nothing is wider than the page', async () => {
  const page = await open(sample('marble-bathroom'), { viewport: { width: 390, height: 844 }, colorScheme: 'dark' }), list = page.getByRole('region', { name: 'Saw list' }); await list.scrollIntoViewIfNeeded(); await shot(page, 'saw-phone');
  assert.ok(await list.evaluate(e => [...e.querySelectorAll('*')].every(x => x.getBoundingClientRect().right <= innerWidth + 1)));
});
