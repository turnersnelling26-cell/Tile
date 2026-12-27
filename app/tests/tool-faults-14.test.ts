// What fresh AIs ran into in trials up to 2026-12-27: a backsplash without its kitchen, presets across one another, a grab bar far from a new seat, a glass door before the tile, x that counts from another wall, and layers named after tile that is gone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob, writeJob, type Job, type Thing } from '../src/core/job.ts';
import { layersNamedNow } from '../src/core/staleName.ts';
import { startedJob } from '../src/core/starter.ts';
import { beginSession } from '../src/core/session.ts';
import { inches } from '../src/core/units.ts';
import { catalog } from '../server/catalog.ts';
import type { Client } from '../server/client.ts';
import type { Eyes } from '../server/eyes.ts';
import { makeTools } from '../server/tools.ts';

const kept = new Map<string, { text: string; rev: string }>(); let saves = 0, seen: Job | null = null, pictures = 0;
const client = { read: async (id: string) => kept.get(id)!, write: async (id: string, text: string) => { const rev = String(++saves); kept.set(id, { text, rev }); return { rev }; }, shared: async () => ({ text: null, rev: '' }), list: async () => [], versions: async () => [], setPicture: async () => { pictures++; } } as unknown as Client;
const eyes = { look: async (text: string) => { seen = readJob(text); return { jpeg: Buffer.from(''), failed: [] }; }, sheet: async () => Buffer.from('') } as unknown as Eyes;
const tools = makeTools({ client, eyes, open: () => {} }), job = () => readJob(kept.get('j')!.text);
const call = async (name: string, args: Record<string, unknown> = {}): Promise<string> => { const t = tools.find(t => t.name === name)!; return (await t.run(t.input.parse({ job: 'j', ...args }))).text; };
const begin = async (...spaces: Record<string, unknown>[]) => { kept.set('j', { text: writeJob(startedJob('j', 'J', 'in')), rev: '0' }); let said = ''; for (const s of spaces) said = await call('add_space', s); return said; };
const edit = (at: string, how: Record<string, unknown>) => call('edit_job', { changes: [{ at, ...how }] });
const of = (kind: Thing['kind'], j = job()) => j.things.filter(t => t.kind === kind), near = (a: number, b: number, why = '') => assert.ok(Math.abs(a - b) < 1, `${why}: ${a / 25.4} in, not ${b / 25.4} in`);
/** Two things cross when they take up the same place along the wall at the same height. */
const crossing = (all: Thing[]) => all.flatMap((a, i) => all.slice(i + 1).filter(b => a.at.x < b.at.x + b.size[0] - 1 && b.at.x < a.at.x + a.size[0] - 1 && a.at.z < b.at.z + b.size[2] - 1 && b.at.z < a.at.z + a.size[2] - 1).map(b => `${a.id} × ${b.id}`));
const splash = { kind: 'backsplash', width: '120 in', height: '18 in' }, range = { across: '40 in', width: '36 in', top: '30 in' }, shower = { kind: 'shower', width: '60 in', depth: '48 in' };

test('a backsplash with a range brings range, hood, cabinets and counter where the call has the range', async () => {
  const said = await begin({ space: { ...splash, range, kitchen: true } }), [cook] = of('range'), [hood] = of('hood'); assert.match(said, /Drawn for the pictures, not on any list: range 36 in wide, 40 in from the left end, hood 30 in over the counter, base cabinets/);
  near(cook.at.x, inches(40), 'range'); near(hood.at.x, inches(40), 'hood'); near(hood.at.z, inches(66), 'hood over the floor');
  assert.deepEqual(of('base-cabinets').map(t => [t.at.x, t.at.x + t.size[0]].map(n => Math.round(n / 25.4))), [[0, 40], [76, 120]]); assert.equal(of('box').length, 2); assert.equal(of('wall-cabinets').length, 2); for (const t of of('wall-cabinets')) near(t.at.z, inches(54), 'on the tile');
  assert.deepEqual(crossing(job().things), []);
  // The same rules as in a design session: sizes and heights are alike.
  const { job: talked } = beginSession(catalog(), { spot: 'backsplash', sizes: '10 feet long, 18 inches high, 36 inch range in the middle with a hood' }); for (const kind of ['range', 'hood', 'base-cabinets', 'wall-cabinets'] as const) { const [a] = of(kind), [b] = of(kind, talked); near(a.size[1], b.size[1], kind); near(a.size[2], b.size[2], kind); near(a.at.z, b.at.z, kind); }
});

test('what is not wanted stays away, windows stay free, and a turned wall takes its kitchen along', async () => {
  await begin({ space: { ...splash, range, kitchen: { hood: false, wall_cabinets: false } } }); assert.equal(of('hood').length + of('wall-cabinets').length, 0); assert.equal(of('range').length, 1);
  assert.match(await begin({ space: { ...splash, range } }), /undo, then this call again with "kitchen": true/); assert.equal(job().things.length, 0); assert.doesNotMatch(await begin({ space: { ...splash, range, kitchen: false } }), /kitchen/); assert.equal(job().things.length, 0); await begin({ space: splash }); assert.equal(job().things.length, 0, 'as before without a range');
  await begin({ space: { ...splash, kitchen: true, holes: [{ type: 'window', across: '50 in', up: '4 in', width: '20 in', height: '10 in' }] } }); assert.deepEqual(of('wall-cabinets').map(t => [t.at.x, t.at.x + t.size[0]].map(n => Math.round(n / 25.4))), [[0, 47], [73, 120]]);
  await begin({ place: { turnDeg: 90 }, space: { ...splash, range, kitchen: true } }); near(of('range')[0].at.y, inches(40)); assert.equal(of('range')[0].turnDeg, 90);
  const said = await begin({ space: { ...splash, range: { ...range, width: '18 in' }, kitchen: true } }); assert.match(said, /No range or hood is drawn: the higher tile is only 18 in wide/);
  // Another wall afterwards: its things get ids of their own, and the answer names those.
  const two = await call('add_space', { name: 'Bar', space: { ...splash, range, kitchen: true } }); assert.equal(new Set(job().things.map(t => t.id)).size, job().things.length); for (const id of /ids ([^.]*)\./.exec(two)![1].split(', ')) assert.ok(job().things.some(t => t.id === id), id);
});

test('in a room the whole kitchen stands at its wall, once', async () => {
  await begin({ space: { kind: 'room', width: '12 ft', depth: '10 ft' } }, { in: { floor: 'room-floor', wall: 'back' }, space: { ...splash, range } }); assert.equal(of('range').length, 1); assert.equal(of('hood').length, 1); near(of('hood')[0].at.x, of('range')[0].at.x); assert.deepEqual(crossing(job().things), []);
  await begin({ space: { kind: 'room', width: '12 ft', depth: '10 ft' } }, { in: { floor: 'room-floor', wall: 'back', draw: false }, space: { ...splash, range } }); assert.equal(job().things.length, 0);
});

test('range and cabinets from presets go where they belong on a wall that is drawn', async () => {
  await begin({ space: { ...splash, range, kitchen: false } }); const wall = job().surfaces[0].id, add = (preset: string, more = {}) => edit('things', { add: { preset, surface: wall, ...more } });
  for (const p of ['range', 'hood', 'base-cabinets', 'base-cabinets', 'counter', 'wall-cabinets', 'wall-cabinets']) await add(p);
  near(of('range')[0].at.x, inches(43), 'in the middle of the higher tile'); near(of('hood')[0].at.x, inches(43)); near(of('hood')[0].at.z, inches(66)); assert.deepEqual(crossing(job().things), []);
  for (const t of of('wall-cabinets')) assert.ok(t.at.x + t.size[0] <= inches(40) + 1 || t.at.x >= inches(76) - 1, 'not over the higher tile');
  // A size of one's own is set in the middle, not begun where the usual one would.
  await begin({ space: splash }); await add('base-cabinets', { size: ['100 in', '24 in', '34.5 in'] }); near(of('base-cabinets')[0].at.x, inches(10)); near(of('base-cabinets')[0].size[2], inches(34.5));
});

test('a grab bar far from a new seat is not moved, and the answer has the call that moves it', async () => {
  await begin({ space: shower }); await call('choose_fixtures', { add: ['grab-bar'] }); const bar = () => job().things.find(t => job().parts.some(p => p.id === t.part && p.fixture?.slot === 'grab-bar'))!;
  await edit(`things/${bar().id}`, { set: { at: { x: '6 in' } } }); const at = bar().at, said = await call('seat_or_shelf', { add: 'bench', surface: 'shower-right-wall' }); assert.deepEqual(bar().at, at);
  const asked = /GRAB BAR NOT MOVED: .* edit_job with (\{.*\})\. The solid wood/.exec(said); assert.ok(asked, said); await call('edit_job', JSON.parse(asked[1])); assert.ok(bar().at.x > at.x + inches(12));
  assert.doesNotMatch(await call('seat_or_shelf', { change: 'shower-bench-seat', up: '19 in' }), /GRAB BAR NOT MOVED/, 'it hangs beside the seat now');
});

test('one picture without the glass, and a drawn door that choose_fixtures leaves standing is named with its call', async () => {
  await begin({ space: shower }); await call('choose_fixtures'); const glass = (j: Job) => j.things.filter(t => /^glass/.test(t.kind)).length; assert.equal(glass(job()), 1);
  const before = kept.get('j')!.text; pictures = 0; assert.match(await call('look', { leave_out: ['glass'] }), /Left out of this picture only: glass/); assert.equal(glass(seen!), 0); assert.equal(kept.get('j')!.text, before); assert.equal(pictures, 0, 'not the picture of the start page');
  await assert.rejects(call('look', { leave_out: ['door'] }), /there is no “door”.*Say "glass"/s); await assert.rejects(call('look', { what: 'picture', keep: true, leave_out: ['glass'] }), /only for looking/);
  await call('look', {}); assert.equal(glass(seen!), 1);
  // Its product went off the list by hand: the door that was drawn for it goes all the same.
  const part = job().parts.find(p => p.fixture?.slot === 'shower-door')!; await edit(`parts/${part.id}`, { remove: true }); await call('choose_fixtures', { leave_out: ['shower-door'] }); assert.equal(glass(job()), 0);
  await edit('things', { add: { preset: 'glass-door', name: 'Old door' } }); const said = await call('choose_fixtures', { leave_out: ['shower-door'] }), asked = /STILL DRAWN: Old door .*edit_job with (\{.*\})\. For one picture/.exec(said); assert.ok(asked, said); assert.equal(glass(job()), 1); await call('edit_job', JSON.parse(asked[1])); assert.equal(glass(job()), 0);
});

test('when a composed wall is taken out, the answers say where x counts from', async () => {
  const walls = ['shower-left-wall', 'shower-back-wall', 'shower-right-wall']; await begin({ space: shower }); await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6' });
  assert.match(await call('compose', { surfaces: walls, tiles: { a: 'white-gloss-3x6' }, paint: [{ tiles: ['a'] }] }), /x runs on from wall to wall: shower-left-wall 0 to 5\d(\.\d+)?, shower-back-wall 5/);
  assert.match(await edit(`surfaces/${walls[0]}`, { remove: true }), /x is counted from the first wall that is left \(shower-back-wall\): shower-back-wall from x 5\d(\.\d+)? to 0, shower-right-wall from x/);
  assert.match(await call('compose', { again: true }), /shower-back-wall 0 to 60/); await edit(`surfaces/${walls[2]}`, { remove: true }); assert.match(await call('compose', { again: true }), /x 0 is the left end of shower-back-wall\./);
});

test('a layer is not called after a tile that is gone; other names stay', async () => {
  await begin({ space: shower }); const on = ['shower-back-wall'], zellige = (item: string) => ({ product: 'marazzi-zellige-neo-handcrafted-glossy', item: `${item} 3 x 12 Handcrafted` }); await call('lay_tile', { surfaces: on, tile: zellige('ZL01') });
  const name = () => job().layers[0].name, id = job().layers[0].id; await edit(`layers/${id}`, { set: { name: 'Turchese field' } }); await call('change_look', { surface: on[0], tile: zellige('ZL02') }); assert.doesNotMatch(name(), /Turchese/); assert.match(name(), /Salvia/);
  await edit(`layers/${id}`, { set: { name: 'The quiet wall' } }); await call('change_look', { surface: on[0], tile: zellige('ZL01') }); assert.equal(name(), 'The quiet wall');
  // Named after a tile that only some of its tiles had, or after a neighbor: `namedNow` does not see that.
  const now = job(), was: Job = { ...now, materials: [...now.materials, { ...now.materials.find(m => m.id === 'marazzi-zl01-3-x-12-handcrafted')!, id: 'gone', name: 'Constellaire, Notturno, 8 x 8' }], layers: now.layers.map(l => ({ ...l, name: 'Field tile, above Notturno' })) }, after = layersNamedNow(was, { ...was, materials: now.materials }); assert.match(after.layers[0].name, /Turchese/); assert.equal(layersNamedNow(was, was), was);
});

test('price_job without any price points to rough_price', async () => {
  await begin({ space: shower }); await call('lay_tile', { surfaces: ['shower-back-wall'], tile: 'white-gloss-3x6' }); assert.match(await call('price_job'), /No total yet.*rough_price/);
});
