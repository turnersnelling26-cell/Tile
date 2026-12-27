// A picture on the tile in the real app: brought in from a file, seen on the drawing and in 3D, moved off a joint, dragged, and undone. And its tiles one by one give the picture again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { app, save, shot, stored, type } from './browser.ts';

/** Four fields of strong color, so that a pixel tells which part of the picture it shows; with a clear corner. */
const ART = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 20"><rect width="20" height="10" fill="#d02020"/><rect x="20" width="20" height="10" fill="#2040d0"/><rect y="10" width="20" height="10" fill="#20a040"/><circle cx="30" cy="5" r="3" fill="#ffffff"/></svg>';

test('a picture is laid on the tile of a backsplash, sized, kept off the joints and dragged', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } }), button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' }), now = async () => { await save(page); return readJob(await stored(page)); };
  await button(/kitchen backsplash/).click(); await page.getByLabel('Layer name').first().waitFor({ state: 'attached' });
  await page.getByLabel('Picture for the tile').first().setInputFiles({ name: 'four fields.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(ART) });
  const part = page.getByRole('region', { name: 'Picture on the tile: four fields' }); await part.waitFor(); await page.locator('svg.drawing [data-print]').first().waitFor({ state: 'attached' });
  await type(page, 'Width of the picture', '30'); let p = (await now()).prints![0]; assert.ok(Math.abs(p.size[0] - 762) < 0.01 && Math.abs(p.size[1] - 381) < 0.01, 'it keeps its shape'); await page.waitForTimeout(300); await shot(page, 'prints-drawing');
  // A box over the white circle, larger than a tile is high: marked and reported.
  await part.getByRole('img').scrollIntoViewIfNeeded(); const face = await part.getByRole('img').boundingBox(); assert.ok(face); await page.mouse.move(face.x + face.width * 0.66, face.y + face.height * 0.08); await page.mouse.down(); await page.mouse.move(face.x + face.width * 0.84, face.y + face.height * 0.42, { steps: 4 }); await page.mouse.up();
  await part.getByText(/Part 1 falls on a (joint|cut tile)/).waitFor({ timeout: 60000 }).catch(async e => { await shot(page, 'prints-wrong'); throw e; });
  // Dragged on the drawing, in one step to undo.
  const grip = (await page.locator('.print-grip').boundingBox())!, at = p.at; await page.mouse.move(grip.x + grip.width / 4, grip.y + grip.height / 2); await page.mouse.down(); await page.mouse.move(grip.x + grip.width / 4 + 60, grip.y + grip.height / 2, { steps: 5 }); await page.mouse.up();
  p = (await now()).prints![0]; assert.ok(p.at[0] > at[0] + 20 && Math.abs(p.at[1] - at[1]) < 0.01, `${at} to ${p.at}`); await button(/^Undo/).first().click(); assert.deepEqual((await now()).prints![0].at, at);
  await button('3D view').click(); await page.waitForFunction(() => { const c = document.querySelector('canvas'); return c?.dataset.drawn && !c.dataset.painting; }); await page.waitForTimeout(700); await shot(page, 'prints-3d');
  await part.getByRole('button', { name: 'Take it off' }).click(); const bare = await now(); assert.equal(bare.prints, undefined); assert.equal(bare.artworks, undefined, 'the picture goes with it');
});

test('its tiles one by one, set side by side, are the drawing of the wall to the pixel', async () => {
  const { newPrint, decorated, drawn, tileArt, tileFace } = await import('../src/core/prints.ts'), { newField, newJob, newMaterial, newSurface } = await import('../src/core/starter.ts'), page = await app({ viewport: { width: 1000, height: 700 } });
  const j = newJob('t', 'T', 'in'), art = { id: 'a', name: 'A', kind: 'svg' as const, data: ART, size: [40, 20] as [number, number], source: '', spots: [] }, w = { ...j, surfaces: [newSurface('w', 'W', 'wall', 900, 600)], materials: [...j.materials, { ...newMaterial('tile'), id: 'six', size: [150, 150] as [number, number] }] };
  const field = { ...newField('f', 'F', 'w', 'six', w.materials.find(m => m.type === 'grout')!.id), pattern: { type: 'grid' as const }, joint: 4, edgeJoint: 0, origin: [0, 0] as [number, number] }, next = { ...w, layers: [field], artworks: [art] } as import('../src/core/job.ts').Job;
  for (const joints of ['hide', 'spread'] as const) {
    const job = { ...next, prints: [{ ...newPrint(next, art, ['f'], 'p'), at: [70, 60] as [number, number], size: [700, 350] as [number, number], joints }] }, p = job.prints[0], own = decorated(job, p, field as never);
    const whole = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600" viewBox="0 -600 900 600">${drawn(job, 'f')}</svg>`;
    const set = `<div style="position:relative;width:900px;height:600px">${own.map(d => { const { box, back } = tileFace(d), [x, y] = [back[4] + box.x0, 600 - back[5] - box.y1]; return `<div style="position:absolute;overflow:hidden;left:${x}px;top:${y}px;width:${box.x1 - box.x0}px;height:${box.y1 - box.y0}px;clip-path:path('${`M${d.piece.shape.outer.map(([a, b]) => `${a - x} ${600 - b - y}`).join('L')}Z`}')">${tileArt(job, p, d).replace(/width="[^"]*mm" height="[^"]*mm"/, `width="${box.x1 - box.x0}" height="${box.y1 - box.y0}" style="display:block"`)}</div>`; }).join('')}</div>`;
    const seen = async (html: string) => { const one = await page.context().newPage(); await one.setViewportSize({ width: 900, height: 600 }); await one.setContent(`<body style="margin:0;background:#fff">${html}`); await one.waitForTimeout(200); const png = await one.screenshot(); await one.close(); return png.toString('base64'); }, [a, b] = [await seen(whole), await seen(set)];
    const off = await page.evaluate(async ([a, b]) => { const px = async (s: string) => { const i = new Image(); i.src = `data:image/png;base64,${s}`; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d')!; g.drawImage(i, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; }, [p, q] = [await px(a), await px(b)]; let n = 0, ink = 0; for (let k = 0; k < p.length; k += 4) { if (p[k] + p[k + 1] + p[k + 2] < 700) ink++; if (Math.max(Math.abs(p[k] - q[k]), Math.abs(p[k + 1] - q[k + 1]), Math.abs(p[k + 2] - q[k + 2])) > 60) n++; } return { n, ink }; }, [a, b]);
    assert.ok(off.ink > 100000, JSON.stringify(off)); assert.ok(off.n < off.ink * 0.002, `${joints}: ${JSON.stringify(off)}`); // only the smoothed edge of a line may differ
  }
});
test('the way it is made is chosen from what suits, and the kiln is filled in once', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } }), button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
  await button(/kitchen backsplash/).click(); await page.getByLabel('Layer name').first().waitFor({ state: 'attached' });
  await page.getByLabel('Picture for the tile').first().setInputFiles({ name: 'four fields.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(ART) });
  const part = page.getByRole('region', { name: 'Picture on the tile: four fields' }); await part.waitFor();
  await part.getByLabel('How the tile is made').selectOption('glaze-paint'); await part.getByText('What it stands, and where that is written').waitFor();
  await button('Add a firing').click(); await part.getByLabel('Cone of firing 1').selectOption('06'); await part.getByText('My kiln', { exact: true }).click();
  await part.getByLabel('Kiln: shape').selectOption('round'); for (const [label, value] of [['diameter', '23'], ['height', '27'], ['shelf diameter', '21'], ['shelf thickness', '5/8'], ['shortest posts', '3'], ['how many shelves', '5'], ['between two tiles', '1/4'], ['spares in percent', '10'], ['hours to heat', '10'], ['hours to cool', '14']]) { await type(page, `Kiln: ${label}`, value); await page.waitForTimeout(60); }
  await part.getByLabel('Kiln: highest cone').selectOption('6'); await part.getByText(/tiles in \d+ loads?, \d+ shel/).waitFor({ timeout: 60000 }).catch(async e => { await shot(page, 'kiln-wrong'); throw e; }); await part.getByText(/tiles in \d+ loads?/).first().scrollIntoViewIfNeeded(); await shot(page, 'kiln-part');
  await type(page, 'Kiln: cost of a firing', '8'); await part.getByRole('button', { name: 'Put the firing into the estimate' }).click(); await part.getByText(/The estimate has \$[\d.]+ for firing/).waitFor(); await save(page); const priced = readJob(await stored(page)).offer.lines; assert.equal(priced.length, 1); assert.ok(priced[0].amount > 0 && priced[0].amount % 8 === 0, String(priced[0].amount));
  await part.getByText('Sheets to make the tiles from').click(); await part.getByText(/at true size/).waitFor(); await part.getByText(/at true size/).scrollIntoViewIfNeeded(); await shot(page, 'print-sheets');
  await page.setViewportSize({ width: 390, height: 800 }); await page.waitForTimeout(300); await part.getByLabel('How the tile is made').scrollIntoViewIfNeeded().catch(() => {}); await shot(page, 'print-phone'); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'nothing sticks out at the side');
});
test('a tile pattern is picked from the library with other colors and its border, and changed again', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } }), button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' }), now = async () => { await save(page); return readJob(await stored(page)); };
  await button(/kitchen backsplash/).click(); await page.getByLabel('Layer name').first().waitFor({ state: 'attached' });
  // The first tile of the sample is 3 x 6: it says why not.
  await button('Tile patterns').first().click(); const box = page.getByRole('dialog', { name: 'Tile patterns' }); await box.locator('[data-pattern="star-and-cross"]').click(); await page.waitForTimeout(400); await shot(page, 'patterns-library'); await box.getByRole('button', { name: 'Put it on the tile' }).click(); await page.getByText(/drawn for square tile/).waitFor();
  assert.equal((await now()).prints, undefined);
  // On square tile it lies there at once, and is changed from what was asked for.
  const { newField, newJob, newMaterial, newSurface } = await import('../src/core/starter.ts'), { writeJob } = await import('../src/core/job.ts'), j = newJob('t', 'Square', 'in'), w = { ...j, surfaces: [newSurface('w', 'Bath wall', 'wall', 1700, 1250)], materials: [...j.materials, { ...newMaterial('tile'), id: 'six', name: 'White 6 x 6', size: [152.4, 152.4] as [number, number], color: '#f4f3ee' }] };
  const square = { ...w, layers: [{ ...newField('f', 'Field', 'w', 'six', w.materials.find(m => m.type === 'grout')!.id), pattern: { type: 'grid' } }] } as import('../src/core/job.ts').Job;
  const next = await app({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' }), read = async () => { await save(next); return readJob(await stored(next)); }, pick = next.getByRole('dialog', { name: 'Tile patterns' });
  await next.evaluate(t => (window as any).store('job.json', t), writeJob(square)); await next.getByRole('button', { name: 'Open a job file' }).click(); await next.getByRole('button', { name: 'Tile patterns' }).click();
  await pick.locator('[data-pattern="star-and-cross"]').click(); await pick.getByLabel('With its border and corners round the field').check(); await pick.getByRole('button', { name: 'Put it on the tile' }).click(); await next.locator('svg.drawing [data-print]').first().waitFor({ state: 'attached' });
  let now2 = await read(); assert.equal(now2.prints!.length, 3); await next.waitForTimeout(400); await shot(next, 'patterns-laid');
  await next.getByRole('button', { name: 'Change the pattern' }).click(); await pick.getByRole('button', { name: 'Draw it another way' }).click(); await pick.getByRole('button', { name: 'Clay', exact: true }).click(); await next.waitForTimeout(300); await shot(next, 'patterns-dark'); await pick.getByRole('button', { name: 'Put it on the tile' }).click(); now2 = await read(); assert.equal(now2.prints!.length, 3); assert.equal(now2.artworks!.find(a => a.pattern?.id === 'star-and-cross')!.pattern!.way, 1);
  await next.setViewportSize({ width: 390, height: 800 }); await next.getByRole('button', { name: 'Change the pattern' }).click(); await next.waitForTimeout(300); await shot(next, 'patterns-phone');
});
