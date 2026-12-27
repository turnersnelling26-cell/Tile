// What held an AI designer back in a trial: niches and starts that came out worse than before, names of tile typed with other marks, and a backsplash that was hard to ask for.
import test from 'node:test';
import assert from 'node:assert/strict';
import { narrowPieces } from '../src/core/checks.ts';
import { wholeAround } from '../src/core/around.ts';
import { bounds } from '../src/core/geometry.ts';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { bestStarts } from '../src/core/starts.ts';
import { startedJob } from '../src/core/starter.ts';
import { toRoom } from '../src/core/surface.ts';
import { backOf, onSurface } from '../src/core/things.ts';
import { inches } from '../src/core/units.ts';
import type { Client } from '../server/client.ts';
import type { Eyes } from '../server/eyes.ts';
import { makeTools } from '../server/tools.ts';

const kept = new Map<string, { text: string; rev: string }>(); let saves = 0;
const before: { version: string; by: string; text: string }[] = [];
const client = { versions: async () => before, version: async (_: string, v: string) => before.find(b => b.version === v)!.text, read: async (id: string) => kept.get(id)!, write: async (id: string, text: string) => { before.unshift({ version: `v${saves}`, by: 'mcp', text: kept.get(id)!.text }); const rev = String(++saves); kept.set(id, { text, rev }); return { rev }; }, shared: async () => ({ text: null, rev: '' }), list: async () => [] } as unknown as Client;
const tools = makeTools({ client, eyes: {} as Eyes, open: () => {} }), job = () => readJob(kept.get('j')!.text), fresh = () => { kept.set('j', { text: writeJob(startedJob('j', 'J', 'in')), rev: '0' }); };
const call = async (name: string, args: Record<string, unknown>): Promise<string> => { const t = tools.find(t => t.name === name)!; return (await t.run(t.input.parse({ ...name === 'find_products' ? {} : { job: 'j' }, ...args }))).text; };
const tile = { product: 'marazzi-zellige-neo-handcrafted-glossy', item: 'Gesso, 3 x 12' }, narrow = (j: Job, only = /./) => j.surfaces.filter(s => only.test(s.id)).reduce((n, s) => n + narrowPieces(j, layoutSurface(j, s.id)).length, 0);
const shower = async (across: string, up: string, width: string, height: string) => { fresh(); await call('add_space', { space: { kind: 'shower', width: '60 in', depth: '36 in', niches: [{ wall: 'back', across, up, width, height, depth: '3 1/2 in' }] } }); await call('lay_tile', { surfaces: 'walls', tile }); };
const back = () => job().layers.find(l => l.surface === 'shower-back-wall')!.id, niche = () => bounds([job().surfaces.find(s => s.id === 'shower-back-wall')!.openings[0].outline]);

test('“largest” with “fit_niches” never leaves more narrow pieces than there were', async () => {
  await shower('31 in', '44 in', '24 in', '12 in'); const was = narrow(job()), fields = job().layers.filter(l => l.type === 'field').map(l => l.id);
  assert.ok(narrow(bestStarts(job(), fields, true)!.job) > was, 'the start with the largest smallest cut alone has more of them'); // or this wall proves nothing
  const said = await call('move_tile', { layer: back(), largest: 'everywhere' }); assert.match(said, /would leave \d+ narrow pieces in place of \d+/); assert.ok(narrow(job()) <= was);
  await call('move_tile', { layer: back(), largest: 'everywhere', fit_niches: true }); assert.ok(narrow(job()) <= was);
});
test('a niche taken to the joints is not left with strips at its back', async () => {
  for (const [w, h, across] of [['24 in', '12 in', '31 in'], ['13 in', '15 in', '24 in']]) {
    await shower(across, '44 in', w, h); await call('lay_tile', { surfaces: ['shower-niche-back'], tile, pattern: 'grid', turned: 90 });
    const was = narrow(job(), /niche/), raw = wholeAround(job()); assert.ok(raw); const said = await call('move_tile', { layer: back(), round_corners: true, fit_niches: true });
    assert.ok(narrow(job(), /niche/) <= was, said); assert.match(said, /Niche 1/);
  }
});
test('“niche_within” limits how far a niche goes, and the answer says how far it went or why it stays', async () => {
  fresh(); await call('add_space', { space: { kind: 'shower', width: '60 in', depth: '36 in', niches: [{ wall: 'back', across: '20 in', up: '42 in', width: '14 in', height: '13 in', depth: '3 1/2 in' }] } }); const at = niche();
  assert.match(await call('lay_tile', { surfaces: 'walls', tile, fit_niches: true, niche_within: '1 in' }), /Niche 1 in shower-back-wall stays as it was: .* 3 in away, and “niche_within” allows 1 in/); assert.deepEqual(niche(), at);
  assert.match(await call('lay_tile', { surfaces: 'walls', tile, fit_niches: true, niche_within: '6 in' }), /Niche 1: .*its middle 15\/16 in up and 3 in to the right, at the joints/); assert.notDeepEqual(niche(), at);
});
test('a series is found however its name is typed', async () => {
  const right = await call('find_products', { text: 'D_Segni' }); assert.match(right, /marazzi-d-segni-color/);
  for (const text of ['d-segni', 'd segni', 'dsegni', 'D’Segni', 'd_ségni']) assert.match(await call('find_products', { text }), /marazzi-d-segni-color/, text);
  assert.match(await call('find_products', { text: 'hydroban' }), /laticrete-hydro-ban/); assert.match(await call('find_products', { text: 'zellige-neo 3 x 12' }), /marazzi-zellige-neo/); assert.match(await call('find_products', { text: 'nonsenseword' }), /Nothing in the catalog fits/);
});
test('a backsplash comes out of the first call, and a “top” that is no depth is explained', async () => {
  fresh(); const made = await call('add_space', { space: { kind: 'backsplash', width: '10 ft', height: '18 in', counter: '36 in' } }); assert.match(made, /The wall tile goes from 36 in to 54 in over the floor\./); assert.equal(job().surfaces.length, 1);
  fresh(); await assert.rejects(call('add_space', { space: { kind: 'backsplash', width: '10 ft', counter: '36 in', top: '54 in' } }), /“top” is the depth of a counter.*for tile that ends 54 in over the floor, “height” is 18 in/); assert.equal(job().surfaces.length, 0);
  assert.match(await call('add_space', { space: { kind: 'backsplash', width: '10 ft', top: '25 in' } }), /and the counter is tiled too/); assert.equal(job().surfaces.length, 2);
  await assert.rejects(call('add_space', { space: { kind: 'backsplash', counter_height: '36 in' } }), /“counter_height” is not known here\. The height of the counter over the floor is “counter”/);
});

test('a basin in a powder room stands before the middle of the tiled wall, on the floor there is', async () => {
  for (const back of ['back', 'left'] as const) {
    fresh(); await call('add_space', { space: { kind: 'room', width: '60 in', depth: '60 in', height: '96 in', walls: { [back]: true } } });
    const wall = job().surfaces.find(s => s.type === 'wall')!; await call('lay_tile', { surfaces: [wall.id], tile }); await call('choose_fixtures', { finish: 'brass', add: ['basin', 'faucet'] });
    const ground = job().surfaces.find(s => s.type === 'floor')!, on = bounds([ground.outline.map((q): [number, number] => { const r = toRoom(ground, q); return [r[0], r[1]]; })]), b = job().things.find(t => t.kind === 'basin')!;
    const [x, y] = toRoom(backOf(b), [b.size[0] / 2, 0], b.size[1] / 2); assert.ok(x > on.x0 && x < on.x1 && y > on.y0 && y < on.y1, `${back}: ${x}, ${y}`);
    const [along, , off] = onSurface(wall, [x, y, 0]); assert.ok(Math.abs(along - inches(30)) < 30, `${back}: ${along} along the wall`); assert.ok(off > 0 && off < inches(24), `${back}: ${off} from the wall`);
  }
});
test('the list of earlier versions says what each change did, and a job without prices gets no total', async () => {
  fresh(); before.length = 0; await call('add_space', { space: { kind: 'room', width: '60 in', depth: '60 in', height: '96 in', walls: { back: true } } }); await call('lay_tile', { surfaces: 'walls', tile });
  const list = await call('undo', { list: true }), rows = list.split('\n').slice(1); assert.equal(rows.length, 2); assert.match(rows[0], /before a change through MCP: .+/); assert.notEqual(rows[0].split(': ')[1], rows[1].split(': ')[1]);
  const price = await call('price_job', {}); assert.match(price, /No total yet: nothing in it has a price/); assert.doesNotMatch(price, /Total: \$0/);
});
