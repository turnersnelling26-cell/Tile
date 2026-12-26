// The layers under the tile, drawn cut back: the tile lies there in its own pattern.
import test from 'node:test';
import assert from 'node:assert/strict';
import { app, shot } from './browser.ts';

test('under Setting the tile is drawn in the pattern it is laid in', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } }), step = (name: string) => page.getByRole('navigation', { name: 'Show as' }).getByRole('button', { name, exact: true }).click(); page.setDefaultTimeout(15000);
  await page.getByRole('button', { name: 'Open the restaurant bar sample' }).click(); await step('Setting'); const under = page.locator('.under svg'), tile = under.locator('g[transform] path');
  await under.waitFor(); await tile.first().waitFor(); await shot(page, 'cutaway-bar'); const d = (await tile.evaluateAll(all => all.map(p => p.getAttribute('d')).join(''))); assert.ok(d.length > 100);
  // Herringbone: its sides run at an angle, as they never do in a bond.
  const slanted = [...d.matchAll(/[ML]?(-?[\d.]+)[ ,](-?[\d.]+)/g)].map(m => [Number(m[1]), Number(m[2])]).some(([x, y], i, all) => i > 0 && Math.abs(x - all[i - 1][0]) > 5 && Math.abs(y - all[i - 1][1]) > 5); assert.ok(slanted);
  assert.equal(await under.locator('g[transform]').count(), 1, 'one field, at the end'); await page.context().close();
});
