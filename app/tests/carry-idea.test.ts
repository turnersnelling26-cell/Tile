// The rest of a room chosen to go with the wall that speaks (core/roomIdea.ts), and as a program does it over MCP.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { readCatalog } from '../src/core/catalog.ts';
import { readJob, type FieldLayer } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { joinCatalog } from '../src/core/products.ts';
import { colorGap, lab } from '../src/core/wear.ts';
import { carry, leadOf, metalFor } from '../src/core/roomIdea.ts';
import { Client as App } from '../server/client.ts';
import { dist, ending, jobs } from './home.ts';

const dir = new URL('../src/catalog/', import.meta.url), catalog = joinCatalog(readdirSync(dir).filter(f => f.endsWith('.json')).map(f => readCatalog(JSON.parse(readFileSync(new URL(f, dir), 'utf8')))));
const port = await new Promise<number>(done => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => done(port)); }); });
const app = new App(`http://127.0.0.1:${port}/`, 'app:test'), client = new Client({ name: 'test', version: '1' });
await client.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL('../server/mcp.ts', import.meta.url))], env: { ...process.env, TILE_PORT: String(port), TILE_JOBS: jobs, TILE_DIST: dist } as Record<string, string>, stderr: 'inherit' }));
ending.push(async () => { await client.close(); await app.stop(); await new Promise(d => setTimeout(d, 500)); });
const call = async (name: string, args: Record<string, unknown>) => { const a = await client.callTool({ name, arguments: args }, { timeout: 120000 }), content = a.content as { type: string; text?: string }[]; return { failed: a.isError === true, text: content.map(c => c.text ?? '').join(''), picture: content.some(c => c.type === 'image') }; };
const good = async (name: string, args: Record<string, unknown>) => { const a = await call(name, args); assert.equal(a.failed, false, a.text); return a; };
const read = async (id: string) => readJob((await app.read(id)).text);

const Z = 'marazzi-zellige-neo-handcrafted-glossy', of = (name: string) => ({ product: Z, item: `${name}, 3 x 12` }), surfaces = ['shower-left-wall', 'shower-back-wall', 'shower-right-wall'];

test('the idea of a composed shower goes on to niche, curb and floors, and only when it is taken', async () => {
  await good('create_job', { name: 'Bath' }); await good('add_space', { job: 'bath', name: 'Bath', space: { kind: 'room', width: '9 ft', depth: '9 ft', height: '96 in' } });
  await good('add_space', { job: 'bath', space: { kind: 'shower', width: '60 in', depth: '36 in', drain: { type: 'point' }, niches: [{ wall: 'back', across: '30 in', up: '50 in', width: '16 in', height: '24 in' }] }, in: { floor: 'bath-floor', wall: 'back' } });
  const bare = await call('carry_idea', { job: 'bath' }); assert.ok(bare.failed); assert.match(bare.text, /Lay the wall or floor that speaks first/);
  await good('lay_tile', { job: 'bath', surfaces, tile: of('Petrolio'), pattern: 'running-bond', turned: 90 });
  await good('compose', { job: 'bath', surfaces, tiles: { deep: of('Petrolio'), pale: of('Gesso') }, paint: [{ tiles: ['deep', 'pale'], tone: 'y / h', spread: 1 }] });
  const before = await read('bath'), shown = await good('carry_idea', { job: 'bath' }); assert.ok(shown.picture); assert.match(shown.text, /A\. One depth[^]*B\. Quiet ground[^]*C\. Light ground/); assert.deepEqual(await read('bath'), before);

  await good('carry_idea', { job: 'bath', take: 'deep' });
  const job = await read('bath'), field = (id: string) => job.layers.find(l => l.surface === id) as FieldLayer, tile = (id: string) => job.materials.find(m => m.id === field(id).material)!, lead = leadOf(before), walls = (j: typeof job) => JSON.stringify(j.layers.filter(l => surfaces.includes(l.surface)));
  assert.equal(walls(job), walls(before), 'the wall itself stays');
  const pan = tile('shower-floor-back'); assert.equal(pan.showerFloor, 'yes'); assert.notEqual(pan.finish, 'gloss'); assert.ok(colorGap(pan.color, lead.foot) < 18, `${pan.name} ${pan.color} is far from ${lead.foot}`);
  assert.equal(tile('bath-floor').floors, 'yes'); assert.ok(Math.min(...tile('bath-floor').size) > 280);
  // The picture runs on into the niche, and the curb is one plain color in one row.
  assert.ok(job.composed![0].along!.includes('shower-niche-back')); assert.ok(!job.composed![0].along!.some(id => /curb/.test(id)));
  // This tile is for walls only, so the shower floor goes on over the curb. One that may be walked on makes the curb itself.
  assert.equal(lead.footTile.floors, 'no'); assert.equal(tile('shower-curb-top').id, pan.id);
  const may = { ...before, materials: before.materials.map(m => ({ ...m, floors: 'yes' as const })) }, trod = carry(may, catalog, 'deep', leadOf(may), []).job, curb = trod.layers.find(l => l.surface === 'shower-curb-top') as FieldLayer; assert.equal(curb.material, lead.footTile.id); assert.deepEqual(curb.swaps, []);
  const pieces = layoutSurface(trod, 'shower-curb-top').layers[0].pieces, rows = new Set(pieces.map(p => p.tile.split(':')[1])), cols = new Set(pieces.map(p => p.tile.split(':')[0])); assert.equal(Math.min(rows.size, cols.size), 1);

  // A niche that is part of the composition stays as it is, also after the wall was moved a little.
  const nicheOf = (j: typeof job) => JSON.stringify(j.layers.filter(l => /niche/.test(l.surface)).map(l => (l as FieldLayer).swaps)), moved = structuredClone(job), wall = moved.layers.find(l => l.surface === 'shower-back-wall') as FieldLayer; wall.origin = [wall.origin[0] + 3, wall.origin[1]];
  assert.ok(nicheOf(job).length > 100); assert.equal(nicheOf(carry(moved, catalog, 'calm', leadOf(moved), []).job), nicheOf(job));

  await good('carry_idea', { job: 'bath', take: 'light', leave: ['floor'] });
  const light = await read('bath'), floor = (j: typeof job, id: string) => j.materials.find(m => m.id === (j.layers.find(l => l.surface === id) as FieldLayer).material)!; assert.equal(floor(light, 'bath-floor').id, tile('bath-floor').id); assert.ok(lab(floor(light, 'shower-floor-back').color)[0] > 74);
  assert.equal(metalFor(lead).family, 'brass');
  await good('undo', { job: 'bath' }); assert.deepEqual((await read('bath')).layers, job.layers);

  // Laid anew after it was composed: the wall is taken as it lies, and three designs come in one picture.
  await good('choices', { job: 'bath', add: { name: 'Herringbone' } }); await good('lay_tile', { job: 'bath', surfaces, tile: of('Petrolio'), pattern: 'herringbone', turned: 45 }); await good('carry_idea', { job: 'bath', take: 'calm' });
  assert.ok((await read('bath')).layers.every(l => l.type !== 'field' || !surfaces.includes(l.surface) || !l.swaps.length));
  assert.ok((await good('choices', { job: 'bath', picture: '3d' })).picture);
});
