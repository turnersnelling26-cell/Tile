// The round after the first, laid by the app itself from what the customer said (core/nextRound.ts): what they liked stays, one thing changes in each design, and what they refused does not come back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { catalog } from '../server/catalog.ts';
import { designs, mainTile } from '../src/core/choices.ts';
import { firstRound, withRound } from '../src/core/firstRound.ts';
import { readJob, writeJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { nextRound, wantedOf, withNext } from '../src/core/nextRound.ts';
import { askWords, withAnswer, withAsk, withSaid } from '../src/core/said.ts';
import { beginSession } from '../src/core/session.ts';
import { colorGap, lab } from '../src/core/wear.ts';
import type { Eyes } from '../server/eyes.ts';
import { roundAnswer, takeEither } from '../server/roundTool.ts';
import { app, shot, stored, save } from './browser.ts';

const c = catalog(), DAY = '2026-12-27';
const first = (spot: 'tub' | 'backsplash', words: string, count: number): Job => { const { job } = beginSession(c, { spot, sizes: '', words, picks: [] }); return withRound(job, firstRound(job, c, { count }).drafts).job; };
const wall = (j: Job) => j.layers.find((l): l is FieldLayer => l.type === 'field' && /wall|backsplash/i.test(l.surface))!, color = (j: Job) => mainTile(j)!.color;

test('words of a customer say which way it goes', () => {
  assert.deepEqual(wantedOf('a bit darker and calmer'), { light: -1, warm: 0, loud: -1, size: 0 }); assert.deepEqual(wantedOf('Not so dark, please'), { light: 1, warm: 0, loud: 0, size: 0 });
  assert.equal(wantedOf('too busy').loud, -1); assert.equal(wantedOf('smaller tile, warmer').size, -1); assert.equal(wantedOf('smaller tile, warmer').warm, 1); assert.equal(wantedOf('we like the green').light, 0);
});

test('designs of the next round come from what was loved, each with another change, and stand as a round of their own', () => {
  let job = first('backsplash', 'deep green, handmade, brass', 4); const list = designs(job), love = list.find(d => !d.job.composed?.length && mainTile(d.job)!.shape === 'rectangle' && lab(color(d.job))[0] < 60)!, no = list.find(d => d !== love)!; assert.ok(love);
  job = withSaid(withAnswer(withAnswer(job, no.id, 'no', DAY), love.id, 'love', DAY), love.id, { about: ['color'] }); const { made } = nextRound(withAsk(job, 'lighter', DAY), c, 3); assert.equal(made.length, 3);
  assert.equal(new Set(made.map(m => m.name)).size, 3); const mine = made.filter(m => m.from === love.id); assert.ok(mine.length >= 2); assert.ok(made.every(m => m.from !== no.id), 'nothing is made from what they refused');
  const shade = mine.find(m => /^The same in /.test(m.name)); if (shade) assert.ok(lab(color(shade.job))[0] > lab(color(love.job))[0] + 3, 'lighter, as they asked');
  for (const m of mine.filter(m => /laid|same tile/i.test(m.name))) assert.equal(color(m.job), color(love.job));
  for (const m of mine) { const w = wall(m.job); assert.ok(m.job.materials.find(x => x.id === w.material)!.product, 'real tile'); assert.match(m.note, new RegExp(`\\b${love.letter}\\b`)); }
  const asked = withAsk(job, 'lighter', DAY), next = readJob(writeJob(withNext(asked, made, DAY))), all = designs(next); assert.deepEqual(all.map(d => d.round), [1, 1, 1, 1, 2, 2, 2]); assert.equal(next.openChoice, job.openChoice, 'what was open stays open'); assert.equal(askWords(next), null, 'the AI is not asked to make it again');
  assert.deepEqual(all.slice(0, 4).map(d => d.job.layers), list.map(d => d.job.layers), 'the designs they have seen stay as they are');
});

test('where nothing is liked, others come, and none in the color they turned down', () => {
  let job = first('backsplash', '', 3); for (const d of designs(job)) job = withAnswer(job, d.id, 'no', DAY); const gone = designs(job).map(d => color(d.job));
  const { made } = nextRound(withAsk(job, '', DAY), c, 3); assert.ok(made.length); for (const m of made) { assert.equal(m.from, null); assert.ok(gone.every(g => colorGap(g, color(m.job)) >= 14), m.name); }
});

test('an AI gets the same round with first_round, only after a person has answered', async () => {
  let job = first('backsplash', 'deep green, handmade, brass', 3); assert.throws(() => takeEither(job, c, { after_answers: true }), /Nobody has answered yet/); assert.throws(() => takeEither(job, c, { after_answers: true, seed: 3 }), /do not go with it/);
  const love = designs(job)[0]; job = withAsk(withAnswer(job, love.id, 'love', DAY), 'a bit calmer', DAY); const { job: next, more } = takeEither(job, c, { after_answers: true, count: 2 }), letters: (string | undefined)[] = [];
  const eyes = { look: async () => ({ jpeg: Buffer.from(''), failed: [] }), sheet: async (cells: { letter?: string }[]) => { letters.push(...cells.map(x => x.letter)); return Buffer.from('x'); } } as unknown as Eyes, { jpeg, text } = await roundAnswer(next, eyes, {}, more);
  assert.ok(jpeg); assert.deepEqual(letters, ['D', 'E'], 'the letters go on after those they have seen'); assert.match(text, /^Laid: 2 designs for the next round/); assert.match(text, /^D\. .*from A\)/m); assert.equal(designs(next).length, 5); assert.equal(designs(next).filter(d => d.round === 2).length, 2);
});

test('a customer asks for more like these, and the app lays them without an AI', async () => {
  let job = first('backsplash', 'blue like the sea', 3); const page = await app({ viewport: { width: 1440, height: 900 } }); await page.evaluate(t => (window as any).store('job.json', t), writeJob(job));
  await page.getByRole('button', { name: 'Open a job file' }).click(); await page.getByTitle('Several designs of this space side by side, each with its price').click(); await page.getByRole('button', { name: 'Show the customer' }).click();
  const round = page.getByRole('dialog', { name: 'Designs for you' }); await round.getByRole('button', { name: 'Love it' }).first().click(); await round.getByRole('button', { name: 'More like these' }).click(); await round.getByLabel('What should be different?').fill('a bit calmer'); await round.getByRole('button', { name: 'Ask for round 2' }).click();
  await shot(page, 'next-asked'); await round.getByRole('button', { name: 'Lay it now' }).click(); await round.getByRole('heading', { name: 'Round 2' }).first().waitFor(); await page.waitForFunction(() => document.querySelectorAll('.round section[aria-label="Round 2"] .view img').length >= 3); await shot(page, 'next-round');
  await page.setViewportSize({ width: 390, height: 844 }); await shot(page, 'next-round-phone'); await page.setViewportSize({ width: 1440, height: 900 }); await page.keyboard.press('Escape'); await save(page); job = readJob(await stored(page)); assert.ok(designs(job).filter(d => d.round === 2).length >= 3);
});
