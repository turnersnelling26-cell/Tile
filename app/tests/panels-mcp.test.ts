// Large panels the way a program uses them: a shower of three walls in Daltile's panels, seams and veins chosen, counted, checked, and drawn in the package.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { readJob, type FieldLayer } from '../src/core/job.ts';
import { panelPlans } from '../src/core/panels.ts';
import { packageHtml } from '../src/install/package.ts';
import { speak } from '../src/install/spanish.ts';
import { Client as App } from '../server/client.ts';
import { dist, ending, jobs } from './home.ts';

const port = await new Promise<number>(done => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => done(port)); }); });
const app = new App(`http://127.0.0.1:${port}/`, 'app:test'), client = new Client({ name: 'test', version: '1' });
await client.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL('../server/mcp.ts', import.meta.url))], env: { ...process.env, TILE_PORT: String(port), TILE_JOBS: jobs, TILE_DIST: dist } as Record<string, string>, stderr: 'inherit' }));
ending.push(async () => { await client.close(); await app.stop(); await new Promise(d => setTimeout(d, 500)); });
const call = async (name: string, args: Record<string, unknown>) => { const a = await client.callTool({ name, arguments: args }, { timeout: 120000 }); return { failed: a.isError === true, text: (a.content as { text?: string }[]).map(c => c.text ?? '').join('') }; };
const good = async (name: string, args: Record<string, unknown> = {}) => { const a = await call(name, { ...name === 'create_job' ? {} : { job: 'slabs' }, ...args }); assert.equal(a.failed, false, a.text); return a.text; }, kept = async () => readJob((await app.read('slabs')).text);
const layer = async (id: string) => (await kept()).layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === id)!;

test('a shower in large panels, from the product to the sheet for the installer', async () => {
  await good('create_job', { name: 'Slabs' });
  const none = await call('panels', { job: 'slabs' }); assert.ok(none.failed); assert.match(none.text, /find one with find_products/);
  await good('add_space', { space: { kind: 'shower', width: '60 in', depth: '36 in', height: '94 in' } });
  await good('put_in_wall', { surface: 'shower-back-wall', add: 'niche', left: '34 in', up: '44 in', width: '14 in', height: '14 in' }); await good('put_in_wall', { surface: 'shower-left-wall', add: 'valve', centered: true, up: '44 in', width: '5 in' });
  const laid = await good('lay_tile', { surfaces: 'walls', tile: { product: 'daltile-panoramic-shower-wall-glossy', item: 'CM03' } }); assert.match(laid, /These are large panels/); assert.equal((await layer('shower-back-wall')).pattern.type, 'grid');
  await good('set_behind_and_edges');
  const book = await good('panels', { seams: 'fewest', veins: 'book', rules: true });
  assert.match(book, /4 whole panels of ≈ 47 3\/16 in × 94 1\/2 in for 9 pieces/); assert.match(book, /of face A and \d of face B/); assert.match(book, /cannot be turned into its mirror image/); assert.match(book, /Niche 1 \(cut-out.*4 corners to drill first\)/); assert.match(book, /1\/8 in out of flat in 10 ft/);
  assert.deepEqual((await layer('shower-back-wall')).panels?.veins, 'book'); assert.equal((await layer('shower-niche-back')).panels, undefined);
  assert.match(await good('check_job'), /^0 problems/); assert.match(await good('buying_list'), /uses 4 tiles, buy 5 tiles/);
  // Veins that run round the corner: the wall at the back starts with the rest of the panel at its left.
  const round = await good('panels', { seams: 'corner', veins: 'flow' }); assert.match(round, /Shower left wall has no wall with the same panels at its left/);
  const plan = panelPlans(await kept())[0]; assert.ok(plan.panels.some(p => ['shower-left-wall', 'shower-back-wall'].every(id => p.pieces.some(x => x.surface.id === id))));
  const mid = await good('panels', { surfaces: ['shower-back-wall'], seams: 'niche' }); assert.match(mid, /shower-back-wall: 1 upright seam/);
  const no = await call('panels', { job: 'slabs', surfaces: ['shower-floor'], seams: 'fewest' }); assert.ok(no.failed); assert.match(no.text, /They are on: /); assert.ok((await call('panels', { job: 'slabs', strip: '4 in' })).failed);
});

test('the sheet draws every whole panel, also in Spanish', async () => {
  const job = await kept(), html = packageHtml(job, 'December 26, 2026'), [plan] = panelPlans(job); assert.equal([...html.matchAll(/<svg data-panel="/g)].length, plan.panels.length); for (const p of plan.panels.flatMap(p => p.pieces)) assert.ok(html.includes(`data-piece="${p.label}"`), p.label);
  assert.match(html, /<h2>Large panels<\/h2>/); assert.match(html, /Red dots: drill here first/); const { html: es, left } = speak(html, job, 'es'); assert.match(es, /<h2>Paneles grandes<\/h2>/); assert.deepEqual(left.filter(l => !/Field tile$/.test(l)), []);
});
