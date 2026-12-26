// Tile that is not flat, told to whoever orders and sets it: a fireplace of stacked stone and a shower with a fluted wall, built through the same tools an LLM uses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { readCatalog } from '../src/core/catalog.ts';
import { openProblems } from '../src/core/checks.ts';
import { tasksOf } from '../src/core/days.ts';
import { findings, tryLayout } from '../src/core/findings.ts';
import { readJob, type Job, type Material } from '../src/core/job.ts';
import { asMaterial, joinCatalog } from '../src/core/products.ts';
import { ledgerCorner, lowOf, raisedBy, raisedNotes, raisedProblems, wayOf } from '../src/core/raised.ts';
import { newMaterial } from '../src/core/starter.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { inches } from '../src/core/units.ts';
import { packageHtml } from '../src/install/package.ts';
import { speak } from '../src/install/spanish.ts';
import { depthOf } from '../src/view/shaped.ts';
import { Client as App } from '../server/client.ts';
import { dist, ending, jobs } from './home.ts';

const port = await new Promise<number>(done => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => done(port)); }); });
const app = new App(`http://127.0.0.1:${port}/`, 'app:test'), client = new Client({ name: 'test', version: '1' });
await client.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL('../server/mcp.ts', import.meta.url))], env: { ...process.env, TILE_PORT: String(port), TILE_JOBS: jobs, TILE_DIST: dist } as Record<string, string>, stderr: 'inherit' }));
ending.push(async () => { await client.close(); await app.stop(); await new Promise(d => setTimeout(d, 500)); });
const good = async (name: string, args: Record<string, unknown>) => { const a = await client.callTool({ name, arguments: args }, { timeout: 120000 }), text = (a.content as { text?: string }[]).map(c => c.text ?? '').join(''); assert.equal(a.isError === true, false, text); return text; };
const made = (text: string) => /^(?:tile|strip)-\S+/m.exec(text)![0], kept = async (id: string) => readJob((await app.read(id)).text), on = (job: Job, id: string) => job.surfaces.find(s => s.id === id)!;
/** The part about raised tile on the sheet of each surface that has one, as plain text by surface. */
const parts = (html: string): Map<string, string> => new Map([...html.matchAll(/<section data-surface="([^"]+)">(.*?)<\/section>/gs)].flatMap(([, id, body]) => { const m = /<div data-raised="".*?<\/div>/s.exec(body); return m ? [[id, m[0].replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')] as [string, string]] : []; }));
const nothingLeft = (job: Job, html: string) => { const { html: es, left } = speak(html, job, 'es'); assert.deepEqual(left.filter(l => /relief|raised|high point|low (ones|points)|glass|groove|tight|corner piece/i.test(l)), []); return parts(es); };

test('a fireplace of stacked stone: no grout when set tight, both heights at the trim, and a part on the sheet', async () => {
  await good('create_job', { name: 'Hearth' });
  await good('add_space', { job: 'hearth', name: 'Fireplace', space: { kind: 'fireplace', width: '6 ft', height: '8 ft', projection: '12 in' } });
  const tile = made(await good('set_material', { job: 'hearth', type: 'stone', name: 'Ledger panel', size: ['24 in', '6 in'], thickness: '1 1/8 in', color: '#8f877b', relief: { form: 'ledger', height: '5/8 in' } }));
  // 1 1/8 less 5/8 is 1/2 in.
  const loose = await good('lay_tile', { job: 'hearth', surfaces: 'walls', tile, joint: '1/8 in' }); assert.match(loose, /Ledger panel is not flat: 1 1\/8 in thick at its high points and 1\/2 in at its low ones\./);
  assert.equal(loose.match(/usually set tight, without grout/g)!.length, 1, 'three walls, said once'); assert.ok(jobTakeoff(await kept('hearth')).items.some(i => i.material.type === 'grout'));
  const tight = await good('lay_tile', { job: 'hearth', surfaces: 'walls', tile }); assert.doesNotMatch(tight, /TO SETTLE|grout/); // stacked stone starts without a joint
  const strip = made(await good('set_material', { job: 'hearth', type: 'strip', name: 'Square edge', size: ['96 in', '1/2 in'], thickness: '3/4 in', color: '#999999' }));
  await good('set_behind_and_edges', { job: 'hearth', trim: { strip, shows: '1/8 in' } });
  const job = await kept('hearth'), said = await good('check_job', { job: 'hearth' });
  assert.ok(!jobTakeoff(job).items.some(i => i.material.type === 'grout')); assert.doesNotMatch(said, /grout/i); assert.ok(!tasksOf(job).has('grout')); assert.ok(tasksOf(job).has('walls'));
  // A 3/4 in profile: 3/4 less 1/2 is 1/4 over the low points, 1 1/8 less 3/4 is 3/8 under the high ones.
  assert.match(said, /Square edge is 3\/4 in high, and Ledger panel is 1 1\/8 in thick at its high points and 1\/2 in at its low ones: the profile stands 1\/4 in above the low points, and the high points stand 3\/8 in above the profile\./);
  assert.doesNotMatch(said, /Choose the next height up/);
  const html = packageHtml(job, 'today'), all = parts(html); assert.deepEqual([...all.keys()], ['fireplace-front', 'fireplace-left-side', 'fireplace-right-side']);
  for (const text of all.values()) for (const has of [/Its stones run level, from side to side/, /start each row with the maker’s corner piece/, /Set tight together, without grout/, /a straight edge over the face tells nothing/, /counts 10% waste/, /msisurfaces\.com/]) assert.match(text, has);
  for (const text of all.values()) assert.doesNotMatch(text, /grout release|shower/i);
  assert.match(html, /none, set tight/); assert.doesNotMatch(html, /no tile edge stands more than/);
  const es = nothingLeft(job, html); assert.match(es.get('fireplace-front')!, /Azulejo con relieve/); assert.match(es.get('fireplace-front')!, /1 1\/8 pulg de grueso en los puntos altos y 1\/2 pulg en los bajos/);
});

test('a shower with a fluted wall behind glass: the floor stays flat, glass and valve need a flat place, a miter does not go', async () => {
  await good('create_job', { name: 'Bath' });
  await good('add_space', { job: 'bath', name: 'Shower', space: { kind: 'shower', width: '60 in', depth: '36 in', curb: { height: '4 in', width: '4 in' } } });
  await good('lay_tile', { job: 'bath', surfaces: 'all', tile: 'white-gloss-3x6' });
  const plain = await kept('bath'); for (const s of plain.surfaces) assert.deepEqual([raisedProblems(plain, s, tryLayout(plain, s).layout), raisedNotes(plain, s, tryLayout(plain, s).layout)], [[], []]); assert.equal(parts(packageHtml(plain, 'today')).size, 0);
  const tile = made(await good('set_material', { job: 'bath', type: 'tile', name: 'Fluted white', size: ['4 in', '12 in'], thickness: '3/8 in', color: '#f1efe9', relief: { form: 'flutes', height: '1/8 in' } }));
  await good('lay_tile', { job: 'bath', surfaces: ['shower-back-wall', 'shower-left-wall'], tile, pattern: 'grid' });
  assert.match(await good('lay_tile', { job: 'bath', surfaces: ['shower-floor'], tile, pattern: 'grid' }), /PROBLEM: Fluted white has a face that is 1\/8 in deep\. Underfoot it is rough to stand on, and holds water/);
  await good('lay_tile', { job: 'bath', surfaces: ['shower-floor'], tile: 'white-hex-2' }); await good('choose_fixtures', { job: 'bath' });
  const said = await good('check_job', { job: 'bath' }), job = await kept('bath'), notes = (id: string) => raisedNotes(job, on(job, id), tryLayout(job, on(job, id)).layout);
  // The glass ends at the left and right walls, and only the left one is fluted; the back wall has neither glass nor valve.
  assert.equal(said.match(/raised face/g)!.length, 1); assert.doesNotMatch(said, /Underfoot/); assert.deepEqual([notes('shower-back-wall'), notes('shower-right-wall')], [[], []]);
  assert.equal(notes('shower-left-wall').length, 1); assert.match(notes('shower-left-wall')[0], /^The shower glass and the cover plates? of Shower valve trim.* land on tile with a raised face\./);
  const html = packageHtml(job, 'today'), all = parts(html); assert.deepEqual([...all.keys()], ['shower-back-wall', 'shower-left-wall']);
  assert.match(all.get('shower-back-wall')!, /3\/8 in thick at its high points and 1\/4 in at its low ones\. Its ribs run straight up and down\./); assert.doesNotMatch(all.get('shower-back-wall')!, /glass/); assert.match(all.get('shower-left-wall')!, /The shower glass and the cover plates? of/); assert.match(all.get('shower-left-wall')!, /Aqua Mix Grout Release data sheet TDS-168/);
  assert.match(nothingLeft(job, html).get('shower-left-wall')!, /El vidrio de la ducha y las? placas? de .* sobre el relieve/);
  // Turned a quarter, the ribs run level.
  await good('lay_tile', { job: 'bath', surfaces: ['shower-back-wall'], tile, pattern: 'grid', turned: 90 }); const turned = await kept('bath'), back = on(turned, 'shower-back-wall'); assert.equal(wayOf(turned.materials.find(m => m.id === tile)!, tryLayout(turned, back).layout), 'level');
  // The curb faced with it and mitered at its outer edge.
  await good('lay_tile', { job: 'bath', surfaces: ['shower-curb-outside'], tile, pattern: 'grid' }); const now = await kept('bath'), miter = (id: string, side: number) => ({ ...on(now, id), edges: [{ opening: null, side, sealant: null, strips: [], free: false, against: false, laps: 'miter' as const }] });
  const top = [0, 1, 2, 3].map(i => miter('shower-curb-top', i)), out = [0, 1, 2, 3].map(i => miter('shower-curb-outside', i));
  const found = top.flatMap(t => out.flatMap(o => { const j = { ...now, surfaces: now.surfaces.map(s => s.id === t.id ? t : s.id === o.id ? o : s) }; return raisedProblems(j, o, tryLayout(j, o).layout).map(x => ({ x, j })); })); assert.equal(found.length, 1, 'only at the edge they share');
  assert.match(found[0].x, /^Fluted white is set to be mitered at side \d to \d, and its face is not flat: .* corner pieces or an edge profile, or let one tile run past the other\.$/); assert.ok(packageHtml(found[0].j, 'today').includes('Mitered corners: the two faces meet only')); nothingLeft(found[0].j, packageHtml(found[0].j, 'today'));
});

test('the low point is the one that is drawn, and trim is judged against both', () => {
  const of = (bumps: Material['bumps'], height: number, thickness: number): Material => ({ ...newMaterial('tile'), name: 'T', bumps, relief: { height, spacing: 20 }, thickness });
  for (const m of [of('ledger', 14, 28), of('ledger', 14, 10), of('bevel', 2.5, 8), of('flutes', 3, 10)]) assert.equal(raisedBy(m), depthOf(m)); // 14 mm in a tile of 10: 6.5, as the pictures take it
  assert.equal(lowOf(of('ledger', 14, 10)), 3.5); assert.equal(raisedBy(of('bevel', 0.8, 8)), 0, 'under 1 mm it is worked like flat tile'); assert.equal(raisedBy(of('grain', 3, 8)), 0);
  assert.equal(inches(1.125) - inches(0.625), inches(0.5));
});

test('the finished samples have nothing new to settle', () => {
  const dir = new URL('../samples/', import.meta.url);
  for (const f of readdirSync(dir).filter(f => f.endsWith('.json'))) { const job = readJob(readFileSync(new URL(f, dir), 'utf8')); for (const s of job.surfaces) { const t = tryLayout(job, s); assert.deepEqual([raisedProblems(job, s, t.layout), raisedNotes(job, s, t.layout)], [[], []], `${f} ${s.name}`); assert.ok(!openProblems(job, s, t.layout, []).concat(findings(job, s, t).unsure).some(x => /raised face|high points/.test(x))); } }
});

test('a chimney breast of ledger panels with a tiled hearth: offcuts are used, nothing asks for grout, and the hearth has its mortar', async () => {
  assert.match(await good('find_products', { text: 'ledger stone' }), /stacked stone \(Tile\)/);
  await good('create_job', { name: 'Breast' }); const job = 'breast';
  await good('add_space', { job, name: 'Fireplace', space: { kind: 'fireplace', width: '84 in', height: '108 in', projection: '24 in', opening: { up: '8 in', width: '42 in', height: '30 in' }, hearth: { width: '84 in', depth: '20 in', height: '16 in' } } });
  const tile = made(await good('set_material', { job, type: 'stone', name: 'Ledger panel', size: ['24 in', '6 in'], thickness: '1 in', color: '#8f877b', relief: { form: 'ledger', height: '1/2 in' }, pack: { kind: 'box', pieces: 8 } })), top = ['fireplace-hearth'], ids = (await kept(job)).surfaces.map(s => s.id).filter(s => !top.includes(s));
  await good('lay_tile', { job, surfaces: ids, tile }); await good('lay_tile', { job, surfaces: top, tile: 'charcoal-matte-12x24' });
  const built = await good('build_up', { job, dryWalls: 'cement-board', floor: 'concrete' }); assert.doesNotMatch(built, /is for joints of/); assert.doesNotMatch(await good('check_job', { job }), /the joint is 0 in wide|No mortar chosen/);
  const now = await kept(job); assert.ok(now.layers.every(l => l.mortar), 'the top of the hearth too');
  // By hand: 84 x 92 less 42 x 30, two sides of 24 x 108, and the hearth 84 x 16 and twice 20 x 16, all in inches; a panel covers one square foot.
  const feet = (84 * 92 - 42 * 30 + 2 * 24 * 108 + 84 * 16 + 2 * 20 * 16) / 144, p = jobTakeoff(now).items.find(i => i.material.id === tile)!; assert.ok(p.used >= feet * 0.97 && p.used < feet * 1.3, `${p.used} panels for ${feet} sq ft`); assert.equal(p.packs, Math.ceil(p.need / 8));
  assert.match(p.notes.join(' '), /Counted with offcuts used, as stacked stone is set: \d+ pieces in place of \d+/); assert.match(p.notes.join(' '), /Order its maker’s corner pieces for there/); assert.doesNotMatch(p.notes.join(' '), /bullnose/);
});

test('real stacked stone of MSI: every panel knows its corner piece, and the buying list counts one for every row of every corner', async () => {
  const file = readCatalog(JSON.parse(readFileSync(new URL('../src/catalog/msi.json', import.meta.url), 'utf8'))), catalog = joinCatalog([file]), panels = file.products.filter(p => p.kind === 'tile' && /stacked stone/.test(p.name));
  assert.ok(panels.length > 60);
  for (const p of panels) for (const i of p.items) { const m = asMaterial(catalog, p, i, 'x'), corner = file.products.find(c => c.id === `${p.id}-corner`); assert.equal(m.bumps, 'ledger', p.name); assert.equal(ledgerCorner(m), corner?.items[0].sku, `${p.name}: LEDGER_CORNERS in raised.ts is not as the catalog has it`); }

  await good('create_job', { name: 'Blue breast' }); const job = 'blue-breast';
  await good('add_space', { job, name: 'Fireplace', space: { kind: 'fireplace', width: '60 in', height: '96 in', projection: '18 in', opening: { up: '12 in', width: '36 in', height: '30 in' } } });
  await good('use_product', { job, product: 'msi-sierra-blue-split-face-stacked-stone' }); const tile = (await kept(job)).materials.find(m => m.sku === 'LPNLQSIEBLU624')!.id;
  const walls = (await kept(job)).surfaces.map(s => s.id); await good('lay_tile', { job, surfaces: walls, tile }); assert.equal(jobTakeoff(await kept(job)).parts.length, 0, 'nobody has said how the corners end'); await good('build_up', { job, dryWalls: 'cement-board' });
  const now = await kept(job), list = jobTakeoff(now), p = list.items.find(i => i.material.id === tile)!, line = list.parts.find(x => x.part.sku === 'LPNLQSIEBLU618COR')!;
  assert.ok(now.layers.every(l => l.type !== 'field' || l.joint === 0));
  const corner = (x: { part: { role?: string } }) => x.part.role === 'ledger-corner', front = now.surfaces[0]; assert.match(raisedNotes(now, front, tryLayout(now, front).layout).join(' '), /gives no thickness, and the job counts with 5\/16 in/);
  // By hand: two corners of 96 in, 16 rows of 6 in each.
  const count = Math.ceil(32 * (1 + now.rules.wastePercent / 100)); assert.equal(line.part.count, count); assert.equal(line.part.product, 'msi-sierra-blue-split-face-stacked-stone-corner'); assert.equal(line.part.note, '2 outside corners');
  assert.match(p.notes.join(' '), new RegExp(`One goes in every row: 32 pieces, ${count} with waste, of its corner piece LPNLQSIEBLU618COR, which has a line of its own`));
  // Its price is kept in the job, and the count goes on following the drawing. Put on the list by hand, it is not counted twice.
  const priced: Job = { ...now, parts: [{ ...line.part, count: 1, price: 10 }] }, again = jobTakeoff(priced).parts.filter(x => x.part.sku === line.part.sku); assert.deepEqual(again.map(x => [x.part.count, x.cost]), [[count, count * 10]]);
  const { role: _, ...byHand } = line.part; assert.deepEqual(jobTakeoff({ ...now, parts: [{ ...byHand, count: 5 }] }).parts.map(x => x.part.count), [5]);
  // Its measured thickness entered, with the number typed in again: the corner is found all the same.
  await good('set_material', { job, id: tile, thickness: '1 1/4 in' }); const thick = await kept(job); assert.equal(jobTakeoff(thick).parts.find(corner)!.part.sku, 'LPNLQSIEBLU618COR'); assert.doesNotMatch(raisedNotes(thick, thick.surfaces[0], tryLayout(thick, thick.surfaces[0]).layout).join(' '), /gives no thickness/);
  // Stone without a corner in the catalog gets the count in words only; set upright, it gets none.
  const own = { ...now, materials: now.materials.map(m => m.id === tile ? { ...m, sku: undefined, product: undefined } : m) }; assert.ok(!jobTakeoff(own).parts.some(corner)); assert.match(jobTakeoff(own).items[0].notes.join(' '), /One goes in every row: 32 pieces.*item number is not known/);
  const upright = { ...now, layers: now.layers.map(l => l.type === 'field' ? { ...l, rotationDeg: 90 } : l) }; assert.ok(!jobTakeoff(upright).parts.some(corner));
  nothingLeft(now, packageHtml(now, 'December 26, 2026'));
});
