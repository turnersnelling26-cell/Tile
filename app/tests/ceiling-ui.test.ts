// A tiled ceiling in the real app: ticked and sloped in the shower form, and its joists turned under Cutting.
import test from 'node:test';
import assert from 'node:assert/strict';
import { assemble, startBuild } from '../src/core/assembly.ts';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { decideCorners } from '../src/core/sides.ts';
import { newField } from '../src/core/starter.ts';
import { isCeiling, toRoom } from '../src/core/surface.ts';
import { inches } from '../src/core/units.ts';
import { boardsOf } from '../src/install/boardSheet.ts';
import { catalog } from '../server/catalog.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('the ceiling of a shower is ticked in its form, and boarded on joists', async () => {
  const page = await app({ viewport: { width: 1440, height: 1000 } }); page.setDefaultTimeout(60000);
  await page.getByRole('region', { name: 'Start a job' }).getByRole('button', { name: /^Shower/ }).click();
  const form = page.getByRole('form', { name: 'Shower' }), tick = form.getByLabel('Tile the ceiling'); assert.equal(await tick.isChecked(), false);
  await tick.check(); await form.getByLabel('Ceiling', { exact: true }).selectOption('back'); assert.equal(await form.getByLabel('Ceiling fall').inputValue(), '2 in'); await page.waitForTimeout(400); await shot(page, 'ceiling-form');
  await form.getByRole('button', { name: /^Add \d+ surfaces$/ }).click(); await save(page);
  const job = readJob(await stored(page)), c = job.surfaces.find(isCeiling)!; assert.ok(c); const z = c.outline.map(p => toRoom(c, p)[2]); assert.ok(Math.abs(Math.max(...z) - Math.min(...z) - inches(41 / 6)) < 0.1);
  // Tiled and boarded, then opened again.
  const laid: Job = { ...job, layers: job.surfaces.map((s, i) => newField(`l${i}`, 'Field tile', s.id)) }, built = assemble({ ...laid, surfaces: decideCorners(laid) }, catalog(), { ...startBuild(laid), system: 'schluter', walls: 'studs' }).job;
  await page.evaluate(t => (window as any).store('job.json', t), writeJob(built)); await page.reload(); await page.getByRole('button', { name: 'Open a job file' }).click();
  await page.getByRole('navigation').getByRole('button', { name: 'Cutting', exact: true }).click();
  const face = page.locator(`[data-face="${c.id}"]`); await face.scrollIntoViewIfNeeded(); await face.getByText('Seen from below, looking up').waitFor(); await shot(page, 'ceiling-boards');
  await face.getByLabel(`Joists of ${c.name}`).selectOption('up'); await type(page, `First joist of ${c.name}`, '10 in'); await save(page);
  const x = boardsOf(readJob(await stored(page))).flatMap(p => p.surfaces).find(x => x.surface.id === c.id)!; assert.equal(x.joists, 'across'); assert.ok(Math.abs(x.studs[0] - inches(10)) < 0.1); await shot(page, 'ceiling-boards-turned');
});
