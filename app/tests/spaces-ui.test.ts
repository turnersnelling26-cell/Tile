// Adding a space in the real app: measurements typed, seen in 3D, built, and undone in one step.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { inches } from '../src/core/units.ts';
import { app, save, shot, stored, type } from './browser.ts';

const button = (page: Awaited<ReturnType<typeof app>>, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });

test('a fireplace is typed in, seen in 3D while typing, built and undone', async () => {
  const page = await app();
  page.setDefaultTimeout(60000);
  await page.getByLabel('Job name').fill('Den');
  await button(page, 'Create job').click();
  await button(page, 'Add another space').click();
  await page.locator('canvas.live[data-drawn]').waitFor();
  for (const [kind, words] of [['room', 'Room or entryway'], ['tub', 'Tub surround'], ['steps', 'Steps'], ['block', 'Panel, column or island'], ['fireplace', 'Fireplace']]) {
    await page.getByLabel('Space kind').selectOption(kind);
    assert.equal(await page.getByLabel('Space name').inputValue(), words, 'the name follows the kind until the user gives one');
    await button(page, /^Add \d+ surfaces?$/).waitFor();
  }
  const drawn = () => page.locator('canvas.live').getAttribute('data-drawn').then(Number), before = await drawn();
  await type(page, 'Stands out', '16');
  await type(page, 'Firebox depth', '4');
  await type(page, 'Hearth height', '8');
  await page.waitForFunction(n => Number(document.querySelector<HTMLElement>('canvas.live')!.dataset.drawn) > n, before);
  await page.getByText(/The app does not check heat/).waitFor();
  await type(page, 'Firebox height', '70');
  await page.getByRole('alert').getByText('The firebox opening is higher than the tile.').waitFor();
  assert.ok(await button(page, 'Add 0 surfaces').isDisabled());
  await type(page, 'Firebox height', '30');
  await page.waitForTimeout(300);
  await shot(page, 'space-fireplace');
  await button(page, 'Add 10 surfaces').click();
  await button(page, 'Add field tile').click();
  await page.locator('path.tiles').waitFor({ state: 'attached' });
  await save(page);
  const job = readJob(await stored(page));
  assert.equal(job.surfaces.length, 10);
  // The hearth is as wide as the fireplace, so the front starts on top of it.
  assert.equal(job.surfaces[0].place.z, inches(8));
  assert.deepEqual(job.surfaces[0].openings[0].outline[2], [inches(48), inches(30)]);
  await button(page, 'Undo').click(); await button(page, 'Undo').click();
  await page.getByText('Add a surface to start').waitFor();
});

test('a backsplash with an outlet, and walls round a floor that was drawn', async () => {
  const page = await app();
  page.setDefaultTimeout(60000);
  await page.getByLabel('Job name').fill('House');
  await button(page, 'Create job').click();
  await button(page, 'Add another space').click();
  await type(page, 'On the left wall', '25');
  await page.getByLabel('Another height behind the range or sink').check();
  await button(page, 'Add outlet or switch').click();
  await page.getByLabel('Opening 1 wall').selectOption('left');
  await type(page, 'Opening 1 from left', '24');
  await page.getByRole('alert').getByText(/Outlet runs past the end of the left wall/).waitFor();
  await type(page, 'Opening 1 from left', '10');
  await page.waitForTimeout(300);
  await shot(page, 'space-backsplash');
  await button(page, 'Add 2 surfaces').click();
  // Another space starts clear of this one.
  await button(page, 'Add a surface or space').click(); await button(page, 'Add another space').click();
  await page.getByLabel('Space kind').selectOption('room');
  assert.notEqual(await page.getByLabel('Space x').inputValue(), '0 in');
  await button(page, 'Add 1 surface').click();
  await button(page, 'Add walls round it').click();
  await page.getByText('Added 4 walls.').waitFor();
  await button(page, 'Add walls round it').click();
  await page.getByText('Every side of this floor has a wall already.').waitFor();
  await button(page, 'Add a surface or space').click(); await button(page, 'Add shower').click();
  await page.locator('canvas.live[data-drawn]').waitFor();
  await page.waitForTimeout(500);
  await shot(page, 'space-shower');
  await button(page, 'Cancel').click();
  await button(page, '3D view').click();
  await page.locator('canvas.live[data-drawn]').waitFor();
  await page.waitForTimeout(500);
  await shot(page, 'space-room');
  await save(page);
  assert.equal(readJob(await stored(page)).surfaces.length, 7);
});
