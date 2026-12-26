// A house plan brought into the real app: scale, rooms by a click and by tracing, corrected, and a job made from them; the same through MCP's tool.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { before, test } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright-core';
import { Client } from '../server/client.ts';
import { Eyes } from '../server/eyes.ts';
import { startServer, type Running } from '../server/server.ts';
import { makeTools } from '../server/tools.ts';
import { ringArea } from '../src/core/geometry.ts';
import { readJob, type Surface } from '../src/core/job.ts';
import { dist, ending, jobs } from './home.ts';
import { housePlan, onSheet, ROOMS } from './houseplan.ts';

const file = join(jobs, 'Miller house.pdf'), bare = join(jobs, 'No scale.pdf'); writeFileSync(file, housePlan({ filled: true, scale: 0.25 }, 2)); writeFileSync(bare, housePlan({ filled: false, scale: 0.25, note: 'NOT TO SCALE' }));
let server: Running, browser: Browser;
before(async () => { server = await startServer({ port: 0, jobs, dist, version: 'v' }); browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' })); ending.push(() => server.close(), () => browser.close()); });
const shot = (page: Page, name: string) => process.env.SCREENSHOTS ? page.screenshot({ path: join(process.env.SCREENSHOTS, `${name}.png`) }) : null;
const open = async (size = { width: 1440, height: 900 }) => { const page = await (await browser.newContext({ viewport: size })).newPage(); page.setDefaultTimeout(20000); page.on('pageerror', e => { throw e; }); await page.goto(server.url); return page; };
const sqft = (s: Surface) => (ringArea(s.outline) - s.openings.reduce((n, o) => n + ringArea(o.outline), 0)) / 304.8 ** 2, near = (a: number, b: number, off = 0.01) => assert.ok(Math.abs(a / b - 1) < off, `${a} instead of ${b}`);
/** Where a place of the house is on the screen. */
const place = async (page: Page, x: number, y: number) => page.getByRole('img', { name: 'The plan, with the rooms taken off it' }).evaluate((e, [px, py]) => { const svg = e as unknown as SVGSVGElement, p = new DOMPoint(px, py).matrixTransform(svg.getScreenCTM()!); return [p.x, p.y] as [number, number]; }, onSheet(x, y, 0.25));
const click = async (page: Page, x: number, y: number) => { const p = await place(page, x, y); await page.mouse.move(...p); await page.mouse.click(...p); };

test('two baths, a kitchen and an entry are taken off a PDF, and start a job', async () => {
  const page = await open(); await page.getByRole('button', { name: /Start from a floor plan/ }).click(); await page.getByRole('heading', { name: 'How it goes' }).waitFor(); await shot(page, 'plan-give');
  await page.getByLabel('Floor plan', { exact: true }).setInputFiles(file); await page.getByText(`1/4" = 1'-0"`).waitFor(); const start = page.getByRole('button', { name: /^Start the job/ }); assert.ok(await start.isDisabled()); await shot(page, 'plan-open');
  const on = page.getByRole('list', { name: 'Rooms on this sheet' }), taken = page.getByRole('list', { name: 'Taken off' });
  await on.getByRole('button', { name: /Bath 2/ }).click(); await page.getByText(/The sheet says 8'-3 1\/2" x 8'-0": it agrees/).waitFor(); await taken.getByText('66.33 sq ft').waitFor();
  await shot(page, 'plan-found'); await page.getByLabel('Tile on the walls').check(); await shot(page, 'plan-bath');
  await on.getByRole('button', { name: /Bath 1/ }).click(); await page.getByText(/A tub, shower or counter may end the floor there/).waitFor(); await taken.getByText('27.50 sq ft').waitFor();
  // The entry has its label; the kitchen is clicked on the sheet. Its island stays out.
  await click(page, 30, 220); await taken.getByText('138.00 sq ft').waitFor(); await page.getByText('Left out: 18.00 sq ft').waitFor(); await on.getByRole('button', { name: 'Entry' }).click(); await taken.getByText(/53\.6[23] sq ft/).waitFor();
  // A side is dragged to a line of the drawing: the closet of the entry gets tile too when its corner is taken out by hand, so here only the far wall moves and comes back by undo.
  const [x, y] = await place(page, 200, 201); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y - 20); await page.mouse.move(x, y - 60); await page.mouse.up(); await taken.getByText(/53\.6[23] sq ft/).waitFor({ state: 'detached' }); await page.getByRole('button', { name: 'Undo' }).click(); await taken.getByText(/53\.6[23] sq ft/).waitFor();
  // The slanted room is not found, so it is traced; corners go exactly to those of the drawing.
  await on.getByRole('button', { name: 'Sunroom' }).click(); await page.getByText('No closed walls were found').waitFor();
  for (const [a, b] of [[301, 1], [419, 1], [421, 71], [361, 119], [299, 121]]) await click(page, a, b); await shot(page, 'plan-trace'); await page.keyboard.press('Enter'); await taken.getByText('Sunroom').waitFor();
  const sun = (120 * 120 - 60 * 48 / 2) / 144; await taken.getByText(`${sun.toFixed(2)} sq ft`).waitFor(); await shot(page, 'plan-all');
  // It is all there when the same file is brought again.
  await page.reload(); await page.getByRole('button', { name: /Start from a floor plan/ }).click(); await page.getByLabel('Floor plan', { exact: true }).setInputFiles(file); await page.getByText('5 rooms that you took off this file before are here again.').waitFor();
  await page.getByRole('button', { name: 'Start the job, 9 surfaces' }).click(); await page.getByRole('button', { name: 'Add a surface or space' }).waitFor(); await page.waitForTimeout(800); await shot(page, 'plan-job');
  const listed = server.store.list(), job = readJob(server.store.read(listed[0].id).text), by = (n: string) => job.surfaces.find(s => s.name === n)!; assert.equal(job.name, 'Miller house');
  for (const [name, r] of Object.entries(ROOMS)) near(sqft(by(name)), r.area / 144); near(sqft(by('Sunroom')), sun, 0.001); assert.equal(job.surfaces.filter(s => s.name.startsWith('Bath 2, wall')).length, 4); assert.match(job.notes, /measured on site/);
  await page.getByRole('button', { name: '3D view' }).click(); await page.waitForTimeout(2500); await shot(page, 'plan-3d');
  // More rooms go into a job that is open.
  await page.getByRole('button', { name: 'Drawing', exact: true }).click(); await page.getByRole('button', { name: 'Add a surface or space' }).click(); await page.getByRole('button', { name: 'Add rooms from a plan' }).click(); await page.getByLabel('Floor plan', { exact: true }).setInputFiles(bare); await page.getByText('No scale is printed that can be read').waitFor(); assert.ok(await page.getByRole('button', { name: 'Click a room' }).isDisabled());
  await click(page, -4.5, -30); await click(page, 168.5, -30); await page.getByLabel('It is really').fill(`14' 5"`); await page.keyboard.press('Enter'); await page.getByRole('button', { name: 'Use this size' }).click(); await page.getByText('The scale is set').waitFor();
  await page.getByRole('list', { name: 'Rooms on this sheet' }).getByRole('button', { name: /Kitchen/ }).click(); await page.getByText('138.00 sq ft').first().waitFor(); await shot(page, 'plan-add'); const add = (await page.getByRole('button', { name: 'Add to the job, 1 surface' }).boundingBox())!; assert.ok(add.y + add.height <= 900 && add.x + add.width > 1400, 'it fills the window'); await page.getByRole('button', { name: 'Add to the job, 1 surface' }).click();
  await page.waitForTimeout(1500); near(sqft(readJob(server.store.read(listed[0].id).text).surfaces.at(-1)!), ROOMS.Kitchen.area / 144);
});

test('on a small dark screen everything is still in reach', async () => {
  const page = await open({ width: 1024, height: 700 }); await page.getByRole('button', { name: 'Light or dark' }).click(); await page.getByRole('button', { name: /Start from a floor plan/ }).click(); await page.getByLabel('Floor plan', { exact: true }).setInputFiles(file);
  await page.getByRole('list', { name: 'Rooms on this sheet' }).getByRole('button', { name: /Bath 2/ }).click(); await page.getByText('it agrees').waitFor(); await shot(page, 'plan-small'); const b = (await page.getByRole('button', { name: /^Start the job/ }).boundingBox())!; assert.ok(b.y + b.height <= 700 && b.x + b.width <= 1024);
});

test('a program takes the same rooms off through MCP, and is told what to check', async () => {
  const eyes = new Eyes(server.url), tools = makeTools({ client: new Client(server.url, 'mcp:test'), eyes, open: () => {} }), run = (name: string, args: Record<string, unknown>) => { const t = tools.find(t => t.name === name)!; return t.run(t.input.parse(args)); };
  const job = /\(id ([a-z0-9-]+)\)/.exec((await run('create_job', { name: 'By plan' })).text)![1], first = await run('floor_plan', { file });
  assert.match(first.text, /Scale: 1\/4" = 1'-0", as printed/); assert.match(first.text, /Page 1 of 2/); assert.match(first.text, /- Bath 1, 5'-0" x 8'-0", at \d+, \d+/); assert.ok(first.jpeg!.length > 10000);
  const seen = await run('floor_plan', { file, rooms: [{ name: 'Bath 1' }, { name: 'bath 2', walls: 'all', wall_height: '8 ft' }, { name: 'Dining', outline: [onSheet(301, 1, .25), onSheet(419, 1, .25), onSheet(420, 72, .25), onSheet(360, 121, .25), onSheet(300, 120, .25)] }], look_at: [100, 100, 700, 500] });
  assert.match(seen.text, /Bath 1: .*27\.5 sq ft, 1 opening in its walls\. CHECK: the sheet says 5'-0" x 8'-0"/); assert.match(seen.text, /bath 2: .*66\.3 sq ft.*it agrees/); assert.match(seen.text, /Dining: .*90\.0 sq ft/); assert.match(seen.text, /Nothing is built yet/); assert.equal(readJob(server.store.read(job).text).surfaces.length, 0);
  if (process.env.SCREENSHOTS) writeFileSync(join(process.env.SCREENSHOTS, 'plan-mcp.jpg'), seen.jpeg!);
  const made = await run('floor_plan', { file, page: 2, rooms: [{ name: 'Bath 2', walls: [1, 2] }, { name: 'Kitchen', leave_out: [] }], build: true, job }); assert.match(made.text, /Added 4 surfaces/); assert.match(made.text, /Measure the rooms/);
  const now = readJob(server.store.read(job).text); near(sqft(now.surfaces.find(s => s.name === 'Kitchen')!), 156); assert.equal(now.surfaces.filter(s => s.type === 'wall').length, 2);
  await assert.rejects(run('floor_plan', { file, rooms: [{ name: 'Garage' }] }), /names no room “Garage”.*Kitchen/); await assert.rejects(run('floor_plan', { file: bare, rooms: [{ name: 'Kitchen' }] }), /scale has to be set first/); await assert.rejects(run('floor_plan', { file, rooms: [{ name: 'Sunroom' }] }), /No closed walls/); await assert.rejects(run('floor_plan', { file, rooms: [{ name: 'Kitchen' }], build: true }), /which job/);
  const known = await run('floor_plan', { file: bare, known: { from: onSheet(-4.5, -30, .25), to: onSheet(168.5, -30, .25), length: `14' 5"` }, rooms: [{ name: 'Kitchen' }] }); assert.match(known.text, /by the size you gave/); assert.match(known.text, /138\.0 sq ft without 1 part left out/);
});
