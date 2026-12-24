// Designs to choose from in the real app: a second one is made, changed, compared, priced and put on the proposal beside the first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { designs } from '../src/core/choices.ts';
import { readJob, type FieldLayer } from '../src/core/job.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('a second design is made from the first, and the client gets both on one proposal', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } }), button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
  await button(/kitchen backsplash/).click();
  await button('Compare designs').click(); await page.getByRole('heading', { name: 'Give the client a choice' }).waitFor();
  await page.locator('.shown-as img').waitFor(); await shot(page, 'choices-none');
  await button(/^Add a second design/).click();
  // On the drawing, with B open. Its tile is changed from the pictures.
  assert.equal(await button(/^Design B/).getAttribute('aria-pressed'), 'true');
  await page.getByLabel('Layer name').first().waitFor();
  const tile = page.getByLabel('Tile', { exact: true }).first(), options = await tile.locator('option').evaluateAll(o => o.map(x => (x as HTMLOptionElement).value)), was = await tile.inputValue(), other = options.find(o => o && o !== was)!;
  await tile.selectOption(other);
  await button('Compare').click(); await page.getByRole('heading', { name: 'Designs to choose from' }).waitFor();
  await page.waitForFunction(() => document.querySelectorAll('.shown-as img').length === 2);
  await type(page, 'Name of A', 'Classic white'); await page.getByLabel('For the client, A').fill('Bright, and easy to match later.'); await page.getByLabel('For the client, A').blur();
  await page.getByRole('article', { name: 'A. Classic white' }).waitFor(); await shot(page, 'choices');
  // Priced: rates count for both, one amount only for B.
  await button('To the proposal').click(); await button('Start the estimate').click(); await type(page, 'Rate: Set wall tile', '20');
  await button('Add an amount only to B').click(); await type(page, 'Amount for Extra work', '150');
  const paper = page.frameLocator('iframe[title="Proposal"]');
  await paper.getByText('Choose one').waitFor(); await paper.locator('[data-choice=B] img').waitFor(); assert.equal(await paper.locator('section.one').count(), 2); assert.equal(await paper.getByText('Extra work').count(), 1);
  await page.waitForTimeout(600); await shot(page, 'choices-proposal');
  // Back to A by its letter: its own tile is there, and Undo goes back to B.
  await button(/^Design A/).click(); await button('Drawing').click(); assert.equal(await tile.inputValue(), was);
  await button('Undo').click(); assert.equal(await tile.inputValue(), other); await button('Redo').click();
  await save(page);
  const job = readJob(await stored(page)), list = designs(job);
  assert.deepEqual(list.map(d => [d.letter, d.open, (d.job.layers[0] as FieldLayer).material]), [['A', true, was], ['B', false, other]]); assert.equal(list[0].name, 'Classic white');
  // The client takes B. It is open, and the proposal has one design again.
  await button('Compare').click(); await page.getByRole('article', { name: /^B\./ }).getByRole('button', { name: 'Client chose this' }).click();
  assert.equal(await button(/^Design B/).getAttribute('aria-pressed'), 'true');
  await button('To the proposal').click(); await paper.getByText('Accepted').waitFor(); assert.equal(await paper.getByText('Choose one').count(), 0); await paper.getByText('Extra work').waitFor();
  await button('Compare').click(); await button(/^Remove A/).click(); await page.getByRole('heading', { name: 'Give the client a choice' }).waitFor(); assert.equal(await button(/^Design /).count(), 0);
});
