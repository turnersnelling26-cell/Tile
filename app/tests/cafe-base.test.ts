// Tile base round a room over MCP: a small public restroom with tiled walls, and a laundry with painted ones.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { readJob, writeJob, type FieldLayer } from '../src/core/job.ts';
import { bounds } from '../src/core/geometry.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { setOrder } from '../src/core/order.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { inches } from '../src/core/units.ts';
import { BASE_CORNER, baseCornerParts, baseCorners, baseRuns, isFoot } from '../src/core/wallBase.ts';
import { speak } from '../src/install/spanish.ts';
import { packageHtml } from '../src/install/package.ts';
import { shellOf } from '../src/view/shell.ts';
import { Client as App } from '../server/client.ts';
import { dist, ending, jobs } from './home.ts';

const port = await new Promise<number>(done => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => done(port)); }); });
const app = new App(`http://127.0.0.1:${port}/`, 'app:test'), client = new Client({ name: 'test', version: '1' });
await client.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL('../server/mcp.ts', import.meta.url))], env: { ...process.env, TILE_PORT: String(port), TILE_JOBS: jobs, TILE_DIST: dist } as Record<string, string>, stderr: 'inherit' }));
ending.push(async () => { await client.close(); await app.stop(); await new Promise(d => setTimeout(d, 500)); });
const call = async (name: string, args: Record<string, unknown>) => { const a = await client.callTool({ name, arguments: args }, { timeout: 120000 }); return { failed: a.isError === true, text: (a.content as { text?: string }[]).map(c => c.text ?? '').join('') }; };
const good = async (name: string, args: Record<string, unknown>) => { const a = await call(name, args); assert.equal(a.failed, false, a.text); return a.text; }, kept = async (id: string) => readJob((await app.read(id)).text);
const near = (a: number, b: number, by = 0.5) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`), COVE = { product: 'daltile-volume-1-0-trim', item: 'Cove Base, 6 x 12' };

test('base in front of wall tile: counted once, whole at its top, open at the door', async () => {
  await good('create_job', { name: 'Restroom', units: 'in' });
  await good('add_space', { job: 'restroom', name: 'Restroom', space: { kind: 'room', width: '96 in', depth: '138 in', walls: { back: true, left: true, right: true, front: true }, height: '60 in', holes: [{ type: 'door', wall: 'front', across: '6 in', width: '36 in', next: 'wood', lower: '0 in' }] } });
  await good('lay_tile', { job: 'restroom', surfaces: 'all', tile: 'white-gloss-3x6', joint: '1/8 in' });
  const before = await kept('restroom'), tiles = (j: typeof before) => jobTakeoff(j).items.find(i => i.material.id === 'white-gloss-3x6')!.used, said = await good('wall_base', { job: 'restroom', ...COVE });
  const job = await kept('restroom'), runs = baseRuns(job); assert.equal(runs.length, 4); assert.match(said, /BASE: .*Cove Base, 6 x 12.*6 in high/);
  // 2 x (96 + 138) less a door of 36 in; the tile on the walls takes a little at each corner.
  const total = runs.reduce((t, r) => t + r.length, 0); assert.ok(total < inches(2 * (96 + 138) - 36) && total > inches(2 * (96 + 138) - 36 - 8), String(total / 25.4));
  assert.ok(tiles(job) < tiles(before) - 4 * 20, 'the wall tile behind it is no longer bought');
  for (const r of runs) {
    const laid = layoutSurface(job, r.surface.id), base = laid.layers.find(l => l.layer === r.layer)!, wall = laid.layers.find(l => l.layer !== r.layer)!, box = bounds(base.pieces.map(p => p.shape.outer));
    near(box.y1 - box.y0, inches(6)); // one piece high, never cut in height
    const low = Math.min(...wall.pieces.map(p => bounds([p.shape.outer]).y0)), first = wall.pieces.filter(p => bounds([p.shape.outer]).y0 < low + 1); near(low - box.y1, (wall.layer as FieldLayer).joint);
    assert.ok(first.every(p => { const b = bounds([p.shape.outer]); return b.y1 - b.y0 > inches(3) - 1; }), 'the first row over it is whole');
  }
  const front = runs.find(r => /front/.test(r.surface.name))!; near(front.length, inches(96 - 36), 40);
  assert.equal(writeJob(readJob(writeJob(job))), writeJob(job)); assert.equal(baseCorners(job), 0); assert.match(said, /No outside corners/);
  // Other tile on the walls afterwards, and the build-up: it stays one piece high.
  await good('lay_tile', { job: 'restroom', surfaces: ['restroom-back-wall'], tile: 'white-gloss-3x6', joint: '1/16 in' }); await good('build_up', { job: 'restroom', system: 'schluter' });
  const later = await kept('restroom'), back = layoutSurface(later, 'restroom-back-wall').layers.find(l => l.layer.type === 'field' && isFoot(l.layer)); assert.ok(back, 'new wall tile does not throw the base away'); const b = bounds(back.pieces.map(p => p.shape.outer)); near(b.y1 - b.y0, inches(6));
  await good('wall_base', { job: 'restroom', remove: true }); const bare = await kept('restroom'); assert.equal(bare.layers.some(isFoot), false); assert.equal(bare.surfaces.length, later.surfaces.length);
});

test('painted walls get a face as high as the base, and outside corners a piece of their own', async () => {
  await good('create_job', { name: 'Laundry', units: 'in' });
  await good('add_space', { job: 'laundry', name: 'Laundry', space: { kind: 'room', width: '8 ft', depth: '7 ft', notch: { corner: 'back-right', width: '24 in', depth: '18 in' }, holes: [{ type: 'door', wall: 'front', across: '30 in', width: '32 in', next: 'wood', lower: '0 in' }] } });
  assert.match((await call('wall_base', { job: 'laundry', ...COVE })).text, /Lay the tile of the floor first/);
  await good('lay_tile', { job: 'laundry', surfaces: ['laundry-floor'], tile: 'charcoal-matte-12x24', joint: '1/8 in' });
  const said = await good('wall_base', { job: 'laundry', ...COVE }), job = await kept('laundry'); assert.equal(baseRuns(job).length, 6); assert.equal(baseCorners(job), 1); assert.match(said, /1 outside corner: one .*Outcorner/);
  // The room in 3D has painted baseboards only where no tile base stands: here along the two sides of the notch that lie behind it.
  const boards = (j: typeof job) => Object.fromEntries(shellOf(j)!.walls.map(w => [w.name, Math.round(w.baseboards.reduce((t, [p, q]) => t + q - p, 0) / 25.4)]));
  assert.deepEqual(boards(job), { back: 24, right: 18, front: 0, left: 0 }); assert.deepEqual([boards({ ...job, layers: job.layers.filter(l => !isFoot(l)) })].map(b => [b.back, b.left]), [[96, 84]]);
  const total = baseRuns(job).reduce((t, r) => t + r.length, 0); assert.ok(total <= inches(2 * (96 + 84) - 32) + 20 && total > inches(2 * (96 + 84) - 32 - 8), String(total / 25.4));
  const [part] = baseCornerParts(job, 1.1); assert.equal(part.count, 2); assert.equal(part.role, BASE_CORNER); assert.ok(jobTakeoff(job).parts.some(p => p.part.role === BASE_CORNER && p.part.count > 0));
  // A wall that is nothing but base has one row, set once the floor lies.
  const turns = setOrder(job), floor = turns.findIndex(t => t.surface.type === 'floor'); assert.equal(turns.length, 7); assert.ok(turns.every(t => t.part === 'all')); assert.ok(turns.every((t, i) => t.surface.type === 'floor' || i > floor));
  const again = await good('wall_base', { job: 'laundry', tile: 'charcoal-matte-12x24', height: '4 in', without: ['back'] }); assert.match(again, /4 in high/);
  const strips = await kept('laundry'); assert.ok(baseRuns(strips).length < 6); assert.equal(strips.parts.some(p => p.role === BASE_CORNER), false); assert.equal(strips.surfaces.filter(s => s.type === 'wall').length, baseRuns(strips).length, 'faces of the earlier base are gone');
  assert.match((await call('wall_base', { job: 'laundry', tile: 'charcoal-matte-12x24', height: '30 in' })).text, /gives no base 30 in high in one piece/);
  assert.match((await call('wall_base', { job: 'laundry', product: COVE.product, item: 'Cove Base Outcorner, 1 x 6' })).text, /not a base that runs along a wall/);
  await good('wall_base', { job: 'laundry', remove: true }); assert.equal((await kept('laundry')).surfaces.length, 1);
});

test('ceramic base as trim on the foot of a wall is refused, with the way to go', async () => {
  await good('use_product', { job: 'restroom', product: 'daltile-color-wheel-classic-trim', item: 'Cove Base, 6 x 6, shape A3601' });
  const id = (await kept('restroom')).materials.find(m => m.type === 'strip')?.id; assert.ok(id, 'the piece is in the job as trim');
  const no = await call('set_behind_and_edges', { job: 'restroom', trim: { strip: id, at: [{ surface: 'restroom-back-wall', sides: ['bottom'] }] } }); assert.equal(no.failed, true); assert.match(no.text, /wall_base/);
});

test('the sheets of a room with base are whole in Spanish', async () => {
  await good('wall_base', { job: 'laundry', ...COVE }); const job = await kept('laundry'); assert.deepEqual(speak(packageHtml(job, 'December 26, 2026'), job, 'es').left, []);
});
