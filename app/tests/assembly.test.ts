// The build-up behind the tile: the right layers for each space, amounts worked out by hand, and parts that belong together.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { liveParts, workGroups } from '../src/core/amounts.ts';
import { assemble, fitDrain, startBuild, type Plan } from '../src/core/assembly.ts';
import { describeChanges } from '../src/core/changes.ts';
import { readJob, SCHEMA_VERSION, SYSTEMS, writeJob, type Build, type Job } from '../src/core/job.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { newField, newSurface, startedJob } from '../src/core/starter.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { inches } from '../src/core/units.ts';
import { catalog } from '../server/catalog.ts';
import { packageHtml } from '../src/install/package.ts';
import { layTile } from '../server/tools.ts';
import { proposalHtml } from '../src/share/proposal.ts';

const all = catalog();
const one = (type: 'floor' | 'wall', w: number, h: number, more: object = {}): Job => { const job = startedJob('t', 'T', 'in'); return { ...job, surfaces: [{ ...newSurface('s', 'Here', type, inches(w), inches(h)), ...more }], layers: [newField('f', 'Field', 's')] }; };
const shower = (change: object = {}): Job => { const job = startedJob('t', 'T', 'in'); return layTile({ ...job, surfaces: buildShower({ ...newShower('in', 2), ...change }).surfaces }, { surfaces: 'all', tile: 'white-gloss-3x6' }).job; };
const plan = (job: Job, build: Partial<Build>): Plan => { const p = assemble(job, all, { ...startBuild(job), ...build }); assert.deepEqual(readJob(writeJob(p.job)), p.job); return p; };
/** Packs to buy of what does this. */
const buy = (p: Plan, role: string): number | null | undefined => { const l = p.lines.find(x => x.role === role), t = jobTakeoff(p.job); return l?.part ? t.parts.find(x => x.part.id === l.id)?.part.count : t.items.find(x => x.material.id === l?.id)?.packs; };
const product = (p: Plan, role: string) => p.lines.find(l => l.role === role)?.product?.id;
const point = { drain: { type: 'point', fromLeft: inches(30), fromBack: inches(18), size: inches(4) } };

test('a backsplash on bare studs: board, screws and tape are counted as by hand, and follow the drawing', () => {
  const p = plan(one('wall', 96, 18), { system: 'custom', dryWalls: 'studs' });
  assert.deepEqual(p.groups, ['dry-walls']);
  assert.equal(product(p, 'dry-wall-board'), 'custom-wonderboard-lite'); assert.equal(buy(p, 'dry-wall-board'), 1); // 12 sqft + 10% on 15 sqft sheets
  assert.equal(buy(p, 'dry-wall-screws'), 1); assert.equal(buy(p, 'dry-wall-tape'), 1);
  assert.equal(p.lines.some(l => /membrane|band|drain/.test(l.role)), false, 'a dry wall takes no waterproofing');
  // 40 ft long: 60 sqft + 10% = 66 on sheets of 15; 31 studs with 4 screws = 124 + 10% = 137; 13 upright seams of 18 in = 19.5 ft + 10% on 50 ft.
  const long: Job = { ...p.job, surfaces: p.job.surfaces.map(s => ({ ...s, outline: [[0, 0], [inches(480), 0], [inches(480), inches(18)], [0, inches(18)]] })) };
  assert.deepEqual(liveParts(long).map(x => x.count), [5, 1, 1]);
  assert.match(proposalHtml(long, 'today'), /T/);
  assert.match(p.lines.find(l => l.role === 'sealant')!.check, /Not counted yet/); // nothing it could touch is drawn
  assert.match(plan(one('wall', 60, 54, { name: 'Fireplace front' }), {}).warnings.join(), /Nothing here was chosen for heat/); assert.doesNotMatch(p.warnings.join(), /heat/);
  // On drywall that stays there is only what holds and fills the tile.
  assert.deepEqual(plan(one('wall', 96, 18), { system: 'mapei' }).lines.map(l => l.role), ['tile-mortar-0-white', 'grout', 'sealant']);
});

test('a floor of 10 x 10 ft, on wood and on concrete, in each system', () => {
  const floor = one('floor', 120, 120), m = plan(floor, { system: 'mapei', floor: 'wood' });
  assert.equal(product(m, 'floor-board'), 'usg-durock'); assert.equal(buy(m, 'floor-board'), 7); // three rows of 3 ft take two sheets each, and the last row of 1 ft is cut from one more
  assert.equal(buy(m, 'floor-screws'), 3); // every board has a row along each of its edges: 9 x 6 on a whole one, 387 in all + 10% on boxes of 185
  assert.equal(buy(m, 'floor-tape'), 1); // 3 seams one way and 1 the other = 40 ft + 10%
  assert.ok(buy(m, 'floor-board-mortar') === undefined && m.lines.some(l => l.role === 'floor-mortar'), 'boards on a floor lie in mortar');
  assert.equal(plan(floor, { system: 'mapei', floor: 'concrete' }).lines.some(l => /board|screws/.test(l.role)), false);
  for (const [system, mat] of [['schluter', 'schluter-ditra'], ['laticrete', 'laticrete-strata-mat'], ['custom', 'custom-redgard-uncoupling-mat']] as const) for (const base of ['wood', 'concrete'] as const) {
    const p = plan(floor, { system, floor: base }); assert.equal(product(p, 'floor-mat'), mat); assert.ok(buy(p, 'floor-mat')! >= 1); assert.ok(p.lines.some(l => l.role === 'mat-mortar'));
    assert.match(p.job.surfaces[0].substrate, base === 'wood' ? /^Plywood/ : /^Concrete/); assert.deepEqual(jobTakeoff(p.job).gaps.filter(g => /mortar|waterproofing/.test(g)), []);
  }
  assert.equal(buy(plan(floor, { system: 'schluter' }), 'floor-mat'), 1); // 110 on a 150 sqft roll
});

test('a patio gets what its maker lists for outdoors', () => {
  const patio = one('floor', 144, 120, { outdoors: true, wet: true }), s = plan(patio, { system: 'schluter' });
  assert.deepEqual(s.groups, ['outdoors']); assert.equal(product(s, 'outdoor-mat'), 'schluter-ditra'); assert.equal(buy(s, 'outdoor-mat'), 1); assert.match(s.lines[0].check, /Water has to drain/);
  for (const system of ['laticrete', 'custom', 'mapei'] as const) { const p = plan(patio, { system }), l = p.lines.find(x => x.role === 'outdoor-membrane')!; assert.ok(l.product); assert.notEqual(l.product!.exterior, 'no', l.product!.name); }
});

test('every system builds the whole shower, with nothing left to choose but what the catalog lacks', () => {
  for (const system of SYSTEMS) for (const job of [shower(), shower(point)]) for (const walls of ['studs', 'cement-board'] as const) {
    const p = plan(job, { system, walls }), say = `${system} ${walls}`;
    assert.deepEqual(p.groups, ['pan', 'curb', 'wet-walls'], say);
    assert.deepEqual(jobTakeoff(p.job).gaps, [], say);
    assert.deepEqual(p.lines.filter(l => !l.product).map(l => l.role), system === 'custom' || system === 'mapei' ? ['drain'] : system === 'laticrete' && walls === 'studs' ? ['wall-screws'] : [], say);
    for (const l of p.lines) { assert.ok(l.why && !/undefined|NaN|null/.test(l.why + l.check), `${say} ${l.role}`); assert.ok(l.on.length); if (l.product) assert.ok((buy(p, l.role) ?? 0) >= (l.role === 'seam-band' || l.role === 'corner-band' && buy(p, 'seam-band')! >= 1 /* one roll holds both */ ? 0 : 1), `${say} ${l.role}`); if (l.product && l.product.wet === 'no') assert.fail(l.product.name); }
    // One role, one line, and a second run with the same choices changes nothing.
    assert.equal(new Set(p.lines.map(l => l.role)).size, p.lines.length); assert.equal(writeJob(assemble(p.job, all, startBuild(p.job)).job), writeJob(p.job), say);
  }
});

test('the Schluter shower: tray, curb, drain and boards that fit one another', () => {
  const p = plan(shower(point), { system: 'schluter' }), { floor, tray } = { floor: p.job.surfaces.filter(s => workGroups(p.job).groups.get('pan')!.some(x => x.id === s.id)), tray: p.lines.find(l => l.role === 'tray')! };
  assert.equal(tray.item!.name, '38 x 60 in'); assert.ok(floor.every(s => s.waterproofing === null)); // its top is KERDI already
  assert.equal(p.lines.find(l => l.role === 'curb')!.item!.name.startsWith('60 in long'), true); assert.equal(buy(p, 'curb'), 1); assert.equal(buy(p, 'drain'), 1); assert.equal(buy(p, 'grate'), 1);
  assert.match(p.warnings.join(), /curb is drawn/);
  // No tray that covers 8 x 7 ft: a mortar bed with KERDI on it takes its place, and it is said.
  const big = plan(shower({ width: inches(96), depth: inches(84), ...point }), { system: 'schluter' }); assert.match(big.warnings.join(), /No ready tray/); assert.ok(big.lines.some(l => l.role === 'bed')); assert.equal(product(big, 'membrane'), 'schluter-kerdi');
  // Screws: every 12 in on studs 16 in apart; studs 24 in apart are too far for 1/2 in board.
  assert.match(p.lines.find(l => l.role === 'wall-screws')!.why, /One every 12 in/); assert.match(plan(shower(point), { system: 'schluter', studs: inches(24) }).warnings.join(), /studs up to 16 in/);
});

test('the LATICRETE shower: a ready pan for a point drain, a mortar bed for a linear one', () => {
  const p = plan(shower(point), { system: 'laticrete' }), pan = p.lines.find(l => l.role === 'tray')!; assert.equal(pan.item!.name, '38 x 60 in, center drain'); assert.equal(buy(p, 'tray'), 1); assert.ok(p.lines.find(l => l.role === 'tray-mortar')!.id);
  for (const walls of ['studs', 'drywall'] as const) assert.ok(plan(shower(point), { system: 'laticrete', walls }).lines.every(l => !/membrane/.test(l.role) || !l.on.includes('pan')), 'the pan takes no membrane');
  const bed = plan(shower(), { system: 'laticrete' }); assert.equal(product(bed, 'bed'), 'laticrete-3701-mortar-bed'); assert.ok(bed.lines.find(l => l.role === 'membrane')!.on.includes('pan')); assert.equal(product(plan(shower(point), { system: 'laticrete', pan: 'mortar' }), 'bed'), 'laticrete-3701-mortar-bed');
});

test('a linear drain is cut to a real length, and can be drawn as its grate is', () => {
  const p = plan(shower(), { system: 'schluter' }); assert.equal(product(p, 'drain'), 'schluter-kerdi-line-center'); assert.equal(p.lines.find(l => l.role === 'drain')!.item!.sku!.slice(-3), p.lines.find(l => l.role === 'grate')!.item!.sku!.slice(-3), 'channel and grate are the same length');
  const job: Job = shower(), slot = plan({ ...job, surfaces: job.surfaces.map(s => ({ ...s, openings: s.openings.map(o => o.type === 'drain' ? { ...o, outline: o.outline.map(([x, y]) => [x, y * 1.5] as [number, number]) } : o) })) }, { system: 'schluter' });
  assert.ok(slot.drain); const fitted = plan(fitDrain(slot.job, slot.drain!), { system: 'schluter' }); assert.equal(fitted.drain, null);
  const l = plan(job, { system: 'laticrete' }).lines.find(x => x.role === 'drain')!; assert.equal(l.item!.name, '54 in'); // with 1 in of flange at each end on 60 in
});

test('a swap, a line left out, another system and prices', () => {
  const start = shower(point), a = plan(start, { system: 'schluter' }), swap = a.lines.find(l => l.role === 'grate')!.others[0];
  const b = plan(a.job, { picks: [{ role: 'grate', product: swap.product, item: swap.item }], skip: ['outside-corners'] });
  assert.equal(product(b, 'grate'), swap.product); assert.equal(b.lines.find(l => l.role === 'grate')!.why, 'Your choice.'); assert.equal(b.job.parts.some(x => x.role === 'outside-corners'), false);
  // A price somebody typed stays with its product, and own parts are left alone.
  const own = { ...b.job.parts[0], id: 'own', role: undefined, counts: undefined, dry: undefined, name: 'Tarp', product: '', price: 9 }; for (const k of ['role', 'counts', 'dry'] as const) delete own[k];
  const priced: Job = { ...b.job, parts: [...b.job.parts.map(x => x.role === 'drain' ? { ...x, price: 88 } : x), own] };
  assert.equal(plan(priced, {}).job.parts.find(x => x.role === 'drain')!.price, 88);
  const c = plan(priced, { system: 'mapei', picks: [], skip: [] });
  assert.ok(c.job.parts.some(x => x.id === 'own')); assert.equal(c.job.parts.some(x => x.product?.startsWith('schluter')), false); assert.equal(c.job.materials.some(m => m.product?.startsWith('schluter')), false);
  assert.ok(describeChanges(a.job, c.job).length > 3);
  // Parts of another maker are pointed out.
  const mixed = plan(start, { system: 'mapei', picks: [{ role: 'membrane', product: 'custom-redgard', item: 'LQWAF1' }] }); assert.match(mixed.warnings.join(), /LATICRETE and Custom Building Products are mixed into the MAPEI system/);
  assert.match(plan(start, { system: 'custom', picks: [{ role: 'membrane', product: 'gone', item: 'x' }] }).warnings.join(), /not in the catalog any more/);
});

test('the installer reads what is behind the tile, and is not sent to waterproof a ready tray', () => {
  const p = plan(shower(point), { system: 'schluter' }), html = packageHtml(p.job, 'today');
  assert.match(html, /data-behind/); assert.match(html, /KERDI-SHOWER-T.{0,80} is waterproof itself/); assert.doesNotMatch(html, /no waterproofing is chosen/); assert.doesNotMatch(html, /undefined|NaN/);
});

test('jobs of version 24 open as they were', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v24.json', import.meta.url), 'utf8')); assert.equal(old.schemaVersion, 24);
  assert.deepEqual(readJob(JSON.stringify(old)), { ...old, schemaVersion: SCHEMA_VERSION });
});
