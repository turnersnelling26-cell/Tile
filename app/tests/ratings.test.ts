// Rating the designs in the app, and the ratings files of the inlay project.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { readRatings, writeRatings } from '../src/core/ratings.ts';
import { app, shot, stored } from './browser.ts';

const designs = new URL('../../inlay/designs/', import.meta.url), text = (path: string) => readFileSync(new URL(path, designs), 'utf8');

test('the ratings the owner gave before are read, and come out again with nothing lost', () => {
  let files = 0;
  for (const b of readdirSync(designs)) {
    if (!existsSync(new URL(`${b}/ratings.json`, designs))) continue;
    files++;
    const raw = JSON.parse(text(`${b}/ratings.json`)), got = readRatings(text(`${b}/ratings.json`)), ids = Object.keys(raw.ratings);
    assert.equal(got.overall, raw.overall_note ?? ''); assert.deepEqual(Object.keys(got.ratings), ids);
    for (const id of ids) assert.deepEqual(got.ratings[id], { reasons: [], note: '', ...raw.ratings[id] });
    assert.deepEqual(readRatings(writeRatings(got, ids, '2026-12-24')), got);
  }
  assert.ok(files >= 3);
});

test('what is no ratings file is refused, and only designs of the batch are written, in its order', () => {
  for (const bad of ['', '[]', '{}', '{"ratings":{"a":{"verdict":"great"}}}', '{"ratings":{"a":null}}']) assert.throws(() => readRatings(bad), bad);
  const r = (note: string) => ({ verdict: 'keep' as const, reasons: [], note });
  assert.equal(writeRatings({ overall: '', ratings: { b: r('2'), x: r('3'), a: r('1') } }, ['a', 'b'], '2026-12-24'),
    JSON.stringify({ exported: '2026-12-24', source: 'Tile app', ratings: { a: r('1'), b: r('2') } }, null, 2) + '\n');
});

test('designs are rated in the real app, kept by the browser, and saved as a ratings file', async () => {
  const page = await app();
  page.setDefaultTimeout(20000);
  await page.getByRole('button', { name: 'Rate the designs' }).click();
  // The newest batch comes first.
  const newest = readdirSync(designs).sort().pop()!, [first, second] = JSON.parse(text(`${newest}/candidates.json`));
  await page.getByRole('img', { name: `Preview of ${first.id}` }).waitFor();
  assert.equal(await page.getByLabel('Batch', { exact: true }).inputValue(), newest);
  await page.getByRole('button', { name: 'Almost' }).click();
  await page.getByLabel('Colors clash').check();
  await page.getByLabel('Note on this design').fill('Fewer clouds');
  await shot(page, 'rating');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('img', { name: `Preview of ${second.id}` }).waitFor();
  assert.equal(await page.getByLabel('Note on this design').count(), 0);
  await page.getByRole('button', { name: 'Reject' }).click(); await page.getByRole('button', { name: 'Keep' }).click();
  await page.getByLabel('Note on the whole batch').fill('Better flowers');
  // Still there after the page is opened again.
  await page.reload();
  await page.getByRole('button', { name: 'Rate the designs' }).click();
  await page.getByRole('img', { name: `Preview of ${first.id}` }).waitFor();
  assert.equal(await page.getByLabel('Note on this design').inputValue(), 'Fewer clouds'); assert.ok(await page.getByLabel('Colors clash').isChecked());
  await page.evaluate(() => { (window as any).pickName = 'ratings.json'; });
  await page.getByRole('button', { name: /^Save the ratings of/ }).click();
  await page.getByRole('status').getByText('Saved.').waitFor();
  const saved = readRatings(await stored(page, 'ratings.json'));
  assert.equal(saved.overall, 'Better flowers');
  assert.deepEqual(saved.ratings[first.id], { verdict: 'almost', reasons: ['Colors clash'], note: 'Fewer clouds' });
  assert.deepEqual(saved.ratings[second.id], { verdict: 'keep', reasons: [], note: '' });
  // The owner's older ratings are shown, and one that is changed here can be put back.
  await page.getByLabel('Batch', { exact: true }).selectOption('batch-001');
  assert.match(await page.locator('.rating').innerText(), /1 of 30, 30 rated/);
  const verdict = () => page.locator('.rating [aria-label="Your rating"] [aria-pressed=true]').innerText(), was = await verdict(), other = was === 'Keep' ? 'Reject' : 'Keep';
  await page.getByRole('button', { name: other, exact: true }).click(); assert.equal(await verdict(), other);
  await page.getByRole('button', { name: 'Back to the rating in the file' }).click(); assert.equal(await verdict(), was);
  await page.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Open a job file' }).waitFor();
});
