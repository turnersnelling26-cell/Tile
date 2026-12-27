// The start page and the frame round every step, in the real app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob, writeJob } from '../src/core/job.ts';
import { app, save, shot, stored, type } from './browser.ts';

for (const [card, words, surfaces, name] of [
  ['Shower', 'Shower', /^Shower floor$/, 'Shower'], ['Backsplash', 'Space', /^Backsplash/, 'Backsplash'], ['Entryway or room', 'Space', /^Room or entryway/, 'Entryway or room'],
  ['Mural panel', 'Space', /^Panel, column or island/, 'Mural panel'], ['Fireplace', 'Space', /^Fireplace/, 'Fireplace'], ['Tub surround', 'Space', /^Tub surround/, 'Tub surround'], ['Steps', 'Space', /^Steps/, 'Steps'], ['Patio', 'Space', /^Patio floor/, 'Patio'],
] as const) test(`two clicks start a job: ${card}`, async () => {
  const page = await app();
  page.setDefaultTimeout(60000);
  await page.getByRole('region', { name: 'Start a job' }).getByRole('button', { name: new RegExp(`^${card}`) }).click();
  await page.getByRole('form', { name: words }).getByRole('button', { name: /^Add \d+ surfaces?$/ }).click();
  await page.getByRole('list').getByRole('button', { name: surfaces }).first().waitFor();
  await save(page);
  const job = readJob(await stored(page));
  assert.ok(job.surfaces.length > 0);
  assert.equal(job.name, name);
});

test('another shape starts with the pen, and a typed name and millimetres are used', async () => {
  const page = await app();
  page.setDefaultTimeout(60000);
  await page.getByLabel('Job name').fill('Patio');
  await page.getByLabel('Units').selectOption('mm');
  await page.getByRole('button', { name: /^Another shape/ }).click();
  const box = (await page.getByRole('img', { name: 'Draw an outline' }).boundingBox())!;
  for (const [x, y] of [[0.3, 0.7], [0.7, 0.7], [0.7, 0.3], [0.3, 0.7]]) await page.mouse.click(box.x + box.width * x, box.y + box.height * y);
  await page.getByLabel('Corner 3 across', { exact: true }).waitFor();
  await save(page);
  const job = readJob(await stored(page));
  assert.deepEqual([job.name, job.units, job.surfaces[0].outline.length], ['Patio', 'mm', 3]);
});

test('a saved job is on the start page, opens from there with its latest changes, and can be taken off', async () => {
  const page = await app();
  page.setDefaultTimeout(60000);
  assert.equal(await page.getByRole('region', { name: 'Recent jobs' }).count(), 0);
  await page.getByRole('button', { name: 'Open the kitchen backsplash sample' }).click();
  await page.locator('#save').waitFor(); // until the sample is read, the box for the name is the one of the start page
  await type(page, 'Job name', 'Lake house');
  await save(page);
  await page.getByRole('button', { name: 'Close' }).click();
  const recent = page.getByRole('region', { name: 'Recent jobs' }), card = recent.getByRole('button', { name: /^Lake house/ });
  await card.waitFor();
  // A picture of the tile, not an empty card: many colors.
  assert.ok(await card.locator('img').evaluate(async i => { await (i as HTMLImageElement).decode(); const c = new OffscreenCanvas(48, 32), p = c.getContext('2d')!; p.drawImage(i as HTMLImageElement, 0, 0, 48, 32); const d = p.getImageData(0, 0, 48, 32).data; return new Set(Array.from({ length: 48 * 32 }, (_, k) => d.slice(k * 4, k * 4 + 3).join())).size; }) > 8);
  await shot(page, 'start-recent');
  // The file is read again, so what another program wrote is there; and saving twice makes one card, not two.
  const text = writeJob({ ...readJob(await stored(page)), name: 'Lake house, 2' });
  await page.evaluate(t => (window as any).store('job.json', t), text);
  await card.click();
  await page.locator('#save').waitFor(); // the start page has a box for the name too
  assert.equal(await page.getByLabel('Job name').inputValue(), 'Lake house, 2');
  await type(page, 'Job name', 'Lake house, 3');
  await save(page);
  assert.equal(readJob(await stored(page)).name, 'Lake house, 3');
  await page.getByRole('button', { name: 'Close' }).click();
  await recent.getByRole('button', { name: /^Lake house, 3/ }).waitFor();
  assert.equal(await recent.getByRole('listitem').count(), 1);
  // A file that is gone says so, and the card can go.
  await page.evaluate(async () => (await navigator.storage.getDirectory()).removeEntry('job.json'));
  await recent.getByRole('button', { name: /^Lake house, 3/ }).click();
  await page.getByRole('alert').getByText(/is not where it was/).waitFor();
  await recent.getByRole('listitem').hover();
  await recent.getByRole('button', { name: 'Take Lake house, 3 off this list' }).click();
  await recent.waitFor({ state: 'detached' });
});

test('the card of a bathroom shows the whole space: its black and white floor and its light walls', async () => {
  const page = await app(); page.setDefaultTimeout(60000);
  await page.getByRole('button', { name: 'Open the marble bathroom sample' }).click(); await save(page); await page.getByRole('button', { name: 'Close' }).click();
  const card = page.getByRole('region', { name: 'Recent jobs' }).getByRole('button').first().locator('img'); await card.waitFor();
  // One wall is on it at first; the whole space follows as soon as it is drawn.
  const shares = () => card.evaluate(async i => { const m = i as HTMLImageElement; await m.decode(); const c = new OffscreenCanvas(96, 64), p = c.getContext('2d')!; p.drawImage(m, 0, 0, 96, 64); const d = p.getImageData(0, 0, 96, 64).data, n = 96 * 64; let dark = 0, light = 0, air = 0; for (let k = 0; k < n; k++) { const v = (d[k * 4] + d[k * 4 + 1] + d[k * 4 + 2]) / 3; if (v < 70) dark++; if (v > 196) light++; if (v > 165 && v <= 194) air++; } return { dark: dark / n, light: light / n, air: air / n }; });
  for (let i = 0; i < 100; i++) { const s = await shares(); if (s.dark > 0.04 && s.air > 0.4) break; await page.waitForTimeout(200); } // the wall alone can be dark enough
  const { dark, light, air } = await shares(); assert.ok(dark > 0.04 && dark < 0.4, `dark ${dark}`); assert.ok(light > 0.08, `lighter than the grey behind it ${light}`); assert.ok(air > 0.4, `grey behind the space, which a picture of one surface has not ${air}`); await shot(page, 'start-bathroom');
  await page.context().close();
});

test('panels show where they are needed, keys change the step, and what was found is counted until asked for', async () => {
  const page = await app();
  page.setDefaultTimeout(60000);
  await page.evaluate(() => localStorage.removeItem('tile-checks-open')); // the other tests keep the list open
  await page.getByRole('button', { name: 'Open the kitchen backsplash sample' }).click();
  const surfaces = page.getByRole('complementary', { name: 'Surfaces' }), layout = page.getByRole('complementary', { name: 'Layout' }), found = page.getByRole('list', { name: 'What was found' });
  await surfaces.waitFor(); await layout.waitFor();
  const count = page.locator('footer').getByRole('button', { name: /^\d+ problems?, \d+ to check$/ });
  assert.equal(await found.count(), 0);
  const [, wrong, unsure] = /(\d+) problems?, (\d+) to check/.exec(await count.innerText())!;
  await count.click();
  assert.deepEqual(await found.getByRole('listitem').evaluateAll(l => l.map(x => x.className)), [...Array(+wrong).fill('problem'), ...Array(+unsure).fill('caution')]);

  await page.getByRole('heading', { name: 'Openings' }).click(); // away from any field
  await page.keyboard.press('5');
  await page.getByRole('heading', { name: 'To buy for the whole job' }).waitFor();
  assert.equal(await surfaces.count() + await layout.count(), 0);
  await page.keyboard.press('4');
  await surfaces.waitFor();
  assert.equal(await layout.count(), 0);
  await page.keyboard.press('1');
  await layout.waitFor();
  // Typed into a field, a number is a number.
  await page.getByLabel('Joint', { exact: true }).first().focus();
  await page.keyboard.type('5');
  assert.equal(await page.getByRole('navigation').getByRole('button', { name: 'Drawing' }).getAttribute('aria-pressed'), 'true');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+\\');
  await layout.waitFor({ state: 'detached' });
  assert.equal(await surfaces.count(), 0);
  await page.getByRole('button', { name: 'Side panels' }).click();
  await layout.waitFor();
});

test('light or dark follows Windows, until the user picks one, which is kept', async () => {
  const page = await app({ colorScheme: 'dark' }), theme = () => page.evaluate(() => document.documentElement.dataset.theme);
  assert.equal(await theme(), 'dark');
  await page.getByRole('button', { name: 'Light or dark' }).click();
  assert.equal(await theme(), 'light');
  await page.reload();
  assert.equal(await theme(), 'light');
  // Every word on the start page can be read on what is behind it, in both.
  for (const _ of ['light', 'dark']) {
    await page.getByRole('heading', { name: 'What are you tiling?' }).waitFor(); // drawn a moment after the page has loaded
    const { low, read } = await page.evaluate(() => {
      const rgb = (c: string) => c.match(/[\d.]+/g)!.map(Number), lum = (c: number[]) => { const [r, g, b] = c.map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const wall = document.querySelector('.tiled-wall')!, w = wall.getBoundingClientRect(); // lies behind the top of the page without being round it
      const behind = (e: Element | null): number[] => { const r = e!.getBoundingClientRect(), on = r.top >= w.top && r.bottom <= w.bottom; for (; e; e = e.parentElement) { if (on && e.matches('.hero')) return rgb(getComputedStyle(wall).backgroundColor); const c = rgb(getComputedStyle(e).backgroundColor); if (c.length < 4 || c[3] > 0) return c; } return [255, 255, 255]; };
      const all = [...document.querySelectorAll('.start header *, .spaces *, .heading *')].filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent!.trim()));
      return { read: all.length, low: all.flatMap(e => { const a = lum(rgb(getComputedStyle(e).color).slice(0, 3)), b = lum(behind(e).slice(0, 3)), k = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); return k < 4.5 ? [`${e.textContent} ${k.toFixed(1)}`] : []; }) };
    });
    assert.ok(read > 10, `${read} texts`); assert.deepEqual(low, []);
    await page.getByRole('button', { name: 'Light or dark' }).click();
  }
});
