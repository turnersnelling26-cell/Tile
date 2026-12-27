// A wall composed by an AI, opened by a person: the app says so, sees that the tile was moved, and works the picture out again in one press.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compose, driftedFrom } from '../src/core/compose.ts';
import { readJob, writeJob, type FieldLayer } from '../src/core/job.ts';
import { app, save, shot, stored, type } from './browser.ts';

const read = () => { const job = readJob(readFileSync(new URL('../samples/kitchen-backsplash.json', import.meta.url), 'utf8')), wall = job.surfaces.find(s => s.name === 'Window wall')!, layer = job.layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === wall.id)!, tile = job.materials.find(m => m.id === layer.material)!;
  return compose({ ...job, materials: [...job.materials, { ...tile, id: 'deep-blue', name: 'Deep blue 3 x 6', color: '#31506e' }] }, { surfaces: [wall.id], unit: 25.4, tiles: { low: 'deep-blue', high: tile.id }, paint: [{ tiles: ['low', 'high'], tone: 'y / h' }] }).job; };

test('a composed wall says so, notices that its tile moved, and is worked out again with Undo', async () => {
  const page = await app(); page.setDefaultTimeout(60000); await page.evaluate(t => (window as any).store('job.json', t), writeJob(read())); await page.getByRole('button', { name: /^Open/ }).first().click();
  await page.getByRole('button', { name: /Window wall/ }).first().click(); const part = page.locator('.composed'), again = part.getByRole('button', { name: 'Work it out again' });
  await part.getByText('One picture, chosen tile by tile.').waitFor(); await page.waitForTimeout(600); assert.equal(await again.count(), 0, 'as it was composed');
  await type(page, 'Start up', '4.5'); await again.waitFor(); await part.getByText(/changed since/).waitFor(); await shot(page, 'composed-moved');
  await again.click(); await again.waitFor({ state: 'detached' }); await shot(page, 'composed-again');
  await save(page); assert.deepEqual(driftedFrom(readJob(await stored(page))), { surfaces: [], why: null });
  await page.getByRole('button', { name: 'Undo', exact: true }).click(); await again.waitFor();
});
