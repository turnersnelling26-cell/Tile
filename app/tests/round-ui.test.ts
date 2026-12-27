// The round of designs as a customer sees it (ui/RoundView.tsx): pictures without prices, one large, two side by side, and what they say kept in the job for the AI to read.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addChoice, changeChoice, designs, openChoice, removeChoice } from '../src/core/choices.ts';
import { readJob, writeJob } from '../src/core/job.ts';
import { askWords, saidWords, withAnswer, withAsk, withoutAsk, withSaid } from '../src/core/said.ts';
import { app, save, shot, stored } from './browser.ts';

const sample = (name: string) => readJob(readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8'));
/** One kitchen in four colors, the second open. */
function four() {
  let job = sample('kitchen-backsplash'); const first = job.layers.find(l => l.type === 'field')!, id = first.type === 'field' ? first.material : '';
  for (const [name, color, note] of [['Deep green', '#1f4d3c', 'Forest green with oak.'], ['Petrol', '#1b5663', 'One glaze from counter to hood.'], ['Clay', '#b06a4c', 'Warm, for a kitchen that faces north.']] as const) {
    job = addChoice(job, name); job = changeChoice(job, job.openChoice!, { note }); job = { ...job, materials: job.materials.map(m => m.id === id ? { ...m, color } as typeof m : m) };
  }
  return openChoice(job, job.choices![1].id);
}
const words = async (page: import('playwright-core').Page) => (await page.getByRole('dialog').innerText());

test('what the customer says stays with its design, and the AI is told what to do with it', () => {
  let job = four(); const [, b, c, d] = job.choices!.map(x => x.id); assert.equal(saidWords(job), null);
  job = withSaid(withAnswer(withAnswer(job, d, 'no', '2026-12-27'), b, 'love', '2026-12-27'), b, { about: ['color'], note: 'Like my grandmother’s house' });
  assert.deepEqual(withSaid(job, c, { note: 'x' }).choices, job.choices, 'without an answer there is nothing to add to');
  const kept = readJob(writeJob(openChoice(job, c))), said = saidWords(kept)!; assert.equal(kept.choices!.find(x => x.id === b)!.said!.note, 'Like my grandmother’s house');
  assert.match(said, /LOVE IT: B\. Deep green .*about its color: “Like my grandmother’s house”\n- NOT FOR US: D\. Clay/); assert.match(said, /2 designs: that is not a no/); assert.match(said, /next round copy what they love/);
  assert.equal(withAnswer(job, d, 'no', '2026-12-28').choices!.find(x => x.id === d)!.said, undefined, 'the same answer again takes it back');
});

test('the wish for another round is kept, read first by the AI, answered by new designs, and nothing said is lost', () => {
  let job = four(); const [a, b, , d] = job.choices!.map(x => x.id); assert.equal(askWords(job), null);
  job = withAsk(withSaid(withAnswer(withAnswer(job, d, 'no', '2026-12-27'), b, 'love', '2026-12-27'), b, { about: ['color'] }), ' a bit calmer ', '2026-12-27'); job = readJob(writeJob(openChoice(job, a)));
  let ask = askWords(job)!; assert.match(ask, /^THE CUSTOMER ASKED FOR A SECOND ROUND/); assert.match(ask, /their words: “a bit calmer”/); assert.match(ask, /LOVE IT: B\. Deep green .*about its color\n.*dark green.*#1f4d3c.*\n.*Walls: .*Grout: /); assert.match(ask, /NOT FOR US: D\. Clay[\s\S]*from: "choice-2"/); assert.doesNotMatch(ask, /\$/);
  assert.match(askWords(withSaid(job, b, { note: 'and the oak' }))!, /about its color: “and the oak”/, 'what is said later belongs to the wish'); assert.equal(askWords(withoutAsk(job)), null); assert.equal(designs(withoutAsk(job)).at(-1)!.round, 1);
  job = addChoice(job, 'Moss', b); assert.deepEqual(designs(job).map(x => x.round), [1, 1, 1, 1, 2]); assert.deepEqual(designs(job)[4].from, { letter: 'B', name: 'Deep green' }); ask = askWords(job)!; assert.match(ask, /So far it has E\. Moss/);
  const back = removeChoice(job, job.openChoice!); assert.match(askWords(back)!, /Make it first/, 'with its designs gone the round is still to be made'); assert.match(askWords(removeChoice(back, d))!, /SECOND ROUND[\s\S]*NOT FOR US: D\. Clay/, 'also when the last design they saw is taken away');
  job = addChoice(addChoice(job, 'Fern', b), 'Sage', b); assert.equal(askWords(job), null, 'three designs make a round'); assert.match(saidWords(job)!, /Round 2 was asked for on 2026-12-27: “a bit calmer”\. It is E\. Moss .*, F\. Fern .*, G\. Sage/);
  const less = readJob(writeJob(removeChoice(job, b))); assert.match(saidWords(less)!, /Said of designs that are gone since:\n- LOVE IT: B\. Deep green/); assert.equal(designs(less).at(-1)!.from, null);
  job = withAsk(withAnswer(job, job.choices![5].id, 'maybe', '2026-12-28'), '', '2026-12-28'); assert.match(askWords(job)!, /A THIRD ROUND \(2026-12-28\)[\s\S]*did not say what should be different/);
});

test('a customer looks at the round, sees two side by side and says what they like', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } });
  await page.evaluate(t => (window as any).store('job.json', t), writeJob(four()));
  await page.getByRole('button', { name: 'Open a job file' }).click(); await page.getByTitle('Several designs of this space side by side, each with its price').click(); await page.getByRole('button', { name: 'Show the customer' }).click();
  const round = page.getByRole('dialog', { name: 'Designs for you' }); await round.getByRole('heading', { name: '4 designs for you' }).waitFor();
  await page.waitForFunction(() => document.querySelectorAll('.round .view img').length === 4, null, { timeout: 60000 }); await shot(page, 'round-grid'); assert.ok(await page.evaluate(() => [...document.querySelectorAll('.round .view')].every(b => b.querySelector('img')!.clientWidth > b.clientWidth - 3)), 'a picture fills its place');
  assert.doesNotMatch(await words(page), /\$|price|proposal/i);
  await round.getByRole('button', { name: 'See Deep green large' }).click(); await round.getByRole('group', { name: 'What you say of Deep green' }).getByRole('button', { name: 'Love it' }).click();
  await round.getByRole('button', { name: 'Color', exact: true }).click(); await round.getByLabel('In your own words, B').fill('Just what I dreamed of'); await shot(page, 'round-large');
  await round.getByRole('button', { name: 'The next design' }).click(); await round.getByRole('heading', { name: 'Petrol' }).waitFor(); await page.keyboard.press('ArrowRight'); await round.getByRole('heading', { name: 'Clay' }).waitFor();
  await round.getByRole('button', { name: 'Not for us' }).click(); await page.keyboard.press('Escape'); await round.getByText('You love Deep green').waitFor();
  await round.getByLabel('Compare Deep green').check(); await round.getByLabel('Compare Petrol').check(); await round.getByRole('button', { name: 'See 2 side by side' }).click(); assert.equal(await round.locator('article').count(), 2); await shot(page, 'round-pair');
  await round.getByRole('button', { name: 'Put Clay beside' }).click(); assert.deepEqual(await round.locator('article h2').allInnerTexts(), ['Deep green', 'Petrol', 'Clay']); await shot(page, 'round-three'); await round.getByRole('button', { name: 'Put White gloss 3 x 6 beside' }).click(); assert.deepEqual(await round.locator('article h2').allInnerTexts(), ['Deep green', 'Petrol', 'White gloss 3 x 6'], 'a new one takes the last place');
  await page.setViewportSize({ width: 1024, height: 768 }); await page.waitForFunction(() => document.querySelectorAll('.round article').length === 2); await shot(page, 'round-pair-tablet'); await page.setViewportSize({ width: 390, height: 844 }); await shot(page, 'round-pair-phone'); await page.setViewportSize({ width: 1440, height: 900 });
  await page.keyboard.press('Escape'); await round.getByText('You have said something about 2 of 4').waitFor(); await page.setViewportSize({ width: 390, height: 844 }); await shot(page, 'round-phone');
  assert.ok(await page.evaluate(() => { const r = document.querySelector('.round')!; return r.scrollWidth <= r.clientWidth; }), 'nothing runs off a phone'); await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await shot(page, 'round-dark'); await page.keyboard.press('Escape'); assert.equal(await round.count(), 0); await page.getByText('The customer said: Love it (color) “Just what I dreamed of”').waitFor(); await shot(page, 'round-after');
  await save(page); const job = readJob(await stored(page)); assert.deepEqual(job.choices!.map(c => c.said?.answer ?? null), [null, 'love', null, 'no']);
});

test('the customer asks for more like these, takes it back, asks again, and finds round 2 above round 1', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } }), show = async (text: string) => {
    await page.evaluate(t => (window as any).store('job.json', t), text); await page.reload(); await page.getByRole('button', { name: 'Open a job file' }).click(); await page.getByTitle('Several designs of this space side by side, each with its price').click(); await page.getByRole('button', { name: 'Show the customer' }).click();
  }, sizes = async (name: string) => { for (const [size, width, height] of [['tablet', 1024, 768], ['phone', 390, 844], ['wide', 1440, 900]] as const) { await page.setViewportSize({ width, height }); await shot(page, `${name}-${size}`); assert.ok(await page.evaluate(() => { const r = document.querySelector('.round')!; return r.scrollWidth <= r.clientWidth; }), `${name}: nothing runs off at ${width}`); } };
  await show(writeJob(four())); const round = page.getByRole('dialog', { name: 'Designs for you' }), pictures = (n: number) => page.waitForFunction(n => document.querySelectorAll('.round .view img').length === n, n);
  await page.setViewportSize({ width: 1920, height: 1080 }); assert.deepEqual(await page.evaluate(() => { const b = document.querySelector('.round')!.getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; }), [0, 0, 1920, 1080], 'nothing of the contractor shows beside it on a big screen'); await shot(page, 'big'); await page.setViewportSize({ width: 1440, height: 900 });
  assert.equal(await round.getByRole('button', { name: 'More like these' }).count(), 0, 'nothing to be like yet'); await pictures(4);
  await round.getByRole('group', { name: 'What you say of Deep green' }).getByRole('button', { name: 'Love it' }).click(); await round.getByRole('group', { name: 'What you say of Clay' }).getByRole('button', { name: 'Not for us' }).click(); await round.getByLabel('Compare Petrol').check(); await round.getByLabel('Compare Deep green').check(); await sizes('dock');
  await round.getByRole('button', { name: 'More like these' }).click(); await sizes('ask'); await round.getByLabel('What should be different?').fill('A little calmer'); await page.keyboard.press('Enter'); await round.getByText('Round 2 is asked for.').waitFor(); await sizes('asked');
  await round.getByRole('button', { name: 'Take it back' }).click(); await round.getByRole('button', { name: 'More like these' }).click(); assert.equal(await round.getByLabel('What should be different?').inputValue(), 'A little calmer', 'their words are not lost'); await round.getByRole('button', { name: 'Ask for round 2' }).click(); await round.getByText('Round 2 is asked for.').waitFor();
  await page.keyboard.press('Escape'); await save(page); let job = readJob(await stored(page)); assert.match(askWords(job)!, /SECOND ROUND[\s\S]*“A little calmer”/);
  // The AI makes the round. A copy it has not changed yet is not shown as something new.
  await show(writeJob(addChoice(job, 'Moss', job.choices![1].id))); await round.getByText('Round 2 is being made.').waitFor(); assert.equal(await round.locator('article').count(), 4); await page.keyboard.press('Escape');
  const b = job.choices![1].id, tile = job.layers.find(l => l.type === 'field')!; for (const [name, color] of [['Moss', '#5d7355'], ['Fern with cream', '#3f6b52'], ['Sage', '#93a68c']]) { job = addChoice(job, name, b); job = changeChoice(job, job.openChoice!, { note: 'The green you love, softer.' }); job = { ...job, materials: job.materials.map(m => tile.type === 'field' && m.id === tile.material ? { ...m, color } as typeof m : m) }; }
  await show(writeJob(job)); await round.getByRole('heading', { name: 'Round 2' }).waitFor(); assert.deepEqual(await round.locator('article h2').allInnerTexts(), ['Moss', 'Fern with cream', 'Sage', 'White gloss 3 x 6', 'Deep green', 'Petrol', 'Clay']); await round.getByText('From B, Deep green').first().waitFor(); await round.getByText('You asked for A little calmer').waitFor(); await pictures(7);
  assert.equal(await round.getByText('Round 2 is asked for.').count(), 0); assert.equal(await round.getByRole('group', { name: 'What you say of Deep green' }).getByRole('button', { name: 'Love it' }).getAttribute('aria-pressed'), 'true'); assert.doesNotMatch(await words(page), /\$|price|proposal/i); await sizes('second');
  if (process.env.SCREENSHOTS) { await round.evaluate(r => r.scrollTo(0, 620)); await shot(page, 'second-below'); await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await shot(page, 'second-dark'); }
});
