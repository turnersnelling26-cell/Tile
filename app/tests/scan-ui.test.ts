// A made-up phone video of a shower of known size (scan/tests/roomfilm.py) goes through the real app: read by the real scan, put right on the screen, and tiled.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium, type Page } from 'playwright-core';
import { Client } from '../server/client.ts';
import { Eyes } from '../server/eyes.ts';
import { startServer } from '../server/server.ts';
import { makeTools } from '../server/tools.ts';
import { readJob } from '../src/core/job.ts';
import { bounds } from '../src/core/geometry.ts';
import { dist, ending, jobs } from './home.ts';

const root = fileURLToPath(new URL('../../', import.meta.url)), film = join(jobs, 'My shower.mp4'), python = [join(root, '.venv', 'Scripts', 'python.exe'), join(root, '.venv', 'bin', 'python')].find(f => existsSync(f))!;
execFileSync(python, ['-c', 'import sys; sys.path.insert(0, sys.argv[1]); from roomfilm import film; film(sys.argv[2])', join(root, 'scan', 'tests'), film]);
const server = await startServer({ port: 0, jobs, dist, version: 't' }), browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' }));
ending.push(() => server.close(), () => browser.close());
const shot = (page: Page, name: string) => process.env.SCREENSHOTS ? page.screenshot({ path: join(process.env.SCREENSHOTS, `${name}.png`) }) : null;
const size = (text: string, name: string) => { const s = readJob(text).surfaces.find(s => s.name.toLowerCase().endsWith(name))!, b = bounds([s.outline]); return [b.x1 - b.x0, b.y1 - b.y0]; };
const W = 1500, IN = 25.4; // mm, true width between the faces of the tile

test('a video becomes a shower on the screen, and a tiled one through MCP', async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('pageerror', e => { throw e; }); page.on('dialog', d => d.accept());
  await page.goto(server.url);
  await page.getByRole('button', { name: /Scan a room/ }).click();
  await page.getByRole('heading', { name: 'How to film' }).waitFor(); await shot(page, 'scan-give');
  await page.getByLabel('Video or room scan').setInputFiles(film);
  await page.getByLabel('How much is done').waitFor(); await shot(page, 'scan-wait');
  await page.getByRole('heading', { name: 'How large is it?' }).waitFor({ timeout: 240000 });

  // Nothing can be started on a guess.
  const go = page.getByRole('button', { name: /^Start the job/ });
  await page.getByText('only a guess until').waitFor(); assert.ok(await go.isDisabled());
  await page.locator('.loading').waitFor({ state: 'detached' }).catch(() => {}); await shot(page, 'scan-guess');

  // The tile of this film is 155 x 79 mm from joint to joint.
  await page.getByText('Another tile').click();
  await page.getByLabel('Tile and joint, along the wall').fill('155 mm'); await page.keyboard.press('Enter');
  await page.getByLabel('Tile and joint, up').fill('79 mm'); await page.keyboard.press('Enter');
  const read = async (label: string) => { const [, f = '0', i = '0', frac] = /^(?:(\d+)' ?)?(?:(\d+)(?: (\d+\/\d+))?"?)?/.exec((await page.getByLabel(label, { exact: true }).inputValue()).replace(/ in$/, ''))!, [a, b] = frac?.split('/').map(Number) ?? [0, 1]; return (Number(f) * 12 + Number(i) + a / b) * IN; };
  assert.ok(Math.abs(await read('Width') / W - 1) < 0.02, String(await read('Width')));

  // The top of the tile is dragged up on the straight-on picture, and the rest follows.
  await page.getByRole('button', { name: 'Back wall', exact: true }).click();
  const top = page.locator('.side[data-side=top] circle'), low = page.locator('.side[data-side=floor] circle'), before = await read('Height'), [a, b] = [(await top.boundingBox())!, (await low.boundingBox())!], x = a.x + a.width / 2, y = a.y + a.height / 2;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y - 10); await page.mouse.move(x, y - (b.y - a.y) * 0.1); await page.mouse.up();
  const high = await read('Height'); assert.ok(Math.abs(high / before - 1.1) < 0.02, `${before} to ${high}`);

  // A niche and a valve, marked on the wall they are in.
  await page.getByRole('button', { name: 'Niche', exact: true }).click(); await page.getByLabel('Mark, from left').fill('20 in'); await page.keyboard.press('Enter');
  await page.getByLabel('Mark, up').fill('45 in'); await page.keyboard.press('Enter'); await shot(page, 'scan-wall');
  await page.getByRole('button', { name: 'Left wall', exact: true }).click(); await page.getByRole('button', { name: 'Valve', exact: true }).click();
  await page.getByRole('button', { name: 'Video 4', exact: true }).click(); await shot(page, 'scan-video');
  await page.setViewportSize({ width: 1024, height: 700 }); await shot(page, 'scan-small'); await page.setViewportSize({ width: 1440, height: 900 });

  // A size taken by tape sets all the others.
  await page.getByLabel('Width is measured').click(); await page.getByLabel('Width', { exact: true }).fill('59 1/16 in'); await page.keyboard.press('Enter');
  await go.click(); await page.getByRole('button', { name: 'Add a surface or space', exact: true }).waitFor();
  const client = new Client(server.url, 'mcp:t'), [listed] = await client.list(), { text } = await client.read(listed.id), job = readJob(text);
  assert.ok(Math.abs(size(text, 'back wall')[0] - 59.0625 * IN) < 0.01);
  assert.ok(job.surfaces.some(s => s.name.includes('niche'))); assert.equal(job.things.length, 1); assert.equal(job.things[0].kind, 'shower-valve');
  assert.ok(Math.abs(job.things[0].at.x) < 40, 'the valve hangs on the left wall'); assert.match(job.notes, /from a video \(My shower\.mp4.*tape before anything is cut/);
  await shot(page, 'scan-job');
  assert.deepEqual(job.scans!.map(x => [x.name, x.file, x.taped]), [['Shower', 'My shower.mp4', ['width']]], 'the width was typed from the tape');
  // The new design over the old room, from where the phone was; turning the view puts the old one away.
  assert.equal(job.views.length, 2); assert.ok(job.views.every(v => v.before!.length > 20000 && v.before!.length < 700000));
  await page.getByRole('button', { name: '3D view' }).click(); await page.getByRole('button', { name: 'Before and after, 1', exact: true }).click(); const both = page.getByRole('group', { name: 'Before and after' }), slide = both.getByLabel('How much of the old room is shown'); await both.waitFor();
  await page.locator('.room .loading').waitFor({ state: 'detached' }).catch(() => {}); await shot(page, 'before-half'); await slide.fill('90'); assert.equal(await both.getByText('New design').count(), 0); assert.ok(await both.getByText('Before', { exact: true }).isVisible());
  await page.setViewportSize({ width: 1024, height: 700 }); await slide.fill('30'); await shot(page, 'before-small'); await page.setViewportSize({ width: 1440, height: 900 });
  const live = (await page.locator('canvas.live').boundingBox())!; await page.mouse.move(live.x + 30, live.y + live.height / 2); await page.mouse.down(); await page.mouse.up(); await both.waitFor({ state: 'detached' });

  // The same scan through the tools, to a tiled shower.
  const eyes = new Eyes(server.url), tools = makeTools({ client, eyes, open: () => {} }), call = async (name: string, args: object) => { const t = tools.find(t => t.name === name)!; return t.run(t.input.parse(args)); };
  ending.push(() => eyes.close());
  assert.match((await call('scan_space', {})).text, /My shower\.mp4.*done/);
  const scan = (await client.scans())[0].id, seen = await call('scan_space', { scan }); assert.match(seen.text, /no size yet/); assert.ok(seen.jpeg!.length > 20000);
  const back = await call('scan_space', { scan, picture: 'wall-back', known: { size: 'width', is: '1500 mm' } }); assert.match(back.text, /straight on/); assert.ok(back.jpeg);
  await assert.rejects(call('scan_space', { scan, picture: 'ceiling' }), /has no picture “ceiling”. It has: .*wall-back/);
  const id = /\(id ([a-z0-9-]+)\)/.exec((await call('create_job', { name: 'Renovation' })).text)![1];
  await assert.rejects(call('scan_space', { scan, job: id, build: true }), /only guessed/);
  const made = await call('scan_space', { scan, job: id, build: true, tile: { width: '153 mm', height: '77 mm', joint: '2 mm' }, box: { depth: '900 mm', height: '2100 mm' }, drain: { fromLeft: '750 mm', fromBack: '450 mm' },
    marks: [{ type: 'niche', wall: 'back', across: '20 in', up: '45 in' }, { type: 'shower-head', wall: 'left', across: '16 in', up: '74 in' }] });
  assert.match(made.text, /Added \d+ surfaces from the scan and shower head/); assert.match(made.text, /may be off by about \d%/);
  const tiled = await client.read(id).then(k => k.text), [w, h] = size(tiled, 'back wall'); assert.ok(Math.abs(w / W - 1) < 0.02, String(w)); assert.ok(h >= 2090 && h < 2150, String(h));
  await call('lay_tile', { job: id, surfaces: readJob(tiled).surfaces.filter(s => /back wall|left wall|right wall/.test(s.name.toLowerCase())).map(s => s.id), tile: 'white-gloss-3x6', pattern: 'running-bond' });
  assert.equal(readJob((await client.read(id)).text).layers.length, 3);
  assert.match((await call('choose_fixtures', { job: id, preview: true })).text, /TO SETTLE: Check by tape/, 'no glass is ordered by the video');
  // The tape corrects the room, and only then is nothing left to ask.
  assert.match((await call('buying_list', { job: id })).text, /TO SETTLE: Check by tape.*width.*depth.*height/); const right = await call('renovation', { job: id, start: true, tape: { width: '1510 mm', depth: '905 mm' } }); assert.match(right.text, /width .* by tape, depth .* by tape, height .* from the scan/); assert.match(right.text, /HOW THE ROOM CHANGES[\s\S]*left wall to .*right wall/i);
  assert.ok(Math.abs(size((await client.read(id)).text, 'back wall')[0] - 1510) < 0.01); await call('renovation', { job: id, tape: { height: '2100 mm' } }); assert.doesNotMatch((await call('buying_list', { job: id })).text, /Check by tape/);
  // The old tile and 1/2 in of board come out on both sides, and 1/2 in of board goes in: 3/8 in more on each side.
  assert.match((await call('renovation', { job: id })).text, /TO SETTLE: .* still drawn to the old tile\. With “to_board”: “new” it is/); const drawn = await call('renovation', { job: id, to_board: 'new' }); assert.match(drawn.text, /Changed:[\s\S]*drawn to the new board[\s\S]*width .* worked out for the new board/);
  assert.ok(Math.abs(size((await client.read(id)).text, 'back wall')[0] - 1529.05) < 0.02); assert.match((await call('buying_list', { job: id })).text, /TO SETTLE: Check by tape.*Worked out for the new board/); await call('renovation', { job: id, to_board: 'old' }); assert.ok(Math.abs(size((await client.read(id)).text, 'back wall')[0] - 1510) < 0.02); assert.doesNotMatch((await call('buying_list', { job: id })).text, /Check by tape/);
  const view = await call('look', { job: id, what: '3d', view: 'as-in-the-video-1', width: 540, height: 960 }); if (process.env.SCREENSHOTS) await import('node:fs').then(fs => fs.writeFileSync(join(process.env.SCREENSHOTS!, 'scan-as-video.jpg'), view.jpeg!));
  const pair = await call('look', { job: id, what: '3d', view: 'as-in-the-video-1', before: true, width: 1080, height: 960 }); assert.match(pair.text, /before \(left\) and the new design/); if (process.env.SCREENSHOTS) await import('node:fs').then(fs => fs.writeFileSync(join(process.env.SCREENSHOTS!, 'before-pair.jpg'), pair.jpeg!));
  await assert.rejects(call('look', { job: id, what: '3d', before: true }), /Those are: as-in-the-video-1/); assert.doesNotMatch((await call('read_job', { job: id, item: 'views/as-in-the-video-1' })).text, /base64/);
  const picture = await call('look', { job: id, what: '3d', width: 900, height: 700 }); assert.ok(picture.jpeg!.length > 10000);
  if (process.env.SCREENSHOTS) await import('node:fs').then(fs => fs.writeFileSync(join(process.env.SCREENSHOTS!, 'scan-tiled.jpg'), picture.jpeg!));

  // The video goes when the user says so.
  await client.scan(scan); await page.goto(server.url); await page.getByRole('button', { name: /Scan a room/ }).click(); await page.getByLabel('Delete My shower.mp4').click();
  await page.locator('.had').waitFor({ state: 'detached' }); assert.ok(!existsSync(join(jobs, '_scans', scan)));
});

test('what is no video is refused in words, and a video that shows nothing says why', async () => {
  const client = new Client(server.url, 'mcp:t');
  await assert.rejects(client.scanNew('plan.pdf', new Blob(['x'])), /not a video or a room scan/);
  let s = await client.scanNew('broken.mp4', new Blob(['no film']));
  for (let i = 0; i < 300 && s.state !== 'failed'; i++) { await new Promise(done => setTimeout(done, 200)); s = await client.scan(s.id); }
  assert.equal(s.error, 'This file could not be opened as a video.');
});

test('a room scan of a phone app has its own size, and starts a room without a video', async () => {
  // A box of 2.4 x 1.7 m, 2.3 m high, in metres with y up, open at the front.
  const v = [[0, 0, 0], [2.4, 0, 0], [2.4, 0, 1.7], [0, 0, 1.7], [0, 2.3, 0], [2.4, 2.3, 0], [2.4, 2.3, 1.7], [0, 2.3, 1.7]], f = [[1, 2, 3, 4], [1, 2, 6, 5], [1, 4, 8, 5], [2, 3, 7, 6]];
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }); page.on('pageerror', e => { throw e; });
  await page.goto(server.url); await page.getByRole('button', { name: /Scan a room/ }).click();
  await page.getByLabel('Video or room scan').setInputFiles({ name: 'bath.obj', mimeType: 'text/plain', buffer: Buffer.from([...v.map(p => `v ${p.join(' ')}`), ...f.map(p => `f ${p.join(' ')}`)].join('\n')) });
  await page.getByText('The scan has its own size').waitFor({ timeout: 60000 }); await page.getByRole('button', { name: 'Room', exact: true }).click();
  await page.getByRole('button', { name: 'Window', exact: true }).click(); await page.getByText('Window, back wall').waitFor();
  await page.locator('.loading').waitFor({ state: 'detached' }).catch(() => {}); await shot(page, 'scan-mesh');
  await page.getByRole('button', { name: /^Start the job/ }).click(); await page.getByRole('button', { name: 'Add a surface or space', exact: true }).waitFor();
  const client = new Client(server.url, 'mcp:t'), floors = await Promise.all((await client.list()).map(async j => ({ name: j.name, text: (await client.read(j.id)).text }))), room = floors.find(j => j.name === 'Room')!.text, [w, d] = size(room, 'floor');
  assert.equal(readJob(room).surfaces.find(s => s.name.endsWith('back wall'))!.openings.length, 1); assert.match(readJob(room).notes, /from a room scan \(bath\.obj/);
  assert.ok(Math.abs(w - 2400) < 25 && Math.abs(d - 1700) < 25, `${w} x ${d}`);
});
