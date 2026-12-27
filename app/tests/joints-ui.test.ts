// Movement joints in the real app: put into a patio in one press under Setting, over a saw cut of the slab, with a real profile, and along with the tile when it moves.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob, writeJob } from '../src/core/job.ts';
import { cover } from '../src/core/lay.ts';
import { buildSpace, newShape, type Room } from '../src/core/spaces.ts';
import { startedJob } from '../src/core/starter.ts';
import { assemble, startBuild } from '../src/core/assembly.ts';
import { catalog } from '../server/catalog.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('a patio gets its movement joints in one press, and they follow slab and tile', async () => {
  const start = startedJob('t', 'Patio', 'in'), { surfaces, problems } = buildSpace({ name: 'Patio', place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: { ...newShape('room', 'in') as Room, width: 16 * 304.8, depth: 20 * 304.8, walls: { back: false, right: false, front: false, left: false }, outdoors: true, fall: 2 } as Room }); assert.deepEqual(problems, []);
  let job = { ...start, surfaces }; job = cover(job, surfaces[0], job.materials.find(m => m.id === 'charcoal-matte-12x24')!, { grout: 'grout-grey' }).job; job = assemble(job, catalog(), { ...startBuild(job), floor: 'concrete' }).job;
  const page = await app({ viewport: { width: 1440, height: 900 } }), part = page.getByRole('region', { name: 'Movement joints', exact: true }), tab = (name: string) => page.getByRole('navigation').getByRole('button', { name, exact: true }).click(), now = async () => { await save(page); return readJob(await stored(page)); }; page.setDefaultTimeout(60000);
  await page.evaluate(t => (window as any).store('job.json', t), writeJob(job)); await page.getByRole('button', { name: 'Open a job file' }).click(); await tab('Setting');
  await part.getByText(/no movement joint yet; tile runs 20 ft/).waitFor(); await part.getByRole('button', { name: 'Put them in where they are needed' }).click(); await part.getByText(/^2 movement joints \(1 up and 1 across\), 1\/2 in wide/i).waitFor();
  assert.equal(await part.locator('svg [data-joint]').count(), 2); let made = await now(); assert.ok(made.surfaces[0].movementJoints.every(j => Math.abs(j.width - 12.7) < 0.01 && j.sealant)); await part.evaluate(e => e.scrollIntoView()); await shot(page, 'joints');
  // A saw cut 9 ft up, and the tile started at it.
  await part.getByRole('button', { name: 'Add a joint of the slab' }).click(); await part.getByLabel('Slab joint 1 runs').selectOption('across'); await type(page, 'Slab joint 1 at', "9'"); await part.getByText(/1 of them cut through the tile/).waitFor(); await part.getByRole('button', { name: 'Start the tile at it, so nothing is cut' }).click(); await part.getByText(/at the edges of the tile/).waitFor();
  made = await now(); const slab = made.surfaces[0].movementJoints.find(j => j.slab)!; assert.equal(slab.runs, 'across'); assert.ok(Math.abs(slab.at - 2743.2) < 0.1); await part.evaluate(e => e.scrollIntoView()); await shot(page, 'joints-slab');
  await part.getByLabel('Movement joints are filled with').selectOption('schluter-dilex-edp'); await part.getByLabel('Color of the profile').waitFor(); made = await now(); assert.ok(made.surfaces[0].movementJoints.every(j => j.profile && !j.sealant));
  await part.getByLabel('Movement joints are filled with').selectOption('sealant'); made = await now(); assert.ok(made.surfaces[0].movementJoints.every(j => !j.profile && j.sealant)); assert.ok(!made.materials.some(m => m.product === 'schluter-dilex-edp'));
  // Moved on the drawing, the other joint goes along and still lies between two rows.
  await tab('Drawing'); await shot(page, 'joints-drawing'); const before = made.surfaces[0].movementJoints.find(j => j.runs === 'up')!.at; await page.getByRole('button', { name: 'Move tile', exact: true }).click(); await type(page, 'Left cut', '9'); made = await now(); const after = made.surfaces[0].movementJoints.find(j => j.runs === 'up')!.at; assert.notEqual(after, before); await shot(page, 'joints-moved');
  await tab('3D view'); await page.waitForFunction(() => Number(document.querySelector('canvas')?.dataset.drawn ?? 0) > 0); await page.waitForTimeout(1500); await shot(page, 'joints-3d');
  await tab('Setting'); await page.setViewportSize({ width: 1024, height: 700 }); await page.emulateMedia({ colorScheme: 'dark' }); await part.evaluate(e => e.scrollIntoView()); await page.waitForTimeout(300); await shot(page, 'joints-small'); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'nothing runs off the screen');
});
