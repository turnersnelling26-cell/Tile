// Ten briefs the way customers speak them, over MCP: each becomes the right job in one call, and nothing they picked is swapped silently.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { bounds } from '../src/core/geometry.ts';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { versionOf } from '../src/share/stamp.ts';
import { Client as App } from '../server/client.ts';
import { dist, ending, jobs } from './home.ts';

const port = await new Promise<number>(done => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => done(port)); }); });
const app = new App(`http://127.0.0.1:${port}/`, 'app:test'), client = new Client({ name: 'test', version: '1' });
await client.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL('../server/mcp.ts', import.meta.url))], env: { ...process.env, TILE_PORT: String(port), TILE_JOBS: jobs, TILE_DIST: dist } as Record<string, string>, stderr: 'inherit' }));
ending.push(async () => { await client.close(); await app.stop(); await new Promise(d => setTimeout(d, 500)); });
const call = async (name: string, args: Record<string, unknown>) => { const a = await client.callTool({ name, arguments: args }, { timeout: 120000 }); return { failed: a.isError === true, text: (a.content as { text?: string }[]).map(c => c.text ?? '').join('') }; };
const good = async (name: string, args: Record<string, unknown>) => { const a = await call(name, args); assert.equal(a.failed, false, a.text); return a.text; };
const start = async (args: Record<string, unknown>) => { const text = await good('start_session', args), id = /\(id ([a-z0-9-]+)\)/.exec(text)![1]; return { text, id, job: await now(id) }; };
const now = async (id: string): Promise<Job> => readJob((await app.read(id)).text);
/** Width and height of a surface in inches. */
const size = (job: Job, id: string) => { const s = job.surfaces.find(s => s.id === id); assert.ok(s, `${id} of ${job.surfaces.map(s => s.id).join(', ')}`); const b = bounds([s.outline]); return [b.x1 - b.x0, b.y1 - b.y0].map(v => Math.round(v / 25.4 * 10) / 10); };
/** The wall is said from the entrance of the pan; at the drain it goes lower by the fall. */
const wall = (job: Job, w: number, h: number) => { const [a, b] = size(job, 'shower-back-wall'); assert.equal(a, w); assert.ok(b >= h && b < h + 1.5, String(b)); };
const states = (job: Job) => job.wishes!.picks.map(p => p.state);

test('1. vague sizes and two sure picks: linked by item, kept, and said again when it is read', async () => {
  const { text, job, id } = await start({ place: 'shower', name: 'Hill shower', sizes: 'about 5 by 3, eight foot ceiling', words: 'Calm and warm, like the hill country after rain. Nothing shiny on the floor.', likes: ['warm brass'], picks: ['the calligo one in almond', 'Marazi D segni color, indigo'] });
  wall(job, 60, 96); assert.deepEqual(states(job), ['sure', 'sure']); assert.equal(job.wishes!.picks[1].tiles[0].item, 'DS22 8 x 8'); assert.match(text, /“marazi” is read as Marazzi/); assert.match(text, /Not said which: sold in/); assert.match(text, /ASSUMED, ours and not the customer’s: tile goes up to the ceiling, 96 in/); assert.match(text, /Nothing has to be asked/); assert.equal(job.client, '');
  const read = await good('read_job', { job: id }); assert.match(read, /THE CUSTOMER picked Daltile Calligo, Almond; Marazzi D_Segni Color, Indigo, 8 x 8\. Also likes warm brass\. Also said “Calm and warm/); assert.match(read, /Sizes as said: “about 5 by 3, eight foot ceiling”/);
  assert.equal(JSON.parse(await good('read_job', { job: id, item: 'wishes' })).picks.length, 2);
});

test('2. no picks at all, only a wish and a normal tub: nothing is asked and nothing made up', async () => {
  const { text, job } = await start({ place: 'tub', sizes: 'just a normal tub', words: 'Something green and quiet, like a garden.' });
  assert.deepEqual(job.wishes!.picks, []); assert.match(text, /No tile was picked: the wish is enough/); assert.match(text, /length of the tub 60 in/); assert.match(text, /Nothing has to be asked/); assert.ok(job.surfaces.some(s => s.wet)); assert.equal(job.layers.length, 0);
});

test('3. a wrong color of a real series stays open, with the colors there are, until the customer answers', async () => {
  const { text, job, id } = await start({ place: 'shower', name: 'Purple', sizes: '4 by 3', picks: ['Bee Hive Medley in purple'] });
  assert.deepEqual(states(job), ['open']); assert.match(text, /“Bee Hive Medley in purple” \(pick-1\) IS OPEN\. It could be .*not sold as “purple”.*comes in Ashgrey/); assert.match(text, /ask only: which tile is meant/);
  assert.match(await good('start_session', { job: id, settle: [{ pick: 'pick-1', is: 'Bee Hive Medley black' }] }), /“Bee Hive Medley in purple” is Daltile Bee Hive Medley, Black/); const p = (await now(id)).wishes!.picks[0]; assert.equal(p.state, 'sure'); assert.equal(p.said, 'Bee Hive Medley in purple'); assert.match(p.note, /then said “Bee Hive Medley black”/);
  await good('start_session', { job: id, settle: [{ pick: 'pick-1', is: null }], likes: ['dark floors'], words: 'Dark, in the end.' }); const w = (await now(id)).wishes!; assert.deepEqual([w.picks.length, w.likes, w.words, w.sizes], [0, ['dark floors'], 'Dark, in the end.', '4 by 3']);
});

test('4. tile that is not here is said, and nothing stands in for it', async () => {
  const { text, job } = await start({ place: 'backsplash', sizes: 'ten feet of counter, 18 to the cabinets', picks: ['Fireclay blueberry brick', 'Daltile Zanzibar sunset'] });
  assert.deepEqual(states(job), ['missing', 'missing']); assert.ok(job.wishes!.picks.every(p => !p.tiles.length)); assert.equal(text.match(/NOT IN THE CATALOG/g)!.length, 2); assert.match(text, /take nothing else for it without telling them/); assert.deepEqual(size(job, 'backsplash-back-wall'), [120, 18]);
});

test('5. two picks that pull against each other are both kept, and it is said', async () => {
  const { text, job } = await start({ place: 'shower', name: 'Two loves', sizes: '6 feet by 40 inches', picks: ['Marazzi D_Segni Color indigo', 'Marazzi D_Segni Color mustard'] });
  assert.deepEqual(states(job), ['sure', 'sure']); assert.match(text, /DO NOT GO TOGETHER EASILY:\n- Marazzi D_Segni Color, Indigo.* and Marazzi D_Segni Color, Mustard.* two clear colors far apart/); wall(job, 72, 84);
});

test('6. a number from the tag, and one that nobody has', async () => {
  const { text, job } = await start({ place: 'floor', name: 'Hall bath', sizes: 'the bathroom is five by eight', picks: ['P009 8 1/2 x 10', 'QX4471'] });
  assert.deepEqual(states(job), ['sure', 'missing']); assert.equal(job.wishes!.picks[0].tiles[0].item, 'P009 8 1/2 x 10'); assert.match(text, /no item number “qx4471”/); assert.deepEqual(size(job, job.surfaces[0].id), [60, 96]); assert.match(text, /Goes on: floor/);
});

test('7. a description is no name: it stays a wish; the niche, the bench and the window that were spoken of are drawn, each in a place of its own', async () => {
  const { text, job } = await start({ place: 'shower', name: 'Zellige look', sizes: 'I guess four and a half by three, with a 12 x 24 niche', words: 'We want a bench too, and no curb. There is a window.', picks: ['that handmade looking green zellige'] });
  assert.deepEqual(states(job), ['open']); assert.deepEqual(job.wishes!.picks[0].tiles, []); assert.match(text, /names none/); assert.match(text, /SIZES AS READ:[^\n]*Niche 12 x 24 in\./); assert.match(text, /ASSUMED[^\n]*bench along the left wall; the bench 15 in deep and 18 in high; a window 24 x 36 in the back wall, its sill 44 in over the floor; the tile stops at the window; no niche in the back wall, because the window is there; the niche in the right wall, 42 in over the floor/); assert.doesNotMatch(text, /NOT USED/); assert.doesNotMatch(text, /NOT DRAWN YET/); assert.ok(job.surfaces.some(s => s.id === 'shower-bench-seat')); assert.deepEqual(job.surfaces.find(s => s.id === 'shower-back-wall')!.openings.map(o => o.type), ['window']); assert.deepEqual(job.surfaces.find(s => s.id === 'shower-right-wall')!.openings.map(o => o.type), ['niche']); assert.deepEqual(size(job, 'shower-back-wall')[0], 54); assert.ok(!job.surfaces.some(s => /curb/.test(s.id)));
});

test('8. no size at all: usual ones, named as ours, and only the two that matter are worth a question', async () => {
  const { text, job } = await start({ place: 'shower', name: 'No size', words: 'My sister has a beautiful one. Call me at 512-555-0188 or ann@example.com.', picks: ['makoto'] });
  assert.match(text, /ask only: width along the back wall; depth to the entrance; which tile is meant by “makoto”/); assert.match(text, /ASSUMED, ours[^\n]*width along the back wall 60 in; depth to the entrance 36 in/); assert.equal(job.wishes!.picks[0].tiles.length, 3);
  assert.doesNotMatch(writeJob(job), /555-0188|ann@example/); assert.match(job.wishes!.words, /\[contact left out\]/);
});

test('9. the wrong maker is put right aloud, not in silence; steps outdoors', async () => {
  const { text, job } = await start({ place: 'steps', sizes: 'four steps, 5 foot wide', picks: ['Marazzi Sovran arrow'] });
  assert.deepEqual(states(job), ['open']); assert.match(text, /Marazzi has none of that name; Daltile has/); assert.ok(job.surfaces.length === 7 && job.surfaces.every(s => s.outdoors)); assert.ok(size(job, job.surfaces[0].id).includes(60));
});

test('10. in metric, from a picked series without a color; and errors that say what to give, with no job left behind', async () => {
  const { text, job } = await start({ place: 'shower', name: 'Metric', sizes: '1.5 m by 90 cm', picks: ['zellige neo from marazzi'] });
  assert.equal(job.units, 'mm'); assert.deepEqual(size(job, 'shower-back-wall')[0], 59.1); assert.match(text, /Zellige Neo comes in .*which color\?/);
  const before = (await app.list()).length; assert.match((await call('start_session', { sizes: '5 by 3' })).text, /Say with “place” what is tiled: shower, tub/); assert.match((await call('start_session', { job: 'metric', sizes: '5 by 3' })).text, /resize_space/); assert.match((await call('start_session', { job: 'metric', settle: [{ pick: 'blue one', is: null }] })).text, /There is: pick-1 “zellige neo from marazzi”/); assert.equal((await app.list()).length, before);
});

test('whoever designs is told at that moment, and suggest_designs puts picked tile first where it fits', async () => {
  const { id } = await start({ place: 'shower', name: 'Picked first', sizes: '5 by 3', words: 'Soft light.', picks: ['Bedrosians Makoto Shoji White'] }), plain = await start({ place: 'shower', name: 'Plain', sizes: '5 by 3' });
  const text = await good('suggest_designs', { job: id }), ideas = text.split('\n\n').filter(x => /\([a-z-]+-\d\)\. /.test(x)); assert.match(text, /^THE CUSTOMER picked Bedrosians Makoto, Shoji White, 2 1\/2 x 10\. Also said “Soft light\.”/); assert.equal(ideas.length, 4);
  if (/THE CUSTOMER’S PICK/.test(text)) assert.match(ideas[0], /Makoto.*THE CUSTOMER’S PICK/); else assert.match(text, /In none of these: Bedrosians Makoto/);
  assert.ok(ideas.some(x => !/PICK/.test(x)), 'others go their own way'); assert.doesNotMatch(await good('suggest_designs', { job: plain.id }), /CUSTOMER/);
  const first = /\(([a-z-]+-\d)\)\. /.exec(ideas[0])![1]; await good('suggest_designs', { job: id, use: first }); const job = await now(id), tile = job.materials.find(m => m.type === 'tile')!;
  assert.match(await good('compose', { job: id, surfaces: ['shower-back-wall'], tiles: { a: tile.id }, paint: [{ tiles: ['a'] }] }), /THE CUSTOMER picked/); assert.match(await good('carry_idea', { job: id, take: 'calm' }).catch(async () => (await call('carry_idea', { job: id })).text), /THE CUSTOMER picked/);
  const { wishes: _, ...bare } = await now(id); assert.equal(versionOf(bare as Job), versionOf(await now(id)), 'a wish changes no paper');
  assert.equal((await now((/\(id ([a-z0-9-]+)\)/.exec(await good('create_job', { name: 'Copy', from: id })))![1])).wishes, undefined);
});
