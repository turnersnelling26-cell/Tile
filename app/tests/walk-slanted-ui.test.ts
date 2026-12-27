// A corner shower with a slanted entrance, measured step by step in the real app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { app, save, shot, stored } from './browser.ts';

test('with two walls the entrance can be slanted, and the floor on the screen has five sides', async () => {
  const page = await app(), button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
  page.setDefaultTimeout(60000);
  const asked = async (words: string) => { await page.getByRole('heading', { level: 1, name: words, exact: true }).waitFor(); };
  const send = async (question: string, text: string) => { await asked(question); await page.keyboard.type(text); await page.keyboard.press('Enter'); }, press = async (question: string, name: string) => { await asked(question); await button(name).click(); };
  await button(/^Shower/).first().click(); await button('Measure step by step').click();
  await press('Which walls get tile?', 'Back and right'); await press('Where does the tile stop?', 'At a level line');
  await send('Width at the bottom', '38'); await press('Width at the top', 'Same as at the bottom'); await send('Height of the tile', '84'); await press('Is there anything in this wall?', 'Nothing');
  await send('Depth at the bottom', '40'); await press('Depth at the top', 'Same as at the bottom'); await press('Is there anything in this wall?', 'Nothing');
  await press('Is the entrance straight or slanted?', 'Slanted'); await asked('Straight part at the open left side'); await shot(page, 'walk-slanted-side');
  await send('Straight part at the open left side', '17'); await send('Straight part at the front', '16');
  await asked('Where is the drain?'); await shot(page, 'walk-slanted-drain'); await button('Square or round, on its own').click();
  await press('From the open left end to the middle of the drain', 'As far as from the entrance'); await press('From the back wall to the middle of the drain', 'As far as from the entrance'); await press('Size of the drain', 'Usual size');
  await press('Is there a curb?', 'Curb'); await press('Height of the curb', 'Usual height'); await press('Thickness of the curb', 'Usual thickness');
  await asked('That is everything'); await page.locator('canvas.live[data-drawn]').waitFor(); await page.waitForTimeout(500); await shot(page, 'walk-slanted-done');
  await button(/^Draw it, \d+ surfaces$/).click(); await button('Add field tile').waitFor(); await save(page);
  const job = readJob(await stored(page)); assert.equal(job.surfaces.filter(s => s.type === 'floor').length, 5); assert.equal(job.surfaces.filter(s => / curb/.test(s.name)).length, 9); assert.ok(job.surfaces.some(s => s.name === 'Shower floor, entrance'));
});
