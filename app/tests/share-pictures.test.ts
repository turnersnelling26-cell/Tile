// Pictures for the client presentation, made in the real app on this PC's graphics card.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { app, save, shot, stored } from './browser.ts';

test('pictures of the saved views are made for the presentation, and made again after a change', async () => {
  const page = await app(), tab = (name: string) => page.getByRole('button', { name, exact: true }).click();
  page.setDefaultTimeout(110000);
  await page.getByRole('button', { name: /kitchen backsplash sample/ }).click();
  const views = (await save(page), readJob(await stored(page)).views);
  await tab('Client');
  await page.getByLabel('Picture quality').selectOption('draft');
  await page.getByRole('button', { name: /^Make (a picture|pictures) of/ }).click();
  await page.waitForFunction(n => document.querySelectorAll('.picture img').length === n && !document.querySelector('.picture ~ p[role=status]'), views.length);
  const front = page.frameLocator('iframe[title="Presentation"]').locator('figure img').first();
  await front.waitFor();
  assert.deepEqual(await front.evaluate((i: HTMLImageElement) => [i.naturalWidth, i.naturalHeight]), [1920, 1080]);
  await shot(page, 'client-pictures');
  // The picture shows something: not one flat color.
  const spread = await page.locator('.picture img').first().evaluate(async (i: HTMLImageElement) => {
    const c = Object.assign(document.createElement('canvas'), { width: 64, height: 36 }), pen = c.getContext('2d')!;
    pen.drawImage(i, 0, 0, 64, 36);
    const v = [...pen.getImageData(0, 0, 64, 36).data].filter((_, k) => k % 4 === 0);
    return Math.max(...v) - Math.min(...v);
  });
  assert.ok(spread > 40, `spread ${spread}`);
  // A picture made in the 3D view, at a size of one's own, goes in as well. The whole room is no saved view, so it gets a number.
  await tab('3D view');
  await page.getByText('Realistic picture', { exact: true }).click();
  await page.getByLabel('Picture size').selectOption('own');
  await page.getByLabel('Pixels wide').fill('320'); await page.keyboard.press('Enter');
  await page.getByLabel('Pixels high').fill('200'); await page.keyboard.press('Enter');
  await page.getByLabel('Quality', { exact: true }).selectOption('draft');
  await page.getByRole('button', { name: 'Make picture' }).click();
  await page.getByRole('button', { name: 'Add to the presentation' }).click();
  assert.ok(await page.getByRole('button', { name: 'Added to the presentation' }).isDisabled());
  await tab('Client');
  assert.deepEqual(await page.getByLabel('Picture name').evaluateAll(l => l.map(x => (x as HTMLInputElement).value)), [...views.map(v => v.name), 'Picture 3']);
  assert.deepEqual(await page.locator('.picture img').last().evaluate((i: HTMLImageElement) => [i.naturalWidth, i.naturalHeight]), [320, 200]);
  await page.getByRole('button', { name: 'Remove picture Picture 3' }).click();
  // One is enough to make again: each takes this PC some seconds.
  await page.getByRole('button', { name: `Remove picture ${views[1].name}` }).click();
  await tab('Drawing');
  await page.getByLabel('Joint', { exact: true }).first().fill('1/4');
  await page.keyboard.press('Enter');
  await tab('Client');
  assert.equal(await page.getByText('Made before the last change of the design.', { exact: true }).count(), 1);
  await page.getByRole('button', { name: 'Make 1 old picture again' }).click();
  await page.waitForFunction(() => !document.querySelector('.picture .caution') && !document.querySelector('.picture ~ p[role=status]'));
  await save(page);
  const job = readJob(await stored(page));
  assert.deepEqual(job.pictures.map(p => p.name), [views[0].name]);
  assert.ok(job.pictures.every(p => p.jpeg.length < 1.5e6), 'small enough to keep');
});
