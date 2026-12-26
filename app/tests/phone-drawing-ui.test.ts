// The drawing and the drawing editor on a phone and an upright tablet, in the real app and touched with a finger: nothing covers the work, nothing runs out
// sideways, and everything can be hit. And in every step that orders or builds, what is not counted yet is named and put right with one button.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Page } from 'playwright-core';
import { assemble, startBuild } from '../src/core/assembly.ts';
import { fitIn } from '../src/core/fitted.ts';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { newInlay, newJob, newSurface } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { catalog } from '../server/catalog.ts';
import { app, shot } from './browser.ts';

const sample = (): Job => readJob(readFileSync(new URL('../samples/marble-bathroom.json', import.meta.url), 'utf8'));
async function open(job: Job, width: number, height: number): Promise<Page> {
  const page = await app({ viewport: { width, height }, hasTouch: true, isMobile: true }); page.setDefaultTimeout(20000);
  await page.evaluate(t => (window as any).store('job.json', t), writeJob(job)); await page.getByRole('button', { name: 'Open a job file' }).click(); return page;
}
const step = (page: Page, name: string) => page.getByRole('navigation').getByRole('button', { name, exact: true }).click();
/** What is in the window, runs out of it or is too small for a finger. The row of steps is meant to be pushed sideways. */
const wrong = (page: Page) => page.evaluate(() => [...document.documentElement.scrollWidth > innerWidth ? [`the page is ${document.documentElement.scrollWidth} wide`] : [], ...[...document.querySelectorAll<HTMLElement>('button, select, input, summary')].filter(e => !e.closest('.work > nav')).flatMap(e => {
  const b = e.getBoundingClientRect(), high = Math.max(b.height, e.closest('label')?.getBoundingClientRect().height ?? 0), name = `${e.tagName} ${e.getAttribute('aria-label') ?? e.textContent?.slice(0, 30)}`; if (!b.width || !b.height || b.bottom <= 0 || b.top >= innerHeight) return [];
  return b.right > innerWidth + 1 ? [`${name} runs out: ${b.right}`] : high < 39.5 ? [`${name} is ${high} high`] : [];
})]);
const box = async (page: Page, css: string) => (await page.locator(css).first().boundingBox())!;
type Box = Awaited<ReturnType<typeof box>>; const apart = (a: Box, b: Box) => a.x + a.width <= b.x + 1 || b.x + b.width <= a.x + 1 || a.y + a.height <= b.y + 1 || b.y + b.height <= a.y + 1;

for (const [width, height] of [[390, 844], [768, 1024]]) test(`drawing and moving tile with a finger at ${width} x ${height}`, async () => {
  const page = await open(sample(), width, height); await step(page, 'Drawing');
  for (const name of ['Bathroom floor', 'Back wall']) {
    await page.locator('.surfaces button').filter({ hasText: name }).first().click(); await page.waitForTimeout(500); assert.deepEqual(await wrong(page), [], name);
    // The sizes along the sides are read too, so the tools must not lie on them. On a phone tools and zoom have room of their own.
    const tools = await box(page, '.pick-tool'); for (const d of await page.locator('.drawing .dimension').all()) { const b = await d.boundingBox(); assert.ok(b && apart(tools, b), `${name}: the tools cover ${await d.textContent()}`); }
    if (width < 600) for (const over of ['.pick-tool', '.board > .zoom']) assert.ok(apart(await box(page, over), await box(page, '.drawing')), `${over} lies over the drawing`);
    await page.getByRole('button', { name: 'Move tile', exact: true }).click(); await page.waitForTimeout(700); assert.deepEqual(await wrong(page), [], `${name}, moving tile`);
    const seen = await box(page, '.drawing'); assert.ok(seen.height >= 180 && seen.width >= width * 0.8, `${name}: ${seen.width} x ${seen.height} is left of the drawing`); await shot(page, `phone-${width}-move-${name.toLowerCase().replaceAll(' ', '-')}`);
    await page.getByRole('button', { name: 'Look round', exact: true }).click(); await page.getByRole('complementary', { name: 'Surfaces' }).waitFor();
  }
  await page.context().close();
});

for (const [width, height] of [[390, 844], [768, 1024]]) test(`an inlay is drawn and bent with a finger at ${width} x ${height}`, async () => {
  const job = newJob('entry', 'Entry', 'in'); job.surfaces = [newSurface('wall', 'Entry wall', 'wall', inches(60), inches(48))];
  const { layer, materials } = newInlay('inlay', 'Inlay', 'wall', { id: 'b9-test', canvas: { rect: [20, 20] }, ground: 'W', stones: { W: 'crema', V: 'emperador' }, seams: 'bisect', parts: [{ t: 'rib', p: [[-7, 6], [0, 2], [7, 6]], w: 1, s: 'V' }] }, [inches(30), inches(24)], [inches(60), inches(48)], job.materials, 'grout-white'); job.layers = [layer]; job.materials.push(...materials);
  const page = await open(job, width, height); await step(page, 'Drawing'); await page.getByRole('button', { name: 'Edit the drawing', exact: true }).click(); await page.waitForTimeout(400); assert.deepEqual(await wrong(page), []);
  const svg = page.getByRole('img', { name: 'Drawing being changed' }), all = (await svg.boundingBox())!; assert.ok(all.width >= width - 2 && all.height >= 280, `${all.width} x ${all.height}`);
  for (const name of ['Drawing tools', 'Drawing details']) { const p = (await page.getByRole('complementary', { name }).boundingBox())!; assert.ok(p.width > 180 && p.height > 200 && p.y >= all.y + all.height - 1, `${name} lies below the drawing`); }
  const spot = (x: number, y: number) => svg.evaluate((el, [x, y]) => { const p = new DOMPoint(x, y).matrixTransform((el as SVGSVGElement).getScreenCTM()!); return [p.x, p.y] as const; }, [x, y]);
  await page.touchscreen.tap(...await spot(0, 2)); await page.locator('.redraw .corner').first().waitFor(); await shot(page, `phone-${width}-editor`);
  const dot = (await page.locator('.redraw .corner').first().boundingBox())!; assert.ok(dot.width >= 9, `a dot is ${dot.width} wide on the screen`);
  // Touched 13 px beside its dot, the end of the stem still comes along.
  const [x, y] = await spot(-7, 6), [x2, y2] = await spot(-7, -2); await page.mouse.move(x, y + 13); await page.mouse.down(); await page.mouse.move(x2, y2 + 6); await page.mouse.move(x2, y2); await page.mouse.up();
  const ends = await page.locator('.redraw .corner').evaluateAll(c => c.map(e => Number(e.getAttribute('cy')))); assert.ok(Math.min(...ends) < -1, `the end was not taken along: ${ends}`);
  await page.getByRole('button', { name: 'Use this drawing' }).click(); await svg.waitFor({ state: 'hidden' }); await page.context().close();
});

test('Estimate, Install and the buying list name what was drawn later, and the button in one of them puts all right', async () => {
  const c = catalog(), start = sample(), plain: Job = { ...start, surfaces: start.surfaces.map(s => ({ ...s, openings: s.openings.filter(o => o.type !== 'pipe') })) }, built = assemble(plain, c, { ...startBuild(plain), system: 'laticrete', picks: [], skip: [] }).job;
  const page = await open(fitIn(built, 'shower-right-wall', 'valve', [inches(18), inches(40)]).job, 390, 844), late = page.locator('.late');
  for (const [name, paper] of [['Buying list', null], ['Estimate', 'Proposal'], ['Install', 'Job package']] as const) {
    await step(page, name); await late.getByText('not counted yet').waitFor(); await shot(page, `phone-late-${name.toLowerCase().replace(' ', '-')}`); assert.ok((await late.boundingBox())!.width <= 390, name);
    if (name === 'Estimate') await page.getByRole('button', { name: 'The proposal' }).click(); // on a phone it takes turns with the numbers
    if (paper) await page.frameLocator(`iframe[title="${paper}"]`).locator('[data-late]').waitFor();
  }
  await late.getByRole('button', { name: 'Bring it up to date' }).click(); await late.waitFor({ state: 'detached' });
  await page.frameLocator('iframe[title="Job package"]').locator('[data-late]').waitFor({ state: 'detached' });
  await step(page, 'Estimate'); await page.waitForTimeout(1500); assert.equal(await late.count(), 0); await page.context().close();
});
