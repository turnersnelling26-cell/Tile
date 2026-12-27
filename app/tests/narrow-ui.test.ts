// A small laptop and an upright tablet, in the real app: panels never cover the drawing or the 3D view, and nothing runs out of the window sideways.
import test from 'node:test';
import assert from 'node:assert/strict';
import { app, shot } from './browser.ts';

const STEPS = ['Drawing', '3D view', 'Materials', 'Setting', 'Buying list', 'Estimate', 'Cutting', 'Install', 'On site', 'Client'];

for (const [width, height, wide] of [[1024, 700, 640], [820, 1180, 700]]) test(`everything fits a window of ${width} x ${height}`, async () => {
  const page = await app({ viewport: { width, height } }); page.setDefaultTimeout(60000);
  const inside = async (where: string) => assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('body *')].filter(e => {
    const r = e.getBoundingClientRect(); if (!r.width || r.right <= innerWidth + 1 || e.closest('svg')) return false;
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.getBoundingClientRect().right <= innerWidth + 1) return false; // it can be scrolled to
    return true;
  }).map(e => `${e.tagName} ${e.className} ${e.textContent?.slice(0, 30)}`).slice(0, 5)), [], `runs out of the window: ${where}`);
  await inside('start'); await page.getByRole('button', { name: 'Open the walk-in shower sample' }).click();
  for (const step of STEPS) {
    await page.getByRole('navigation').getByRole('button', { name: step, exact: true }).click(); await page.waitForTimeout(400); await inside(step);
    if (step !== 'Drawing' && step !== '3D view') continue;
    const view = page.locator(step === 'Drawing' ? '.board' : '.room'); await view.waitFor(); const v = (await view.boundingBox())!;
    assert.ok(v.width >= wide && v.height >= 420, `${step} is ${v.width} x ${v.height}`);
    for (const name of ['Surfaces', 'Layout']) {
      const p = (await page.getByRole('complementary', { name }).boundingBox())!; assert.ok(p.width > 200 && p.height > 200, `${name} can be used`);
      assert.ok(p.x >= v.x + v.width - 1 || p.y >= v.y + v.height - 1, `${name} lies beside or below ${step}, not over it`);
    }
    await shot(page, `narrow-${width}-${step.toLowerCase().replaceAll(' ', '-')}`);
  }
  // In 3D the settings of the room are menus: closed they show nothing, and one at a time is open.
  await page.getByRole('navigation').getByRole('button', { name: '3D view', exact: true }).click(); const menu = (text: string) => page.locator('.panels > details').filter({ has: page.locator('> summary', { hasText: text }) });
  await menu('Light').locator('> summary').click(); await page.getByRole('group', { name: 'Ready light' }).waitFor(); await inside('Light');
  await menu('Realistic picture').locator('> summary').click(); await page.getByRole('button', { name: 'Make picture' }).waitFor(); await page.getByRole('group', { name: 'Ready light' }).waitFor({ state: 'hidden' });
  // The panels can still be put away.
  await page.getByRole('button', { name: 'Side panels' }).click(); assert.equal(await page.locator('.work > aside').count(), 0); const all = (await page.locator('.room').boundingBox())!; assert.ok(all.width >= width - 80, `the room takes the whole width: ${all.width}`);
  await page.context().close();
});
