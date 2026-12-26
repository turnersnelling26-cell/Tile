import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob, writeJob, type FieldLayer, type Layer } from '../src/core/job.ts';
import { inches } from '../src/core/units.ts';
import { backsplash } from '../samples/kitchen-backsplash.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('a job entered by hand saves, and reopens identically', async () => {
  const page = await app();
  await page.getByLabel('Job name').fill('Test Kitchen');
  await page.getByRole('button', { name: 'Create job' }).click();
  await page.getByRole('button', { name: 'Add rectangle' }).click();
  await type(page, 'Corner 2 across', `10'`);
  await type(page, 'Corner 3 across', '120 1/8');
  await type(page, 'Corner 3 up', '18.25');
  await type(page, 'Corner 4 up', '457.2 mm');
  await page.getByRole('button', { name: 'Add opening' }).click();
  await page.locator('summary', { hasText: 'Opening 1' }).click();
  await type(page, 'Opening from left', '14 1/2');
  await type(page, 'Opening from bottom', '7');
  await page.getByRole('button', { name: 'Add field tile' }).click();
  await page.getByLabel('Pattern', { exact: true }).selectOption('herringbone');
  await type(page, 'Rotation', '45');
  await save(page);

  const text = await stored(page), job = readJob(text), [s] = job.surfaces;
  assert.deepEqual(s.outline, [[0, 0], [3048, 0], [inches(120.125), inches(18.25)], [0, 457.2]]);
  assert.deepEqual(s.openings[0].outline[0], [inches(14.5), inches(7)]);
  assert.equal((job.layers[0] as FieldLayer).pattern.type, 'herringbone');
  assert.equal((job.layers[0] as FieldLayer).rotationDeg, 45);

  await page.reload();
  await page.getByRole('button', { name: 'Open a job file' }).click();
  await page.locator('path.tiles').waitFor({ state: 'attached' });
  await page.evaluate(() => { (window as any).pickName = 'copy.json'; });
  await page.getByRole('button', { name: 'Save as' }).click();
  await page.getByText('Saved.').waitFor();
  assert.equal(await stored(page, 'copy.json'), text);
});

test('the sample shows its tile, and dragging a corner is one undo step', async () => {
  const page = await app();
  await page.getByRole('button', { name: /backsplash sample/ }).click();
  await page.locator('path.tiles').first().waitFor({ state: 'attached' });
  assert.equal(await page.locator('path.tiles').count(), 2);
  assert.equal(await page.locator('path.opening').count(), 2);
  await shot(page, 'range-wall');
  await page.getByRole('button', { name: 'Window wall' }).click();
  await shot(page, 'window-wall');
  await page.getByRole('button', { name: 'Range wall' }).click();

  const before = await page.getByLabel('Corner 2 across', { exact: true }).inputValue();
  // The drawing fits itself to the other wall and to the notes under it a moment later: take hold of the corner once it stands still.
  const corner = async () => (await page.locator('circle.corner').nth(1).boundingBox())!;
  let box = await corner();
  for (let still = 0; still < 5;) { await page.waitForTimeout(40); const now = await corner(); still = now.x === box.x && now.y === box.y ? still + 1 : 0; box = now; }
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x - 60, box.y + 4, { steps: 5 });
  await page.mouse.up();
  assert.notEqual(await page.getByLabel('Corner 2 across', { exact: true }).inputValue(), before);
  await page.getByRole('button', { name: 'Undo' }).click();
  assert.equal(await page.getByLabel('Corner 2 across', { exact: true }).inputValue(), before);
  assert.ok(await page.getByRole('button', { name: 'Undo' }).isDisabled());
  // Leaving a rounded number alone must not change the stored one.
  await page.getByLabel('Units').selectOption('mm');
  await page.getByLabel('Corner 3 up', { exact: true }).focus();
  await page.getByLabel('Corner 4 up', { exact: true }).focus();
  await page.getByLabel('Units').selectOption('in');
  await save(page);
  // Saving adds one line to the history, and nothing else.
  const text = await stored(page), [{ at }] = readJob(text).history;
  assert.equal(text, writeJob({ ...backsplash(), history: [{ at, changes: ['First saved.'] }] }));
});

test('narrow cuts are shown, and a suggested start is applied', async () => {
  const page = await app();
  await page.getByRole('button', { name: /backsplash sample/ }).click();
  await page.getByRole('button', { name: 'Window wall' }).click();
  await page.getByRole('button', { name: 'Suggest a start' }).click();
  await shot(page, 'suggest');
  const best = page.locator('.starts button').first(), said = Number(/(\d+) narrow/.exec((await best.textContent())!)![1]);
  await best.click();
  // The drawing afterwards agrees with what the suggestion promised.
  const flagged = page.getByText(/cut pieces? ha(?:ve|s) a part narrower/);
  assert.equal(await flagged.count() ? Number(/^\d+/.exec((await flagged.textContent())!)![0]) : 0, said);
  await page.getByText('To buy for this surface').waitFor();
});

test('an outline can be drawn, and a typing mistake is not accepted', async () => {
  const page = await app();
  await page.getByLabel('Job name').fill('Entry');
  await page.getByLabel('Units').selectOption('mm');
  await page.getByRole('button', { name: 'Create job' }).click();
  await page.getByRole('button', { name: 'Draw outline' }).click();
  const box = (await page.locator('svg.drawing').boundingBox())!;
  const corners = [[200, 500], [600, 500], [600, 300], [400, 300], [400, 150], [200, 150], [200, 500]];
  for (const [x, y] of corners) await page.mouse.click(box.x + x, box.y + y);
  assert.equal(await page.locator('.corners li').count(), 6);
  await type(page, 'Corner 1 across', 'wide');
  assert.equal(await page.getByLabel('Corner 1 across', { exact: true }).getAttribute('aria-invalid'), 'true');
  await shot(page, 'drawn');
  // Two corners swapped so the outline crosses itself: reported, not drawn as if it were fine.
  await type(page, 'Corner 2 across', '-5000');
  await type(page, 'Corner 2 up', '1500');
  await page.getByText('The outline crosses itself.').waitFor();
});

test('a file changed by something else is not overwritten, and a damaged one is refused', async () => {
  const page = await app();
  await page.getByRole('button', { name: /backsplash sample/ }).click();
  await save(page);
  await page.evaluate(() => (window as any).store('job.json', 'changed elsewhere'));
  await type(page, 'Surface name', 'Hood wall');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByText(/Not saved.*changed somewhere else/).waitFor();
  assert.equal(await stored(page), 'changed elsewhere');
  await page.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Open a job file' }).click();
  await page.getByText(/could not be opened.*not valid JSON/).waitFor();
});

test('the herringbone panel of the sample can be entered from scratch', async () => {
  const want = backsplash(), bare = { ...want, layers: want.layers.filter(l => l.surface !== 'range-wall') };
  const page = await app();
  await page.evaluate(t => (window as any).store('job.json', t), writeJob(bare));
  await page.getByRole('button', { name: 'Open a job file' }).click();
  // The panel first and the field second, so the order has to be put right too.
  await page.getByRole('button', { name: 'Add field tile' }).click();
  await page.getByLabel('Covers').selectOption('part');
  await type(page, 'Area from left', '46 3/16');
  await type(page, 'Area from bottom', '3 1/8');
  await type(page, 'Area width', '27 5/8');
  await type(page, 'Area height', '21 3/4');
  await page.getByLabel('Pattern', { exact: true }).selectOption('herringbone');
  await page.getByLabel('Tile', { exact: true }).selectOption('sage-gloss-2x8');
  await type(page, 'Start across', '60');
  await type(page, 'Start up', '15 3/4');
  await type(page, 'Rotation', '45');
  await page.getByRole('button', { name: 'Add field tile' }).click();
  const last = (label: string) => page.getByLabel(label, { exact: true }).last();
  await last('Covers').selectOption('all');
  await page.getByText(/Field tile 1 has nowhere to go/).waitFor();
  await last('Grout').selectOption('grout-grey');
  await last('Start across').fill('60');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Send back' }).last().click();
  assert.equal(await page.getByText(/nowhere to go/).count(), 0);
  await shot(page, 'panel');
  await save(page);
  const plain = (layers: Layer[]) => layers.filter(l => l.surface === 'range-wall').map(({ id, name, ...rest }) => rest);
  assert.deepEqual(plain(readJob(await stored(page)).layers), plain(want.layers));
});

test('an area can be drawn on the surface, and one that crosses itself is reported', async () => {
  const page = await app();
  await page.getByRole('button', { name: /backsplash sample/ }).click();
  const before = await page.locator('path.outline').getAttribute('d');
  await page.getByRole('button', { name: 'Draw the area' }).click();
  const box = (await page.locator('svg.drawing').boundingBox())!, x = box.x + box.width / 2, y = box.y + box.height / 2;
  for (const [dx, dy] of [[-90, 60], [90, 60], [0, -40], [-90, 60]]) await page.mouse.click(x + dx, y + dy);
  await page.locator('summary', { hasText: 'Corners of the area' }).click();
  assert.equal(await page.locator('.area .corners li').count(), 3);
  await shot(page, 'traced');
  await page.locator('path.tiles').nth(1).waitFor({ state: 'attached' });
  assert.equal(await page.locator('path.outline').getAttribute('d'), before); // drawing did not move the wall
  await page.getByRole('button', { name: 'Undo' }).click();
  assert.equal(await page.locator('.area .corners li').count(), 4);
  await type(page, 'Area corner 1 across', '80');
  await type(page, 'Area corner 1 up', '10');
  await page.getByText(/its area crosses itself/).waitFor();
});
