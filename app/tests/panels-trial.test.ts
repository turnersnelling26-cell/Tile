// What two trial jobs in large panels met on 2026-12-26 (docs/REVIEWS.md): a fireplace wall 9 ft high with matched veins, and an alcove shower with 96 in walls.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { bounds, rect } from '../src/core/geometry.ts';
import { readJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { endAtPanel, facePart, onSlab, panelPlans, panelProblems, panelsAgain, planSeams, slabMatrix, veinNotes } from '../src/core/panels.ts';
import { holeRing } from '../src/core/round.ts';
import { newField, newJob, newOpening, newSurface } from '../src/core/starter.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { usualPattern } from '../src/core/wear.ts';
import { benchOf } from '../src/install/bench.ts';
import { labelsHtml, packageHtml } from '../src/install/package.ts';
import { holeWords } from '../src/install/panelSheet.ts';
import { speak } from '../src/install/spanish.ts';
import { Client as App } from '../server/client.ts';
import { dist, ending, jobs } from './home.ts';

const near = (a: number, b: number, by = 0.5) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);
type Laid = Job & { layers: FieldLayer[] };
/** One wall in panels of 1200 x 2400, without gaps, so that numbers can be worked out by hand. */
function wall(width: number, height: number, more: Partial<FieldLayer> = {}): Laid {
  const j = newJob('t', 'T', 'mm') as Laid; Object.assign(j.materials[0], { size: [1200, 2400], thickness: 6, sheet: null, veins: { amount: 40, clouds: 20, spacing: 300, color: '#888888' } }); j.rules = { ...j.rules, minPiece: 25, wastePercent: 10 };
  j.surfaces = [{ ...newSurface('w', 'Wall', 'wall', width, height), place: { x: 0, y: 0, z: 0, turnDeg: 0, tiltDeg: 90 } }];
  j.layers = [{ ...newField('l', 'Tile', 'w'), material: j.materials[0].id, pattern: { type: 'grid' }, joint: 3, edgeJoint: 0, origin: [0, 0], ...more } as FieldLayer]; return j;
}
const plan = (j: Laid, ...rest: [Parameters<typeof planSeams>[2]?, Parameters<typeof planSeams>[3]?]) => planSeams(j, j.layers[0], ...rest)!, set = (j: Laid, patch: Partial<FieldLayer>) => { j.layers = [{ ...j.layers[0], ...patch } as FieldLayer, ...j.layers.slice(1)] as FieldLayer[]; }, wrong = (j: Laid) => panelProblems(j, j.surfaces[0], layoutSurface(j, 'w'));
const firebox = () => ({ ...newOpening('f', 'Firebox', 'fixture', 840, 0, 1066, 762) });

test('a firebox takes no panel with a slim leg beside it, and a seam over its middle is no fault', () => {
  const j = wall(2746, 2743); j.surfaces[0].openings = [firebox()];
  const s = plan(j); assert.deepEqual(s.legs, []); assert.deepEqual(s.through, []); assert.deepEqual(s.met, ['Firebox']); near(s.at[0][0], 1371.5); set(j, s.patch); assert.deepEqual(wrong(j), []);
  // A panel in the middle, 1200 wide, keeps 67 mm at each side of a firebox of 1066.
  set(j, { origin: [773, 0], rotationDeg: 0 }); assert.ok(wrong(j).some(p => /beside Firebox a panel keeps only a leg/.test(p)), wrong(j).join('\n'));
});

test('the tile can end where one panel ends, level on every wall, and says what stands in the way', () => {
  const j = wall(2746, 2743); j.surfaces[0].openings = [firebox()]; assert.equal(plan(j).at[1].length > 0, true);
  const { job, down, problem, said } = endAtPanel(j, ['l']); assert.equal(problem, null); near(down, 343); near(bounds([job.surfaces[0].outline]).y1, 2400); assert.match(said.join(' '), /without tile/); assert.equal(planSeams(job, job.layers[0] as FieldLayer, 'fewest', { stand: 'upright' })!.at[1].length, 0);
  assert.match(endAtPanel(job, ['l']).said.join(), /already/);
  // Another wall whose foot lies 50 higher reaches 50 higher: both end at the lower of the two.
  const two = { ...j, surfaces: [...j.surfaces, { ...newSurface('v', 'Other wall', 'wall', 1000, 2693), place: { x: 0, y: 0, z: 50, turnDeg: 90, tiltDeg: 90 } }], layers: [...j.layers, { ...j.layers[0], id: 'k', surface: 'v' }] } as Laid, both = endAtPanel(two, ['l', 'k']).job; for (const s of both.surfaces) near(s.place.z + bounds([s.outline]).y1, 2400);
  j.surfaces[0].openings.push(newOpening('n', 'Niche', 'niche', 100, 2200, 300, 300)); assert.match(endAtPanel(j, ['l']).problem!, /Niche would reach over/);
});

test('a square hole for a valve is a cut-out with corners, not a round hole', () => {
  const j = wall(1100, 2400); j.surfaces[0].openings = [{ id: 'v', name: 'Valve', type: 'pipe', outline: holeRing({ at: [500, 1100], d: 102, square: true }) }, { id: 'h', name: 'Head', type: 'pipe', outline: holeRing({ at: [500, 2000], d: 32 }) }];
  const holes = panelPlans(j)[0].panels[0].pieces[0].holes, [v, h] = ['Valve', 'Head'].map(n => holes.find(x => x.opening?.name === n)!); assert.deepEqual([v.kind, v.corners, h.kind, h.corners], ['cut-out', 4, 'hole', 0]); assert.match(holeWords(v, j), /cut-out, 102 × 102/); assert.match(holeWords(h, j), /round hole/);
});

test('a notch is as large as the tile leaves out, not as the opening', () => {
  const j = wall(1100, 2400, { edgeJoint: 5 }); j.surfaces[0].openings = [newOpening('n', 'Niche', 'niche', -10, 1100, 310, 300)];
  // The piece is cut from the lower left corner of its panel, 300 up to the tile's end at the niche and 310 high: the opening with the gap of 5 at each side.
  const [n] = panelPlans(j)[0].panels[0].pieces[0].holes; assert.equal(n.kind, 'notch'); assert.equal(n.corners, 2); near(n.box.x0, 0, 0.1); near(n.box.x1, 300, 0.1); near(n.box.y1 - n.box.y0, 310, 0.1);
});

test('book-matched with one panel on a wall mirrors nothing, needs no second face and no place in the panel', () => {
  const j = wall(1000, 2400, { panels: { veins: 'book', first: 0 } }), [one] = panelPlans(j); assert.equal(one.kept, false); assert.match(veinNotes(one).join(), /One face is enough/); assert.doesNotMatch(packageHtml(j, 'December 26, 2026'), /order both faces/);
  const k = wall(2300, 2400, { panels: { veins: 'book', first: 0 } }), [two] = panelPlans(k); assert.match(veinNotes(two).join(), /order both faces/); const line = jobTakeoff(k).items.find(i => i.material === k.materials[0])!; assert.match(line.notes.join(' '), /1 of face A and 1 of face B\. A spare takes the place of a panel of its own face only/);
  for (const x of [j, k]) assert.deepEqual(speak(packageHtml(x, 'December 26, 2026'), x, 'es').left.filter(l => /panel|face|spare|mirror/i.test(l)), []);
});

test('where veins run on, two places of the run never come from one panel', () => {
  // Strips of 100 at both ends of the run would fit into one panel, but they show different parts of the picture.
  const j = wall(2606, 2400, { origin: [-1100, 0], panels: { veins: 'flow', first: 0 } }), pieces = () => panelPlans(j)[0].panels.map(p => p.pieces.length); assert.deepEqual(pieces(), [1, 1, 1, 1]);
  set(j, { panels: undefined }); assert.ok(pieces().length < 4);
});

test('the flat drawing shows the same place of the slab as the 3D view', () => {
  const m = wall(1, 1).materials[0], l = (veins: 'book' | 'flow') => ({ ...wall(1, 1).layers[0], panels: { veins, first: 0 } });
  for (const way of ['book', 'flow'] as const) for (const x of [0, 1203]) {
    const part = facePart(l(way), m, rect(x, 0, 1200, 2400))!, [a, b, c, d, e, f] = slabMatrix(part);
    for (const p of [[x + 100, 300], [x + 900, 2000]] as [number, number][]) { const [u, v] = onSlab(part).at(p), q = [u * 1000, -v * 1000]; near(a * q[0] + c * q[1] + e, p[0], 0.01); near(b * q[0] + d * q[1] + f, -p[1], 0.01); }
  }
});

test('a curb that grew when its corners were decided is one piece again', () => {
  const j = wall(1500, 100, { origin: [0, 0], rotationDeg: 90 }); set(j, plan(j).patch); assert.equal(layoutSurface(j, 'w').layers[0].pieces.length, 1);
  j.surfaces[0].outline = rect(0, -12, 1500, 112); assert.equal(layoutSurface(j, 'w').layers[0].pieces.length, 2);
  const again = panelsAgain(j); assert.equal(layoutSurface(again, 'w').layers[0].pieces.length, 1); assert.equal(panelsAgain(again), again);
});

test('square mosaic lies in line, as its sheet holds it', () => {
  const m = wall(1, 1).materials[0]; assert.equal(usualPattern({ ...m, name: 'Keystones, 2 x 2 mosaic, Black', size: [50.8, 50.8] }), 'grid'); assert.equal(usualPattern({ ...m, name: 'Brick joint mosaic, 2 x 2', size: [50.8, 50.8] }), 'running-bond'); assert.equal(usualPattern({ ...m, name: 'Gloss 4 x 4', size: [101.6, 101.6] }), 'running-bond');
});

test('panels are in no list for the saw, and every drawing has the number of the panel sheet', () => {
  const j = wall(2746, 2743); j.surfaces[0].openings = [firebox()]; set(j, plan(j).patch);
  j.materials.push({ ...j.materials[0], id: 'small', name: 'Small', size: [300, 600] }); j.surfaces.push({ ...newSurface('s', 'Side', 'wall', 1000, 1000), place: { x: 5000, y: 0, z: 0, turnDeg: 0, tiltDeg: 90 } }); j.layers.push({ ...newField('sl', 'Side tile', 's'), material: 'small', pattern: { type: 'grid' }, joint: 3 } as FieldLayer);
  assert.deepEqual(benchOf(j).map(t => t.material.id), ['small']);
  const html = packageHtml(j, '2026-12-26'), pieces = panelPlans(j).flatMap(p => p.panels.flatMap(w => w.pieces.map(x => x.label))), [front, side] = ['w', 's'].map(id => html.split(`data-surface="${id}"`)[1].split('</section>')[0]);
  assert.deepEqual([...front.matchAll(/data-panel="([^"]+)"/g)].map(m => m[1]).sort(), pieces.sort()); assert.doesNotMatch(front, /data-cut=|turned round|<h3>Cuts/); assert.match(front, /data-to-panels/);
  assert.match(side, /data-cut="1"/); assert.match(side, /<h3>Cuts/); assert.doesNotMatch(side, /data-panel=|Large panels/);
  const saw = html.split('data-saw=""')[1].split('</section>')[0]; assert.match(saw, /Large panels are not in these lists/); assert.doesNotMatch(saw, />1-\d/);
  assert.deepEqual([...labelsHtml(j).matchAll(/<b>Panel ([^<]+)</g)].map(m => m[1]).sort(), panelPlans(j).flatMap(p => p.panels.flatMap(w => w.pieces.filter(x => x.piece.cut).map(x => x.label))).sort());
  assert.match(labelsHtml(j), /<br>Wall<br>[^<]* × [^<]* mm<br>/); // the size before the name, which may be long and is cut off at the foot of the label
  assert.deepEqual(speak(html, j, 'es').left.filter(l => /panel|place|numbers/i.test(l)), []);
});

test('both trials reach a job without problems through the tools', async () => {
  const port = await new Promise<number>(done => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => done(port)); }); });
  const app = new App(`http://127.0.0.1:${port}/`, 'app:test'), client = new Client({ name: 'test', version: '1' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL('../server/mcp.ts', import.meta.url))], env: { ...process.env, TILE_PORT: String(port), TILE_JOBS: jobs, TILE_DIST: dist } as Record<string, string>, stderr: 'inherit' }));
  ending.push(async () => { await client.close(); await app.stop(); await new Promise(d => setTimeout(d, 500)); });
  let job = ''; const good = async (name: string, args: Record<string, unknown> = {}) => { const a = await client.callTool({ name, arguments: { ...job ? { job } : {}, ...args } }, { timeout: 120000 }), text = (a.content as { text?: string }[]).map(c => c.text ?? '').join(''); assert.notEqual(a.isError, true, text); return text; }, kept = async () => readJob((await app.read(job)).text);
  await good('create_job', { name: 'Fire' }); job = 'fire';
  assert.match(await good('add_space', { space: { kind: 'fireplace', width: '9 ft', height: '9 ft', opening: { width: '42 in', height: '30 in' }, hearth: { width: '9 ft', depth: '20 in' } } }), /stands in the middle, 33 in from the left/);
  assert.match(await good('lay_tile', { surfaces: 'all', tile: { product: 'daltile-panoramic-shower-wall-glossy', item: 'CM03' } }), /“top”: “one_panel”/);
  const fire = await good('panels', { surfaces: ['fireplace-front'], top: 'one_panel', seams: 'middle', veins: 'book' }); assert.match(fire, /13 1\/4 in lower/); assert.match(fire, /4 whole panels .* 2 of face A and 2 of face B/); assert.ok(Math.abs((await kept()).room!.ceiling! - 2743.2) < 1);
  assert.match(await good('saw_list'), /comes in large panels, cut one by one/); await good('build_up'); assert.match(await good('check_job'), /^0 problems/); assert.match(await good('buying_list'), /uses 4 tiles, buy 5 tiles = 5 pieces/);

  job = ''; await good('create_job', { name: 'Alcove' }); job = 'alcove';
  await good('add_space', { space: { kind: 'shower', width: '60 in', depth: '36 in', height: '96 in', drain: { type: 'linear', along: 'back' }, curb: { height: '4 in', width: '5 in' }, niches: [{ wall: 'back', across: '18 in', up: '46 in', width: '24 in', height: '13 in', depth: '3 1/2 in' }] } });
  await good('lay_tile', { surfaces: 'walls', tile: { product: 'daltile-panoramic-shower-wall-glossy', item: 'CM22' }, grout: 'grout-white' }); await good('lay_tile', { surfaces: ['shower-floor'], tile: { product: 'daltile-keystones-2x2', item: 'D311 2 x 2' }, grout: 'grout-charcoal' });
  await good('lay_tile', { surfaces: ['shower-curb-top', 'shower-niche-sill', 'shower-niche-top'], tile: 'daltile-cm22' }); assert.equal((await kept()).layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === 'shower-curb-top')!.grout, 'grout-white');
  await good('build_up', { system: 'schluter', walls: 'studs', floor: 'wood', fit_drain: true, fit_curb: true }); assert.match(await good('check_job'), /^0 problems/);
  const black = await good('choose_fixtures', { finish: 'black' }), swap = /The same in black: build_up with (\{.*\})\./.exec(black); assert.ok(swap, black); await good('build_up', JSON.parse(swap[1])); assert.match(await good('buying_list'), /grate, 3\/4 in frame, Matte black/); assert.doesNotMatch(await good('choose_fixtures', { finish: 'black' }), /drain grate on the list/);
  // The tile inside the niche laps to the front, so what is cut out is smaller than the opening: the sheet has to say the size of the tile.
  const slabs = await good('panels', { top: 'one_panel', veins: 'book' }), cut = panelPlans(await kept())[0].panels.flatMap(p => p.pieces).flatMap(p => p.holes.filter(h => h.kind === 'notch' && h.opening?.type === 'niche').map(h => ({ p, h })))[0], ys = cut.p.shape.outer.map(q => q[1]).filter(y => y > cut.p.box.y0 + 10 && y < cut.p.box.y1 - 10);
  near(cut.h.box.y0, Math.min(...ys), 0.1); near(cut.h.box.y1, Math.max(...ys), 0.1); assert.ok(cut.h.box.y1 - cut.h.box.y0 < 13 * 25.4, 'smaller than the opening'); assert.equal(cut.h.corners, 2);
  assert.match(slabs, /: 4 whole panels/); assert.match(slabs, /shower-back-wall: 1 upright seam[^;]*; veins/); assert.match(slabs, /shower-curb-top: no upright seam\n/); assert.match(await good('check_job'), /^0 problems/);
});
