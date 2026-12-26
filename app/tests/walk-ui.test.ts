// Measuring step by step in the real app: a tub surround typed the way a laser sends it, corrected, left and taken up again, and drawn; and by tapping only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bounds } from '../src/core/geometry.ts';
import { readJob } from '../src/core/job.ts';
import { inches } from '../src/core/units.ts';
import { app, save, shot, stored } from './browser.ts';

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.1, `${a} is not ${b}`);

test('a tub surround from nothing, at a laser’s pace', async () => {
  const page = await app(), button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
  page.setDefaultTimeout(10000);
  const asked = async (words: string) => { await page.getByRole('heading', { level: 1, name: words, exact: true }).waitFor(); };
  /** What a laser does: it types and ends with a key. The field has to be ready for it without a tap. */
  const send = async (question: string, text: string, end = 'Enter') => { await asked(question); await page.keyboard.type(text); await page.keyboard.press(end); };
  await button(/^Tub surround/).click(); await button('Measure step by step').click();
  await asked('Which walls get tile?'); await shot(page, 'walk-choice'); await page.keyboard.press('Enter');
  await asked('Where does the tile stop?'); await button('At the ceiling').click();
  await send('Height of the tub', '20'); await send('Width of the tub', '30');
  await send('Width at the bottom', '5\'0"1/8'); // 60 1/8
  await asked('Width at the top'); await page.keyboard.type('95.5'); await page.keyboard.press('Enter');
  await page.getByRole('alert').getByText(/more than at the bottom/).waitFor(); // a slip: typing again replaces it
  await shot(page, 'walk-doubt');
  await send('Width at the top', '59 3/4', 'Tab');
  await asked('Height at the left end'); await page.waitForTimeout(100); await shot(page, 'walk-length');
  await send('Height at the left end', '1.6256m'); // 64 in
  await send('Height at the right end', '64 1/2');
  await asked('From the lower left to the upper right corner'); await button('Share it between both').click();
  await asked('Is there anything in this wall?'); await button('Niche').click();
  await send('From the left end of the wall to the niche', '24'); await send('From the tub up to the niche', '24');
  await send('Width of the niche', '12'); await send('Height of the niche', '24');
  await shot(page, 'walk-niche');
  // Left and taken up again: nothing is lost.
  await button('Leave, keep the sizes').click(); await button('Measure step by step').click(); await asked('Depth of the niche');
  await button('Usual depth').click(); await asked('Anything else in this wall?'); await button('Nothing more').click();
  await send('Length at the bottom', '32'); await button('Same as at the bottom').click(); await button('Same as in the corner').click(); await button('Nothing').click();
  await button('Same as the left wall').click(); await button('Same as at the bottom').click(); await button('Same as in the corner').click();
  // Back to one that was wrong, then straight on to what is open.
  await button(/^Width of the tub/).click(); await send('Width of the tub', '31'); await asked('Is there anything in this wall?');
  await button('Nothing').click();
  await asked('That is everything'); await page.getByText(/right end of the back wall|higher at the right end/).waitFor();
  await page.locator('canvas.live[data-drawn]').waitFor(); await page.waitForTimeout(500); await shot(page, 'walk-done');
  await button(/^Draw it, \d+ surfaces$/).click(); await button('Add field tile').waitFor(); await save(page);
  const job = readJob(await stored(page)), back = job.surfaces.find(s => s.name === 'Tub surround back wall')!, left = job.surfaces.find(s => s.name === 'Tub surround left wall')!;
  assert.deepEqual(back.outline[1], [inches(60.125), 0]); const top = back.outline.filter(p => p[1] > 100); near(Math.abs(top[0][0] - top[1][0]), inches(59.75)); near(bounds([back.outline]).y1, inches(64.5));
  near(bounds([left.outline]).x1, inches(32)); assert.ok(left.outline.some(p => Math.abs(p[0] - inches(1)) < 0.01), 'past a tub of 31 in the wall of 32 in goes to the floor for the last inch');
  await button('Undo').click(); await page.getByText('Add a surface to start').waitFor();
});

test('a backsplash on a small tablet, tapped with the keypad', async () => {
  const page = await app({ viewport: { width: 1024, height: 700 }, colorScheme: 'dark' }), button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
  page.setDefaultTimeout(10000);
  await button(/^Backsplash/).click(); await button('Measure step by step').click();
  const tap = async (question: string, ...keys: string[]) => { await page.getByRole('heading', { level: 1, name: question, exact: true }).waitFor(); for (const k of keys) await button(k).click(); };
  await tap('Width along the counter', '8', 'feet', '6', '1/2'); assert.equal(await page.getByRole('textbox', { name: 'Width along the counter' }).inputValue(), "8' 6 1/2");
  await page.getByText('Read as 102 1/2 in').waitFor(); await shot(page, 'walk-small'); await button('Next').click();
  await tap('Height at the left end', '1', '9', 'Delete', '8', 'Next'); await tap('Height at the right end', '1', '8', '1/4', 'Next');
  await tap('Does the tile go higher somewhere?', 'No'); await tap('Is there anything in this wall?', 'Outlet');
  await tap('From the left end of the wall to the box', '1', '2', 'Next'); await tap('From the counter up to the box', '5', 'Next'); await button('Usual box').click(); await button('Usual box').click();
  await tap('Anything else in this wall?', 'Nothing more'); await button('None there').click(); await button('None there').click(); await button('Usual height').click();
  await page.getByText(/right end is 1\/4 in higher/).waitFor(); await page.locator('canvas.live[data-drawn]').waitFor(); await shot(page, 'walk-small-done');
  // Every button can be reached: nothing stands below the edge of the screen.
  const box = await button(/^Draw it/).boundingBox(); assert.ok(box && box.y + box.height <= 700);
  await button('Draw it, 1 surface').click(); await button('Add field tile').waitFor();
});

test('a shower and a room out of square, seen from above while they are measured', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } }), button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
  page.setDefaultTimeout(10000);
  const asked = (words: string) => page.getByRole('heading', { level: 1, name: words, exact: true }).waitFor(), send = async (question: string, text: string) => { await asked(question); await page.keyboard.type(text); await page.keyboard.press('Enter'); }, tap = async (question: string, name: string) => { await asked(question); await button(name).click(); };
  await button(/^Another shape/).click(); await button('Measure step by step').click();
  await asked('What are you measuring?'); await shot(page, 'walk-pick'); await button(/^Shower/).click();
  await tap('Which walls get tile?', 'All three'); await tap('Where does the tile stop?', 'At a level line');
  for (const [q, t] of [['Width at the bottom', '60'], ['Width at the top', '60'], ['Height of the tile', '90']]) await send(q, t);
  await tap('Is there anything in this wall?', 'Nothing'); await send('Depth at the bottom', '40'); await send('Depth at the top', '39 7/8'); await tap('Is there anything in this wall?', 'Nothing'); await send('Depth at the top', '39 7/8'); await tap('Is there anything in this wall?', 'Nothing');
  await tap('Where is the drain?', 'Linear, along the back'); await tap('Width of the drain', 'Usual width'); await send('Width at the entrance', '60 1/2');
  await asked('Across the floor, from back left to front right'); await page.waitForTimeout(100); await shot(page, 'walk-floor'); await tap('Across the floor, from back left to front right', 'Share it between both');
  await tap('Is there a curb?', 'Curb'); await button('Usual height').click(); await button('Usual thickness').click(); await tap('Is there a bench?', 'No bench');
  await page.getByText(/back wall leans in by 1\/8 in/).waitFor(); await page.getByText(/left wall is not square.*1\/4 in wider/).waitFor(); await button(/^Draw it/).click();
  await button('Add a surface or space').click(); await button('Measure step by step').click(); await button(/^Entryway|^Room/).click(); await tap('Is tile going on the walls too?', 'Only the floor');
  await send('Along the front wall', '10\''); await send('Along the left wall', '8\''); await send('Along the back wall', '9\' 11"'); await send('Along the right wall', '8\' 1/2"');
  await asked('From the front left to the back right corner'); await page.waitForTimeout(100); await shot(page, 'walk-room'); await tap('From the front left to the back right corner', 'I cannot reach it');
  await page.getByText(/out of square/).waitFor(); await button('Draw it, 1 surface').click(); await button('Add field tile').waitFor(); await save(page);
  const job = readJob(await stored(page)), floor = job.surfaces.at(-1)!; assert.equal(floor.outline.length, 4); near(Math.hypot(floor.outline[2][0] - floor.outline[1][0], floor.outline[2][1] - floor.outline[1][1]), inches(96.5));
});
