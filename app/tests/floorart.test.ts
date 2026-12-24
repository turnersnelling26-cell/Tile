// Stone floors drawn for a pan with a drain along one side.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readJob, SCHEMA_VERSION, type InlayLayer, type Job } from '../src/core/job.ts';
import { drainFloor, floorArt, FLOOR_SHOP } from '../src/core/floorArt.ts';
import { bounds } from '../src/core/geometry.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { buildShower, newShower, type Shower } from '../src/core/shower.ts';
import { newInlay, newJob } from '../src/core/starter.ts';
import { toRoom } from '../src/core/surface.ts';
import { inches } from '../src/core/units.ts';
import { app, save, shot, stored } from './browser.ts';

const pan = (w: number, d: number, more: Partial<Shower> = {}): Job => {
  const job = newJob('t', 'T', 'in');
  job.surfaces = buildShower({ ...newShower('in', 2), width: inches(w), depth: inches(d), drain: { type: 'linear', along: 'back', length: inches(w), width: inches(2.5) }, ...more }).surfaces;
  return job;
};

test('the design ends at the drain: deep water and pale sky lie on the low side, wherever the drain is', () => {
  for (const along of ['back', 'front', 'left', 'right'] as const) {
    const job = pan(48, 48, { drain: { type: 'linear', along, length: inches(48), width: inches(2.5) } }), s = job.surfaces.find(x => x.type === 'floor')!, free = drainFloor(job, s)!;
    const shore = floorArt(free.size).find(d => d.id === 'shoreline')!, { layer, materials } = newInlay('f', 'F', s.id, shore, free.center, free.size, job.materials, 'grout-grey');
    const { pieces } = layoutSurface({ ...job, materials: [...job.materials, ...materials], layers: [{ ...layer, ...FLOOR_SHOP } as InlayLayer] }, s.id).layers[0];
    const height = (names: string[]) => { const at = pieces.filter(p => names.includes(p.material.name)).map(p => { const b = bounds([p.shape.outer]); return toRoom(s, [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2])[2]; }); assert.ok(at.length > 5, names.join()); return at.reduce((a, b) => a + b) / at.length; };
    assert.ok(height(['Ocean blue quartzite', 'Sodalite blue']) < height(['Thassos white']) && height(['Thassos white']) < height(['Noce travertine']), along);
  }
});

test('jobs from before keep their designs as they were judged', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v21.json', import.meta.url), 'utf8')), job = readJob(JSON.stringify(old));
  assert.equal(old.schemaVersion, 21);
  assert.equal(job.schemaVersion, SCHEMA_VERSION);
  assert.deepEqual(job.layers, old.layers);
});

test('floors that are not made for this are left alone', () => {
  const of = (job: Job) => job.surfaces.filter(s => s.type === 'floor').map(s => drainFloor(job, s));
  assert.deepEqual(of(pan(48, 36, { drain: { type: 'point', fromLeft: inches(24), fromBack: inches(18), size: inches(4) } })), [null, null, null, null]); // four slopes
  assert.deepEqual(of(pan(48, 36, { drain: { type: 'linear', along: 'back', length: inches(30), width: inches(2.5) } })), [null]); // bare floor beside the drain
  const dry = pan(48, 36); dry.surfaces.forEach(s => { s.wet = false; });
  assert.deepEqual(of(dry), [null]);
  // Out of square, it is no rectangle any more.
  const crooked = pan(48, 36), f = crooked.surfaces.find(s => s.type === 'floor')!; f.outline = f.outline.map(([x, y], i) => i === 2 ? [x + 30, y] : [x, y]);
  assert.deepEqual(of(crooked), [null]);
});

test('a floor is chosen by its picture, takes the place of the tile, and each stone is one choice', async () => {
  const page = await app();
  page.setDefaultTimeout(15000);
  await page.getByRole('button', { name: 'Open the walk-in shower sample' }).click();
  await page.getByRole('button', { name: 'Shower back wall', exact: true }).click();
  assert.equal(await page.getByText('Stone floors made for this drain').count(), 0);
  await page.getByRole('button', { name: 'Shower floor', exact: true }).click();
  await page.getByRole('button', { name: /^Shoreline/ }).click();
  await page.locator('[data-layer=floor] path.tiles').first().waitFor({ state: 'attached' });
  await shot(page, 'floor-art');
  const of = async () => { await save(page); const j = readJob(await stored(page)); return { j, on: j.layers.filter(l => l.surface === 'shower-floor') as InlayLayer[] }; };
  const { on } = await of();
  assert.deepEqual([on.length, on[0].type, on[0].design.id, on[0].maxPiece], [1, 'inlay', 'shoreline', FLOOR_SHOP.maxPiece]);
  const ocean = on[0].stones.filter(s => on[0].design.stones[s.code] === 'ocean');
  assert.ok(ocean.length > 1, 'more than one letter');
  await page.getByLabel('Stone for Ocean blue quartzite', { exact: true }).selectOption('charcoal-matte-12x24');
  const { on: [now] } = await of();
  assert.ok(now.stones.every(s => (now.design.stones[s.code] === 'ocean') === (s.material === 'charcoal-matte-12x24')));
  await page.getByRole('button', { name: 'Undo' }).click(); await page.getByRole('button', { name: 'Undo' }).click();
  assert.equal((await of()).on[0].type as string, 'field');
});
