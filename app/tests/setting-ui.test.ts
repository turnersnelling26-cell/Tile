// The Setting tab in the real app: a floor and a wall get mortar, waterproofing, sealant, trim and a movement joint, and the list is printed and saved.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { inches } from '../src/core/units.ts';
import { buyingCsv } from '../src/install/buying.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('everything that holds, fills and trims the tile is chosen in the app and bought', async () => {
  const page = await app({ acceptDownloads: true }), tab = (name: string) => page.getByRole('button', { name, exact: true }).click(), choose = (label: string, option: string) => page.getByLabel(label, { exact: true }).selectOption({ label: option });
  page.setDefaultTimeout(60000);
  await page.addInitScript(() => { window.print = () => { ((window.top as any).printed ??= []).push(document.title); window.dispatchEvent(new Event('afterprint')); }; });
  await page.reload();
  await page.getByLabel('Job name').fill('Porch');
  await page.getByRole('button', { name: 'Create job' }).click();
  await page.getByRole('button', { name: 'Add rectangle' }).click();
  await page.getByLabel('Surface kind').selectOption('floor');
  await page.getByLabel(/Gets wet/).check();
  await page.getByRole('button', { name: 'Add field tile' }).click();
  await page.getByLabel('Pattern', { exact: true }).selectOption('grid');
  await tab('Setting');
  await page.getByText(/^No movement joint at: side 1 to 2; side 2 to 3; side 3 to 4; side 4 to 1/).first().waitFor();
  await type(page, 'Tile is set on', 'Concrete slab');
  await choose('Mortar for all tile', 'Add a new one');
  await choose('Waterproofing for all wet surfaces', 'Add a new one');
  await choose('Sealant where joints are missing', 'Add a new one');
  assert.equal(await page.getByText(/No movement joint at/).count(), 0);
  await choose('Trim or band, Side 1 to 2', 'Add a new one');
  await page.getByLabel('Sealant, Side 1 to 2').selectOption('');
  await page.getByText(/^No movement joint at: side 1 to 2\./).first().waitFor();
  await page.getByLabel('No sealant needed, Side 1 to 2').check();
  assert.equal(await page.getByText(/No movement joint at/).count(), 0);

  // The floor is 96 x 48 in. With a limit of 5 ft it needs one joint, on a grout joint near the middle.
  await type(page, 'Joint spacing', '5 ft');
  await page.getByText(/^Tile runs 96 in without a movement joint\. Your limit here is 60 in\./).first().waitFor();
  await page.getByRole('button', { name: 'Put them in where they are needed' }).click();
  assert.equal(await page.getByText(/^Tile runs/).count(), 0);
  await type(page, 'Joint 1 at', '50');
  await page.getByRole('button', { name: 'Move to the nearest grout joint' }).click();
  await shot(page, 'setting');

  await tab('Materials');
  await page.getByRole('region', { name: 'Material lists' }).getByRole('button', { name: /New mortar/ }).click();
  await type(page, 'Material name', 'Porch mortar'); await type(page, 'Pack covers', '20 sq ft'); await type(page, 'Price', '30');
  await page.getByRole('region', { name: 'Material lists' }).getByRole('button', { name: /New sealant/ }).click();
  await type(page, 'Pack holds', '300 ml');
  await page.getByRole('region', { name: 'Material lists' }).getByRole('button', { name: /New trim/ }).click();
  await type(page, 'Strip length', '60'); await type(page, 'Price', '10'); await page.getByLabel('Price is for').selectOption('ft');
  await shot(page, 'trim');
  assert.ok(await page.getByRole('button', { name: 'Remove from job' }).isDisabled());

  await tab('Drawing');
  await page.getByText(/No wet slip resistance \(DCOF\) entered for White gloss 3 x 6/).waitFor();
  await shot(page, 'movement-joint');
  await tab('Buying list');
  // 96 x 48 in is 32 sq ft less the edge gaps, with 10% about 35: two bags of 20. The 8 ft side takes two pieces of 5 ft, 10 ft at 10. Between them is the box for what is on hand.
  assert.match(await page.locator('tbody tr', { hasText: 'Porch mortar' }).innerText(), /2 bags[\s\S]*\$60\.00/);
  assert.match(await page.locator('tbody tr', { hasText: 'New trim' }).innerText(), /8\.0 ft\s+2 pieces\s+pieces\s+2 pieces[\s\S]*\$100\.00/);
  await shot(page, 'buying-setting');
  await save(page);
  const job = readJob(await stored(page)), [floor] = job.surfaces;
  assert.equal(floor.substrate, 'Concrete slab'); assert.deepEqual(floor.edges.map(e => [e.side, e.sealant !== null, e.strips.length, e.free]).sort(), [[0, false, 1, true], [1, true, 0, false], [2, true, 0, false], [3, true, 0, false]]);
  assert.equal(job.layers[0].mortar !== null && floor.waterproofing !== null, true); assert.deepEqual(jobTakeoff(job).gaps, []);
  assert.ok(Math.abs(floor.movementJoints[0].at - inches(50)) < inches(3.2));

  await page.getByRole('button', { name: 'Print the list' }).click();
  await page.waitForFunction(() => (window as any).printed?.[0] === 'Porch: buying list');
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /CSV/ }).click()]), chunks: Buffer[] = [];
  for await (const c of await file.createReadStream()) chunks.push(c as Buffer);
  assert.equal(file.suggestedFilename(), 'porch-buying-list.csv'); assert.equal(Buffer.concat(chunks).toString('utf8'), buyingCsv(job));

  // A corner added to the floor does not move the choices to another side, and the job can still be saved.
  await tab('Drawing');
  await page.waitForFunction(() => document.querySelector<SVGSVGElement>('svg.drawing')!.viewBox.baseVal.width > 2000); // the drawing has been fitted to the window
  await page.locator('.edge').first().dispatchEvent('dblclick', await page.locator('.edge').first().evaluate(e => { const r = e.getBoundingClientRect(); return { clientX: r.left + r.width / 3, clientY: r.top + r.height / 2 }; }));
  await save(page);
  const after = readJob(await stored(page)).surfaces[0];
  assert.equal(after.outline.length, 5); assert.deepEqual(after.edges.map(e => [e.side, e.free]).sort(), [[0, true], [1, true], [2, false], [3, false], [4, false]]);
});

test('which tile runs behind in a corner is chosen in the app, and the cuts follow', async () => {
  const page = await app(), tab = (name: string) => page.getByRole('button', { name, exact: true }).click();
  page.setDefaultTimeout(60000);
  await page.getByLabel('Job name').fill('Corner');
  await page.getByRole('button', { name: 'Create job' }).click();
  for (const kind of ['floor', 'wall']) {
    if (kind === 'wall') await page.getByRole('button', { name: 'Add a surface or space' }).click();
    await page.getByRole('button', { name: 'Add rectangle' }).click();
    await page.getByLabel('Surface kind').selectOption(kind);
    await page.getByRole('button', { name: 'Add field tile' }).click();
  }
  await type(page, 'Position y', '48'); // the wall stands along the back of the floor
  await page.getByText(/Cuts do not allow for the tile on the next surface at: side 1 to 2 \(Surface 1\)/).waitFor();
  await tab('Setting');
  await page.getByRole('button', { name: 'Decide the corners that are still open' }).click();
  assert.equal(await page.getByLabel('Corner, Side 1 to 2').inputValue(), 'stops');
  await page.getByText('7/16 in from the corner, and the edge gap').waitFor(); // tile of 5/16 on 1/8 of mortar
  await page.getByRole('button', { name: 'Surface 1' }).click();
  assert.equal(await page.getByLabel('Corner, Side 3 to 4').inputValue(), 'behind');
  await type(page, 'Mortar thickness for Field tile 1', '3/16');
  await page.getByRole('button', { name: 'Surface 2' }).click();
  await page.getByText('1/2 in from the corner, and the edge gap').waitFor();
  await shot(page, 'corner');
  await save(page);
  const job = readJob(await stored(page)), low = Math.min(...layoutSurface(job, job.surfaces[1].id).layers[0].pieces.flatMap(p => p.shape.outer.map(q => q[1])));
  assert.ok(Math.abs(low - inches(5 / 8)) < 0.002, String(low));
});

test('an outside corner is mitered in the app, on both sides at once, and drawn', async () => {
  const page = await app();
  page.setDefaultTimeout(60000);
  await page.getByRole('button', { name: /walk-in shower sample/ }).click();
  await page.getByRole('button', { name: 'Shower bench front', exact: true }).click();
  await page.getByRole('button', { name: 'Setting', exact: true }).click();
  await page.getByLabel('Outside corner, Side 3 to 4', { exact: true }).selectOption('miter');
  await page.getByText(/past the corner, less half the edge gap\. Its back is beveled$/).first().waitFor();
  assert.equal(await page.getByLabel('Trim shows, Side 3 to 4', { exact: true }).count(), 0);
  await shot(page, 'setting-miter');
  await page.getByRole('button', { name: 'Shower bench seat', exact: true }).click();
  assert.equal(await page.getByLabel('Outside corner, Side 1 to 2', { exact: true }).inputValue(), 'miter');
  await page.getByRole('button', { name: '3D view' }).click();
  await page.locator('canvas.live[data-drawn]').waitFor();
  await shot(page, 'miter-room');
  await save(page);
  const job = readJob(await stored(page));
  assert.deepEqual(['shower-bench-front', 'shower-bench-seat'].map(id => job.surfaces.find(s => s.id === id)!.edges.filter(e => e.laps === 'miter').map(e => e.side)), [[2], [0]]);
});

test('which tile laps over an outside corner is chosen in the app, with or without a trim', async () => {
  const page = await app(), tab = (name: string) => page.getByRole('button', { name, exact: true }).click();
  page.setDefaultTimeout(60000);
  await page.getByRole('button', { name: /walk-in shower sample/ }).click();
  await page.getByRole('button', { name: 'Shower back wall', exact: true }).click();
  await tab('Setting');
  const choice = page.getByLabel('Outside corner, Niche 1, left', { exact: true });
  assert.equal(await choice.inputValue(), 'over');
  await type(page, 'Trim shows, Niche 1, left', '0');
  await page.getByText(/^Runs 1\/2 in past the corner\. Its end shows$/).first().waitFor();
  await shot(page, 'setting-lap');
  await choice.selectOption('open');
  await page.getByText(/^Neither tile covers the edge of the other at: Niche 1, left \(Shower niche, left\)/).first().waitFor();
  await page.getByRole('button', { name: 'Shower niche, left', exact: true }).click();
  await page.getByLabel('Outside corner, Side 4 to 1', { exact: true }).selectOption('over');
  assert.equal(await page.getByText(/^Neither tile covers/).count(), 0);
  await save(page);
  const job = readJob(await stored(page)), laps = (id: string, opening: string | null, side: number) => job.surfaces.find(s => s.id === id)!.edges.find(e => e.opening === opening && e.side === side)?.laps ?? null;
  assert.deepEqual([laps('shower-back-wall', 'niche', 3), laps('shower-niche-left', null, 3)], [null, 0]);
});

test('tile that covers part of a wall gets a trim where it stops', async () => {
  const page = await app(), tab = (name: string) => page.getByRole('button', { name, exact: true }).click();
  page.setDefaultTimeout(60000);
  await page.getByLabel('Job name').fill('Wainscot');
  await page.getByRole('button', { name: 'Create job' }).click();
  await page.getByRole('button', { name: 'Add rectangle' }).click();
  await page.getByRole('button', { name: 'Add field tile' }).click();
  await tab('Setting');
  assert.equal(await page.getByRole('heading', { name: 'Where the tile stops' }).count(), 0);
  await tab('Drawing');
  await page.getByLabel('Covers').selectOption('part');
  await tab('Setting');
  await page.getByText(/4 ends in the middle of the surface, 12\.0 ft/).waitFor(); // the middle half of 96 x 48 in: 48 + 24 + 48 + 24
  await page.getByLabel('Trim where Field tile 1 stops').selectOption('add-new-one');
  await type(page, 'Trim shows, Field tile 1', '1/4');
  await shot(page, 'setting-ends');
  await save(page);
  const job = readJob(await stored(page)), l = job.layers[0];
  assert.ok(l.type === 'field' && l.trim); assert.deepEqual([job.materials.find(m => m.id === l.trim!.strip)!.type, l.trim.shows], ['strip', inches(1 / 4)]);
  await tab('3D view'); await page.locator('canvas').first().waitFor(); await page.waitForTimeout(1500); await shot(page, 'ends-3d');
});
