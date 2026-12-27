// Things in the room, added and changed in the real app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { inches } from '../src/core/units.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('a cabinet is added at a wall, seen, changed, copied and removed', async () => {
  const page = await app();
  page.setDefaultTimeout(60000);
  await page.getByRole('button', { name: /mural wall sample/ }).click();
  await page.getByRole('button', { name: '3D view' }).click();
  const canvas = page.locator('canvas.live[data-drawn]');
  await canvas.waitFor();
  await page.getByText('In the room', { exact: true }).click();
  const before = await canvas.screenshot(), drawn = await canvas.getAttribute('data-drawn');
  await page.getByLabel('What to add').selectOption('Base cabinets');
  await page.getByRole('button', { name: 'Add at Mural wall' }).click();
  await page.waitForFunction(n => document.querySelector<HTMLElement>('canvas.live')!.dataset.drawn !== n, drawn);
  assert.notDeepEqual(await canvas.screenshot(), before);
  await type(page, 'Thing width', '60');
  await type(page, 'Thing x', '36');
  await type(page, 'Name in the room', 'Sideboard');
  await shot(page, 'things');
  await page.getByRole('button', { name: 'Copy', exact: true }).click();
  await type(page, 'Thing z', '4');
  await save(page);
  const { things } = readJob(await stored(page));
  assert.deepEqual(things.map(t => [t.id, t.name, t.at.x, t.at.z, t.size[0]]), [['base-cabinets', 'Sideboard', inches(36), 0, inches(60)], ['base-cabinets-2', 'Sideboard', inches(36), inches(4), inches(60)]]);
  await page.getByRole('button', { name: 'Remove it' }).click(); // the copy, which is the one that is open
  await save(page);
  assert.deepEqual(readJob(await stored(page)).things, [things[0]]);
});
