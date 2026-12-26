// The switch that furnishes the room round a job, and its furniture made part of the job, in the real app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readJob } from '../src/core/job.ts';
import { newJob, newSurface } from '../src/core/starter.ts';
import { lookOf } from '../src/view/shell.ts';
import { save, shot, stored } from './browser.ts';
import { open3d } from './room.ts';

test('the room is furnished by a switch, and its furniture can be put into the job to move it', async () => {
  const job = readJob(readFileSync(new URL('../samples/marble-bathroom.json', import.meta.url), 'utf8')), { furnished: _, ...room } = lookOf(job), page = await open3d({ ...job, room }), now = async () => { await save(page); return readJob(await stored(page)); };
  const box = page.getByRole('checkbox', { name: 'Furnish the room' }); assert.equal(await box.isChecked(), false);
  await box.check(); const with_ = await now(); assert.equal(with_.room!.furnished, true); assert.equal(with_.things.length, job.things.length, 'nothing is added to the job');
  await page.getByRole('group', { name: 'Views' }).getByRole('button', { name: 'From the door', exact: true }).click(); await shot(page, 'stage');
  await page.getByText('In the room', { exact: true }).click(); await page.getByRole('button', { name: 'Put the furniture on this list' }).click();
  const own = await now(); assert.equal(own.room!.furnished, undefined); assert.ok(['vanity', 'mirror', 'toilet', 'towel'].every(k => own.things.some(t => t.kind === k))); assert.equal(await box.isChecked(), false);
  await page.getByText('Vanity with basin and faucet', { exact: true }).first().click(); await shot(page, 'stage-list');
  await page.setViewportSize({ width: 1024, height: 700 }); await page.getByRole('button', { name: 'Theme' }).click({ timeout: 1500 }).catch(() => {}); await shot(page, 'stage-small');
});

test('a patio gets its table, chairs and pots with one press, and they say that tile runs on under them', async () => {
  const job = newJob('p', 'P', 'in'); job.surfaces = [{ ...newSurface('patio', 'Patio', 'floor', 5500, 4000), outdoors: true }]; const page = await open3d(job), now = async () => { await save(page); return readJob(await stored(page)); };
  await page.getByText('In the room', { exact: true }).click(); const add = page.getByRole('button', { name: 'Put a table, chairs and pots out here' }); await add.click();
  assert.deepEqual((await now()).things.map(t => t.kind), ['patio-table', 'planter', 'planter']); assert.equal(await add.count(), 0);
  await page.getByText('Patio table with four chairs', { exact: true }).first().click(); await page.getByText('the tile runs on under it and is counted').waitFor(); await shot(page, 'stage-patio');
});
