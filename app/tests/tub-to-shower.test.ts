// A tub comes out and a shower goes in: only what stood there is torn out, the ready seat is there when it is waterproofed, and the grab bar gets its wood.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { barProblems, BLOCKING_NOTE, grabBars, noteBlocking } from '../src/core/blocking.ts';
import { assemble, startBuild } from '../src/core/assembly.ts';
import { planDays } from '../src/core/days.ts';
import { chooseFixtures, fixtureProblems, schedule, startWish } from '../src/core/fixtures.ts';
import { framing } from '../src/core/framing.ts';
import { bounds } from '../src/core/geometry.ts';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { addReadySeat, seatChoices } from '../src/core/seats.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { newSurface, startedJob } from '../src/core/starter.ts';
import { leaveFace, startTearout, tearoutAsks, tearoutOf, withStood } from '../src/core/tearout.ts';
import { inches, SQFT_MM2 } from '../src/core/units.ts';
import { packageHtml } from '../src/install/package.ts';
import { speak } from '../src/install/spanish.ts';
import { catalog } from '../server/catalog.ts';
import { Client as App } from '../server/client.ts';
import { layTile } from '../server/tools.ts';
import { dist, ending, jobs } from './home.ts';

const port = await new Promise<number>(done => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => done(port)); }); });
const app = new App(`http://127.0.0.1:${port}/`, 'app:test'), client = new Client({ name: 'test', version: '1' });
await client.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL('../server/mcp.ts', import.meta.url))], env: { ...process.env, TILE_PORT: String(port), TILE_JOBS: jobs, TILE_DIST: dist } as Record<string, string>, stderr: 'ignore' }));
ending.push(async () => { await client.close(); await app.stop(); await new Promise(d => setTimeout(d, 500)); });
const all = catalog(), near = (a: number, b: number, off = 0.05) => assert.ok(Math.abs(a - b) <= off, `${a} is not ${b}`), LB = 0.45359237;
/** The new shower, 60 x 30 in and 84 in high, beside a bath floor of 60 x 61 1/2 in that has no tile yet. */
function bath(): Job {
  const job = startedJob('t', 'T', 'in'), floor = { ...newSurface('bath-floor', 'Bath floor', 'floor', inches(60), inches(61.5)) }; floor.place.y = -inches(96);
  const made = buildShower({ ...newShower('in', 1), width: inches(60), depth: inches(30), height: inches(84) }).surfaces, laid = layTile({ ...job, surfaces: made }, { surfaces: 'all', tile: 'white-gloss-3x6' }).job;
  return { ...laid, surfaces: [...laid.surfaces, floor] };
}
const fixed = (job: Job) => chooseFixtures(job, all, { ...startWish(job), finish: 'nickel', add: ['grab-bar'] });
const walls = (job: Job) => job.surfaces.filter(s => s.type === 'wall' && s.wet), wide = (job: Job) => walls(job).reduce((n, s) => { const b = bounds([s.outline]); return n + b.x1 - b.x0; }, 0);

test('nothing of the new shower is torn out, and what nobody said is asked for', () => {
  const job = fixed(bath()).job, t = startTearout(job); assert.ok(job.things.some(x => x.kind === 'shower-valve') && job.things.some(x => /glass/.test(x.kind)));
  assert.deepEqual(t.things, []); assert.deepEqual(t.faces.map(f => f.id).sort(), walls(job).map(s => s.id).sort());
  const asks = tearoutAsks(job, t).join('\n'); assert.match(asks, /What stood where the new shower goes/); assert.match(asks, /How high did the old tile go/); assert.match(asks, /Does the old floor come out.*Bath floor/);
  // A valve that is only drawn is the new one just as well; a toilet that is only drawn stands there and is put back.
  const drawn = { ...job, things: [...job.things.map(({ part: _, ...x }) => x), { ...job.things[0], id: 'wc', kind: 'toilet' as const, part: undefined }] }; assert.deepEqual(startTearout(drawn).things.map(x => [x.name, x.keep]), [['Toilet', true]]);
});

test('a tub, old tile from its rim to 60 in, and the old floor: said in one go, with weight and bags after it', () => {
  const job = fixed(bath()).job, { tearout: t, notes } = withStood(job, startTearout(job), { what: 'tub', tileFrom: inches(15), tileTo: inches(60), floorOut: true }), sum = tearoutOf({ ...job, tearout: t })!;
  assert.deepEqual(t.things.map(x => x.name), ['Tub']); assert.ok(!t.faces.some(f => /^Shower floor/.test(f.name))); assert.deepEqual(tearoutAsks(job, t), []);
  const wall = wide(job) * inches(45) / SQFT_MM2, above = wide(job) * inches(24) / SQFT_MM2, floor = 60 * 61.5 / 144; near(sum.walls / SQFT_MM2, wall + above); near(sum.floors / SQFT_MM2, floor);
  // Tile 4.7 lb and half-inch cement board 3 lb a square foot; the weight of the tub is not known. Over the old tile, from 60 to 84 in, half-inch drywall of 2.2 lb a square foot comes out as well.
  const lb = (wall + floor) * 7.7 + above * 2.2; near(sum.kg / LB, lb, 0.5); assert.equal(sum.bags, Math.ceil(lb / 40)); assert.deepEqual(sum.unweighed, ['Tub']); assert.match(notes.join(), /had no old tile/);
  assert.deepEqual(readJob(writeJob({ ...job, tearout: t })).tearout, t);
  assert.match(withStood(job, startTearout(job), { what: 'tub', tileTo: inches(60) }).notes.join(), /rim of the tub, taken as 20 in .*our own starting value/);
});

test('a tiled shower, a ready pan or nothing, and a floor that stays', () => {
  const job = bath(), start = startTearout(job), said = (what: 'tub' | 'tiled-shower' | 'shower-pan' | 'nothing', was = start) => withStood(job, was, { what }).tearout, pan = (t: typeof start) => t.faces.filter(f => /^Shower floor/.test(f.name));
  assert.ok(pan(said('tiled-shower')).length > 0 && pan(said('tiled-shower')).every(f => f.behind === 'mortar')); assert.deepEqual(said('shower-pan').things.map(x => x.name), ['Shower pan']);
  for (const what of ['tiled-shower', 'shower-pan', 'nothing'] as const) assert.doesNotMatch(tearoutAsks(job, said(what)).join(), /What stood/);
  // Said otherwise later: the first answer is gone.
  const turned = said('tub', said('tiled-shower')); assert.deepEqual([pan(turned).length, turned.things.map(x => x.name)], [0, ['Tub']]); assert.deepEqual(said('nothing', turned).things, []);
  const stays = withStood(job, start, { floorOut: false }).tearout; assert.equal(tearoutOf({ ...job, tearout: stays })!.floors, 0); assert.doesNotMatch(tearoutAsks(job, stays).join(), /old floor/);
  const out = withStood(job, start, { floorOut: true }).tearout, left = leaveFace(job, out, 'bath-floor'); assert.equal(tearoutOf({ ...job, tearout: left })!.floors, 0); assert.doesNotMatch(tearoutAsks(job, left).join(), /old floor/); assert.ok(!leaveFace(job, left, 'bath-floor').faces.some(f => f.id === 'bath-floor'));
});

test('a ready-made seat is on site before the shower is waterproofed and tested', () => {
  const wide = buildShower({ ...newShower('in', 2), depth: inches(48), drain: { type: 'point', fromLeft: inches(20), fromBack: inches(24), size: inches(4.25) } }).surfaces, start = layTile({ ...startedJob('t', 'T', 'in'), surfaces: wide }, { surfaces: 'all', tile: 'white-gloss-3x6' }).job, wall = start.surfaces.find(s => s.name === 'Shower back wall')!.id; let tried = 0;
  for (const maker of ['schluter-kerdi-board-sb', 'laticrete-hydro-ban-bench', 'wedi-bench']) for (const hangs of [false, true]) {
    const x = seatChoices(all).find(c => c.p.id === maker && (c.thick > 0) === hangs); if (!x) continue;
    const seated = addReadySeat(start, all, wall, 'right', x).job, job = assemble(seated, all, startBuild(seated)).job, p = planDays(job), seat = job.parts.find(q => q.role?.startsWith('ready-seat'))!, on = p.steps.findIndex(s => s.bring.some(b => b.name === seat.name)), at = (task: string) => p.steps.findIndex(s => s.task === task); tried++;
    assert.ok(on >= 0 && on <= at('wet') && on < at('test'), `${seat.name}: ${p.steps[on]?.task}`); assert.equal(p.steps[on].task, hangs ? 'boards' : 'wet');
  }
  assert.ok(tried >= 3);
});

test('the grab bar has a place, a height and wood behind it, on paper in both languages, until it is written down', () => {
  const start = fixed(bath()), job = assemble(start.job, all, startBuild(start.job)).job, [bar] = grabBars(job), row = schedule(job).find(r => r.slot === 'Grab bar')!;
  assert.match(start.lines.find(l => l.slot === 'grab-bar')!.check, /34 in above the floor line to its middle, as a start of our own/);
  assert.match(row.where, /^Shower back wall, middle 30 in from the left and 34 in above the floor line$/); assert.match(row.notes, /Before the board goes on: solid wood \(blocking\).* from the left, 34 in above the floor line$/);
  const wood = framing(job).flatMap(x => x.blocks).find(b => b.kind === 'bar')!; assert.ok(wood.box.x0 < bar.ends[0] && wood.box.x1 > bar.ends[1]); near(wood.at[1], bar.at[1]);
  assert.match(fixtureProblems(job).map(x => x.text).join('\n'), /Grab bar on Shower back wall: nobody has written down/);
  const page = packageHtml(job, 'December 26, 2026'), es = speak(page, job, 'es'); assert.match(page, /data-block="bar"/); assert.match(page, /solid wood \(blocking\) in the wall behind both ends/);
  assert.match(es.html, /madera maciza \(refuerzo\) en la pared detrás de los dos extremos/); assert.match(es.html, /Travesaño detrás de los dos extremos: /); assert.deepEqual([...es.left].filter(t => /wood|blocking|grab|bar /i.test(t)), []);
  const done = noteBlocking(job, '2026-12-26')!; assert.deepEqual(barProblems(done), []); assert.equal(readJob(writeJob(done)).site.work[0].what, BLOCKING_NOTE); assert.deepEqual(barProblems({ ...job, notes: 'Refuerzo detrás de la barra de apoyo: 2 x 6, puesto' }), []); assert.equal(barProblems({ ...job, notes: `${BLOCKING_NOTE}:` }).length, 1);
  // Moved by hand, it keeps its place when the fixtures are chosen again, and the sheet follows.
  const moved = { ...job, things: job.things.map(t => t.id === bar.thing.id ? { ...t, at: { ...t.at, x: t.at.x - inches(6), z: t.at.z + inches(2) } } : t) }, again = chooseFixtures(moved, all, startWish(moved)).job; assert.match(schedule(again).find(r => r.slot === 'Grab bar')!.where, /middle 24 in from the left and 36 in above/);
});

test('the same over MCP, with the fixtures chosen first', async () => {
  const good = async (name: string, args: Record<string, unknown>) => { const a = await client.callTool({ name, arguments: args }, { timeout: 120000 }), text = (a.content as { text?: string }[]).map(c => c.text ?? '').join(''); assert.notEqual(a.isError, true, text); return text; }, job = 'bath';
  await good('create_job', { name: 'Bath' }); await good('add_space', { job, space: { kind: 'room', width: '60 in', depth: '96 in' } }); await good('add_space', { job, in: { floor: 'room-floor', wall: 'back', across: '0 in' }, space: { kind: 'shower', width: '60 in', depth: '30 in', height: '84 in' } });
  await good('lay_tile', { job, surfaces: ['shower-back-wall', 'shower-left-wall', 'shower-right-wall'], tile: 'white-gloss-3x6' });
  const chosen = await good('choose_fixtures', { job, finish: 'nickel', add: ['grab-bar'] }); assert.match(chosen, /Grab bar: Shower back wall, middle .* from the left and 34 in above the floor line/); assert.match(chosen, /nobody has written down yet that solid wood/);
  const first = await good('renovation', { job, start: true }); assert.match(first, /TO SETTLE: What stood where/); assert.match(first, /TO SETTLE: How high did the old tile go/); assert.match(first, /TO SETTLE: Does the old floor come out/); assert.match(first, /NEW, so not counted as old:/); assert.doesNotMatch(first, /goes out|on mortar bed/);
  const said = await good('renovation', { job, there: { stood: 'tub', tile_from: '15 in', tile_up_to: '60 in', floor_out: true }, faces: [{ face: 'room-floor', on: 'vinyl', behind: 'stays' }], things: [{ name: 'Steel tub', pounds: 100 }] });
  assert.doesNotMatch(said, /What stood|How high did|Does the old floor|^- Tub/m); assert.match(said, /Steel tub: goes out/); assert.match(said, /room-floor \(.*\): Vinyl/);
  const kept = readJob((await app.read(job)).text); assert.deepEqual(kept.tearout!.things.map(x => x.name), ['Steel tub']); assert.equal((await good('price_job', { job, start: true })).includes('Take out old floors'), true);
  assert.match(await good('check_job', { job }), /solid wood \(blocking\)/); await good('choose_fixtures', { job, blocking_in: true }); assert.doesNotMatch(await good('check_job', { job }), /solid wood \(blocking\)/);
});
