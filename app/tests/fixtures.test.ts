// Fixtures for a job, on a small made-up catalog, so that what is chosen, drawn and cut can be worked out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { faults, readCatalog, type Product } from '../src/core/catalog.ts';
import { describeChanges } from '../src/core/changes.ts';
import { sceneMark } from '../src/core/marks.ts';
import { chooseFixtures, coverColor, doorway, familyOf, finishesOf, fixtureProblems, schedule, startWish, tileOver, type Wish } from '../src/core/fixtures.ts';
import { readJob, SCHEMA_VERSION, writeJob, type Job } from '../src/core/job.ts';
import { itemName, joinCatalog } from '../src/core/products.ts';
import { roundOf } from '../src/core/round.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { buildSpace, newShape } from '../src/core/spaces.ts';
import { startedJob } from '../src/core/starter.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { asksOf, newThing } from '../src/core/things.ts';
import { inches } from '../src/core/units.ts';
import { catalog } from '../server/catalog.ts';
import { layTile } from '../server/tools.ts';
import { packageHtml } from '../src/install/package.ts';
import { presentationHtml } from '../src/share/presentation.ts';
import { proposalHtml } from '../src/share/proposal.ts';

const pack = { kind: 'piece', pieces: 1, area: null, litres: null, kg: null }, none = { hole: null, plate: null, depth: null, body: [null, null, null], opening: null, gpm: null, holes: null };
const make = (id: string, maker: string, name: string, kind: string, items: [string, string][], fit: object | null, more: object = {}) => ({ id, maker, name, kind, about: `${name}.`, body: '', shape: '', face: '', wet: 'unknown', floors: 'unknown', exterior: 'unknown', dcof: null, joint: null, coverage: [], facts: [], goesWith: [],
  proof: [{ source: 's', page: '1', says: 'x', for: ['sku', 'fit', 'goesWith'] }], items: items.map(([sku, finish]) => ({ sku, seen: sku, name: finish, color: '#c9ced1', size: null, thickness: null, pack })), ...fit ? { fit: { ...none, ...fit } } : {}, ...more });
const file = { kind: 'tile-catalog', sources: [{ id: 's', title: 'S', url: 'https://example.com/a', by: 'maker', dated: '', read: '2026-12-24' }], products: [
  make('a-trim', 'Acme', 'Oak shower trim', 'valve-trim', [['T1-C', 'Polished Chrome'], ['T1-B', 'Matte Black']], { hole: ['3 in', '4 in'], plate: '7 in', depth: ['2 in', '3 in'] }, { needs: ['a-rough'] }),
  make('b-trim', 'Best', 'Pine shower trim', 'valve-trim', [['P1', 'Oil Rubbed Bronze'], ['P2', 'Chrome']], null, { needs: ['b-rough'] }),
  make('a-rough', 'Acme', 'Rough valve', 'valve', [['R1', 'Threaded']], { depth: ['2 1/2 in', '3 in'] }, { facts: [{ label: 'Depth is measured', value: 'to the stringer' }, { label: 'Test', value: 'air' }] }), make('b-rough', 'Best', 'Rough valve', 'valve', [['R2', 'Threaded']], null),
  make('b-head', 'Best', 'Pine head', 'shower-head', [['H2', 'Chrome']], null), make('a-head', 'Acme', 'Oak head', 'shower-head', [['H1-C', 'Chrome'], ['H1-B', 'Black']], { body: ['4 in', null, null] }),
  make('a-arm', 'Acme', 'Oak arm', 'shower-arm', [['M-C', 'Chrome'], ['M-B', 'Black']], { hole: ['1 in', '1 in'], plate: '2 1/2 in' }),
  make('a-spout', 'Acme', 'Oak spout', 'tub-spout', [['S-C', 'Chrome']], { hole: ['1 1/4 in', '1 1/4 in'], plate: '3 in' }),
  make('a-set', 'Acme', 'Oak tub and shower set', 'shower-set', [['K-B', 'Brushed Nickel']], { plate: '6 in' }, { has: ['valve-trim', 'shower-head', 'shower-arm', 'tub-spout'], needs: ['a-rough'] }),
  make('a-door-48', 'Acme', 'Swing door 48', 'shower-door', [['D48', 'Chrome']], { opening: ['46 in', '48 in'], body: [null, null, '76 in'] }), make('a-door-60', 'Acme', 'Swing door 60', 'shower-door', [['D60', 'Chrome']], { opening: ['56 in', '60 in'], body: [null, null, '76 in'] }),
  make('a-screen', 'Acme', 'Walk-in screen', 'shower-door', [['G30', 'Chrome']], { body: ['34 in', '3/8 in', '78 in'] }),
  make('a-tub', 'Acme', 'Tub', 'tub', [['TUB', 'White']], { body: ['60 in', '30 in', '19 in'] }),
  make('a-hook', 'Acme', 'Robe hook', 'bath-accessory', [['HK', 'Chrome']], null), make('a-bar', 'Acme', 'Grab bar', 'bath-accessory', [['GB', 'Chrome']], null),
] };
const read = readCatalog(file), all = joinCatalog([read]);
const shower = (change: object = {}): Job => { const job = startedJob('t', 'T', 'in'); return layTile({ ...job, surfaces: buildShower({ ...newShower('in', 2), ...change }).surfaces }, { surfaces: 'all', tile: 'white-gloss-3x6' }).job; };
const wish = (more: Partial<Wish> = {}): Wish => ({ ...startWish(shower()), ...more });
const choose = (job: Job, more: Partial<Wish> = {}) => { const p = chooseFixtures(job, all, wish(more)); assert.deepEqual(readJob(writeJob(p.job)), p.job); return p; };
const hole = (job: Job, id: string) => { const s = job.surfaces.find(s => s.openings.some(o => o.id === id))!; return { on: s.id, ...roundOf(s.openings.find(o => o.id === id)!)! }; };
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.1, `${a} is not ${b}`);

test('finishes are grouped as the trade does, whatever a maker calls them', () => {
  assert.deepEqual(['Champagne Bronze', 'Venetian Bronze', 'Oil-Rubbed Bronze', 'Brushed Nickel', 'Stainless', 'Polished Chrome', 'Matte Black', 'Brushed Gold', 'White', 'Threaded'].map(familyOf), ['brass', 'bronze', 'bronze', 'nickel', 'nickel', 'chrome', 'black', 'brass', 'white', null]);
  assert.deepEqual(finishesOf('All finishes: name one of Silver (SV), Brushed Nickel (BN), Oil Rubbed Bronze (OR) when ordering').map(familyOf), ['chrome', 'nickel', 'bronze']); assert.deepEqual(finishesOf('Matte Black'), ['Matte Black']);
});

test('a shower gets trim, the valve that fits it, head, arm and a door that fits the opening', () => {
  const start = shower(), p = choose(start), by = (slot: string) => p.lines.find(l => l.slot === slot);
  assert.deepEqual(p.lines.map(l => [l.slot, l.item?.sku]), [['valve', 'T1-C'], ['rough-valve', 'R1'], ['shower-head', 'H1-C'], ['shower-arm', 'M-C'], ['shower-door', 'D60']]);
  // 60 in between the walls, less 3 x 6 tile with its mortar on both.
  const skin = Math.max(...start.materials.filter(m => m.id === 'white-gloss-3x6').map(m => m.thickness)) + start.layers[0].bed; near(doorway(start)!.width, inches(60) - 2 * skin);
  assert.match(by('shower-head')!.why, /same maker/); assert.deepEqual(p.warnings, []); assert.deepEqual(fixtureProblems(p.job), []);
  assert.deepEqual(p.job.parts.map(x => [x.sku, x.count]), [['T1-C', 1], ['R1', 1], ['H1-C', 1], ['M-C', 1], ['D60', 1]]); assert.equal(jobTakeoff(p.job).parts.length, 5);
  // Its hole: the middle of 3 to 4 in, and that of the head as its arm asks.
  const valve = p.job.things.find(t => t.kind === 'shower-valve')!, at = hole(p.job, `for-${valve.id}`), head = p.job.things.find(t => t.kind === 'shower-head')!;
  near(at.d, inches(3.5)); near(hole(p.job, `for-${head.id}`).d, inches(1)); assert.equal(at.on, 'shower-left-wall'); assert.deepEqual([valve.size[0], valve.size[2]], [inches(7), inches(7)]); near(head.size[0], inches(4));
  assert.equal(asksOf(p.job, head).plate, inches(2.5)); assert.match(describeChanges(start, p.job).join('\n'), /Part Oak shower trim, Polished Chrome: added/);
  const door = p.job.things.find(t => t.kind === 'glass-door')!; near(door.size[0], doorway(start)!.width); near(door.size[2], inches(76));
  // What the tile setter and the client read.
  // The usual 47 in leaves narrow pieces of the 3 x 6 tile beside the hole; 5/8 in lower does not (to-tile.test.ts).
  const row = schedule(p.job)[0]; assert.match(row.where, /^Shower left wall, middle 20 1\/2 in from the left and 46 3\/8 in above the floor line$/); assert.match(p.notes.join(), /Shower valve trim 5\/8 in down/); assert.equal(row.hole, '3 in to 4 in'); assert.match(row.depth, /^2 in to 3 in; tile and mortar take .* of it$/);
  const rough = schedule(p.job)[1]; assert.match(rough.depth, /^2 1\/2 in to 3 in; tile and mortar/); assert.equal(rough.notes, 'Depth is measured: to the stringer', 'where the sheet measures is said, and what does not matter there is not');
  assert.deepEqual([rough.finish, rough.hidden, row.hidden], ['', true, false]);
  assert.match(packageHtml(p.job, 'today'), /data-fixtures[\s\S]*T1-C/); const client = presentationHtml(p.job, 'today'); assert.match(client, /data-fixtures[\s\S]*Oak shower trim/); assert.doesNotMatch(client, /Rough valve/); assert.match(proposalHtml(p.job, 'today'), /Fixtures and glass[\s\S]*Swing door 60/);
});

test('the holes are cut in the tile, and only when asked', () => {
  const p = choose(shower(), { holes: false }); assert.equal(p.job.surfaces.some(s => s.openings.some(o => o.type === 'pipe')), false);
  const start = shower(), tight = joinCatalog([readCatalog({ ...file, products: file.products.map(x => x.id === 'a-trim' ? { ...x, fit: { ...none, hole: ['3 in', '5 in'], plate: '4 in' } } : x) })]), cut = chooseFixtures(start, tight, wish()).job, valve = cut.things.find(t => t.kind === 'shower-valve')!, gap = start.layers[0].edgeJoint;
  // The plate is 4 in: the hole stays small enough to be covered by 1/8 in all round the gap, in steps of 1/8 in.
  const d = hole(cut, `for-${valve.id}`).d, most = inches(4) - 2 * (gap + 3.175); assert.ok(d < most + 0.01 && d > most - 3.2 && d >= inches(3), `${d} of ${most}`);
});

test('a hole its sheet does not give is said to be only drawn, and a diverter behind the wall is not shown to the client', () => {
  const bare = joinCatalog([readCatalog({ ...file, products: file.products.map(x => x.id === 'a-trim' ? { ...x, fit: { ...none, plate: '7 in' } } : x) })]), job = chooseFixtures(shower(), bare, wish()).job; assert.match(schedule(job)[0].hole, /^drawn .* in; the sheet gives none$/);
  const real = chooseFixtures(shower(), catalog(), wish({ finish: 'bronze', like: 'traditional', add: ['hand-shower'] })).job, behind = real.parts.filter(p => p.fixture?.slot === 'diverter-valve'); assert.equal(behind.length, 1);
  assert.ok(packageHtml(real, 'today').includes(behind[0].sku)); assert.ok(!presentationHtml(real, 'today').includes(behind[0].sku));
  const hex = catalog().products.find(p => p.id === 'daltile-keystones-hex')!; assert.equal(itemName(hex, hex.items.find(i => /Arctic/.test(i.name))!), 'Keystones, 2 in hexagon mosaic, Arctic White');
});

test('another finish, a swap and what is left out change the rest with them', () => {
  const black = choose(shower(), { finish: 'black' }); assert.deepEqual(black.lines.map(l => l.item?.sku), ['T1-B', 'R1', 'H1-B', 'M-B', 'D60']); assert.match(black.lines.at(-1)!.check, /Not found in black: this one is Chrome/);
  const bronze = choose(black.job, { finish: 'bronze', maker: '' }); assert.deepEqual(bronze.lines.slice(0, 2).map(l => l.item?.sku), ['P1', 'R2'], 'the valve goes with its trim'); assert.match(bronze.warnings.join(), /two makers/);
  assert.equal(bronze.job.things.filter(t => t.kind === 'shower-valve').length, 1, 'the one that is drawn is used again'); assert.equal(bronze.job.parts.filter(p => p.fixture?.slot === 'valve').length, 1);
  const mine = choose(shower(), { picks: [{ slot: 'valve', product: 'b-trim', item: 'P2' }, { slot: 'rough-valve', product: 'a-rough', item: 'R1' }] }); assert.equal(mine.lines[0].why, 'Your choice.'); assert.equal(mine.lines[1].item!.sku, 'R2'); assert.match(mine.warnings.join(), /does not go with this trim/);
  const less = choose(shower(), { without: ['shower-door'], add: ['hook'] }); assert.equal(less.job.parts.some(p => p.sku === 'D60'), false); assert.ok(less.job.parts.some(p => p.sku === 'HK'));
  // A hand shower beside the head needs its own water and a diverter, and starts beside the valve.
  const hand = choose(shower(), { add: ['hand-shower'] }); assert.ok(['elbow', 'diverter'].every(s => hand.lines.some(l => l.slot === s))); assert.ok(hand.more.every(s => s !== 'hand-shower'));
  // Opened again as it was left, prices kept.
  const priced = { ...less.job, parts: less.job.parts.map(p => ({ ...p, price: 10 })) }, again = startWish(priced); assert.deepEqual([again.finish, again.add, again.without], ['chrome', ['hook'], ['shower-door']]); const same = chooseFixtures(priced, all, again); assert.deepEqual(same.job.parts.map(p => [p.sku, p.price]), priced.parts.map(p => [p.sku, 10])); assert.deepEqual(same.job.surfaces, priced.surfaces);
});

test('a tub is chosen by the height the tile starts at, and one that leaves bare wall is reported', () => {
  const job = startedJob('t', 'T', 'in'), walls = layTile({ ...job, surfaces: buildSpace({ name: 'Tub', place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: newShape('tub', 'in') }).surfaces }, { surfaces: 'walls', tile: 'white-gloss-3x6' }).job, tub = { ...walls, things: [newThing(walls, 'tub')] };
  assert.equal(Math.round(tileOver(tub)!), Math.round(inches(20)));
  const low = { ...all.products.find(p => p.id === 'a-tub')!, id: 'a-low', name: 'Low tub' }, two = { ...all, products: [{ ...low, fit: { ...low.fit!, body: ['60 in', '30 in', '16 in'] as [string, string, string] } }, ...all.products] };
  const wish = { ...startWish(tub), finish: 'chrome' as const }, best = chooseFixtures(tub, two, wish); assert.equal(best.lines.find(l => l.slot === 'tub')!.product!.id, 'a-tub'); assert.deepEqual(fixtureProblems(best.job), []);
  const poor = chooseFixtures(tub, two, { ...wish, picks: [{ slot: 'tub', product: 'a-low', item: 'TUB' }] }); assert.match(poor.lines.find(l => l.slot === 'tub')!.check, /16 in high, and the tile starts 20 in/); assert.match(fixtureProblems(poor.job).map(p => p.text).join(), /about 4 in of wall stays bare/);
});
test('a tub surround takes a spout, and a set brings what is in its box', () => {
  const job = startedJob('t', 'T', 'in'), tub = layTile({ ...job, surfaces: buildSpace({ name: 'Tub', place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: newShape('tub', 'in') }).surfaces }, { surfaces: 'walls', tile: 'white-gloss-3x6' }).job;
  const chrome = choose(tub); assert.deepEqual(chrome.lines.map(l => l.slot), ['valve', 'rough-valve', 'shower-head', 'shower-arm', 'tub-spout', 'tub']);
  const p = choose(tub, { finish: 'nickel' }); assert.equal(p.lines[0].item!.sku, 'K-B'); assert.deepEqual(p.lines.filter(l => l.inBox).map(l => l.slot), ['shower-head', 'shower-arm', 'tub-spout']); assert.deepEqual(p.job.parts.map(x => x.sku), ['K-B', 'R1', 'TUB']);
  assert.deepEqual(p.job.things.map(t => t.kind).sort(), ['shower-head', 'shower-valve', 'tub-spout']); assert.deepEqual(startWish(p.job).without, []); assert.deepEqual(fixtureProblems(p.job), []);
  // Chosen again it is the same set, not a second head on the wall.
  const again = choose(p.job, { finish: 'nickel' }).job; assert.deepEqual([again.things, again.parts, again.surfaces], [p.job.things, p.job.parts, p.job.surfaces]);
  // A tub that stands in the room gets the size of the real one.
  const stood = choose({ ...tub, things: [newThing(tub, 'tub')] }); assert.deepEqual(stood.job.things.find(t => t.kind === 'tub')!.size.map(Math.round), [60, 30, 19].map(n => Math.round(inches(n))));
});

test('what is left out stays out: no set that brings it, no diverter for a hand shower alone, and a picture that stays is named', () => {
  const only = { finish: 'nickel', add: ['hand-shower'], without: ['shower-head', 'shower-arm', 'shower-door'] } satisfies Partial<Wish>, p = choose(shower(), only), on = p.lines.filter(l => !l.skipped && l.product).map(l => l.slot);
  assert.equal(p.lines[0].product!.id, 'a-trim'); assert.match(p.lines[0].check, /Not found in/); assert.ok(!on.includes('shower-head')); assert.ok(!p.lines.some(l => /^diverter/.test(l.slot))); assert.ok(p.lines.some(l => l.slot === 'elbow'));
  assert.ok(!p.job.things.some(t => t.kind === 'shower-head')); assert.doesNotMatch(p.notes.join(' '), /still drawn/);
  // A set somebody picked still brings its head, and that is said.
  const job = startedJob('t', 'T', 'in'), tub = layTile({ ...job, surfaces: buildSpace({ name: 'Tub', place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: newShape('tub', 'in') }).surfaces }, { surfaces: 'walls', tile: 'white-gloss-3x6' }).job;
  assert.match(choose(tub, { finish: 'nickel', without: ['shower-head'], picks: [{ slot: 'valve', product: 'a-set', item: 'K-B' }] }).warnings.join(' '), /Shower head: left out, but it comes in the box of Oak tub and shower set/);
  // Drawn before and left out now: the picture stays, for the plumber may bring it, and the answer says so.
  assert.match(choose(choose(shower()).job, only).notes.join(' '), /still drawn: shower head/);
});

test('what does not go together is said, on the wall it belongs to', () => {
  const p = choose(shower()).job, lone = { ...p, parts: p.parts.filter(x => x.sku !== 'R1') }, [first] = fixtureProblems(lone); assert.match(first.text, /needs a valve behind the wall/); assert.equal(first.surface, 'shower-left-wall');
  const valve = p.things.find(t => t.kind === 'shower-valve')!, wide = { ...p, surfaces: p.surfaces.map(s => ({ ...s, openings: s.openings.map(o => o.id === `for-${valve.id}` ? { ...o, outline: o.outline.map(([x, y]): [number, number] => { const c = roundOf(o)!; return [c.at[0] + (x - c.at[0]) * 1.4, c.at[1] + (y - c.at[1]) * 1.4]; }) } : o) })) };
  assert.match(fixtureProblems(wide).map(x => x.text).join(), /its hole is drawn ≈ 4 29\/32 in wide, and the maker’s sheet asks for 3 in to 4 in/);
  // A ready door that fits no opening of this width is not put on the list by itself; one that somebody picks is, and it says so.
  const none = choose(shower({ width: inches(52) })), glass = none.lines.find(l => l.slot === 'shower-door')!; assert.equal(glass.product, null); assert.match(glass.check, /glass shop make it to measure\. The opening is about 51 1\/8 in/); assert.ok(!none.job.parts.some(x => x.fixture?.slot === 'shower-door')); assert.ok(!none.job.things.some(t => /^glass/.test(t.kind)));
  const door = glass.others.find(o => /door/i.test(o.name)) ?? glass.others[0], small = choose(shower({ width: inches(52) }), { picks: [{ slot: 'shower-door', product: door.product, item: door.item }] }); assert.match(small.lines.find(l => l.slot === 'shower-door')!.check, /fits openings from/); assert.match(fixtureProblems(small.job).map(x => x.text).join(), /and the one over the curb is about/);
  // The valve thrown off the buying list by hand leaves a job that can still be saved, and a picture without a product.
  const gone = readJob(writeJob({ ...p, parts: [] })); assert.deepEqual(fixtureProblems(gone), []);
});

test('a screen stays a screen, and linking a product does not make pictures out of date', () => {
  const open = shower({ curb: null }), with_ = { ...open, things: [newThing(open, 'glass', open.surfaces[0])] }, p = choose(with_), t = p.job.things.find(t => t.kind === 'glass')!;
  assert.equal(p.lines.find(l => l.slot === 'shower-door')!.item!.sku, 'G30'); near(t.size[0], inches(34));
  assert.equal(sceneMark(p.job), sceneMark({ ...p.job, things: p.job.things.map(({ part: _, ...x }) => x) }));
});

test('a file that states what fits without a proof is refused, and jobs of version 25 still open', () => {
  assert.deepEqual(faults(read).filter(x => !/no proof is for "(facts|size)"/.test(x)), []);
  const bad = structuredClone(read); bad.products[0].proof[0].for = ['sku']; assert.match(faults(bad).join('\n'), /a-trim: states fit but no proof/); assert.match(faults(bad).join('\n'), /a-trim: states goesWith/);
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v25.json', import.meta.url), 'utf8')); assert.equal(old.schemaVersion, 25); assert.deepEqual(readJob(JSON.stringify(old)), { ...old, schemaVersion: SCHEMA_VERSION });
});

test('in the real catalog every valve a trim needs is there, and a shower can be fitted in more than one metal', () => {
  const real = catalog(), ids = new Map(real.products.map(p => [p.id, p])), fixtures = real.products.filter((p): p is Product => !!p.fit || !!p.needs);
  assert.ok(fixtures.length > 20);
  for (const p of fixtures) for (const n of p.needs ?? []) assert.ok(ids.has(n), `${p.id} needs ${n}, which is not in the catalog`);
  for (const finish of ['chrome', 'nickel', 'black'] as const) { const p = chooseFixtures(shower(), real, wish({ finish })); for (const s of ['valve', 'rough-valve', 'shower-head']) assert.ok(p.lines.some(l => l.slot === s && (l.item || l.inBox)), `${finish}: ${s}`); assert.deepEqual(readJob(writeJob(p.job)), p.job); assert.equal(familyOf(p.lines[0].finish), finish); }
});

test('without a curb no ready glass goes on the list unasked, and one somebody picks says it is not drawn', () => {
  const bare = shower({ curb: null }), p = choose(bare, { add: ['shower-door'] }), line = p.lines.find(l => l.slot === 'shower-door')!;
  assert.equal(line.part, ''); assert.equal(line.product, null); assert.ok(line.others.length > 0); assert.ok(!p.job.parts.some(x => x.fixture?.slot === 'shower-door')); assert.match(p.notes.join(' '), /no curb to stand it on.*glass shop/);
  const own = choose(bare, { add: ['shower-door'], picks: [{ slot: 'shower-door', product: 'a-screen', item: 'G30' }] }); assert.match(own.lines.find(l => l.slot === 'shower-door')!.check, /on the list and not drawn/); assert.ok(own.job.parts.some(x => x.sku === 'G30'));
  // Over a curb nothing changes, and an opening no ready door fits is one for the glass shop.
  assert.match(choose(shower({ width: inches(40) }), {}).lines.find(l => l.slot === 'shower-door')!.check, /No ready glass in the catalog fits/);
});

test('a hand shower brings a diverter with its place and hole over the valve, and what feeds it goes when the hand shower goes', () => {
  const start = shower(), first = chooseFixtures(start, catalog(), wish({ add: ['hand-shower'] })), feeds = ['diverter', 'diverter-valve', 'elbow'], has = (job: Job) => feeds.filter(s => job.parts.some(p => p.fixture?.slot === s));
  assert.deepEqual(has(first.job), feeds);
  const mid = (kind: string) => { const x = first.job.things.find(x => x.kind === kind)!; return hole(first.job, `for-${x.id}`); }, valve = mid('shower-valve'), over = mid('diverter'); assert.equal(over.on, valve.on); assert.ok(Math.abs(over.at[0] - valve.at[0]) < inches(3.1) && over.at[1] - valve.at[1] > inches(5), JSON.stringify([over, valve]));
  assert.deepEqual(fixtureProblems(first.job).filter(p => /no place/.test(p.text)), []); assert.match(fixtureProblems({ ...first.job, things: first.job.things.filter(t => t.kind !== 'diverter') }).map(p => p.text).join(' '), /Linden.*no place on a wall|diverter.*no place on a wall/i);
  const again = startWish(first.job), less = chooseFixtures(first.job, catalog(), { ...again, without: ['hand-shower'] }); assert.deepEqual(has(less.job), []); assert.match(less.notes.join(' '), /left out with it.*still drawn/);
  // Somebody else brings the hand shower: asked for once more, they come back.
  const back = startWish(less.job); assert.deepEqual(has(chooseFixtures(less.job, catalog(), { ...back, add: [...back.add, 'diverter', 'elbow'], without: ['hand-shower'] }).job), feeds);
});

test('another wall for fittings that are drawn already is not taken in silence', () => {
  const job = choose(shower()).job, on = job.surfaces.find(s => s.openings.some(o => o.id.startsWith('for-')))!, other = job.surfaces.find(s => s.type === 'wall' && s.wet && s.id !== on.id && s.outline.length === on.outline.length && s.place.tiltDeg === 90 && /back|left|right/.test(s.id))!;
  const p = choose(job, { wall: other.id }); assert.match(p.warnings.join(' '), new RegExp(`Not moved to ${other.name}: .*shower valve trim on ${on.name}`)); assert.ok(!choose(job, { wall: on.id }).warnings.some(w => /Not moved/.test(w)));
  assert.throws(() => choose(job, { wall: 'nowhere' }), /There is no wet wall/);
});

test('the drain in a picture has the color of the cover on the buying list', () => {
  const part = (name: string) => ({ id: 'g', role: 'grate', product: '', name, count: 1 }) as unknown as Job['parts'][number], job = shower(), withCover = (name: string): Job => ({ ...job, parts: [part(name)] });
  assert.equal(coverColor({ ...job, parts: [] }), null); assert.equal(coverColor(withCover('KERDI-LINE TILE grate, Matte black')), null, 'tile lies in this one');
  const black = withCover('KERDI-LINE SOLID grate, 3/4 in frame, Matte black, 70-13/16 in'), steel = withCover('KERDI-LINE SOLID grate, 3/4 in frame, Brushed stainless steel, 70-13/16 in');
  assert.equal(coverColor(black), '#232425'); assert.notEqual(coverColor(steel), coverColor(black)); assert.notEqual(sceneMark(black), sceneMark(steel), 'a picture with the other cover is out of date');
});
