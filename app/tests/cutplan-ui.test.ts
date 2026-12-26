// The Cutting step arranges stones beside the screen: a sign says so, the page can be used meanwhile, and what comes is the plan everything else works from.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readJob } from '../src/core/job.ts';
import { cutPlan, placedOf } from '../src/make/nest.ts';
import { app, shot } from './browser.ts';

test('stones are arranged beside the screen, with a sign, and again after a change', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } }), job = readJob(readFileSync(new URL('../samples/mural-wall.json', import.meta.url), 'utf8')); page.setDefaultTimeout(60000);
  const rows = () => page.locator('.inlay-cuts table').first().locator('tbody tr').evaluateAll(all => all.map(r => [r.querySelector('b')!.textContent, r.children[1].textContent, r.children[2].querySelector('b')!.textContent, r.children[3].textContent]));
  const expected = (j: typeof job) => cutPlan(j).stones.map(s => [s.material.name, String(placedOf(s).length), String(s.sheets.length), `${Math.round(s.yield * 100)}%`]);
  await page.getByRole('button', { name: 'Open the mural wall sample' }).click(); await page.getByRole('navigation').getByRole('button', { name: 'Cutting', exact: true }).click();
  await page.getByText('Arranging the pieces on their stone').waitFor(); await page.getByRole('heading', { name: 'Inlay, arranged for cutting' }).waitFor(); assert.deepEqual(await rows(), expected(job));
  const gap = page.getByLabel('Between pieces', { exact: true }), files = page.getByRole('button', { name: 'DXF', exact: true }).first(); await gap.fill('1/2'); await gap.press('Enter');
  // The last arrangement can still be read, but its files are not handed out for the new sizes.
  await page.getByText('Arranging again').waitFor(); assert.ok(await files.isDisabled()); assert.equal((await rows()).length, expected(job).length); await shot(page, 'cutplan-again');
  await page.getByText('Arranging again').waitFor({ state: 'detached' }); assert.ok(await files.isEnabled()); assert.deepEqual(await rows(), expected({ ...job, rules: { ...job.rules, cutGap: 12.7 } }));
  await page.getByRole('button', { name: 'Undo' }).click(); await page.getByText('Arranging again').waitFor(); await page.getByText('Arranging again').waitFor({ state: 'detached' }); assert.deepEqual(await rows(), expected(job));
  await page.context().close();
});
