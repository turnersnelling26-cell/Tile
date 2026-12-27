// The usual shower in one press, on to a composed wall and the rest of the room: what the screens say of its colors, surfaces and metal.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readJob } from '../src/core/job.ts';
import { app, shot, stored } from './browser.ts';

type Page = Awaited<ReturnType<typeof app>>;
const rest = (page: Page) => page.getByRole('region', { name: 'The rest of the room' }), tray = (page: Page) => page.locator('.compose-wall'), drawn = async (page: Page) => { await page.waitForFunction(() => { const all = [...document.querySelectorAll('.carry img')] as HTMLImageElement[]; return all.length === 3 && all.every(i => i.complete && i.naturalWidth > 0); }); await page.waitForTimeout(500); };
const themed = async (theme: 'light' | 'dark', width: number, height: number) => { const page = await app({ viewport: { width, height }, colorScheme: theme, ...width < 600 ? { hasTouch: true, isMobile: true } : {} }); page.setDefaultTimeout(60000); await page.evaluate(t => { document.documentElement.dataset.theme = t; }, theme); return page; };
const usual = async (page: Page) => { await page.getByRole('region', { name: 'Start a job' }).getByRole('button', { name: /^Shower/ }).click(); await page.getByRole('button', { name: /^A usual shower/ }).waitFor(); };

for (const [theme, width, height] of [['light', 1440, 900], ['dark', 390, 844]] as const) test(`a usual shower in one press, then its tile and the rest of the room (${theme}, ${width})`, async () => {
  const page = await themed(theme, width, height); await usual(page); await shot(page, `usual-form-${width}`); await page.getByRole('button', { name: /^A usual shower/ }).click();
  await page.getByRole('region', { name: 'Compose the walls' }).waitFor(); await shot(page, `usual-made-${width}`); await page.getByRole('region', { name: 'Compose the walls' }).getByRole('button', { name: /^Lagoon/ }).click(); await tray(page).getByRole('button', { name: 'Keep' }).and(page.locator(':enabled')).waitFor(); await page.waitForTimeout(400); await tray(page).getByRole('button', { name: 'Keep' }).click(); await drawn(page); await shot(page, `usual-ways-${width}`);
  assert.equal(await rest(page).locator('.carry-metal').count(), 3); assert.match(await rest(page).locator('.carry-metal').first().textContent() ?? '', /^Metal: (chrome|nickel or stainless|gold or brass|dark bronze|black)$/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await rest(page).getByRole('listitem').getByRole('button').first().click(); await page.waitForTimeout(900); if (width > 600) await page.locator('.picture-line').getByText(/surfaces/).waitFor(); await shot(page, `usual-laid-${width}`);
  if (width > 600) {
    const line = await page.locator('.picture-line').textContent() ?? '', panel = await page.locator('.composed .hint').textContent() ?? ''; assert.equal(/(\d+) surfaces/.exec(line)?.[1] ?? line, /(\d+) surfaces/.exec(panel)?.[1]);
    const tile = page.locator('.wearing').getByRole('button', { name: 'Choose tile from pictures' }); assert.match(await tile.textContent() ?? '', /Zellige Neo, \d colors/); assert.match(await tile.locator('i').first().getAttribute('style') ?? '', /linear-gradient/);
    await page.getByRole('button', { name: 'Save', exact: true }).click(); await page.waitForFunction(() => document.querySelector('header .status')?.textContent === 'Saved.'); const job = readJob(await stored(page)), back = job.surfaces.find(s => s.id === 'shower-back-wall')!, xs = back.outline.map(p => p[0]), ys = back.outline.map(p => p[1]);
    assert.ok(Math.abs(Math.max(...xs) - Math.min(...xs) - 1524) < 1); assert.ok(Math.max(...ys) - Math.min(...ys) > 2300); assert.equal(back.openings.length, 1); assert.ok(job.surfaces.some(s => /curb/.test(s.id)));
  }
});
for (const [file, theme, width, height] of [['curtain-powder-room', 'light', 1440, 900], ['herringbone-shower', 'dark', 1440, 900], ['golden-string-bar', 'light', 1440, 900]] as const) test(`the three ways of ${file} (${theme}, ${width})`, async () => {
  const page = await themed(theme, width, height), text = readFileSync(new URL(`../samples/${file}.json`, import.meta.url), 'utf8'), job = readJob(text), wall = job.composed?.flatMap(r => r.surfaces).find(id => job.surfaces.some(s => s.id === id && s.type === 'wall')); await page.evaluate(t => (window as any).store('job.json', t), text); await page.getByRole('button', { name: /^Open/ }).first().click();
  if (wall) await page.getByRole('list').getByRole('button', { name: new RegExp(`^${job.surfaces.find(s => s.id === wall)!.name}`, 'i') }).first().click(); const again = page.locator('.composed').getByRole('button', { name: 'The rest of the room' }); if (!wall) { await page.close(); return; } await again.click(); await page.getByRole('button', { name: '3D view' }).click(); await drawn(page); await page.waitForTimeout(600); await shot(page, `${file}-${width}`);
  await rest(page).getByRole('listitem').getByRole('button').first().click(); await page.waitForTimeout(1200); await shot(page, `${file}-deep-${width}`); await rest(page).getByRole('listitem').getByRole('button').nth(2).click(); await page.waitForTimeout(1200); await shot(page, `${file}-light-${width}`);
});
