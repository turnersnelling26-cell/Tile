// The tile run to the rim of the chosen tub, and pipes moved to suit the tile, on the fixtures screen of the real app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { narrowPieces } from '../src/core/checks.ts';
import { readJob, writeJob } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { buildSpace, newShape } from '../src/core/spaces.ts';
import { toRoom } from '../src/core/surface.ts';
import { startedJob } from '../src/core/starter.ts';
import { cutHole, newThing } from '../src/core/things.ts';
import { layTile } from '../server/tools.ts';
import { overRim } from '../src/install/torim.ts';
import { app, save, shot, stored } from './browser.ts';

test('the tile goes to the rim and the pipes to the tile, each when it is ticked', async () => {
  const blank = startedJob('tub', 'Tub', 'in'); let job = layTile({ ...blank, surfaces: buildSpace({ name: 'Tub', place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: newShape('tub', 'in') }).surfaces }, { surfaces: 'walls', tile: 'charcoal-matte-12x24' }).job;
  const wall = job.surfaces.find(s => /left wall/.test(s.name))!, red = (j: typeof job) => narrowPieces(j, layoutSurface(j, wall.id)).length, low = newThing(job, 'tub'); job = { ...job, things: [low] };
  // A valve where its hole leaves a narrow piece.
  const valve = newThing(job, 'shower-valve', wall); for (let up = 0; up < 300; up += 10) { const t = { ...valve, at: { ...valve.at, z: valve.at.z + up } }, next = { ...job, things: [low, t] }, cut = { ...next, surfaces: cutHole(next, t) }; if (red(cut)) { job = cut; break; } }
  assert.ok(red(job));
  const page = await app(); page.setDefaultTimeout(60000);
  await page.evaluate(t => (window as any).store('job.json', t), writeJob(job)); await page.getByRole('button', { name: 'Open a job file' }).click();
  await page.getByRole('navigation').getByRole('button', { name: 'Materials', exact: true }).click(); await page.getByRole('button', { name: 'Choose fixtures and glass' }).click(); await page.locator('[data-slot="valve"]').waitFor();
  await page.locator('[data-slot="tub"]').getByRole('button', { name: 'Swap' }).click(); await page.locator('[data-slot="tub"] .tray button', { hasText: /Princeton/ }).first().click();
  const rim = page.getByLabel(/Run the tile down to the rim/), pipes = page.getByLabel(/Move the pipes to suit the tile/); await page.getByText(/of wall stays bare/).waitFor(); await rim.scrollIntoViewIfNeeded(); await shot(page, 'pipes');
  await rim.check(); await page.getByText(/of wall stays bare/).waitFor({ state: 'detached' }); assert.equal(await page.getByText(/and the tile starts 20 in above the floor/).count(), 0); await pipes.check(); await shot(page, 'pipes-ticked');
  await page.getByRole('button', { name: 'Put them all into the job' }).click(); await page.getByRole('button', { name: 'Change the fixtures' }).waitFor(); await save(page);
  const now = readJob(await stored(page)); assert.equal(red(now), 0); assert.equal(overRim(now), null); const foot = (s: typeof wall) => Math.min(...s.outline.map(p => toRoom(s, p)[2])), lower = now.surfaces.find(s => s.id === wall.id)!;
  assert.ok(foot(lower) < foot(wall) - 50, 'the tile goes further down in the room'); assert.equal(Math.min(...lower.outline.map(p => p[1])), 0, 'and heights on the wall count from there');
  await page.setViewportSize({ width: 1024, height: 700 }); await page.emulateMedia({ colorScheme: 'dark' }); await page.getByRole('button', { name: 'Change the fixtures' }).click(); await page.locator('[data-slot="valve"]').waitFor(); assert.equal(await rim.count(), 0); assert.equal(await pipes.count(), 0); await shot(page, 'pipes-dark');
});
