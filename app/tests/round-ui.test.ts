// The round of designs as a customer sees it (ui/RoundView.tsx): pictures without prices, one large, two side by side, and what they say kept in the job for the AI to read.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addChoice, changeChoice, openChoice } from '../src/core/choices.ts';
import { readJob, writeJob } from '../src/core/job.ts';
import { saidWords, withAnswer, withSaid } from '../src/core/said.ts';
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
  await round.getByRole('button', { name: 'Not for us' }).click(); await page.keyboard.press('Escape');
  await round.getByLabel('Compare Deep green').check(); await round.getByLabel('Compare Petrol').check(); await round.getByRole('button', { name: 'See 2 side by side' }).click(); assert.equal(await round.locator('article').count(), 2); await shot(page, 'round-pair');
  await page.keyboard.press('Escape'); await round.getByText('You have said something about 2 of 4').waitFor(); await page.setViewportSize({ width: 390, height: 844 }); await shot(page, 'round-phone');
  assert.ok(await page.evaluate(() => { const r = document.querySelector('.round')!; return r.scrollWidth <= r.clientWidth; }), 'nothing runs off a phone'); await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await shot(page, 'round-dark'); await page.keyboard.press('Escape'); assert.equal(await round.count(), 0); await page.getByText('The customer said: Love it (color) “Just what I dreamed of”').waitFor(); await shot(page, 'round-after');
  await save(page); const job = readJob(await stored(page)); assert.deepEqual(job.choices!.map(c => c.said?.answer ?? null), [null, 'love', null, 'no']);
});
