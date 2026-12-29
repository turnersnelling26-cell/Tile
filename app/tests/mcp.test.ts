// An LLM's whole way through a job, over MCP only: the real MCP server is started as an LLM's program does, and starts the app itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { isTile, readJob, writeJob, type FieldLayer } from '../src/core/job.ts';
import { approve } from '../src/core/approve.ts';
import { priceOf } from '../src/core/price.ts';
import { readMaterials, writeMaterials } from '../src/core/library.ts';
import { newMaterial } from '../src/core/starter.ts';
import { Client as App } from '../server/client.ts';
import { readPlan } from '../server/readers/plan.ts';
import { versionOf } from '../src/share/stamp.ts';
import { dist, ending, jobs } from './home.ts';
import { older } from './older.ts';

const port = await new Promise<number>(done => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => done(port)); }); });
const connect = async () => {
  const client = new Client({ name: 'test', version: '1' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL('../server/mcp.ts', import.meta.url))], env: { ...process.env, TILE_PORT: String(port), TILE_JOBS: jobs, TILE_DIST: dist } as Record<string, string>, stderr: 'inherit' }));
  return client;
};
const app = new App(`http://127.0.0.1:${port}/`, 'app:test');
const client = await connect();
ending.push(async () => { await client.close(); await app.stop(); await new Promise(d => setTimeout(d, 500)); });
/** The words on every page of a paper in the job's folder. */
const paper = async (job: string, name: string) => { const pdf = readFileSync(join(jobs, job, 'package', `${name}.pdf`)); let all = ''; for (let i = 1, n = 1; i <= n; i++) { const { sheet } = await readPlan('a.pdf', pdf, i); n = sheet.pages; all += sheet.words.map(w => w.s).join(' ') + '\n'; } return all; };
const call = async (name: string, args: Record<string, unknown> = {}) => {
  const a = await client.callTool({ name, arguments: args }, { timeout: 120000 }), content = a.content as { type: string; text?: string; data?: string; mimeType?: string }[];
  return { failed: a.isError === true, text: content.map(c => c.text ?? '').join(''), picture: content.find(c => c.type === 'image') };
};
const good = async (name: string, args?: Record<string, unknown>) => { const a = await call(name, args); assert.equal(a.failed, false, `${name}: ${a.text}`); return a; };
const kept = async (id: string) => readJob((await app.read(id)).text);
/** Width and height of a JPEG, from its frame header. */
const sizeOf = (b: Buffer) => { for (let i = 2; i < b.length;) { if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xc2) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + b.readUInt16BE(i + 2); } return null; };

test('the tools say what they are for, and every field is described well enough to be called', async () => {
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(t => t.name).sort(), ['accessible', 'add_space', 'approval', 'build_up', 'buying_list', 'calendar', 'carry_idea', 'catalog_updates', 'change_look', 'change_orders', 'check_job', 'choices', 'choose_fixtures', 'closing_file', 'compose', 'create_job', 'cut_boards', 'cut_or_print', 'design_guide', 'drift_tile', 'edit_job', 'find_products', 'first_round', 'floor_drain', 'floor_plan', 'floor_ready', 'floor_warming', 'gallery', 'goes_with', 'invoices', 'job_copies', 'job_result', 'lay_tile', 'library_material', 'list_jobs', 'look', 'measure_space', 'move_tile', 'movement_joints', 'my_kiln', 'my_library', 'my_usual', 'panels', 'picture_on_tile', 'picture_to_stone', 'price_job', 'price_lists', 'put_in_wall', 'read_job', 'renovation', 'resize_space', 'rough_price', 'save_package', 'saw_list', 'say_why', 'scan_space', 'seat_or_shelf', 'set_behind_and_edges', 'set_material', 'show_job', 'shower_glass', 'spacers_and_clips', 'stairs', 'start_session', 'stone_art', 'suggest_designs', 'supplier_orders', 'tile_map', 'undo', 'use_product', 'wall_base', 'waterproofing', 'work_plan']);
  for (const t of tools) { assert.ok(t.description!.length > 40, t.name); assert.equal(t.inputSchema.type, 'object'); }
  assert.match(client.getInstructions() ?? '', /create_job/);
  assert.deepEqual(tools.filter(t => t.annotations?.readOnlyHint).map(t => t.name).sort(), ['buying_list', 'check_job', 'design_guide', 'find_products', 'goes_with', 'list_jobs', 'look', 'my_library', 'read_job', 'saw_list', 'tile_map']);
});

test('a design that is cut is printed on tile and cut again, by a program', async () => {
  const { text } = await good('create_job', { name: 'Printed' }), job = /\(id ([a-z0-9-]+)\)/.exec(text)![1];
  await good('add_space', { job, space: { kind: 'shower', width: '48 in', depth: '36 in', drain: { type: 'linear', along: 'back' } } });
  const moon = { canvas: { rect: [24, 24] }, ground: 'B', stones: { B: 'bardiglio', M: 'thassos' }, parts: [{ t: 'disc', c: [0, 0], r: 8, s: 'M' }] }, laid = await good('stone_art', { job, surface: 'shower-back-wall', draw: moon }), layer = /\((inlay[a-z0-9-]*)\)/.exec(laid.text)![1], before = await kept(job);
  assert.match((await good('cut_or_print', { job, layer, compare: true })).text, /To set\n {2}Cut: \d+ pieces? of stone.*\n {2}Printed: \d+ tiles/); assert.deepEqual(await kept(job), before, 'comparing changes nothing');
  const said = (await good('cut_or_print', { job, layer, as: 'printed', tile: 8, line_width: '1/16 in' })).text; assert.match(said, /8 in x 8 in/); assert.match(said, /not stone/); assert.match(said, /“method”/);
  const now = await kept(job); assert.equal(now.prints!.length, 1); assert.ok(Math.abs(now.artworks![0].from!.line!.width - 1.5875) < 1e-6);
  await good('cut_or_print', { job, layer, as: 'cut' }); assert.deepEqual({ ...await kept(job), history: [] }, { ...before, history: [] });
  // Printed from the start: never cut stone in between, and cut_or_print turns it back.
  const place = (await kept(job)).layers.find(l => l.id === layer)!.surface, direct = (await good('stone_art', { job, surface: place, design: 'eight-star-lattice', clear: true, made_as: 'printed' })).text; assert.match(direct, /is now printed on \d+ tiles/); assert.match(direct, /not stone/);
  const straight = await kept(job); assert.ok(straight.prints!.length); assert.ok(!straight.layers.some(l => l.surface === place && l.type === 'inlay'));
});

test('stone art is listed, drawn by hand on a shower wall, corrected, and laid on the floor in front of the drain', async () => {
  const { text } = await good('create_job', { name: 'Art' }), job = /\(id ([a-z0-9-]+)\)/.exec(text)![1];
  await good('add_space', { job, space: { kind: 'shower', width: '48 in', depth: '36 in', drain: { type: 'linear', along: 'back' } } }); await good('lay_tile', { job, surfaces: 'all', tile: 'white-gloss-3x6' });
  const before = JSON.stringify(await kept(job)), list = await good('stone_art', { job, surface: 'shower-floor' }); assert.match(list.text, /drawn for this pan and its drain:\n- river-stones/); assert.match(list.text, /eight-star-lattice/); assert.equal(JSON.stringify(await kept(job)), before, 'the list changes nothing');
  // A reed and a moon. The first try has a speck of stone beside them.
  const moon = { t: 'disc', c: [4, -8], r: 4, s: 'M' }, reed = { t: 'rib', p: [[-5, 14], [-4, 4], [-6, -6]], w: [0.8, 0.5], s: 'V' }, draw = { canvas: { rect: [20, 30] }, ground: 'B', stones: { B: 'bardiglio', M: 'thassos', V: 'verde' }, parts: [moon, reed, { t: 'shape', p: [[4, 10], [4.4, 10], [4.4, 10.5], [4, 10.5]], s: 'M' }] };
  const first = await good('stone_art', { job, surface: 'shower-back-wall', draw, up: '50 in' }), id = /\((inlay[a-z0-9-]*)\)/.exec(first.text)![1]; assert.match(first.text, /under 0\.3 sq in.*\n- P\d+ \(Thassos/);
  const next = await good('stone_art', { job, surface: 'shower-back-wall', draw: { ...draw, parts: [moon, reed] }, up: '50 in', replace: id }); assert.match(next.text, /Every piece can be cut/);
  const back = (await kept(job)).layers.filter(l => l.surface === 'shower-back-wall'); assert.deepEqual(back.map(l => l.type), ['field', 'inlay']); assert.equal(back[1].id, id);
  await good('stone_art', { job, surface: 'shower-floor', design: 'eight-star-lattice', clear: true, longest: '5 in' }); assert.deepEqual((await kept(job)).layers.filter(l => l.surface === 'shower-floor').map(l => l.type), ['inlay']);
  const wrong = await call('stone_art', { job, surface: 'shower-floor', draw: { ...draw, stones: { ...draw.stones, M: 'gold' } } }); assert.ok(wrong.failed); assert.match(wrong.text, /no stone called gold/);
  // Other stones by name, for the one that is there, and a star that the list then begins with.
  const other = await good('stone_art', { job, surface: 'shower-back-wall', replace: id, stones: { verde: 'charcoal' } }); assert.match(other.text, /now Charcoal porcelain.*[^]*Cut from: .*charcoal/);
  await good('stone_art', { job, design: 'vine-blue-court', favorite: true }); assert.match((await good('stone_art', { job })).text, /^Favorites of the user.*vine-blue-court/); assert.match((await good('stone_art', { job, design: 'vine-blue-court', favorite: false })).text, /No design has a star/);
  assert.ok((await call('stone_art', { job, design: 'nothing-like-it', favorite: true })).failed);
});

test('a shower and a backsplash are built up behind the tile from one maker’s system', async () => {
  const { text } = await good('create_job', { name: 'Build' }), job = /\(id ([a-z0-9-]+)\)/.exec(text)![1];
  const none = await call('build_up', { job }); assert.ok(none.failed); assert.match(none.text, /lay tile first/);
  await good('add_space', { job, space: { kind: 'shower', width: '60 in', depth: '36 in' } }); await good('lay_tile', { job, surfaces: 'all', tile: 'white-gloss-3x6' });
  const seen = await good('build_up', { job, preview: true }); assert.match(seen.text, /Only a preview/); assert.match(seen.text, /KERDI-BOARD/); assert.equal((await kept(job)).build, undefined);
  const put = await good('build_up', { job, system: 'custom', walls: 'studs', floor: 'concrete', studs: '16 in' }); assert.match(put.text, /sheets of Custom Building Products WonderBoard/); assert.match(put.text, /NOT IN THE CATALOG/);
  let now = await kept(job); assert.equal(now.build!.system, 'custom'); assert.equal(now.build!.floor, 'concrete'); assert.ok(now.parts.some(p => p.role === 'wall-screws' && p.count > 0));
  assert.match((await good('buying_list', { job })).text, /WonderBoard/);
  await good('build_up', { job, swap: [{ role: 'wall-board', product: 'usg-durock', item: '1/2 in, 3 x 5 ft' }], leave_out: ['corner-band'] });
  now = await kept(job); assert.equal(now.parts.find(p => p.role === 'wall-board')!.product, 'usg-durock'); assert.deepEqual(now.build!.skip, ['corner-band']);
  const wrong = await call('build_up', { job, leave_out: ['roof'] }); assert.ok(wrong.failed); assert.match(wrong.text, /no role “roof”.*wall-board/);
  await good('undo', { job }); assert.equal((await kept(job)).parts.find(p => p.role === 'wall-board')!.product, 'custom-wonderboard-lite');
});

test('HardieBacker is hung on the studs and laid on a wood floor, read sheet by sheet, turned and moved to where the studs are', async () => {
  const { text } = await good('create_job', { name: 'Backer' }), job = /\(id ([a-z0-9-]+)\)/.exec(text)![1];
  await good('add_space', { job, space: { kind: 'tub', width: '60 in', depth: '32 in' } }); await good('lay_tile', { job, surfaces: 'all', tile: 'white-gloss-3x6' });
  assert.match((await good('cut_boards', { job })).text, /no backer board. Run build_up/);
  const early = await call('cut_boards', { job, studs: '24 in' }); assert.ok(early.failed); assert.match(early.text, /no backer board yet/);
  assert.match((await good('build_up', { job, system: 'custom', walls: 'studs', wall_board: 'hardie-backer' })).text, /\(hardie-backer\)\. The board you asked for/);
  const walls = (await kept(job)).surfaces.filter(s => s.type === 'wall').map(s => s.id), was = (await good('cut_boards', { job })).text, before = JSON.stringify(await kept(job));
  assert.match(was, /BOARD: .*Hardie ?Backer.*\bsheets? of /); assert.match(was, /- B1: .* x .*, sheet 1/); assert.match(was, /Rules used: screws every 8 in on walls/);
  for (const w of walls) assert.match(was, new RegExp(`- ${w} \\(`));
  await good('cut_boards', { job }); assert.equal(JSON.stringify(await kept(job)), before, 'reading changes nothing');

  const standing = new RegExp(`- ${walls[0]} .*sheets standing.*first stud 5 in from the left`), turned = await good('cut_boards', { job, surfaces: [{ surface: walls[0], way: 'up', first_stud: '5 in' }] });
  assert.match(turned.text, standing); assert.deepEqual((await kept(job)).build!.boards, [{ surface: walls[0], way: 'up', first: 127 }]);
  await good('cut_boards', { job, studs: '24 in' }); assert.equal((await kept(job)).build!.studs, 609.6); assert.equal((await kept(job)).build!.boards!.length, 1, 'other choices stay');
  await good('cut_boards', { job, surfaces: [{ surface: walls[0], way: 'best', first_stud: null }], studs: '16 in' }); assert.equal((await kept(job)).build!.boards, undefined);
  assert.equal((await good('cut_boards', { job })).text, was, 'and back to the start');
  assert.match((await good('build_up', { job, wall_board: 'jm-goboard', preview: true })).text, /\(jm-goboard\)[\s\S]*polyurethane sealant/);
  const wrong = await call('cut_boards', { job, surfaces: [{ surface: 'roof', way: 'up' }] }); assert.ok(wrong.failed); assert.match(wrong.text, new RegExp(`no backer board on “roof”.*${walls[0]}`));

  const seen = await good('look', { job, what: 'boards', surface: walls[0], width: 500, height: 400 }); assert.deepEqual(sizeOf(Buffer.from(seen.picture!.data!, 'base64')), [500, 400]);
  assert.ok((await call('look', { job, what: 'boards', surface: 'roof' })).failed);
  assert.match((await good('save_package', { job })).text, /backer-board\.pdf \(\d+ pages\)/); assert.match(await paper(job, 'backer-board'), /Hardie ?Backer[\s\S]*B1/);

  // The same shower with KERDI over cement board: read, turned, looked at and printed.
  await good('build_up', { job, system: 'schluter', wall_board: 'hardie-backer' }); const wet = (await good('waterproofing', { job })).text, held = JSON.stringify(await kept(job)); assert.match(wet, /STRIPS of KERDI[\s\S]*- M1: [\s\S]*Roll 1: [\s\S]*IN THIS ORDER[\s\S]*24 hours/); assert.equal(JSON.stringify(await kept(job)), held);
  const turned2 = async (way: string) => (await good('waterproofing', { job, surfaces: [{ surface: walls[0], way }] })).text, ways = [await turned2('up'), await turned2('across')]; assert.notEqual(ways[0], ways[1]); await good('waterproofing', { job, surfaces: [{ surface: walls[0], way: 'best' }] }); assert.equal((await good('waterproofing', { job })).text, wet);
  const off = await call('waterproofing', { job, surfaces: [{ surface: 'roof', way: 'up' }] }); assert.ok(off.failed); assert.match(off.text, /no sheet membrane on “roof”/);
  const film = await good('look', { job, what: 'waterproofing', surface: walls[0], width: 500, height: 400 }); assert.deepEqual(sizeOf(Buffer.from(film.picture!.data!, 'base64')), [500, 400]); assert.ok((await call('look', { job, what: 'waterproofing', surface: 'roof' })).failed);
  assert.match((await good('save_package', { job })).text, /waterproofing\.pdf/);
  const spoken = (await good('save_package', { job, language: 'both' })).text; assert.match(spoken, /installer-package-es-en\.pdf/); assert.match(spoken, /phrase book; no Spanish-speaking tile setter/); assert.match(await paper(job, 'waterproofing-es-en'), /Impermeabilización\s+Waterproofing/); assert.match(await paper(job, 'installer-package'), /Page 1 of [^]*Surfaces/);

  // A 10 x 10 ft wood floor: three rows of two sheets and one ripped, as worked out by hand in boards.test.ts.
  const floor = /\(id ([a-z0-9-]+)\)/.exec((await good('create_job', { name: 'Floor' })).text)![1];
  await good('add_space', { job: floor, space: { kind: 'room', width: '10 ft', depth: '10 ft', height: '8 ft' } });
  const flat = (await kept(floor)).surfaces.find(s => s.type === 'floor')!.id; await good('lay_tile', { job: floor, surfaces: [flat], tile: 'white-gloss-3x6' });
  await good('build_up', { job: floor, system: 'custom', floor: 'wood', floor_board: 'hardie-backer' }); assert.match((await good('cut_boards', { job: floor })).text, /7 sheets of 36 in × 60 in.*387 screws/);
  // Taking out the old: read, listed, corrected, priced and printed.
  assert.match((await good('renovation', { job: floor })).text, /nothing listed/); const old = await good('renovation', { job: floor, start: true, before_1978: 'yes', faces: [{ face: flat, behind: 'mortar', behind_thick: '2 in' }], things: [{ name: 'Toilet', put_back: true }, { name: 'Tub', pounds: 300 }] });
  // 100 sq ft of tile at 4.7 lb and mortar at 24 lb, and the tub.
  assert.match(old.text, /100\.00 sq ft[\s\S]*about 3,170 lb, 72 bags of up to 40 lb[\s\S]*about 2,870 lb[\s\S]*Toilet: set aside[\s\S]*TAKE CARE: The house is from before 1978[\s\S]*IN THIS ORDER/); assert.match((await good('price_job', { job: floor, start: true })).text, /Take out old floors/); assert.match((await good('work_plan', { job: floor })).text, /demo \(Take out the old/);
  const lost = await call('renovation', { job: floor, faces: [{ face: 'roof', on: 'stone' }] }); assert.ok(lost.failed); assert.match(lost.text, new RegExp(`no wall or floor “roof”.*${flat}`)); assert.ok((await call('renovation', { job: floor, tape: { width: '10 ft' } })).failed);
  const flatOnly = await call('renovation', { job: floor, to_board: 'new' }); assert.ok(flatOnly.failed); assert.match(flatOnly.text, /No space of this job was drawn from a scan/);
  assert.match((await good('save_package', { job: floor })).text, /tear-out\.pdf/); await good('renovation', { job: floor, off: true }); assert.equal((await kept(floor)).tearout, undefined);
  // Spacers and clips: read without changes, put on the list, changed and taken off again.
  assert.match((await good('floor_warming', { job: floor })).text, /Not warmed: /); const dry = (await kept(floor)).surfaces.find(s => s.type === 'floor')!.id;
  const hot = await good('floor_warming', { job: floor, floors: [{ surface: dry, thermostat_at: [0, '20 in'], keep: [{ name: 'Vanity', kind: 'cabinet', at: ['12 in', 0], size: ['24 in', '21 in'] }] }] }); assert.match(hot.text, /DHE HK 120[\s\S]*Goes round Vanity[\s\S]*IN THIS ORDER/);
  assert.deepEqual(sizeOf(Buffer.from((await good('look', { job: floor, what: 'warming', surface: dry, width: 500, height: 400 })).picture!.data!, 'base64')), [500, 400]); assert.match((await good('buying_list', { job: floor })).text, /DHE HK 120/); assert.match((await good('save_package', { job: floor })).text, /floor-warming\.pdf/);
  const none = await call('floor_warming', { job: floor, floors: [{ surface: 'roof' }] }); assert.ok(none.failed); assert.match(none.text, new RegExp(`not a dry floor[\\s\\S]*${dry}`)); assert.ok((await call('floor_warming', { job: floor, floors: [{ surface: dry, cables: ['X1'] }] })).failed);
  // What carries it: joists judged, heights in rows, and a leveler that follows them.
  const bent = await good('floor_ready', { job: floor, floors: [{ surface: dry, joists: { size: '2x8', wood: 'spf', spacing: '16 in', span: "14'" }, subfloor: 'plywood', subfloor_thick: '23/32 in' }] }); assert.match(bent.text, /TO SETTLE: The joists bend too much: L\/\d+/); assert.match(bent.text, /TO LOOK AT: Measure how flat it is/);
  const short = await call('floor_ready', { job: floor, floors: [{ surface: dry, heights: [['36 in']] }] }); assert.ok(short.failed); const [, rows, columns] = /has (\d+) rows of (\d+)/.exec(short.text)!.map(Number); assert.ok((await call('floor_ready', { job: floor, floors: [{ surface: dry, leveler: {} }] })).failed, 'no heights, no bags');
  const level = await good('floor_ready', { job: floor, floors: [{ surface: dry, heights: Array.from({ length: rows }, (_, r) => Array.from({ length: columns }, (_, c) => r === 1 && c === 1 ? '36 1/2 in' : '36 in')), leveler: { product: 'laticrete-nxt-level-plus' } }] }); assert.match(level.text, /FINE: Flat once the leveler is poured/); assert.match(level.text, /bags? of NXT Level Plus/); assert.ok((await kept(floor)).parts.some(p => p.counts?.by === 'leveler' && p.sku === '0902-0055-21'));
  assert.ok((await good('look', { job: floor, what: 'floor', surface: dry })).picture); await good('floor_ready', { job: floor, floors: [{ surface: dry, off: true }] }); assert.equal((await kept(floor)).prep, undefined); assert.ok((await call('look', { job: floor, what: 'floor', surface: dry })).failed);
  await good('floor_warming', { job: floor, floors: [{ surface: dry, off: true }] }); assert.equal((await kept(floor)).heat, undefined); assert.ok((await call('look', { job: floor, what: 'warming', surface: dry })).failed);
  assert.match((await good('spacers_and_clips', { job: floor })).text, /No spacers or leveling clips are counted/); assert.match((await good('spacers_and_clips', { job: floor, leveling: 'lash', from: '5 in' })).text, /clip, 1\/16 in joint[\s\S]*Wedges[\s\S]*1\/8 in joint[\s\S]*QEP’s sheet/);
  assert.match((await good('buying_list', { job: floor })).text, /LASH/); await good('spacers_and_clips', { job: floor, leveling: 'none' }); assert.doesNotMatch((await good('buying_list', { job: floor })).text, /LASH/); await good('spacers_and_clips', { job: floor, leveling: 'nothing' }); assert.ok(!(await kept(floor)).parts.some(p => p.counts?.tile));
  await good('build_up', { job: floor, floor_board: 'system' }); assert.match((await good('cut_boards', { job: floor })).text, /no backer board/);
});

test('fixtures are chosen in one metal, swapped, checked and scheduled', async () => {
  const { text } = await good('create_job', { name: 'Fixtures' }), job = /\(id ([a-z0-9-]+)\)/.exec(text)![1];
  const none = await call('choose_fixtures', { job }); assert.ok(none.failed); assert.match(none.text, /Nothing in this job calls for fixtures yet/);
  await good('add_space', { job, space: { kind: 'shower', width: '60 in', depth: '36 in' } }); await good('lay_tile', { job, surfaces: 'all', tile: 'white-gloss-3x6' });
  assert.match((await good('choose_fixtures', { job, finish: 'black', preview: true })).text, /Only a preview/); assert.equal((await kept(job)).parts.length, 0);
  const put = await good('choose_fixtures', { job, finish: 'black' }); assert.match(put.text, /- valve: .*\n.*item .*Read: /); assert.match(put.text, /WHERE\n- .*above the floor line/);
  let now = await kept(job); const trim = now.parts.find(p => p.fixture?.slot === 'valve')!, valve = now.things.find(t => t.kind === 'shower-valve')!; assert.ok(trim.sku); assert.equal(valve.part, trim.id); assert.ok(now.surfaces.some(s => s.openings.some(o => o.id === `for-${valve.id}`)));
  assert.match((await good('buying_list', { job })).text, new RegExp(trim.sku.replace(/[^A-Za-z0-9]/g, '\\$&')));
  const other = /- valve: .*\n.*\n    others: ([a-z0-9-]+) \/ (\S+) /.exec(put.text)!; await good('choose_fixtures', { job, swap: [{ place: 'valve', product: other[1], item: other[2] }], leave_out: ['shower-door'] });
  now = await kept(job); assert.equal(now.parts.find(p => p.fixture?.slot === 'valve')!.product, other[1]); assert.equal(now.parts.some(p => p.fixture?.slot === 'shower-door'), false);
  const wrong = await call('choose_fixtures', { job, swap: [{ place: 'shower-head', product: other[1] }] }); assert.ok(wrong.failed); assert.match(wrong.text, /is no shower head/);
  await good('edit_job', { job, changes: [{ at: `parts/${now.parts.find(p => p.fixture?.slot === 'rough-valve')?.id ?? now.parts[0].id}`, remove: true }] }); assert.match((await good('check_job', { job })).text, /needs a valve behind the wall/);
});

test('a job holds several designs, each changed, looked at, priced and offered on its own', async () => {
  const { text } = await good('create_job', { name: 'Options' }), job = /\(id ([a-z0-9-]+)\)/.exec(text)![1];
  await good('add_space', { job, space: { kind: 'backsplash', width: '96 in', height: '18 in' } }); await good('lay_tile', { job, surfaces: 'all', tile: 'white-gloss-3x6' });
  const one = await good('choices', { job }); assert.match(one.text, /^A\. “White gloss 3 x 6”, OPEN|^A\. “White gloss 3 x 6”: /); assert.equal((await kept(job)).choices, undefined);
  const two = await good('choices', { job, add: { name: 'Sage', note: 'More color.' } }); assert.match(two.text, /B\. “Sage” \(id choice-2\), OPEN/);
  const wall = (await kept(job)).surfaces[0].id; await good('change_look', { job, surface: wall, tile: 'sage-gloss-2x8' });
  await good('edit_job', { job, changes: [{ at: 'materials/white-gloss-3x6', set: { price: { amount: 1, per: 'piece' } } }, { at: 'materials/sage-gloss-2x8', set: { price: { amount: 2, per: 'piece' } } }] });
  const side = await good('choices', { job, change: [{ choice: 'choice-2', amounts: [{ text: 'Extra layout', amount: 75 }] }] }); assert.match(side.text, /Walls: White gloss 3 x 6/); assert.match(side.text, /Walls: Sage gloss 2 x 8/); assert.match(side.text, /Only in this one: Extra layout, \$75\.00/);
  // The other design is looked at without opening it, and the one that is open differs.
  const a = await good('look', { job, choice: 'choice-1', width: 400, height: 300 }), b = await good('look', { job, width: 400, height: 300 }); assert.notEqual(a.picture!.data, b.picture!.data); assert.equal((await kept(job)).openChoice, 'choice-2');
  await good('save_package', { job }); assert.match(await paper(job, 'proposal'), /Choose one/); assert.equal(readFileSync(join(jobs, job, 'package', 'proposal.pdf'), 'latin1').match(/\/DCTDecode/g)?.length, 2, 'a picture of each design');
  const wrong = await call('choices', { job, open: 'choice-7' }); assert.ok(wrong.failed); assert.match(wrong.text, /There are: choice-1, choice-2/);
  const whole = await call('edit_job', { job, changes: [{ at: '', set: { openChoice: 'choice-1' } }] }); assert.ok(whole.failed); assert.match(whole.text, /tool “choices”/);
  await good('choices', { job, client_chose: 'choice-1' }); let now = await kept(job); assert.equal((now.layers[0] as FieldLayer).material, 'white-gloss-3x6'); assert.deepEqual(now.choices!.map(c => c.shown), [true, false]);
  await good('undo', { job }); now = await kept(job); assert.equal(now.openChoice, 'choice-2'); await good('choices', { job, remove: 'choice-1' }); assert.equal((await kept(job)).choices, undefined);
});

test('the tile is moved to the cuts that are wanted, and runs on round the corners', async () => {
  const { text } = await good('create_job', { name: 'Tub' }), job = /\(id ([a-z0-9-]+)\)/.exec(text)![1];
  await good('add_space', { job, space: { kind: 'tub', width: '60 in', depth: '32 in' } });
  await good('lay_tile', { job, surfaces: 'walls', tile: 'white-gloss-3x6', offset: 0.5 });
  const all = (await kept(job)).layers, back = all.find(l => /back/.test(l.surface))!, side = all.find(l => /left/.test(l.surface))!;
  const moved = await good('move_tile', { job, layer: back.id, cut: { left: '4 1/2 in' }, up: 'full-first' });
  assert.match(moved.text, /cuts at the edges: .*bottom full tile/); assert.match(moved.text, /left (4 1\/2, 1 |1 \d+\/\d+, 4 1\/2|4 1\/2, 1 \d+\/\d+) in/);
  const round = await good('move_tile', { job, layer: back.id, round_corners: true });
  assert.ok(round.text.split('\n').filter(x => x.startsWith('- ')).length >= 3, round.text); assert.notDeepEqual((await kept(job)).layers.find(l => l.id === side.id), side);
  await good('edit_job', { job, changes: [{ at: `surfaces/${back.surface}/openings`, add: { type: 'niche', name: 'Niche', left: '20 in', up: '30 in', width: '14 in', height: '14 in' } }] });
  assert.match((await good('move_tile', { job, layer: back.id, beside: [{ opening: 'niche', side: 'bottom' }] })).text, /round openings: .*below it full tile/);
  await good('move_tile', { job, layer: back.id, up: 'tile-centered' });
  const level = await good('move_tile', { job, layer: back.id, opening_to_joint: { opening: 'niche', way: 'up-down' } });
  assert.match(level.text, /Niche moved .* in (up|down), with its inside/); assert.match(level.text, /(below|above) it full tile/);
  assert.match((await good('move_tile', { job, layer: back.id, opening_to_joint: { opening: 'niche', way: 'up-down' } })).text, /at a joint already/);
  await good('move_tile', { job, layer: back.id, cut: { left: '1/4 in' } });
  assert.match((await good('move_tile', { job, layer: back.id, largest: 'everywhere' })).text, /smallest cut at an edge was .* and is now .* in/);
  assert.match((await good('move_tile', { job, layer: back.id, largest: 'everywhere' })).text, /best place already/);
  const now = (await kept(job)).layers;
  for (const [args, says] of [[{ largest: 'here', up: 'full-first' }, /“largest” alone/], [{ opening_to_joint: { opening: 'x', way: 'both' } }, /no niche, window.*niche/], [{ beside: [{ opening: 'x', side: 'top' }] }, /no niche, window.*niche/], [{ up: 'full-first', beside: [{ opening: 'niche', side: 'top' }] }, /only one of up/], [{ layer: 'x' }, /no layer .x.*There are/s], [{}, /Say where/], [{ across: 'tile-centered', cut: { right: 3 } }, /only one of across/], [{ cut: { top: '9 in' } }, /a tile is 3 in in that direction/]] as [Record<string, unknown>, RegExp][]) {
    const a = await call('move_tile', { job, layer: back.id, ...args }); assert.ok(a.failed); assert.match(a.text, says);
  }
  assert.deepEqual((await kept(job)).layers, now);
  // Herringbone has no even cuts, but a best start all the same: its cuts are told, and the walls stay at one height.
  const angled = await good('lay_tile', { job, surfaces: 'walls', tile: 'white-gloss-3x6', pattern: 'herringbone' }); assert.match(angled.text, /cuts at the edges: left .* in.*, top .* in/);
  const walls = (await kept(job)).layers.filter((l): l is FieldLayer => l.type === 'field'), tall = walls.map(l => l.origin[1]); assert.ok(tall.every(y => Math.abs(y - tall[0]) < 0.02), `one height: ${JSON.stringify(walls.map(l => [l.surface, l.pattern, l.rotationDeg, l.origin]))}`);
  assert.match((await good('move_tile', { job, layer: walls[0].id, largest: 'everywhere' })).text, /small pieces? among \d+ cuts/);
});

test('a niche goes into a wall that is tiled already, is sized for whole tile, moved and taken out', async () => {
  const job = /\(id ([a-z0-9-]+)\)/.exec((await good('create_job', { name: 'Late niche' })).text)![1];
  await good('add_space', { job, space: { kind: 'shower', width: '5 ft', depth: '3 ft' } }); await good('lay_tile', { job, surfaces: 'walls', tile: 'white-gloss-3x6', pattern: 'grid' });
  const before = await kept(job), wall = before.surfaces.find(s => s.name.endsWith('back wall'))!.id;
  const made = await good('put_in_wall', { job, surface: wall, add: 'niche', centered: true, up: '42 in', width: '12 in', height: '12 in' });
  assert.match(made.text, /with its inside: .*sill.*tiled like the wall/); assert.match(made.text, /3 1\/2 in deep.*To the edges of the wall: left 24 in, right 24 in, bottom 42 in/);
  const there = await kept(job), id = there.surfaces.find(s => s.id === wall)!.openings.at(-1)!.id; assert.equal(there.surfaces.length, before.surfaces.length + 5); assert.equal(there.layers.length, before.layers.length + 5);
  assert.match((await good('put_in_wall', { job, surface: wall, opening: id, whole_tile: true })).text, /whole tile on all four sides[\s\S]*round openings: .*full tile/);
  assert.match((await good('put_in_wall', { job, surface: wall, opening: id, left: '10 in', depth: '3 in' })).text, /3 in deep. To the edges of the wall: left 10 in/);
  for (const [args, says] of [[{ add: 'niche', centered: true }, /Say where/], [{ add: 'outlet', left: '11 in', up: '44 in' }, /overlap Niche 1/], [{ add: 'niche', left: '55 in', up: '40 in' }, /past the edge.*runs from 0 in to 60 in/], [{ opening: 'x' }, /no opening/], [{}, /not both/], [{ add: 'outlet', left: 5, up: 5, depth: 3 }, /only a niche or window/]] as const) {
    const a = await call('put_in_wall', { job, surface: wall, ...args }); assert.ok(a.failed); assert.match(a.text, says);
  }
  // Drawn after the build-up: every answer says what is missing, and a ready-made one needs none of it.
  await good('put_in_wall', { job, surface: wall, opening: id, remove: true }); await good('build_up', { job, system: 'schluter' }); assert.doesNotMatch((await good('buying_list', { job })).text, /NOT COUNTED YET/);
  const late = { job, surface: wall, opening: 'niche' }, added = await good('put_in_wall', { job, surface: wall, add: 'niche', centered: true, up: '42 in' }); assert.match(added.text, /NOT COUNTED YET.*waterproof foam board[\s\S]*build_up without choices/);
  const own = (await kept(job)).surfaces.find(s => s.id === wall)!.openings.at(-1)!.id; late.opening = own; assert.match((await good('check_job', { job })).text, /NOT COUNTED YET/);
  assert.match((await good('put_in_wall', { ...late, ready: { product: 'schluter-kerdi-board-sn', item: 'KB 12 SN 305 508 A1' } })).text, /ready-made now: Schluter.*KB 12 SN 305 508 A1.*16 in x 24 in[\s\S]*12 in wide and 20 in high/);
  assert.match((await good('buying_list', { job })).text, /1 piece of KERDI-BOARD-SN/); assert.doesNotMatch((await good('buying_list', { job })).text, /NOT COUNTED YET/);
  { const a = await call('put_in_wall', { ...late, whole_tile: true }); assert.ok(a.failed); assert.match(a.text, /has its own size/); const b = await call('put_in_wall', { ...late, ready: { product: 'laticrete-hydro-ban-niche', item: '9312-1212-WC' } }); assert.ok(b.failed); assert.match(b.text, /one plain opening[\s\S]*9314-1220-M/); }
  assert.match((await good('put_in_wall', { ...late, ready: false })).text, /built on site[\s\S]*NOT COUNTED YET/); assert.match((await good('build_up', { job })).text, /BUILD-UP with Schluter/); assert.doesNotMatch((await good('check_job', { job })).text, /NOT COUNTED YET/);
  const last = own;
  assert.match((await good('put_in_wall', { job, surface: wall, opening: last, remove: true })).text, /taken out, with its inside/);
  // A corner seat, and a shelf in a joint.
  const seat = await good('seat_or_shelf', { job, surface: wall, add: 'seat', corner: 'left', side: '14 in', thickness: '3 in' }); assert.match(seat.text, /14 in along each wall, front edge 18 in above the floor, hanging, 3 in thick[\s\S]*Tiled like the wall[\s\S]*blocking/);
  const seatTop = (await kept(job)).surfaces.find(s => s.name.endsWith('corner seat, top'))!.id; assert.match((await good('seat_or_shelf', { job, change: seatTop, side: '16 in' })).text, /Changed .*corner seat.*16 in along each wall/s);
  assert.match((await good('seat_or_shelf', { job, surface: wall, add: 'shelf', corner: 'right', up: '44 in', product: 'schluter-shelf-e-pentagonal', item: 'SES2 D5 EB' })).text, /item SES2 D5 EB, on the buying list[\s\S]*level joint/); assert.match((await good('buying_list', { job })).text, /SES2 D5 EB/);
  for (const [args, says] of [[{ add: 'shelf', surface: wall, corner: 'left', item: 'XX' }, /No such shelf[\s\S]*Floral D5/], [{ add: 'seat', surface: wall }, /Say which “corner”/], [{ remove: 'nothing' }, /Shower corner seat\), corner-shelf/], [{ add: 'seat', surface: wall, corner: 'left', side: '15 in' }, /./]] as const) { const a = await call('seat_or_shelf', { job, ...args }); assert.ok(a.failed); assert.match(a.text, says); }
  assert.match((await good('seat_or_shelf', { job, change: seatTop, product: 'wedi-bench' })).text, /so this is the smallest. wedi has: “US3000001” \(19 in/); assert.match((await good('seat_or_shelf', { job, change: seatTop, product: 'wedi-bench', item: 'US3000001' })).text, /19 in along each wall, front edge 18 in above the floor, hanging, 4 in thick[\s\S]*brackets[\s\S]*on the buying list: wedi-bench, US3000001[\s\S]*pages 54/); assert.match((await good('buying_list', { job })).text, /US3000001/);
  for (const [args, says] of [[{ change: seatTop, product: 'wedi-bench', item: 'nothing' }, /No such ready-made corner seat[\s\S]*KBSB 410 TA/], [{ change: seatTop, product: 'wedi-bench', item: 'US3000001', side: '15 in' }, /has its own size/], [{ add: 'footrest', surface: wall, corner: 'left', product: 'wedi-bench' }, /No ready-made footrest/]] as const) { const a = await call('seat_or_shelf', { job, ...args }); assert.ok(a.failed); assert.match(a.text, says); }
  assert.match((await good('seat_or_shelf', { job, change: seatTop, product: 'built', side: '16 in' })).text, /16 in along each wall[\s\S]*built on site now/); assert.ok(!(await kept(job)).parts.some(p => p.sku === 'US3000001'));
  await good('seat_or_shelf', { job, remove: seatTop }); await good('seat_or_shelf', { job, remove: (await kept(job)).things.find(t => t.kind === 'corner-shelf')!.id }); assert.ok(!(await kept(job)).parts.some(p => p.sku === 'SES2 D5 EB'));
  const after = await kept(job); assert.deepEqual(after.surfaces.map(s => s.id), before.surfaces.map(s => s.id)); assert.deepEqual(after.layers.map(l => ({ ...l, mortar: null })), before.layers.map(l => ({ ...l, mortar: null })));
});

test('a job is priced at rates the contractor gives, and the next one starts with them', async () => {
  const make = async (name: string) => { const job = /\(id ([a-z0-9-]+)\)/.exec((await good('create_job', { name })).text)![1]; await good('add_space', { job, space: { kind: 'backsplash', width: '10 ft', height: '18 in' } }); await good('lay_tile', { job, surfaces: 'walls', tile: 'white-gloss-3x6' }); return job; };
  const one = await make('Price one'), read = await good('price_job', { job: one });
  assert.match(read.text, /NOT IN THE PRICE YET/); assert.match(read.text, /Counted in the drawing: walls 15 sq ft/); // 10 ft x 1 1/2 ft, less the edge gaps
  assert.equal((await kept(one)).offer.showPrice, false, 'reading changes nothing');
  assert.match((await good('price_job', { job: one, start: true })).text, /Set wall tile \(no rate\)/);
  const set = await good('price_job', { job: one, materials: false, labor: [{ of: 'walls', rate: 20 }, { text: 'Tear out and haul away', rate: 250 }, { text: 'Prep walls and floor', remove: true }, { text: 'Protect and clean up', remove: true }, { text: 'Seal the grout', per: 'hour', count: 2, rate: 60, optional: true }], amounts: [{ text: 'Discount', amount: -50 }], taxPercent: 10, taxOn: 'everything', depositPercent: 50, from: 'Hill Tile', keep_as_usual: true });
  assert.match(set.text, /Set wall tile, 15 sq ft: \$300\.00/); assert.match(set.text, /Total: \$550\.00, of which \$275\.00 is due/); assert.match(set.text, /Option.*Seal the grout, 2 hours: \$132\.00/); // 300 + 250 - 50, and 10%
  for (const [args, says] of [[{ labor: [{ of: 'walls', per: 'hour' }] }, /walls is counted by sqft/], [{ labor: [{ text: 'x', remove: true }] }, /no line .x.*Set wall tile/], [{ labor: [{ rate: 3 }] }, /give .text/], [{ amounts: [{ text: 'y' }] }, /amount. is missing/]] as [Record<string, unknown>, RegExp][]) { const a = await call('price_job', { job: one, ...args }); assert.ok(a.failed); assert.match(a.text, says); }
  const two = await make('Price two'), next = await good('price_job', { job: two, start: true, materials: false });
  assert.match(next.text, /Set wall tile, 15 sq ft: \$300\.00/); assert.match(next.text, /Prep walls and floor \(no rate\)/); assert.equal((await kept(two)).offer.from, 'Hill Tile');
  assert.match((await good('save_package', { job: two })).text, /proposal\.pdf/);
});

test('a tiled backsplash from nothing, with its pictures and papers', async () => {
  const { text } = await good('create_job', { name: 'Ann’s kitchen', client: 'Ann' }), job = /\(id ([a-z0-9-]+)\)/.exec(text)![1];
  const space = await good('add_space', { job, space: { kind: 'backsplash', width: '9\' 6"', height: '18 in', range: { across: '40 in', width: 30, top: '54 in' }, holes: [{ type: 'outlet', across: '15 in', up: '5 in', width: '2 3/4 in', height: '4 1/2 in' }] } });
  assert.match(space.text, /backsplash-back-wall.*114 in x 54 in, with outlet/);
  assert.match(space.text, /Not given, so taken:.*counter 36 in/);
  const tile = /^(\S+) \(tile\)/m.exec((await good('set_material', { job, type: 'tile', name: 'Cream 2 1/2 x 8', size: ['8 in', '2 1/2 in'], color: '#ECE3D0', finish: 'gloss', look: 'handmade' })).text)![1];
  const laid = await good('lay_tile', { job, surfaces: 'walls', tile, joint: '1/16 in', offset: 0.5 });
  assert.match(laid.text, /\d+ tiles, \d+ cut, 20\.\d+ sq ft/); // 114 x 18 in and 30 x 36 in, less the outlet and the joints
  let now = await kept(job);
  assert.deepEqual([now.client, now.surfaces.length, now.layers.length, now.layers[0].joint], ['Ann', 1, 1, 1.5875]);
  assert.deepEqual(now.materials.find(m => m.id === tile)!.size, [203.2, 63.5]);
  assert.equal(now.materials.find(m => m.id === tile)!.verified, false);

  await good('edit_job', { job, changes: [{ at: `layers/${now.layers[0].id}`, set: { grout: 'grout-grey', joint: '1/8 in' } }, { at: 'things', add: { preset: 'hood', surface: now.surfaces[0].id } }, { at: `surfaces/${now.surfaces[0].id}/openings`, add: { type: 'pipe', name: 'Pot filler', across: '55 in', up: '40 in', diameter: '1 1/4 in' } }, { at: '', set: { rules: { wastePercent: 12 } } }] });
  now = await kept(job);
  assert.deepEqual([now.layers[0].joint, now.layers[0].grout, now.things.length, now.surfaces[0].openings.length, now.rules.wastePercent, now.rules.minFall], [3.175, 'grout-grey', 1, 2, 12, 2]);
  assert.match((await good('check_job', { job })).text, /No mortar chosen/);
  assert.match((await good('buying_list', { job })).text, /Cream 2 1\/2 x 8.*buy \d+ tiles, cost not known/);
  assert.match((await good('read_job', { job, item: `layers/${now.layers[0].id}` })).text, /"joint": 3\.175/);

  for (const args of [{ what: 'drawing', surface: now.surfaces[0].id }, { what: '3d' }, { what: '3d', surface: now.surfaces[0].id, width: 640, height: 480 }]) {
    const { picture } = await good('look', { job, ...args }), bytes = Buffer.from(picture!.data!, 'base64');
    assert.equal(picture!.mimeType, 'image/jpeg');
    assert.deepEqual(sizeOf(bytes), [args.width ?? 1200, args.height ?? 800]);
    assert.ok(bytes.length > 12000, `${JSON.stringify(args)} is nearly empty: ${bytes.length}`);
    if (process.env.SCREENSHOTS) (await import('node:fs')).writeFileSync(join(process.env.SCREENSHOTS, `mcp-${args.what}-${args.width ?? 'whole'}.jpg`), bytes);
  }
  // A ready light is tried without changing the job, and given to it by edit_job.
  const before = (await kept(job)).lighting, tried = await good('look', { job, light: 'evening', place: 'front', width: 500, height: 400 }), plain = await good('look', { job, place: 'front', width: 500, height: 400 });
  assert.notEqual(tried.picture!.data, plain.picture!.data); assert.deepEqual((await kept(job)).lighting, before);
  // So is a furnished room, which stays out of the job unless asked for.
  const lived = await good('look', { job, furnished: true, place: 'front', width: 500, height: 400 }); assert.notEqual(lived.picture!.data, plain.picture!.data); assert.equal((await kept(job)).room?.furnished, undefined);
  await good('edit_job', { job, changes: [{ at: '', set: { room: { furnished: true } } }] }); assert.equal((await kept(job)).room!.furnished, true); assert.equal((await kept(job)).things.length, now.things.length);
  await good('edit_job', { job, changes: [{ at: 'lighting', set: { mood: 'graze', daylightFromDeg: -45 } }] });
  const lit = (await kept(job)).lighting; assert.ok(lit.lamps.some(l => l.beam) && lit.daylightFromDeg === -45);
  assert.match((await call('edit_job', { job, changes: [{ at: 'lighting', set: { mood: 'disco' } }] })).text, /one of day, evening, graze, even/);
  assert.ok((await call('look', { job, place: 'floor' })).failed, 'a backsplash has no tiled floor');
  assert.ok((await app.list())[0].picture, 'the start page has its picture');
  // A web page from before there were PDFs goes when its PDF comes.
  mkdirSync(join(jobs, job, 'package'), { recursive: true }); writeFileSync(join(jobs, job, 'package', 'presentation.html'), 'old');
  const papers = await good('save_package', { job }); assert.ok(!existsSync(join(jobs, job, 'package', 'presentation.html'))); assert.ok(papers.text.includes(`version ${versionOf(await kept(job))}`));
  for (const f of ['installer-package.pdf', 'buying-list.csv', 'presentation.pdf']) assert.ok(papers.text.includes(f) && existsSync(join(jobs, job, 'package', f)), f);
  assert.match(await paper(job, 'installer-package'), /Backsplash back wall/);
});

test('every wall of a shower is laid with rows that meet, and its pan falls to the drain', async () => {
  const job = /\(id ([a-z0-9-]+)\)/.exec((await good('create_job', { name: 'Shower', units: 'mm' })).text)![1];
  await good('add_space', { job, name: 'Bath', space: { kind: 'shower', width: 1500, depth: '3 ft', bench: { along: 'left', depth: 350, height: 450 }, niches: [{ wall: 'back', across: 700, up: 1100, width: 600, height: 300, depth: 90 }], drain: { type: 'linear', along: 'back' } } });
  await good('lay_tile', { job, surfaces: 'walls', tile: 'charcoal-matte-12x24', offset: 0.33, joint: '3 mm' });
  await good('lay_tile', { job, surfaces: 'floors', tile: 'white-hex-2' });
  const now = await kept(job), pan = now.surfaces.find(s => s.type === 'floor' && s.openings.some(o => o.type === 'drain'))!;
  assert.ok(pan);
  // Without an offset long tile keeps to the limit of the job, a second tile can be mixed in with the same call, and what is not there is said.
  await good('lay_tile', { job, surfaces: ['bath-back-wall'], tile: 'charcoal-matte-12x24', joint: '3 mm' }); assert.deepEqual(((await kept(job)).layers.find(l => l.surface === 'bath-back-wall') as FieldLayer).pattern, { type: 'running-bond', offset: 0.33 });
  const hex = now.materials.find(m => m.id === 'white-hex-2')!, dark = /^(\S+) \(/m.exec((await good('set_material', { job, type: 'tile', shape: 'hexagon', size: isTile(hex) ? hex.size : [], name: 'Dark hexagon', color: '#554433' })).text.replace('Added.\n', ''))![1];
  await good('lay_tile', { job, surfaces: [pan.id], tile: 'white-hex-2', mix: { type: 'flowers', material: dark } }); assert.deepEqual(((await kept(job)).layers.find(l => l.surface === pan.id) as FieldLayer).mix, { type: 'flowers', material: dark, middle: null, apart: 4 });
  assert.match((await call('lay_tile', { job, surfaces: [pan.id], tile: 'white-hex-2', mix: { type: 'flowers', material: 'nope' } })).text, /mix: “nope” is not a tile/);
  await good('edit_job', { job, changes: [{ at: 'lighting', set: { daylight: 250 } }] }); assert.equal((await kept(job)).lighting.daylight, 250);
  assert.ok(Math.abs(Math.max(...pan.outline.map(p => p[0])) - 1150) < 1, 'the bench leaves 1150 mm');
  assert.equal((now.layers.find(l => l.surface === pan.id) as FieldLayer).pattern.type, 'hexagon');
  assert.doesNotMatch((await good('check_job', { job })).text, /rows? .*(do not|does not) meet/i);
  // What is behind it and round it, for the whole job: no corner, joint, mortar or waterproofing is left open.
  const add = async (type: string, name: string, more = {}) => /^(\S+) \(/m.exec((await good('set_material', { job, type, name, ...more })).text.replace('Added.\n', ''))![1];
  await good('lay_tile', { job, surfaces: 'bare', tile: 'charcoal-matte-12x24', offset: 0.33, joint: '3 mm' });
  assert.match((await good('check_job', { job })).text, /No movement joint.*Gets wet, but no waterproofing/s);
  const trim = await add('strip', 'Edge trim', { size: ['2500 mm', '10 mm'] }), done = await good('set_behind_and_edges', { job, mortar: await add('mortar', 'Mortar'), waterproofing: await add('waterproofing', 'Membrane'), sealant: await add('sealant', 'Sealant'), band: await add('strip', 'Band', { size: ['5 m', '125 mm'] }), trim: { strip: trim } });
  assert.doesNotMatch(done.text, /No movement joint|Cuts do not allow|Neither tile covers|No mortar|no waterproofing|Nothing is laid/);
  assert.match((await good('buying_list', { job })).text, /Membrane.*Band.*|Edge trim/s);
  assert.ok((await kept(job)).surfaces.flatMap(s => s.edges).some(e => e.strips.includes(trim) && e.laps === 3.175));
  // Laid again, it takes the place of what was there; an accent goes in front.
  const before = (await kept(job)).layers.length, back = now.surfaces.find(s => s.id === 'bath-back-wall')!.id;
  await good('lay_tile', { job, surfaces: [back], tile: 'sand-matte-12x12', pattern: 'grid' });
  assert.equal((await kept(job)).layers.length, before);
  await good('lay_tile', { job, surfaces: [back], tile: 'white-gloss-3x6', area: { left: 0, up: 1000, width: 1500, height: 155 } });
  assert.equal((await kept(job)).layers.at(-1)!.surface, back);
  assert.equal((await kept(job)).layers.length, before + 1);
});

test('mistakes change nothing, and the answer says how to put them right', async () => {
  const job = /\(id ([a-z0-9-]+)\)/.exec((await good('create_job', { name: 'Mistakes', from: 'kitchen-backsplash' })).text)![1], { rev } = await app.read(job);
  for (const [name, args, says] of [
    ['read_job', { job: 'nothing' }, /no job with the id “nothing”.*mistakes/s], ['read_job', { job: '../x' }, /not the id of a job/],
    ['lay_tile', { job, surfaces: ['nope'], tile: 'white-gloss-3x6' }, /no surface “nope”. There are: .*range/s], ['lay_tile', { job, surfaces: 'all', tile: 'nope' }, /not a tile of this job.*white-gloss-3x6/s],
    ['add_space', { job, space: { kind: 'backsplash', width: 'wide' } }, /“wide” is not a length/], ['add_space', { job, space: { kind: 'backsplash', widht: 3 } }, /widht/], ['add_space', { job, space: { kind: 'shower', width: 60, depth: 36, bench: { along: 'back', depth: 40, height: 18 } } }, /bench leaves no floor/],
    ['edit_job', { job, changes: [{ at: '', set: { name: 'Half' } }, { at: 'layers/nope', set: { joint: 3 } }] }, /Change 2 .*no “nope” in layers/], ['edit_job', { job, changes: [{ at: '', set: { nmae: 'x' } }] }, /Nothing was changed. nmae: is not a known field/],
    ['edit_job', { job, changes: [{ at: 'materials/white-gloss-3x6', set: { verified: true } }] }, /only a person/], ['edit_job', { job, changes: [{ at: 'materials/white-gloss-3x6', remove: true }] }, /Nothing was changed/],
    ['set_behind_and_edges', { job, mortar: 'grout-grey' }, /not a mortar of this job/], ['set_behind_and_edges', { job, trim: { strip: 'sample-trim', at: [{ surface: 'nope', sides: [1] }] } }, /no surface “nope”/],
    ['edit_job', { job, changes: [{ at: '', set: { approvals: [] } }] }, /approvals cannot be set/], ['look', { job, what: 'drawing' }, /Say which surface to draw. There are/], ['undo', { job }, /changed nothing in this job/],
  ] as const) { const a = await call(name, args); assert.equal(a.failed, true, `${name} ${JSON.stringify(args)}`); assert.match(a.text, says); }
  assert.equal((await app.read(job)).rev, rev);
});

test('changes can be taken back one by one, but not over what the user did since', async () => {
  const job = /\(id ([a-z0-9-]+)\)/.exec((await good('create_job', { name: 'Undo' })).text)![1], name = async () => (await kept(job)).notes, note = (notes: string) => good('edit_job', { job, changes: [{ at: '', set: { notes } }] });
  await note('one'); await note('two'); await note('three');
  await good('undo', { job }); assert.equal(await name(), 'two');
  await good('undo', { job }); assert.equal(await name(), 'one');
  // The room round the job is set in part, and the rest keeps its usual look.
  await good('edit_job', { job, changes: [{ at: '', set: { room: { floor: 'walnut', ceiling: '9 ft' } } }] }); assert.deepEqual((await kept(job)).room, { paint: '#ebe8e1', floor: 'walnut', ceiling: 2743.2 });
  await good('undo', { job }); assert.equal((await kept(job)).room, undefined);
  await note('four');
  const { text, rev } = await app.read(job);
  await app.write(job, text.replace('"client": ""', '"client": "typed by the user"'), rev);
  const refused = await call('undo', { job });
  assert.equal(refused.failed, true);
  assert.match(refused.text, /changed by someone else after your last change.*\.app|\.mcp/s);
  const [first] = [...(await app.versions(job))].reverse();
  await good('undo', { job, version: first.version });
  assert.deepEqual([await name(), (await kept(job)).client], ['', '']);
});

test('real products from the catalog, with their item numbers, on the buying list', async () => {
  const { text } = await good('create_job', { name: 'Real bath' }), job = /\(id ([a-z0-9-]+)\)/.exec(text)![1];
  await good('add_space', { job, space: { kind: 'shower', width: '60 in', depth: '36 in', height: '84 in' } });
  // Many answers are listed in short, one in full with where it was read.
  const many = await good('find_products', { shelf: 'waterproofing', maker: 'schluter' }); assert.match(many.text, /products?.*\n- schluter-kerdi: Schluter KERDI \(Sheet waterproofing\)/);
  const one = await good('find_products', { product: 'schluter-kerdi' }); assert.match(one.text, /item KERDI 200\/5M/); assert.match(one.text, /Read on 2026-12-24: .*page 108/);
  assert.match((await good('find_products', { text: 'KD4 GRK E' })).text, /schluter-kerdi-drain-grate-classic/);
  assert.match((await good('find_products', { text: 'jolly anodized', forTileThickness: '3/8 in' })).text, /item J 100 AE/);
  assert.match((await good('find_products', { text: 'unobtainium' })).text, /Nothing in the catalog fits/);
  // Words that fit only tile without the slip resistance asked for: it is named as not meeting it, never as found.
  const slip = (await good('find_products', { text: 'Daltile gray 12 x 24 matte', suits: ['floors', 'wet'], least_dcof: 0.42 })).text; assert.doesNotMatch(slip, /^Found:/m); assert.match(slip, /No tile whose maker prints a DCOF of 0\.42 or more fits these words\. .*do NOT meet it: /);
  assert.match((await good('find_products', { text: 'unobtainium seat' })).text, /Nothing in the catalog has “unobtainium” in it/);

  const put = async (args: Record<string, unknown>) => /^([a-z0-9-]+)(?: \(|:)/m.exec((await good('use_product', { job, ...args })).text.split('\n')[1])![1];
  const membrane = await put({ product: 'schluter-kerdi', item: 'KERDI 200/10M' }), band = await put({ product: 'schluter-kerdi-band', item: 'keba100125' }), grate = await put({ product: 'schluter-kerdi-drain-grate-classic', item: 'KD4 GRK E', note: 'Middle of the pan' });
  const board = await good('use_product', { job, product: 'schluter-kerdi-board', item: 'KB 12 1220 1625', enoughFor: ['shower-back-wall'] }); assert.match(board.text, /[1-9]\d* pieces? of KERDI-BOARD/);
  let now = await kept(job);
  assert.deepEqual(now.materials.filter(m => m.product).map(m => [m.id, m.type, m.sku]), [[membrane, 'waterproofing', 'KERDI 200/10M'], [band, 'strip', 'KEBA 100/125']]);
  assert.deepEqual([now.parts[0].id, now.parts[0].count, now.parts[0].note, now.parts[0].verified], [grate, 1, 'Middle of the pan', false]);
  await good('lay_tile', { job, surfaces: 'walls', tile: 'white-gloss-3x6', pattern: 'grid' });
  await good('set_behind_and_edges', { job, waterproofing: membrane, band });
  const list = (await good('buying_list', { job })).text; assert.match(list, /KERDI.*item KERDI 200\/10M.*= \d+ rolls?/); assert.match(list, /item KD4 GRK E \(Middle of the pan\), cost not known/);
  await good('edit_job', { job, changes: [{ at: `parts/${grate}`, set: { count: 2, price: 30 } }] }); assert.match((await good('buying_list', { job })).text, /2 pieces of .*KD4 GRK E.*\$60\.00/);

  // Mistakes are answered with the way on, and change nothing.
  now = await kept(job);
  for (const [args, says] of [[{ product: 'kerdi' }, /no product .kerdi.*schluter-kerdi/], [{ product: 'schluter-kerdi', item: 'KERDI 999' }, /no item .KERDI 999.*It has: item KERDI 200\/5M/], [{ product: 'schluter-kerdi' }, /say which .item/], [{ product: 'schluter-kerdi', item: 'KERDI 200/5M', replace: 'grout-white' }, /Nothing was changed/]] as [Record<string, unknown>, RegExp][]) {
    const a = await call('use_product', { job, ...args }); assert.ok(a.failed, JSON.stringify(args)); assert.match(a.text, says);
  }
  assert.match((await call('edit_job', { job, changes: [{ at: `parts/${grate}`, set: { verified: true } }] })).text, /only a person/);
  assert.deepEqual((await kept(job)).parts, now.parts);
});

test('the user’s own library: a material saved in one job is found and laid in another, and ratings are read', async () => {
  assert.match((await good('my_library')).text, /library is empty/); assert.match((await good('my_library', { show: 'ratings' })).text, /No ratings/);
  // Saved the way the app does it, with a price and checked by the user.
  const slate = { ...newMaterial('tile'), id: 'tile-slate', name: 'Slate 8 x 8', maker: 'Quarry', size: [203.2, 203.2] as [number, number], source: 'Measured', verified: true, price: { amount: 7, per: 'sqft' as const } };
  await app.setShared('materials', writeMaterials([slate]), '');
  await app.setShared('ratings', JSON.stringify({ kind: 'tile-ratings', batches: { 'batch-007': { overall: 'Softer', ratings: { 'b7-01': { verdict: 'almost', reasons: ['Too busy'], note: 'Fewer leaves' } } } } }), '');
  assert.match((await good('my_library', { show: 'ratings' })).text, /batch-007, all together: Softer\n- b7-01: almost \(Too busy\)\. Fewer leaves/);
  assert.match((await good('my_library', { text: 'quarry slate' })).text, /1 of 1 material .*\n- tile-slate \(tile\): Slate 8 x 8, .*\$7\.00/); assert.match((await good('my_library', { text: 'marble' })).text, /None of the 1/);

  const { text } = await good('create_job', { name: 'Slate hall' }), job = /\(id ([a-z0-9-]+)\)/.exec(text)![1];
  await good('add_space', { job, space: { kind: 'backsplash', width: '96 in', height: '18 in' } });
  assert.match((await good('library_material', { job, use: 'tile-slate' })).text, /tile-slate/);
  await good('library_material', { job, use: 'tile-slate' }); assert.equal((await kept(job)).materials.filter(m => m.name === 'Slate 8 x 8').length, 1, 'not twice');
  await good('lay_tile', { job, surfaces: 'walls', tile: 'tile-slate', pattern: 'grid' });
  const now = await kept(job); assert.ok(now.layers.some(l => l.type === 'field' && l.material === 'tile-slate')); assert.ok(now.materials.find(m => m.id === 'tile-slate')!.verified);
  // In the place of a stand-in, and refused where it cannot be used.
  await good('library_material', { job, use: 'tile-slate', replace: 'white-gloss-3x6' }); assert.equal((await kept(job)).materials.find(m => m.id === 'white-gloss-3x6')!.name, 'Slate 8 x 8');
  assert.match((await call('library_material', { job, use: 'tile-slate', replace: 'grout-white' })).text, /uses this as its grout/); assert.match((await call('library_material', { job, use: 'x' })).text, /no .x. in the library/);
  assert.ok((await call('library_material', { job })).failed);

  // And the other way: a real product goes into the library once, and takes nothing's place.
  const set = await good('use_product', { job, product: 'custom-prism', item: 'PG0917T' }), id = /^([a-z0-9-]+) \(grout\)/m.exec(set.text)![1];
  assert.equal((await kept(job)).materials.find(m => m.id === id)!.pack.litres, 6.3); // from its coverage table
  await good('library_material', { job, save: id }); assert.match((await good('library_material', { job, save: id })).text, /already/);
  assert.deepEqual(readMaterials((await app.shared('materials')).text!).map(m => m.name).sort(), ['Prism Ultimate Performance Grout, #9 Natural Gray', 'Slate 8 x 8']);
});

test('sizes from the site: asked for in order, then built with the walls as they lean', async () => {
  const job = /\(id ([a-z0-9-]+)\)/.exec((await good('create_job', { name: 'Measured' })).text)![1], ask = await good('measure_space', { job, kind: 'tub' });
  assert.match(ask.text, /Nothing was built: 5 sizes still needed/); assert.ok(ask.text.indexOf('back.bottom') < ask.text.indexOf('back.top') && ask.text.indexOf('back.top') < ask.text.indexOf('left.bottom'), ask.text);
  const sizes = { rim: '20 in', tub: '30 in', 'back.bottom': '5\' 0 1/8"', 'back.top': '59 3/4', 'back.left': '64 in', 'back.1': 'niche', 'back.1.across': 24, 'back.1.up': 24, 'back.1.width': 12, 'back.1.height': 24, 'back.diagonal': null, 'left.bottom': '32 in' };
  const built = await good('measure_space', { job, kind: 'tub', sizes }); assert.match(built.text, /Added 8 surfaces as measured/); assert.match(built.text, /left wall leans in by 3\/16 in/); assert.match(built.text, /Not given, so taken: .*right\.bottom 32 in/);
  assert.equal((await kept(job)).surfaces.length, 8);
  for (const [wrong, words] of [[{ ...sizes, 'back.top': 'wide' }, /back.top: “wide” is not a length/], [{ ...sizes, 'back.3.width': 4 }, /Not asked for here: back.3.width/], [{ ...sizes, walls: 'some' }, /none of all, left, right/], [{ ...sizes, rim: null }, /cannot be left out/], [{ ...sizes, 'back.diagonal': '9 ft' }, /diagonal of the back wall does not fit/]] as const) {
    const a = await call('measure_space', { job, kind: 'tub', sizes: wrong }); assert.ok(a.failed, a.text); assert.match(a.text, words); }
  assert.match((await good('measure_space', { job, kind: 'tub', sizes: { ...sizes, 'back.top': '69 in' }, only_ask: true })).text, /8 7\/8 in more than at the bottom/);
});

test('what is laid is changed into another real tile, pattern and grout, in one call for all walls', async () => {
  const { text } = await good('create_job', { name: 'Another look' }), job = /\(id ([a-z0-9-]+)\)/.exec(text)![1];
  await good('add_space', { job, space: { kind: 'tub', width: '60 in', depth: '32 in' } });
  const walls = (await kept(job)).surfaces.filter(s => s.type === 'wall').map(s => s.id), none = await call('change_look', { job, surface: walls[0], pattern: 'grid' }); assert.ok(none.failed); assert.match(none.text, /lay_tile/);
  await good('lay_tile', { job, surfaces: walls, tile: 'charcoal-matte-12x24' }); assert.ok((await kept(job)).layers.every(l => l.grout === 'grout-charcoal'), 'no grout named: the one nearest to the tile'); await good('undo', { job });
  await good('lay_tile', { job, surfaces: walls, tile: 'white-gloss-3x6' });
  const said = await good('change_look', { job, surface: walls[0], tile: { product: 'daltile-rittenhouse-matte', item: 'Matte Arctic White, 3 x 6' }, pattern: 'herringbone', grout: { look: 'soft', line: 'custom-prism' } });
  const now = await kept(job), fields = now.layers.filter(l => l.type === 'field'), tile = now.materials.find(m => m.id === fields[0].material)!, grout = now.materials.find(m => m.id === fields[0].grout)!;
  assert.equal(fields.length, walls.length); assert.ok(fields.every(l => l.pattern.type === 'herringbone' && l.material === tile.id && l.grout === grout.id));
  assert.match(tile.name, /Matte Arctic White/); assert.ok(tile.sku); assert.ok(grout.sku); assert.match(said.text, /Shows softly/); assert.match(said.text, /everywhere/i);
  await good('change_look', { job, surface: walls[1], pattern: 'grid', everywhere: false });
  assert.deepEqual((await kept(job)).layers.map(l => l.type === 'field' && l.pattern.type).sort(), ['grid', ...walls.slice(1).map(() => 'herringbone')].sort());
  for (const [args, why] of [[{}, /tile, pattern or grout/], [{ tile: 'nothing' }, /not a tile of this job/], [{ tile: { product: 'custom-prism', item: 'PG0917T' } }, /not a tile/], [{ grout: { look: 'blend', line: 'nobody' } }, /no grout with colors/]] as const) { const bad = await call('change_look', { job, surface: walls[0], ...args }); assert.ok(bad.failed); assert.match(bad.text, why); }
  await good('undo', { job }); assert.ok((await kept(job)).layers.every(l => l.type === 'field' && l.pattern.type === 'herringbone'));
  // Grout in words, over every maker; the answer names the silicone that goes with it.
  const warm = await good('find_products', { grout: 'warm gray epoxy', forJoint: '1/8 in' }); assert.match(warm.text, /laticrete-spectralock-pro/); assert.match(warm.text, /custom-ceg-lite/); assert.match(warm.text, /sealant to match: laticrete-latasil/); assert.doesNotMatch(warm.text, /permacolor/);
  await good('change_look', { job, surface: walls[0], grout: { look: 'strong', words: 'dark gray, LATICRETE cement' } }); const dark = (await kept(job)).materials.find(m => m.maker === 'LATICRETE')!; assert.equal(dark.type, 'grout');
  const nothing = await call('change_look', { job, surface: walls[0], grout: { look: 'soft', words: 'plaid' } }); assert.ok(nothing.failed); assert.match(nothing.text, /Try fewer words/);
});

test('from a tub to a wall without narrow pieces: grout by look, tile to the rim, pipes to the tile', async () => {
  const { text } = await good('create_job', { name: 'To the rim' }), job = /\(id ([a-z0-9-]+)\)/.exec(text)![1];
  await good('add_space', { job, name: 'Bath', space: { kind: 'room', width: '5 ft', depth: '8 ft' } }); await good('add_space', { job, name: 'Tub', in: { floor: 'bath-floor', wall: 'back' }, space: { kind: 'tub', width: '60 in', depth: '30 in' } });
  const laid = await good('lay_tile', { job, surfaces: 'walls', tile: { product: 'daltile-stencil-matte', item: 'SC35 4 x 12' }, grout: { look: 'soft', line: 'custom-prism' } }); assert.match(laid.text, /Grout: Custom Building Products/);
  const first = await kept(job), grouts = new Set(first.layers.map(l => l.grout)); assert.equal(grouts.size, 1); assert.ok(first.materials.find(m => grouts.has(m.id))!.sku);
  const swap = [{ place: 'tub', product: 'american-standard-princeton-pro-60x30' }], told = await good('choose_fixtures', { job, finish: 'chrome', swap }); assert.match(told.text, /wall stays bare/); assert.match(told.text, /“tile_to_tub”: true/);
  const down = await good('choose_fixtures', { job, swap, tile_to_tub: true }); assert.match(down.text, /now starts at the rim of the tub, 17 1\/2 in/); assert.doesNotMatch(down.text, /stays bare|tile starts/);
  // The rows start anew, so the pipes that suited them no longer do.
  await good('move_tile', { job, layer: 'tub-left-wall-tile', largest: 'everywhere' }); const own = await good('move_tile', { job, layer: 'tub-left-wall-tile', pipes: true }); assert.match(own.text, /Moved: |nothing was moved/);
  assert.doesNotMatch((await good('check_job', { job })).text, /narrower than/); assert.match((await good('move_tile', { job, layer: 'tub-left-wall-tile', pipes: true })).text, /nothing was moved/);
  const both = await call('move_tile', { job, layer: 'tub-left-wall-tile', pipes: true, fewest: true }); assert.ok(both.failed); assert.match(both.text, /“pipes” alone/);
});

test('the catalog says how old it is, and which products of a job it still has', async () => {
  const { text } = await good('create_job', { name: 'News' }), job = /\(id ([a-z0-9-]+)\)/.exec(text)![1]; await good('use_product', { job, product: 'custom-prism', item: 'PG0917T' });
  const said = await good('catalog_updates', { job }); assert.match(said.text, /daltile: \d+ items/); assert.match(said.text, /written permission for commercial use.*legal-notice/); assert.match(said.text, /next \d{4}-\d\d-\d\d/); assert.match(said.text, /Every product of this job is in the catalog/);
  assert.match((await good('catalog_updates', { do: 'switch_off' })).text, /switched off/); assert.match((await good('catalog_updates', { do: 'switch_on' })).text, /by itself/);
  const bad = await call('catalog_updates', { do: 'take', maker: 'nobody' }); assert.ok(bad.failed); assert.match(bad.text, /daltile/); assert.ok((await call('catalog_updates', { do: 'take' })).failed);
});

test('“my usual way”: learned from one job, listed, tried and put into the next, and taken off again', async () => {
  const make = async (name: string, space: object) => { const job = /\(id ([a-z0-9-]+)\)/.exec((await good('create_job', { name })).text)![1]; await good('add_space', { job, space }); await good('lay_tile', { job, surfaces: 'all', tile: 'white-gloss-3x6' }); return job; };
  assert.match((await good('my_usual')).text, /No usual way is kept yet/);
  const one = await make('Usual one', { kind: 'shower', width: '60 in', depth: '36 in' }), early = await call('my_usual', { job: one, keep: { name: 'Mine' } }); assert.ok(early.failed); assert.match(early.text, /nothing to learn/);
  assert.match((await call('build_up', { job: one, grout: 'no-such' })).text, /There is no grout “no-such”.*bostik-trucolor/s);
  const put = await good('build_up', { job: one, system: 'mapei', walls: 'studs', floor: 'concrete', wall_board: 'hardie-backer', grout: 'mapei-kerapoxy-cq', trowels: ['1/4 x 3/8', '1/4 x 3/8', '1/2 x 1/2'] }); assert.match(put.text, /\(mapei-kerapoxy-cq\)/); assert.match(put.text, /1\/4 x 3\/8 in trowel, your own choice/);
  await good('build_up', { job: one, studs: '24 in' }); assert.equal((await kept(one)).build!.groutLine, 'mapei-kerapoxy-cq', 'what is not named stays');
  assert.match((await good('my_usual', { job: one, keep: { name: 'Standard shower', for: ['wet'], note: 'For most baths' } })).text, /Kept\.\nStandard shower \(standard-shower\), for showers and tubs\. For most baths[^]*HardieBacker on walls[^]*Kerapoxy CQ/);
  const two = await make('Usual two', { kind: 'tub', width: '60 in', depth: '32 in' });
  assert.match((await good('my_usual', { job: two })).text, /^For this job: Standard shower\./);
  assert.match((await good('my_usual', { job: two, use: 'best', preview: true })).text, /Only a preview/); assert.equal((await kept(two)).build, undefined);
  const used = await good('my_usual', { job: two, use: 'standard SHOWER' }); assert.match(used.text, /MAPEI: \d+ products put in/); assert.match(used.text, /check on site: bare studs behind wet walls/); assert.match(used.text, /- wall-board: [^]*\(hardie-backer\)/);
  const job = await kept(two); assert.deepEqual([job.build!.system, job.build!.wallBoard, job.build!.groutLine], ['mapei', 'hardie-backer', 'mapei-kerapoxy-cq']); assert.ok(job.offer.labor.length > 2);
  await good('undo', { job: two }); assert.equal((await kept(two)).build, undefined);
  const wrong = await call('my_usual', { job: two, use: 'Premium' }); assert.ok(wrong.failed); assert.match(wrong.text, /Nothing is kept as “Premium”\. There is: Standard shower/);
  const splash = await call('my_usual', { job: await make('Usual three', { kind: 'backsplash', width: '10 ft', height: '18 in' }), use: 'best' }); assert.ok(splash.failed); assert.match(splash.text, /None of the kept ways is meant/);
  await good('my_usual', { remove: 'Standard shower' }); assert.match((await good('my_usual')).text, /No usual way/);
});

test('copies: the LLM can look, copy and bring back, but the user chooses the place', async () => {
  assert.match((await good('job_copies')).text, /Ask the user to choose a place/); const early = await call('job_copies', { do: 'copy_now' }); assert.ok(early.failed); assert.match(early.text, /No folder for copies/);
  const job = /\(id ([a-z0-9-]+)\)/.exec((await good('create_job', { name: 'Copied' })).text)![1], to = await mkdtemp(join(tmpdir(), 'tile-copy-'));
  try {
    await fetch(`http://127.0.0.1:${port}/api/copies`, { method: 'PUT', headers: { 'X-Tile-By': 'app:1' }, body: JSON.stringify({ to }) });
    await good('job_copies', { do: 'copy_now' }); const { text } = await good('job_copies'), copy = /^- (\S+): /m.exec(text)![1]; assert.match(text, new RegExp(`Copied \\(${job}\\)`));
    const none = await call('job_copies', { do: 'bring_back' }); assert.ok(none.failed); assert.match(none.text, /which copy/);
    assert.match((await good('job_copies', { do: 'bring_back', copy, jobs: [job] })).text, /No job was brought back\.\n- Copied: it is here already/);
    await app.write(job, writeJob({ ...await kept(job), name: 'Spoiled' }), (await app.read(job)).rev); assert.match((await good('job_copies', { do: 'bring_back', copy, jobs: [job] })).text, /Brought back: Copied \(copy of /);
  } finally { await fetch(`http://127.0.0.1:${port}/api/copies`, { method: 'PUT', headers: { 'X-Tile-By': 'app:1' }, body: JSON.stringify({ to: null }) }); await rm(to, { recursive: true, force: true }); }
});

test('the work plan: days from the contractor’s own speeds, kept only when asked', async () => {
  const create = async (name: string, space: object) => { const job = /\(id ([a-z0-9-]+)\)/.exec((await good('create_job', { name })).text)![1]; await good('add_space', { job, space }); return job; }, job = await create('Planned bath', { kind: 'shower', width: '60 in', depth: '36 in' });
  assert.match((await good('work_plan', { job })).text, /Lay the tile first/);
  await good('lay_tile', { job, surfaces: 'all', tile: 'white-gloss-3x6' }); await good('build_up', { job, system: 'schluter' });
  assert.match((await good('work_plan', { job })).text, /^At least [^]*TO SETTLE: No time is entered for[^]*- walls \(Set wall tile, [\d.]+ sq ft\): not entered/); assert.equal((await kept(job)).plan, undefined, 'reading changes nothing');
  const bad = await call('work_plan', { job, times: [{ task: 'floors', value: 50 }] }); assert.ok(bad.failed); assert.match(bad.text, /no work of the kind “floors”/); assert.ok((await call('work_plan', { job, times: [{ task: 'walls', value: 0 }] })).failed); assert.ok((await call('work_plan', { job, start: '2027-02-31' })).failed);
  const made = await good('work_plan', { job, start: '2027-01-07', times: [{ task: 'walls', value: 50 }, { task: 'test', value: 24 }], keep_speeds: true }); assert.match(made.text, /- walls [^\n]*: 50 sq ft a day[^]*Day 1, Thursday, January 7: [^]*At least 24 hours after the membrane is finished[^]*Kept as the usual speeds/);
  assert.equal((await kept(job)).plan!.start, '2027-01-07'); assert.match((await good('save_package', { job })).text, /work-plan\.pdf/);
  const next = await create('Planned next', { kind: 'backsplash', width: '10 ft', height: '18 in' }); await good('lay_tile', { job: next, surfaces: 'all', tile: 'white-gloss-3x6' });
  assert.match((await good('work_plan', { job: next })).text, /- walls [^\n]*: 50 sq ft a day/);
});

test('a price list of the user: read, put right, kept, laid, and its prices stay out of the answers', async () => {
  const file = fileURLToPath(new URL('fixtures/lists/cascade.csv', import.meta.url)), none = await good('price_lists'); assert.match(none.text, /No price lists yet/);
  assert.match((await call('price_lists', { file })).text, /whose products/); assert.match((await call('price_lists', { file: `${file}x`, maker: 'Cascade' })).text, /not a list that can be read/);
  const seen = await good('price_lists', { file, maker: 'Cascade' }); assert.match(seen.text, /8\. “Net Cost”: my price/); assert.match(seen.text, /What it is made of is not said/); assert.match(seen.text, /Nothing is kept yet/); assert.doesNotMatch(seen.text, /18\.75|9\.85|1,?012/, 'prices are the user’s own'); assert.equal((await app.shared('brands')).text, null);
  const wrong = await call('price_lists', { file, maker: 'Cascade', columns: { 40: 'price' } }); assert.ok(wrong.failed); assert.match(wrong.text, /from 1 to 9/);
  const made = await good('price_lists', { file, maker: 'Cascade', where_not_said: { made_of: 'ceramic' }, keep: true }); assert.match(made.text, /Kept as “cascade”/); assert.match(made.text, /10 new items/);
  assert.match((await good('find_products', { text: 'CS-0104' })).text, /Cascade Zellige Style Sage Gloss[\s\S]*Your list “cascade\.csv”.*a list the user brought/);
  const job = /“?([a-z0-9-]*sage-bath[a-z0-9-]*)/.exec((await good('create_job', { name: 'Sage bath' })).text)![1], product = /(own-cascade-[a-z0-9-]+): Cascade Zellige/.exec((await good('find_products', { text: 'CS-0104' })).text)![1];
  await good('use_product', { job, product, item: 'CS-0104' }); const tile = (await kept(job)).materials.find(m => m.sku === 'CS-0104')!; assert.deepEqual(tile.price, { amount: 9.85, per: 'sqft' });
  const { text, rev } = await app.read(job), was = readJob(text); await app.write(job, writeJob({ ...was, materials: was.materials.map(m => ({ ...m, price: null })) }), rev);
  assert.match((await good('price_lists', { job })).text, /1 price of the user’s lists that the job lacks/); await good('price_lists', { job, fill: 'empty' }); assert.equal((await kept(job)).materials.find(m => m.sku === 'CS-0104')!.price!.amount, 9.85);
  assert.match((await good('price_lists')).text, /cascade: Cascade, cascade\.csv/); await good('price_lists', { remove: 'cascade' }); assert.match((await good('find_products', { text: 'CS-0104' })).text, /Nothing in the catalog fits/);
});

// Last: it leaves a tile in the library.
test('a tile says how it is drawn and why, and its look can be put right for good', async () => {
  const { text } = await good('create_job', { name: 'Looks' }), job = /\(id ([a-z0-9-]+)\)/.exec(text)![1];
  const found = (await good('find_products', { text: 'Famed polished Luxe 12 x 24' })).text, id = /^(?:- )?(daltile-famed-polished):/m.exec(found)![1]; assert.match(found, /name says no color|Drawn as veined marble/);
  const used = (await good('use_product', { job, product: id, item: 'FM12 12 x 24 Polished' })).text; assert.match(used, /Drawn as Veined marble: .*“Luxe” → no color/); assert.match(used, /not the maker’s picture/);
  const m = (await kept(job)).materials.find(m => m.product === id)!;
  await good('set_material', { job, id: m.id, color: '#5a6b52', look: 'travertine' }); const next = (await kept(job)).materials.find(x => x.id === m.id)!;
  assert.deepEqual([next.color, next.marks, next.sku, next.product], ['#5a6b52', 'layers', m.sku, id]);
  await good('library_material', { job, save: m.id }); assert.match((await good('use_product', { job: job, product: id, item: 'FM12 12 x 24 Polished', replace: m.id })).text, /your library → the color and pattern you set/);
  // Only the color: the pattern stays, and moves with it.
  await good('set_material', { job, id: m.id, color: '#e8e4da' }); const last = (await kept(job)).materials.find(x => x.id === m.id)!; assert.equal(last.marks, 'layers'); assert.notEqual(last.veins.color, next.veins.color);
  // Tile that is not flat: its form at the usual size, then as measured; never deeper than the tile can bear.
  assert.match((await good('set_material', { job, id: m.id, relief: { form: 'flutes' } })).text, /not flat: ribs along its length, ≈ 3\/32 in deep/); const ribbed = (await kept(job)).materials.find(x => x.id === m.id)!; assert.deepEqual([ribbed.bumps, ribbed.relief, ribbed.marks], ['flutes', { height: 2.2, spacing: 22 }, 'layers']);
  const deep = await call('set_material', { job, id: m.id, relief: { form: 'ledger', height: '1 in' } }); assert.ok(deep.failed); assert.match(deep.text, /too little of a tile/);
  await good('set_material', { job, id: m.id, thickness: '1 5/8 in', relief: { form: 'ledger', height: '1 in' } }); const stacked = (await kept(job)).materials.find(x => x.id === m.id)!; assert.deepEqual([stacked.bumps, stacked.relief], ['ledger', { height: 25.4, spacing: 32 }]);
  await good('set_material', { job, id: m.id, relief: { form: 'flat' } }); const flat = (await kept(job)).materials.find(x => x.id === m.id)!; assert.deepEqual([flat.bumps, flat.relief.height], [undefined, 0]);
  assert.match((await good('set_material', { job, id: m.id, surface: 'handmade', edge: 'pressed' })).text, /gloss \(handmade glaze\), pressed/); const glazed = (await kept(job)).materials.find(x => x.id === m.id)!; assert.deepEqual([glazed.surface, glazed.finish, glazed.edge], ['handmade', 'gloss', 'pressed']); await good('set_material', { job, id: m.id, finish: 'matte' }); assert.equal((await kept(job)).materials.find(x => x.id === m.id)!.surface, undefined);
});

test('a change order: written from the job after the client agreed, and only a person records their answer', async () => {
  const id = /\(id ([a-z0-9-]+)\)/.exec((await good('create_job', { name: 'Changed bath' })).text)![1]; await good('add_space', { job: id, space: { kind: 'backsplash', width: '10 ft', height: '18 in' } }); await good('lay_tile', { job: id, surfaces: 'all', tile: 'white-gloss-3x6' });
  assert.match((await good('change_orders', { job: id })).text, /has not agreed to anything yet/); const early = await call('change_orders', { job: id, write: { title: 'x' } }); assert.ok(early.failed); assert.match(early.text, /Record their approval first/);
  await good('price_job', { job: id, materials: false, labor: [{ of: 'walls', rate: 20 }] }); // no “start”: the rates kept in a test above would come with it
  // The client’s yes, as a person records it in the app.
  const { text, rev } = await app.read(id), was = readJob(text), a = approve(was, { by: 'Ann', role: 'client', on: '2026-12-01', note: '', total: priceOf(was).total, surfaces: was.surfaces.filter(s => was.layers.some(l => l.surface === s.id)).map(s => s.id) });
  await app.write(id, writeJob({ ...was, approvals: [a] }), rev);
  assert.match((await good('change_orders', { job: id })).text, /Ann agreed on 2026-12-01: \$300\.00[^]*Nothing differs/); // 10 ft x 18 in is 15 sq ft at 20
  await good('edit_job', { job: id, changes: [{ at: 'surfaces/' + was.surfaces[0].id, set: { outline: [[0, 0], [3657.6, 0], [3657.6, 457.2], [0, 457.2]] } }] });
  assert.match((await good('change_orders', { job: id })).text, /CHANGED SINCE[^]*120 in × 18 in → 144 in × 18 in[^]*15 sq ft → 18 sq ft\): \+\$60\.00[^]*This change: \+\$60\.00/);
  const made = await good('change_orders', { job: id, write: { title: 'Two feet more', extras: [{ text: 'Extra trip', amount: 40 }], days: 1 } }); assert.match(made.text, /Change order 1 “Two feet more”[^\n]*\+\$100\.00, WAITING[^]*Agreed in all: \$300\.00[^]*1 day later/);
  const refused = await call('edit_job', { job: id, changes: [{ at: '', set: { orders: [] } }] }); assert.ok(refused.failed); assert.match(refused.text, /orders cannot be set/);
  assert.match((await good('read_job', { job: id })).text, /CHANGE ORDERS: 1 “Two feet more” \+\$100\.00 \(waiting for the client\)/); assert.match((await good('save_package', { job: id })).text, /change-order-1\.pdf/);
  const first = await good('invoices', { job: id, write: { kind: 'progress', percent: 50, text: 'Tile set', due: '2030-01-01' } }); assert.match(first.text, /Agreed in all: \$300\.00\. Billed: \$150\.00[^]*Tile set, 50% of \$300\.00, \$150\.00; \$150\.00 open, due 2030-01-01/);
  const none = await call('invoices', { job: id, write: { kind: 'change' } }); assert.ok(none.failed); assert.match(none.text, /no agreed change order/); await good('invoices', { job: id, write: { kind: 'final' } }); assert.match((await good('save_package', { job: id })).text, /invoice-\d{8}-2\.pdf/);
  assert.match((await good('invoices', { job: id, take_back: (await kept(id)).bills![1].name })).text, /Still to be billed: \$150\.00/);
  assert.equal((await kept(id)).orders![0].state, 'waiting'); await good('change_orders', { job: id, take_back: true }); assert.equal((await kept(id)).orders, undefined);
});

test('was it worth it: hours, receipts and leftovers against the estimate, and what is kept for the next job', async () => {
  const id = /\(id ([a-z0-9-]+)\)/.exec((await good('create_job', { name: 'Worth it' })).text)![1]; await good('add_space', { job: id, space: { kind: 'backsplash', width: '10 ft', height: '18 in' } }); await good('lay_tile', { job: id, surfaces: 'all', tile: 'white-gloss-3x6' });
  assert.match((await good('job_result', { job: id })).text, /cannot be told yet[^]*Nothing is priced yet[^]*- walls \(Set wall tile[^\n]*no hours yet/);
  await good('price_job', { job: id, materials: false, labor: [{ of: 'walls', rate: 20 }] }); // 15 sq ft at 20 is 300
  const told = await good('job_result', { job: id, hours: [{ task: 'walls', on: '2026-12-01', people: 2, hours: 2 }, { task: 'other', on: '2026-12-01', hours: 1 }], receipts: [{ on: '2026-12-01', kind: 'other', amount: 50, from: 'Dump' }], hour_should_bring: 60 });
  assert.match(told.text, /So far an hour of work brings in \$50\.00; it should be \$60\.00, so the job is \$50\.00 SHORT[^]*left for the work \$250\.00; 5 h[^]*60 sq ft a day[^]*walls \(Wall tile\): \$16\.00 a sq ft instead of \$20\.00/); // (15 sq ft in 2 h; 4 h at 60 over 15 sq ft)
  const no = await call('job_result', { job: id, hours: [{ task: 'demo', on: '2026-12-01', hours: 1 }] }); assert.ok(no.failed); assert.match(no.text, /no work of the kind “demo”/); assert.ok((await call('job_result', { job: id, hours: [{ task: 'walls', on: '2099-12-01', hours: 1 }] })).failed); assert.ok((await call('job_result', { job: id, left: [{ material: 'nothing', left: 1 }] })).failed);
  const over = await good('job_result', { job: id, left: [{ material: 'white-gloss-3x6', left: 4 }], keep_speeds: ['walls'], keep_rates: ['walls'] }); assert.match(over.text, /Kept the speed of walls[^]*Kept the rate for walls[^]*white-gloss-3x6[^\n]*4 tiles left of/); assert.match((await good('work_plan', { job: id })).text, /- walls \([^)]*\)[^\n]*60 sq ft a day/);
  const spent = (await kept(id)).spent!; assert.match((await good('job_result', { job: id, remove: [spent.hours[1].id, spent.receipts[0].id] })).text, /brings in \$75\.00/); assert.match((await call('edit_job', { job: id, changes: [{ at: '', set: { spent: undefined } }] })).text, /./);
  await good('invoices', { job: id, write: { kind: 'other', amount: 120, due: '2026-01-05' } }); assert.match((await good('list_jobs')).text, /Worth it[^\n]*Invoice \d{8}-\d+: \$120\.00 not paid, due 2026-01-05, LATE/);
  const every = (await good('invoices', {})).text, numbers = [...every.matchAll(/^\d{4}-\d\d-\d\d,(\d{8}-\d+),/gm)].map(m => m[1]); assert.match(every, /^Date,Invoice,Job,Client/m); assert.match(every, /Worth it,.*,120,0,0,120,2026-01-05,late/); assert.equal(new Set(numbers).size, numbers.length, 'each number once over all jobs'); assert.ok((await call('invoices', { write: { kind: 'other', amount: 1 } })).failed);
});

test('the closing file: says what is missing and which warranty the products are on the list of, and writes down what the user tells', async () => {
  const id = /\(id ([a-z0-9-]+)\)/.exec((await good('create_job', { name: 'Closing floor' })).text)![1]; await good('add_space', { job: id, space: { kind: 'backsplash', width: '10 ft', height: '18 in' } }); await good('lay_tile', { job: id, surfaces: 'all', tile: 'white-gloss-3x6' });
  const built = await good('build_up', { job: id, system: 'laticrete', grout: 'laticrete' }); assert.match(built.text, /SYSTEM WARRANTIES[^]*LATICRETE, 25 Year System Limited Warranty/);
  const first = await good('closing_file', { job: id }); assert.match(first.text, /STILL MISSING[^]*Lot or shade number missing[^]*The day the work was finished is missing[^]*white-gloss-3x6[^\n]*no lot yet/); assert.doesNotMatch(first.text, /water test/i);
  assert.ok(!/closing-file/.test((await good('save_package', { job: id })).text));
  const no = await call('closing_file', { job: id, lots: [{ material: 'nothing', lot: '1' }] }); assert.ok(no.failed); assert.match(no.text, /There is no material “nothing”[^]*white-gloss-3x6/);
  const early = await call('closing_file', { job: id, finished: '2099-01-01' }); assert.ok(early.failed); assert.match(early.text, /has not come yet/); assert.equal((await kept(id)).site.closing, undefined);
  const told = await good('closing_file', { job: id, lots: [{ material: 'white-gloss-3x6', lot: 'A12' }], spare: [{ material: 'white-gloss-3x6', amount: '8 pieces', where: 'Garage' }], punch: { add: [{ text: 'Clean the grout haze' }] }, finished: '2026-12-01', own_warranty: 'One year.' });
  assert.match(told.text, /1 point is still open[^]*white-gloss-3x6[^\n]*: A12[^]*8 pieces, Garage[^]*point[^\n]*Clean the grout haze[^]*Finished on 2026-12-01/); const point = (await kept(id)).site.punch[0].id;
  await good('closing_file', { job: id, punch: { done: [point] } }); const site = (await kept(id)).site; assert.ok(site.punch[0].done); assert.deepEqual([site.lots[0].lot, site.closing], ['A12', { finished: '2026-12-01', promise: 'One year.' }]);
  assert.match((await good('save_package', { job: id })).text, /closing-file\.pdf/);
});

test('suggest_designs: four with item numbers and nothing changed, then one laid and two kept beside it', async () => {
  const job = /\(id ([a-z0-9-]+)\)/.exec((await good('create_job', { name: 'Ideas' })).text)![1];
  const none = await call('suggest_designs', { job }); assert.ok(none.failed); assert.match(none.text, /add_space/);
  await good('add_space', { job, space: { kind: 'shower', width: '60 in', depth: '36 in' } });
  const list = await good('suggest_designs', { job, color: 'blue', feel: 'classic' }), ids = [...list.text.matchAll(/\(([a-z-]+-\d+)\)\. /g)].map(m => m[1]);
  assert.equal(ids.length, 4); assert.ok((list.text.match(/, item /g) ?? []).length >= 8); assert.match(list.text, /our own likeness/i); assert.equal((await kept(job)).layers.length, 0, 'only asked');
  const wrong = await call('suggest_designs', { job, use: 'one-stone-9' }); assert.ok(wrong.failed); assert.match(wrong.text, /It has: /);
  await good('suggest_designs', { job, color: 'blue', feel: 'classic', use: ids[0] });
  let now = await kept(job); assert.ok(now.surfaces.every(s => now.layers.some(l => l.surface === s.id))); assert.equal(now.choices, undefined);
  const two = await good('suggest_designs', { job, color: 'blue', feel: 'classic', add: ids.slice(1, 3) }); assert.match(two.text, /C\. “/);
  now = await kept(job); assert.equal(now.choices!.length, 3); assert.ok(now.choices!.slice(1).every(c => c.name && c.note));
});

test('a patio falls to the garden and lies in the sun', async () => {
  const job = /\(id ([a-z0-9-]+)\)/.exec((await good('create_job', { name: 'Patio' })).text)![1]; assert.doesNotMatch((await good('add_space', { job, name: 'Patio', space: { kind: 'room', width: '16 ft', depth: '12 ft', outdoors: true, fall: 2 } })).text, /The floor is level/);
  const made = await kept(job); assert.ok(Math.abs(Math.tan(made.surfaces[0].place.tiltDeg * Math.PI / 180) - 0.02) < 1e-6); assert.equal(made.lighting.daylight, 900);
  const bad = await call('add_space', { job, space: { kind: 'room', walls: { back: true }, fall: 2 } }); assert.ok(bad.failed); assert.match(bad.text, /only without tiled walls/);
});

test('movement joints: wide enough for outdoors, over the saw cut of the slab, and with the tile when it moves', async () => {
  const job = /\(id ([a-z0-9-]+)\)/.exec((await good('create_job', { name: 'Joints' })).text)![1];
  await good('add_space', { job, name: 'Patio', space: { kind: 'room', width: '16 ft', depth: '20 ft', outdoors: true, fall: 2 } }); await good('lay_tile', { job, surfaces: 'all', tile: { product: 'daltile-slate-attache-matte-for-floors-outdoors', item: 'SA08 12 x 24' } });
  const id = (await kept(job)).surfaces[0].id; assert.match((await good('movement_joints', { job })).text, /no movement joint yet; tile runs 20 ft, and your limit is 12 ft/); assert.equal((await kept(job)).surfaces[0].movementJoints.length, 0, 'reading changes nothing');
  const early = await call('movement_joints', { job, fill: 'sealant' }); assert.ok(early.failed); assert.match(early.text, /build_up/);
  await good('build_up', { job, system: 'laticrete', floor: 'concrete' });
  const put = await good('movement_joints', { job, slab: [{ surface: id, runs: 'across', at: '10 ft' }], start_at_slab: true }); assert.match(put.text, /2 movement joints \(1 up and 1 across\), 1\/2 in wide/); assert.match(put.text, /Shore hardness/);
  const made = (await kept(job)).surfaces[0]; assert.deepEqual(made.movementJoints.find(j => j.runs === 'across')!.at, 3048); assert.ok(made.movementJoints.every(j => j.sealant));
  assert.doesNotMatch((await good('check_job', { job })).text, /movement joint|without a movement/i);
  // The joint from side to side goes along with the tile; the one over the slab stays.
  await good('move_tile', { job, layer: (await kept(job)).layers[0].id, across: 'joint-centered' }); const after = (await kept(job)).surfaces[0]; assert.equal(after.movementJoints.find(j => j.slab)!.at, 3048); assert.match((await good('movement_joints', { job })).text, /at the edges of the tile/);
  const steel = await good('movement_joints', { job, fill: 'schluter-dilex-edp' }); assert.match(steel.text, /DILEX-EDP.*item EDP/); assert.match((await good('buying_list', { job })).text, /DILEX-EDP/);
  const bad = await call('movement_joints', { job, slab: [{ surface: 'nowhere', runs: 'up', at: '3 ft' }] }); assert.ok(bad.failed); assert.match(bad.text, /no surface “nowhere”/);
  await good('movement_joints', { job, remove: true }); assert.equal((await kept(job)).surfaces[0].movementJoints.length, 0);
});

test('stairs: heights with the tile on, a nosing on every tread, and what evens the steps out', async () => {
  const job = /\(id ([a-z0-9-]+)\)/.exec((await good('create_job', { name: 'Porch steps' })).text)![1], none = await call('stairs', { job }); assert.ok(none.failed); assert.match(none.text, /no steps in this job/);
  assert.match((await good('add_space', { job, name: 'Porch', space: { kind: 'steps', width: '6 ft', tread: '12 in', landing: '4 ft', fall: 1.5, rises: ['7 in', '7 1/8 in', '7 in'], sides: { left: true } } })).text, /Added 7 surfaces/);
  const early = await call('stairs', { job, nosing: 'usual' }); assert.ok(early.failed); assert.match(early.text, /Lay the tile on the treads first/);
  await good('lay_tile', { job, surfaces: 'all', tile: { product: 'daltile-slate-attache-matte-for-floors-outdoors', item: 'SA08 12 x 24' } });
  assert.match((await good('stairs', { job })).text, /step 1: rises 7 7\/16 in \(7 in before tile\)[^]*PROBLEM: With the tile on, the steps are not even[^]*Nosing: none yet/);
  const put = await good('stairs', { job, nosing: 'usual', foot: '3/8 in' }); assert.match(put.text, /TREP-E.*item TE 80, on 3 treads[^]*Tile starts whole/); assert.doesNotMatch(put.text, /PROBLEM/);
  assert.match((await good('buying_list', { job })).text, /TREP-E/); const bad = await call('stairs', { job, nosing: 'schluter-jolly' }); assert.ok(bad.failed); assert.match(bad.text, /no stair nosing “schluter-jolly”.*schluter-trep-e/);
  assert.equal((await kept(job)).stairs!.foot, 9.525);
});

test('an older job: check_job names what is drawn better now, and set_behind_and_edges puts it right when asked', async () => {
  const job = /\(id ([a-z0-9-]+)\)/.exec((await good('create_job', { name: 'Older bath' })).text)![1], { rev } = await app.read(job); await app.write(job, writeJob({ ...older(), id: job, name: 'Older bath' }), rev);
  assert.match((await good('check_job', { job })).text, /Shower right wall has no thickness here[^]*put_right: \["side-walls"\][^]*put_right: \["sills"\][^]*put_right: \["valve-holes"\]/);
  const done = await good('set_behind_and_edges', { job, put_right: ['side-walls', 'sills'], wall_thickness: '5 in' }); assert.match(done.text, /Bathroom floor now ends 5 in from the face inside Shower right wall[^]*Between their sides now: Shower niche, sill/); assert.doesNotMatch(done.text, /no thickness/);
  const floor = (await kept(job)).surfaces.find(s => s.id === 'bathroom-floor')!; assert.ok(floor.outline.some(p => Math.abs(p[0] - 65 * 25.4) < 0.01));
  const none = await call('set_behind_and_edges', { job, put_right: ['sills'] }); assert.ok(none.failed); assert.match(none.text, /nothing to put right here for: sills\. There is for: valve-holes/);
  // A wall of another thickness, from the start.
  const room = /\(id ([a-z0-9-]+)\)/.exec((await good('create_job', { name: 'Thick wall' })).text)![1]; await good('add_space', { job: room, name: 'Bath', space: { kind: 'room', width: '10 ft', depth: '9 ft' } });
  assert.match((await good('add_space', { job: room, in: { floor: 'bath-floor', wall: 'back', wall_thickness: '6 1/2 in' }, space: { kind: 'shower', width: '60 in', depth: '36 in' } })).text, /outer face of that wall, counted as 6 1\/2 in thick/);
  assert.ok((await kept(room)).surfaces.find(s => s.id === 'bath-floor')!.outline.some(p => Math.abs(p[0] - 66.5 * 25.4) < 0.01));
});
