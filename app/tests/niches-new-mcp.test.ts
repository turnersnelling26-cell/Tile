// add_space with a ready-made niche over MCP: one call instead of three.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { readJob } from '../src/core/job.ts';
import { Client as App } from '../server/client.ts';
import { dist, ending, jobs } from './home.ts';

const port = await new Promise<number>(done => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => done(port)); }); });
const app = new App(`http://127.0.0.1:${port}/`, 'app:test'), client = new Client({ name: 'test', version: '1' });
await client.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL('../server/mcp.ts', import.meta.url))], env: { ...process.env, TILE_PORT: String(port), TILE_JOBS: jobs, TILE_DIST: dist } as Record<string, string>, stderr: 'inherit' }));
ending.push(async () => { await client.close(); await app.stop(); await new Promise(d => setTimeout(d, 500)); });
const call = async (name: string, args: Record<string, unknown>) => { const a = await client.callTool({ name, arguments: args }, { timeout: 120000 }); return { failed: a.isError === true, text: (a.content as { text?: string }[]).map(c => c.text ?? '').join('') }; };
const good = async (name: string, args: Record<string, unknown>) => { const a = await call(name, args); assert.equal(a.failed, false, a.text); return a.text; }, kept = async () => readJob((await app.read('bath')).text);

test('add_space takes a ready-made niche with its own size, onto the buying list, also in a room and over a tub', async () => {
  await good('create_job', { name: 'Bath' }); await good('add_space', { job: 'bath', name: 'Room', space: { kind: 'room', width: '10 ft', depth: '9 ft' } });
  const ready = { product: 'schluter-kerdi-board-sn', item: 'KB 12 SN 305 508 A1' }, floor = (await kept()).surfaces[0].id;
  const said = await good('add_space', { job: 'bath', name: 'Shower', in: { floor, wall: 'back' }, space: { kind: 'shower', width: '60 in', depth: '36 in', niches: [{ wall: 'back', across: '24 in', up: '44 in', ready }] } });
  assert.match(said, /Niche 1 in shower-back-wall is ready-made, item KB 12 SN 305 508 A1, and on the buying list.*hole in the board is 16 in x 24 in/);
  const job = await kept(), o = job.surfaces.find(s => s.id === 'shower-back-wall')!.openings[0], x = o.outline.map(p => p[0]); assert.ok(o.ready); assert.ok(Math.abs(Math.min(...x) - 609.6) < 0.1, 'its left side is where it was asked for'); assert.equal(job.parts.filter(p => p.role === 'ready-niche').length, 1);
  await good('lay_tile', { job: 'bath', surfaces: 'all', tile: 'white-gloss-3x6' }); const built = await good('build_up', { job: 'bath' }); assert.doesNotMatch(built, /not counted/); assert.equal((await kept()).parts.filter(p => p.role?.startsWith('ready-niche') && p.count === 1).length, 1);
  // What does not go together is said, and nothing is added.
  const count = (await kept()).surfaces.length, tub = (niche: object) => call('add_space', { job: 'bath', name: 'Tub', space: { kind: 'tub', niches: [{ wall: 'back', across: '24 in', up: '44 in', ...niche }] } });
  for (const [niche, why] of [[{ ready, width: '12 in' }, /has its own size/], [{}, /give width and height, or “ready”/], [{ ready: { ...ready, item: 'nonsense' } }, /./], [{ ready, across: '1 in' }, /flange of Niche 1 runs past the edge/]] as const) { const a = await tub(niche); assert.ok(a.failed); assert.match(a.text, why); }
  assert.equal((await kept()).surfaces.length, count); assert.equal((await tub({ ready })).failed, false); assert.equal((await kept()).parts.filter(p => p.role?.startsWith('ready-niche')).reduce((t, p) => t + p.count, 0) >= 1, true);
});

test('lay_tile says when tile is cut round a niche, and fits it when asked', async () => {
  await good('create_job', { name: 'Fit' }); await good('add_space', { job: 'fit', name: 'Shower', space: { kind: 'shower', width: '60 in', depth: '36 in', niches: [{ wall: 'back', across: '24 in', up: '44 in', width: '12 in', height: '12 in' }] } });
  const niche = async () => { const o = readJob((await app.read('fit')).text).surfaces.find(s => s.id === 'shower-back-wall')!.openings[0], y = o.outline.map(p => p[1]); return Math.max(...y) - Math.min(...y); }, was = await niche();
  const told = await good('lay_tile', { job: 'fit', surfaces: 'walls', tile: 'white-gloss-3x6' }); assert.match(told, /With “fit_niches”: true: Niche 1: .*at the joints/); assert.equal(await niche(), was);
  const done = await good('lay_tile', { job: 'fit', surfaces: 'walls', tile: 'white-gloss-3x6', fit_niches: true }); assert.match(done, /Niche 1: .*at the joints.*The framing must allow it/); assert.notEqual(await niche(), was);
});

test('lay_tile and move_tile move the tile along when only that brings all sides of a niche to a joint', async () => {
  await good('create_job', { name: 'Both' }); await good('add_space', { job: 'both', name: 'Shower', space: { kind: 'shower', width: '60 in', depth: '36 in', niches: [{ wall: 'back', across: '18 in', up: '46 in', width: '24 in', height: '13 in' }] } });
  const surfaces = ['shower-back-wall', 'shower-left-wall', 'shower-right-wall'], tile = { product: 'daltile-marble-attache-polished', item: 'MA87 12 x 24 Polished' }, state = async () => { const j = readJob((await app.read('both')).text), x = j.surfaces.find(s => s.id === surfaces[0])!.openings[0].outline.map(p => p[0]), l = j.layers.find(l => l.surface === surfaces[0])!; return { wide: Math.max(...x) - Math.min(...x), at: l.type === 'field' ? l.origin[0] : 0, layer: l.id }; };
  await good('lay_tile', { job: 'both', surfaces, tile, offset: 0.33 }); const was = await state(), told = await good('move_tile', { job: 'both', layer: was.layer, largest: 'here' }); assert.match(told, /With “fit_niches”: "with_tile", which moves the tile as well: .*: the tile goes .* smallest cut at the ends of the wall .*at the joints all round/); const before = await state(); assert.equal(before.wide, was.wide);
  const done = await good('move_tile', { job: 'both', layer: was.layer, largest: 'here', fit_niches: 'with_tile' }); assert.match(done, /at the joints all round\. The framing must allow it/); const now = await state(); assert.notEqual(now.at, before.at);
  // Where nothing more can be had, it says so.
  assert.match(await good('lay_tile', { job: 'both', surfaces: ['shower-left-wall'], tile, offset: 0.33, fit_niches: 'with_tile' }), /No niche gets more sides at a joint/);
});
