// The accessible bathroom against sizes worked out by hand: tile and mortar are 7/16 in thick on every surface.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ACCESS_KINDS, accessOf, sectionUrl, STEEPEST, type Access, type AccessKind } from '../src/core/access.ts';
import { BLOCKING_NOTE, grabBars } from '../src/core/blocking.ts';
import { glassOpenings, withGlass } from '../src/core/glassOrder.ts';
import { readJob, SCHEMA_VERSION, writeJob, type Job, type Part, type Surface } from '../src/core/job.ts';
import { buildShower, newShower, type Shower } from '../src/core/shower.ts';
import { buildSpace, newShape, type Room } from '../src/core/spaces.ts';
import { newField, newJob } from '../src/core/starter.ts';
import { faceOf, newThing, type Preset } from '../src/core/things.ts';
import { inches } from '../src/core/units.ts';
import { accessHtml, accessSection } from '../src/install/accessSheet.ts';
import { PHRASES } from '../src/install/phrases.ts';
import { PHRASES_ACCESS } from '../src/install/phrasesAccess.ts';
import { PHRASES_FLOOR } from '../src/install/phrasesFloor.ts';
import { PHRASES_GLASS } from '../src/install/phrasesGlass.ts';
import { PHRASES_PANELS } from '../src/install/phrasesPanels.ts';
import { speak } from '../src/install/spanish.ts';
import { accessChanges, accessSaid, withAccess } from '../server/accessTools.ts';

const T = 7 / 16, sample = (name: string) => readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8'), near = (mm: number, want: number) => assert.ok(Math.abs(mm / 25.4 - want) < 0.02, `${mm / 25.4}, not ${want}`);
function made(more: Partial<Shower> = {}, others: Surface[] = []): Job {
  const { surfaces, problems } = buildShower({ ...newShower('in', 2), ...more }); assert.deepEqual(problems, []);
  const start = newJob('access', 'Access', 'in'), tile = start.materials.find(m => m.type === 'tile')!.id, grout = start.materials.find(m => m.type === 'grout')!.id, all = [...surfaces, ...others];
  const job: Job = { ...start, surfaces: all, layers: all.filter(s => !s.name.endsWith('drain')).map((s, i) => newField(`l${i}`, 'Field tile', s.id, tile, grout)) }; near(faceOf(job, job.surfaces.find(s => s.type === 'wall')!), T); return job;
}
const wall = (job: Job, name: string) => job.surfaces.find(s => s.name === `Shower ${name}`)!, line = (a: Access, id: string) => { const l = a.lines.find(l => l.id === id); assert.ok(l, `${id} in ${a.lines.map(l => l.id).join(', ')}`); return l; };
/** A thing on a wall with its middle this high over the floor line, and `along` from the left end of the wall (in). */
function hang(job: Job, preset: Preset, on: string, middle: number, along?: number, wide?: number): Job {
  const s = wall(job, on), t = newThing(job, preset, s); if (wide) t.size = [inches(wide), t.size[1], t.size[2]];
  const a = s.place.turnDeg * Math.PI / 180, x = inches(along ?? 0) - t.size[0] / 2; if (along !== undefined) t.at = { x: s.place.x + Math.cos(a) * x + (t.at.x - s.place.x) * Math.abs(Math.sin(a)), y: s.place.y + Math.sin(a) * x + (t.at.y - s.place.y) * Math.abs(Math.cos(a)), z: 0 };
  t.at = { ...t.at, z: inches(middle) - t.size[2] / 2 }; return { ...job, things: [...job.things, t] };
}
/** The same for a grab bar of the buying list. */
function bar(job: Job, on: string, middle: number, along: number, wide: number): Job {
  const id = `bar-${job.parts.length}`, part = { id, name: `Grab bar ${wide} in`, maker: '', sku: null, unit: 'piece', count: 1, price: null, note: '', source: '', verified: false, role: 'fixture', product: 'x', fixture: { slot: 'grab-bar', finish: 'Chrome', body: null, hole: null, plate: null, depth: null, notes: '' } } as unknown as Part, next = hang(job, 'towel-bar', on, middle, along, wide);
  return { ...next, parts: [...next.parts, part], things: next.things.map((t, i, all) => i === all.length - 1 ? { ...t, part: id } : t) };
}

test('a curbed shower of 60 x 36 in, tiled, is no roll-in shower, and every lack has its size', () => {
  const job = made(), a = accessOf(job, 'roll-in'), size = line(a, 'size');
  assert.equal(size.state, 'not'); assert.match(size.here, /^59 1\/8 in wide/); assert.match(size.fix, /^Make it 7\/8 in wider\. Tile and mortar take 7\/8 in of the width/); assert.equal(size.sections[0], '608.2.2');
  assert.equal(line(a, 'entry').state, 'not'); assert.match(line(a, 'entry').fix, /7\/8 in too narrow/);
  // The curb is 4 in high, rises 2% of 5 in outwards, and has 7/16 in of tile on it, as the shower floor has too.
  const step = line(a, 'threshold'); assert.equal(step.state, 'not'); assert.match(step.here, /4 1\/8 in over the shower floor; the floor outside is not drawn/); assert.match(step.fix, /3 5\/8 in of it/);
  for (const id of ['bar-left', 'bar-back', 'bar-right', 'controls', 'wood', 'before', 'floor']) assert.equal(line(a, id).state, 'open', id);
  assert.deepEqual(a.lines.map(l => l.state), a.lines.map(l => l.state).toSorted((p, q) => ['not', 'open', 'fits'].indexOf(p) - ['not', 'open', 'fits'].indexOf(q)));
});

test('a transfer shower that is built for its finished size fits, line by line', () => {
  // 36 in between the finished walls, and as deep from the finished back wall to the edge of the floor; the seat on the left wall, 15 1/2 in deep to its bare front.
  let job = made({ width: inches(36 + 2 * T), depth: inches(36 + T), curb: null, drain: { type: 'linear', along: 'back', length: inches(18), width: inches(2.5) }, bench: { along: 'left', depth: inches(15.5), height: inches(17.5) } });
  job = hang(job, 'shower-valve', 'right wall', 44, 22); job = hang(job, 'hand-shower', 'right wall', 56, 30);
  // Along the right wall from its left end, which is the back corner.
  job = bar(job, 'right wall', 34, 18, 32); job = bar(job, 'back wall', 34, 36 + 2 * T - 11, 20); assert.equal(grabBars(job).length, 2); job = { ...job, notes: `${BLOCKING_NOTE}: in, both walls` };
  const a = accessOf(job, 'transfer'), of = (id: string) => line(a, id);
  for (const id of ['size', 'entry', 'slope', 'seat', 'control-shower-valve', 'hand', 'bar-right', 'bar-back', 'wood']) assert.equal(of(id).state, 'fits', `${id}: ${of(id).here} ${of(id).fix}`);
  assert.equal(of('threshold').state, 'open'); assert.match(of('seat').here, /15 1\/2 in deep/);
  // The same seat makes a roll-in shower fail: it does not fold.
  assert.equal(line(accessOf(job, 'roll-in'), 'seat').state, 'not');
});

test('a bar, a valve and a hand shower at the wrong height say how far they have to go', () => {
  let job = made({ curb: null, width: inches(60 + 2 * T), depth: inches(40) }); assert.equal(line(accessOf(job, 'roll-in'), 'size').state, 'fits'); assert.equal(line(accessOf(job, 'roll-in'), 'entry').state, 'fits');
  job = bar(job, 'back wall', 40, 30 + T, 36); const t = job.things[0], floor = accessOf(job, 'roll-in'), l = line(floor, 'bar-back');
  assert.equal(l.state, 'not'); assert.match(l.fix, /^Lower it by /); assert.match(l.fix, /stops 12 in from Shower left wall: go 6 in nearer/); assert.match(l.tool, /"at":"things\/towel-bar"/);
  // Put where the answer says, its height is right.
  const at = JSON.parse(/"at":(\{[^}]*\})/.exec(l.tool)![1]), moved = { ...job, things: job.things.map(x => x === t ? { ...x, at } : x) }; assert.doesNotMatch(line(accessOf(moved, 'roll-in'), 'bar-back').fix, /Lower|Raise/);
  const high = accessOf(hang(job, 'shower-valve', 'right wall', 60), 'roll-in'); assert.equal(line(high, 'control-shower-valve').state, 'not');
  // A second bar is a second piece of the same one; and what stands where a control would go is named.
  assert.match(line(floor, 'bar-left').tool, /"at":"parts\/bar-\d+","set":\{"count":2\}/); const two = accessOf(hang(hang(job, 'shower-valve', 'right wall', 46), 'diverter', 'right wall', 56), 'roll-in'); assert.match(line(two, 'control-diverter').fix, /At that height Shower valve is in its way: put them side by side\./);
  const fixed = accessOf(hang(job, 'shower-head', 'right wall', 78), 'roll-in'); assert.equal(line(fixed, 'hand').state, 'not'); assert.match(line(fixed, 'hand').here, /Only a fixed/);
});

test('a drain in the middle makes the short sides steeper than 1:48; 1/4 in in a foot is just the limit', () => {
  assert.ok(Math.abs(STEEPEST - 0.25 / 12 * 100) < 1e-9);
  const a = accessOf(made({ curb: null, drain: { type: 'point', fromLeft: inches(30), fromBack: inches(18), size: inches(4) } }), 'roll-in'), s = line(a, 'slope'); assert.equal(s.state, 'not'); assert.match(s.fix, /linear drain/); assert.match(s.fix, /ask the inspector/);
  assert.equal(line(accessOf(made({ fall: 0.25 / 12 * 100 }), 'roll-in'), 'slope').state, 'fits'); assert.equal(line(accessOf(made({ fall: 2.2 }), 'roll-in'), 'slope').state, 'not');
});

test('glass takes from the entry, and a door has to be measured open', () => {
  const job = made({ curb: null, width: inches(66), depth: inches(40) }), all = glassOpenings(job); assert.ok(typeof all !== 'string');
  const with1 = (p: Parameters<typeof withGlass>[2]): Job => ({ ...job, ...withGlass(job, all[0], p) });
  const screen = accessOf(with1({ use: 'fixed', pane: inches(30), from: 0 }), 'alternate'); assert.equal(line(screen, 'entry').state, 'not'); assert.match(line(screen, 'entry').here, /35 1\/8 in stays open/);
  // The way in is at the right end, so the bars go on the back wall and the left one.
  assert.ok(line(screen, 'bar-left')); assert.ok(!screen.lines.some(l => l.id === 'bar-right'));
  assert.equal(line(accessOf(with1({ use: 'door', pane: inches(38), from: 0 }), 'alternate'), 'entry').state, 'open'); assert.equal(line(accessOf(with1({ use: 'door', pane: inches(28), from: 0 }), 'alternate'), 'entry').state, 'not');
});

test('the bathroom: room to turn, the way before the shower, toilet, vanity and door', () => {
  const shape = newShape('room', 'in') as Room, floorOf = (w: number, d: number) => buildSpace({ name: 'Bath', place: { x: 0, y: -inches(36), z: 0, turnDeg: 0 }, shape: { ...shape, width: inches(w), depth: inches(d) } }).surfaces.filter(s => s.type === 'floor');
  const big = made({ curb: null }, floorOf(90, 70)), a = accessOf(big, 'roll-in'); assert.equal(line(a, 'turn').state, 'fits'); assert.equal(line(a, 'before').state, 'fits', line(a, 'before').here);
  const tight = accessOf(made({ curb: null }, floorOf(60, 50)), 'roll-in'); assert.equal(line(tight, 'turn').state, 'not'); assert.match(line(tight, 'turn').here, /about 50 in/);
  const f = big.surfaces.find(s => s.name.startsWith('Bath'))!, toilet = { ...newThing(big, 'toilet', f), at: { x: inches(27), y: -inches(106), z: 0 }, turnDeg: 180 };
  // The middle of a toilet 15 in wide, that starts 12 in from the wall, is 19 1/2 in away from it.
  const t = accessOf({ ...big, things: [toilet, { ...newThing(big, 'vanity', f), at: { x: inches(50), y: -inches(36) - inches(22), z: 0 }, turnDeg: 0 }] }, 'roll-in'), l = line(t, 'toilet-toilet'); assert.equal(l.state, 'not'); assert.match(l.here, /19 1\/2 in/); assert.match(l.fix, /1 1\/2 in towards/);
  assert.equal(line(t, 'before').state, 'not'); assert.match(line(t, 'before').here, /Vanity with basin and faucet stands in it/); assert.equal(t.lines.find(l => l.id.startsWith('knees-'))!.state, 'open');
  const door = (width: number, open: boolean, lower: number | null) => ({ ...big, surfaces: big.surfaces.map(s => s === f ? { ...s, edges: [{ opening: null, side: 0, against: false, laps: null, sealant: null, strips: [], free: false, doors: [{ id: 'd', name: 'Door 1', from: inches(20), width: inches(width), next: 'wood' as const, lower: lower === null ? null : inches(lower), profile: null, plain: false, open }] }] } : s) }) as Job;
  const d = (j: Job, id: string) => line(accessOf(j, 'roll-in'), id).state; assert.equal(d(door(30, false, 0), 'door-d'), 'not'); assert.equal(d(door(34, false, 0), 'door-d'), 'open'); assert.equal(d(door(34, true, 0), 'door-d'), 'fits'); assert.equal(d(door(34, true, 0.75), 'sill-d'), 'not'); assert.equal(d(door(34, true, 0.375), 'sill-d'), 'fits'); assert.equal(d(door(34, true, null), 'sill-d'), 'open');
});

test('the kind is kept in the job, older jobs have none, and its sheet is only there when asked for', () => {
  const old = readJob(sample('walk-in-shower').replace(/"schemaVersion": \d+/, '"schemaVersion": 56')); assert.equal(old.schemaVersion, SCHEMA_VERSION); assert.equal(old.access, undefined); assert.equal(accessSection(old), '');
  const job = readJob(writeJob(withAccess(old, { shower: 'alternate' }))); assert.equal(job.access, 'alternate'); assert.match(accessSection(job), /data-access-sheet/); assert.throws(() => readJob(writeJob({ ...job, access: 'other' as AccessKind })));
  assert.equal(withAccess(old, {}), old); assert.ok('access' in withAccess(old, { on: true })); assert.ok(!('access' in withAccess(job, { on: false }))); assert.throws(() => accessChanges({ on: false, shower: 'transfer' }), /leave “shower” out/); assert.throws(() => accessChanges({ try: 'transfer', on: true }), /alone/);
  const said = accessSaid(job); assert.match(said, /Kept in the job/); assert.match(said, /SAY THIS TO THE USER\n- These limits are from the 2010 ADA Standards/); assert.match(accessSaid(old), /nothing is kept/); assert.match(accessSaid(old, { try: 'transfer' }), /Only tried/);
  assert.equal(sectionUrl('608.2.1'), 'https://www.access-board.gov/ada/#ada-608_2_1');
});

test('the sheet is whole in Spanish, with every number as it was, in inches and millimetres', () => {
  const lines = `${PHRASES}${PHRASES_ACCESS}${PHRASES_FLOOR}${PHRASES_GLASS}${PHRASES_PANELS}`.split('\n').filter(l => l.trim()), seen = new Set<string>();
  for (const l of lines) { const [a, b, more] = l.split(' → '); assert.ok(b && !more, l); for (const c of '#@*~') assert.equal(a.split(c).length, b.split(c).length, l); assert.ok(!seen.has(a), `twice: ${a}`); seen.add(a); }
  const words = (html: string) => html.replace(/<style>.*?<\/style>/gs, '').replace(/<p class="bad" data-spanish="">.*?<\/p>/s, '').split(/<[^>]*>/), numbers = (s: string) => (s.match(/\d+(?:[.,/]\d+)*/g) ?? []).sort();
  for (const name of ['walk-in-shower', 'corner-shower', 'marble-bathroom', 'kitchen-backsplash']) for (const access of Object.keys(ACCESS_KINDS) as AccessKind[]) for (const units of ['in', 'mm'] as const) {
    const job: Job = { ...readJob(sample(name)), access, units }, en = accessHtml(job, 'December 26, 2026'), { html, left } = speak(en, job, 'es'); assert.deepEqual(left, [], `${name} ${access}`);
    const [a, b] = [words(en), words(html)]; assert.equal(a.length, b.length); a.forEach((x, i) => assert.deepEqual(numbers(b[i]), numbers(x), `${x}\n${b[i]}`));
  }
});
