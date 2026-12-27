// A kitchen wall tiled from corner to corner: the room round it ends where the tile ends, by one switch in the 3D view.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { cover } from '../src/core/lay.ts';
import { newSurface, startedJob } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { app, save, shot, stored } from './browser.ts';

test('the switch puts side walls at both ends of the tile, is kept', async () => {
  let job: Job = { ...startedJob('k', 'Kitchen', 'in'), surfaces: [{ ...newSurface('wall', 'Kitchen wall', 'wall', inches(144), inches(60)), place: { x: 0, y: 0, z: inches(36), turnDeg: 0, tiltDeg: 90 } }], layers: [] }; job = cover(job, job.surfaces[0], job.materials.find(m => m.id === 'white-gloss-3x6')!, { grout: job.materials.find(m => m.type === 'grout')!.id } as never).job;
  const page = await app(); page.setDefaultTimeout(20000); await page.evaluate(t => (window as any).store('job.json', t), writeJob(job)); await page.getByRole('button', { name: /^Open/ }).first().click(); await page.getByRole('button', { name: '3D view' }).click();
  const box = page.getByLabel('Tile from corner to corner'); await box.waitFor(); assert.equal(await box.isChecked(), false); await shot(page, 'snug-off'); await box.check(); await page.waitForTimeout(800); await shot(page, 'snug-on');
  await save(page); assert.equal(readJob(await stored(page)).room!.snug, true); await box.uncheck(); await save(page); assert.equal(readJob(await stored(page)).room!.snug, undefined);
});
