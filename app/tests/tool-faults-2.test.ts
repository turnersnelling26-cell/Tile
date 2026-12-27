// What AI designers met when they composed whole rooms from real tile: floors that came out mirrored, cuts nobody mentioned, wall tile on a curb, a recipe with a wall that is gone, grout asked for in plain words, a room added twice, lamps refused field by field.
import test from 'node:test';
import assert from 'node:assert/strict';
import { suitability, wallTileUnderfoot } from '../src/core/checks.ts';
import { recompose } from '../src/core/compose.ts';
import { findings } from '../src/core/findings.ts';
import { bounds, type Point } from '../src/core/geometry.ts';
import { readJob, withoutSurface, writeJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { startedJob } from '../src/core/starter.ts';
import { toRoom } from '../src/core/surface.ts';
import { colorGap, lab } from '../src/core/wear.ts';
import { wayIn, waysSaid } from '../src/core/wayIn.ts';
import type { Client } from '../server/client.ts';
import type { Eyes } from '../server/eyes.ts';
import { catalog } from '../server/catalog.ts';
import { makeTools } from '../server/tools.ts';

/** The tools as a program meets them, on jobs that are only kept in memory. */
const kept = new Map<string, { text: string; rev: string }>(); let saves = 0;
const client = { read: async (id: string) => kept.get(id)!, write: async (id: string, text: string) => { const rev = String(++saves); kept.set(id, { text, rev }); return { rev }; }, shared: async () => ({ text: null, rev: '' }), list: async () => [] } as unknown as Client;
const tools = makeTools({ client, eyes: {} as Eyes, open: () => {} }), job = () => readJob(kept.get('j')!.text), fresh = () => { kept.set('j', { text: writeJob(startedJob('j', 'J', 'in')), rev: '0' }); };
const call = async (name: string, args: Record<string, unknown>): Promise<string> => { const t = tools.find(t => t.name === name)!; return (await t.run(t.input.parse({ ...name === 'find_products' ? {} : { job: 'j' }, ...args }))).text; };
const shower = (more = {}) => call('add_space', { space: { kind: 'shower', width: '60 in', depth: '36 in', drain: { type: 'linear' }, ...more } });
const Z = (name: string) => ({ product: 'marazzi-zellige-neo-handcrafted-glossy', item: `${name}, 3 x 12` }), HEX = { product: 'marazzi-moroccan-concrete-matte-hexagon', item: 'MC54 1.5' }, grouts = () => { const j = job(), l = j.layers.findLast((l): l is FieldLayer => l.type === 'field')!; return { tile: j.materials.find(m => m.id === l.material)!, grout: j.materials.find(m => m.id === l.grout)!, product: catalog().products.find(p => p.id === j.materials.find(m => m.id === l.grout)!.product) }; };

/** Whether the words are true: the point one steps to when going the way of `right` lies to the right of someone who walks in. Worked out in the room, apart from how wayIn.ts does it. */
function trueToRoom(j: Job, id: string, into: Point) {
  const s = j.surfaces.find(s => s.id === id)!, b = bounds([s.outline]), said = waysSaid(j, s), at = (p: Point) => { const [x, y] = toRoom(s, p); return [x, y] as Point; }, step = (how: string): Point => ({ x: [1, 0], 'w - x': [-1, 0], y: [0, 1], 'h - y': [0, -1] })[how] as Point, mid: Point = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
  const way = (how: string) => { const [p, q] = [at(mid), at([mid[0] + step(how)[0], mid[1] + step(how)[1]])]; return [q[0] - p[0], q[1] - p[1]]; }, right = way(said.right!), deep = way(said.deep!);
  assert.ok(right[0] * into[1] - right[1] * into[0] > 0.99, `${id}: ${said.right} from left to right`); assert.ok(deep[0] * into[0] + deep[1] * into[1] > 0.99, `${id}: ${said.deep} inward`); return said;
}
test('a composition on a floor says which way x and y run for the one who comes in', async () => {
  fresh(); await shower(); assert.equal(trueToRoom(job(), 'shower-floor', [0, 1]).right, 'w - x');
  await call('lay_tile', { surfaces: ['shower-floor'], tile: HEX }); const own = grouts().tile.id;
  const text = await call('compose', { surfaces: ['shower-floor'], paint: [{ tiles: [own] }] }); assert.match(text, /Shower floor: x runs from the right to the left, y from the far end toward the entrance, as you step in over the curb\. .*count w - x from the left to the right and h - y from the entrance inward/);
  for (const along of ['front', 'left', 'right']) { fresh(); await shower({ drain: { type: 'linear', along } }); trueToRoom(job(), 'shower-floor', [0, 1]); }
  fresh(); await shower({ curb: null }); assert.equal(wayIn(job(), job().surfaces[0]).by, 'wall'); trueToRoom(job(), 'shower-floor', [0, 1]);
  for (const [wall, into] of [['front', [0, 1]], ['back', [0, -1]], ['left', [1, 0]], ['right', [-1, 0]]] as [string, Point][]) {
    fresh(); await call('add_space', { space: { kind: 'room', width: '8 ft', depth: '6 ft', holes: [{ wall, type: 'door', across: '20 in', up: 0, width: '30 in', height: '80 in' }] } }); trueToRoom(job(), 'room-floor', into);
  }
  fresh(); await call('add_space', { space: { kind: 'room', width: '8 ft', depth: '6 ft' } }); await call('lay_tile', { surfaces: ['room-floor'], tile: HEX });
  assert.match(await call('compose', { surfaces: ['room-floor'], paint: [{ tiles: [grouts().tile.id] }] }), /Room floor: x runs from the left to the right, y from the entrance inward, as you stand at its front \(no doorway is drawn in this floor\)\.\n/);
});

const niche = { wall: 'back', across: '20 in', up: '42 in', width: '14 in', height: '13 in', depth: '3 1/2 in' };
test('fit_niches says what hexagons are cut to round a niche, and stays silent where bricks end at the joints', async () => {
  fresh(); await shower({ niches: [niche] }); const hex = await call('lay_tile', { surfaces: ['shower-back-wall'], tile: { product: 'daltile-scrapbook-matte-hexagon', item: 'SB30HEX89MT' }, fit_niches: true });
  assert.match(hex, /in shower-back-wall ends at no joint of this hexagon, whatever its size.*tile is cut all round it \(.*\)\. The narrowest is 1 13\/16 in: move_tile/);
  fresh(); await shower({ niches: [niche] }); const brick = await call('lay_tile', { surfaces: ['shower-back-wall'], tile: Z('Gesso'), pattern: 'grid', fit_niches: true }); assert.match(brick, /at the joints/); assert.doesNotMatch(brick, /ends at no joint/);
});

test('tile for walls only is a problem on a curb and a bench, with what to do', async () => {
  fresh(); await shower({ bench: { along: 'left', depth: '14 in', height: '18 in' }, niches: [niche] }); await call('lay_tile', { surfaces: ['shower-curb-inside', 'shower-curb-top', 'shower-bench-seat', 'shower-niche-sill'], tile: Z('Petrolio') });
  const [found] = wallTileUnderfoot(job()); assert.deepEqual(found.on.map(s => s.id).sort(), ['shower-bench-seat', 'shower-curb-top']);
  const top = job().surfaces.find(s => s.id === 'shower-curb-top')!; assert.ok(findings(job(), top).wrong.some(t => /not suitable for floors/.test(t))); assert.ok(!suitability(job(), 'shower-curb-inside').some(s => /floors/.test(s.text))); assert.ok(!suitability(job(), 'shower-niche-sill').some(s => /floors/.test(s.text)), 'nobody steps on the sill of a niche');
  assert.match(await call('check_job', {}), /WHAT TO DO: .*for walls only, and one steps or sits on .*shower-curb-top.*find_products with "suits": \["wet", "floors"\]/);
  await call('lay_tile', { surfaces: ['shower-floor'], tile: HEX }); assert.match(await call('check_job', {}), /Lay the tile of the shower floor there: lay_tile with \{"surfaces": \[[^\]]*"shower-curb-top"/);
  await call('lay_tile', { surfaces: ['shower-curb-top', 'shower-bench-seat'], tile: job().layers.filter((l): l is FieldLayer => l.type === 'field').find(l => l.surface === 'shower-floor')!.material });
  assert.doesNotMatch(await call('check_job', {}), /WHAT TO DO/);
});

test('a wall taken out leaves the recipe of the composition too', async () => {
  fresh(); await shower({ niches: [niche] }); const walls = ['shower-left-wall', 'shower-back-wall', 'shower-right-wall']; await call('lay_tile', { surfaces: 'walls', tile: Z('Petrolio') });
  await call('compose', { surfaces: walls, with: ['shower-niche-back'], tiles: { deep: Z('Petrolio'), pale: Z('Gesso') }, paint: [{ tiles: ['deep', 'pale'], tone: 'y / h' }] }); const before = job();
  const said = await call('edit_job', { changes: [{ at: 'surfaces/shower-left-wall', remove: true }] }); assert.match(said, /shower-left-wall belonged to a composition, which now goes over what is left of it \(shower-back-wall, shower-right-wall\)/);
  assert.deepEqual(job().composed![0].surfaces, walls.slice(1)); const again = await call('compose', { again: true }); assert.match(again, /^Composed over/); assert.doesNotMatch(again, /left-wall/); assert.match(await call('compose', { surfaces: walls.slice(1), paint: [{ tiles: ['pale'] }] }), /100%/);
  // A job that was saved before recipes were cleared.
  const old = readJob(writeJob({ ...before, surfaces: before.surfaces.filter(s => s.id !== walls[0]), layers: before.layers.filter(l => l.surface !== walls[0]) })); kept.set('j', { text: writeJob(old), rev: 'old' }); assert.throws(() => recompose(old), /no longer in the job/);
  assert.match(await call('compose', { again: true }), /shower-left-wall: no longer in the job, so left out/); assert.deepEqual(job().composed![0].surfaces, walls.slice(1));
  assert.equal(walls.reduce((j, id) => ({ ...j, ...withoutSurface(j, id) }), before).composed, undefined, 'nothing is left of it');
});

test('plain words find a real grout that goes with the tile', async () => {
  const lay = async (tile: unknown, grout: unknown) => { fresh(); await shower(); const text = await call('lay_tile', { surfaces: ['shower-back-wall'], tile, grout }); return { text, ...grouts() }; }, tint = (hex: string) => Math.hypot(...lab(hex).slice(1));
  const sage = await lay(Z('Gesso'), 'sage'); assert.match(sage.text, /No grout is sage by name; this one comes nearest/); assert.ok(sage.grout.product); assert.ok(colorGap(sage.grout.color, '#9fae96') < 14, sage.grout.color);
  for (const look of [undefined, 'soft', 'strong']) { const { grout, product } = await lay(Z('Gesso'), { ...look ? { look } : {}, words: 'epoxy' }); assert.equal(product!.kind, 'epoxy-grout'); assert.ok(tint(grout.color) < 12, `${look}: ${grout.name} ${grout.color}`); }
  const teal = await lay(Z('Petrolio'), 'epoxy'); assert.equal(teal.product!.kind, 'epoxy-grout'); assert.ok(colorGap(teal.grout.color, teal.tile.color) < 20, teal.grout.color);
  for (const [name, wish] of [['Gesso', 'warm'], ['Argilla', { look: 'warm' }], ['Petrolio', { look: 'soft', words: 'warm' }]] as const) { const { grout } = await lay(Z(name), wish), [l, , b] = lab(grout.color); assert.ok(l > 54 && b > 0 && tint(grout.color) < 17, `${name}: ${grout.name} ${grout.color}`); }
  assert.match(await call('find_products', { grout: 'sage epoxy' }), /^No grout is sage by name\. Nearest to it: /); await assert.rejects(lay(Z('Gesso'), 'grout-gray'), /“grout-gray” is not a grout of this job\. There are: grout-white/); await assert.rejects(lay(Z('Gesso'), { look: 'soft', words: 'zebra' }), /fits “zebra”/);
  fresh(); await shower(); await call('lay_tile', { surfaces: ['shower-back-wall'], tile: Z('Gesso') }); await call('change_look', { surface: 'shower-back-wall', grout: 'warm' }); assert.ok(grouts().grout.product);
});

test('a series says where it may lie and how thick it is, in short', async () => {
  assert.match(await call('find_products', { tones: 'zellige neo 3 x 12' }), /10 colors, dark to light\. For wet walls, NOT floors; 5\/16 in thick\n/); assert.match(await call('find_products', { tones: 'keystones 2 hexagon' }), /For wet walls, floors, shower floors; 1\/4 in thick\n/);
});

test('the same room is not added twice in one place', async () => {
  const room = (more = {}) => call('add_space', { space: { kind: 'room', width: '8 ft', depth: '6 ft' }, ...more }); fresh(); await room({ place: { x: 0, y: 0 } }); const before = kept.get('j')!.text;
  await assert.rejects(room({ place: { x: 0, y: 0 } }), /There is a floor in that place already: room-floor, 96 in x 72 in\. Nothing was added.*resize_space with \{"space": "room-floor"\}/); assert.equal(kept.get('j')!.text, before);
  assert.match(await room({ place: { x: '4 ft', y: 0 } }), /LOOK: room-floor-2 lies on room-floor \(50% .*“in”/); fresh(); await room(); assert.doesNotMatch(await room(), /lies on|already/, 'left to itself it stands beside');
  assert.doesNotMatch(await call('add_space', { space: { kind: 'shower', width: '60 in', depth: '36 in' }, in: { floor: 'room-floor', wall: 'back' } }), /lies on|already/);
});

test('all that is wrong with the light is said at once, and what a lamp can do without is filled in', async () => {
  fresh(); await shower(); const light = (set: unknown, at = 'lighting') => call('edit_job', { changes: [{ at, set }] });
  await assert.rejects(light({ warmth: 2700, brightness: 99, lamps: [{ power: 60, kelvin: 20, at: { x: 0, y: 0 }, beam: 200 }] }), (e: Error) => { for (const part of [/warmth: not a field/, /brightness: 99 is outside 0\.05 to 20/, /lamps\[0\]\.power: not a field, meant is lumens/, /lamps\[0\]\.kelvin: 20 is outside 1700 to 20000/, /lamps\[0\]\.at: z not right/, /lamps\[0\]\.beam: 200 is outside 10 to 110/, /size, lumens missing/, /Each lamp: at \{x, y, z\}/]) assert.match(e.message, part); return true; });
  await assert.rejects(call('edit_job', { changes: [{ at: 'lighting/lamps', add: { lumens: 800 } }] }), /set as a whole/); await assert.rejects(light({ lighting: { sky: 3, sun: 4 } }, ''), /sky: not a field, meant is daylight; sun: not a field/);
  await light({ lamps: [{ at: { x: '30 in', y: '-18 in', z: '8 ft' }, size: ['6 in', '6 in'], lumens: 800, kelvin: 2700, beam: 60 }] }); assert.deepEqual(job().lighting.lamps, [{ id: 'lamp-1', name: 'Lamp 1', at: { x: 762, y: -457.2, z: 2438.4 }, size: [152.4, 152.4], turnDeg: 0, lumens: 800, kelvin: 2700, beam: 60 }]);
});

test('a real basin and faucet take the place of those a vanity is drawn with', async () => {
  fresh(); await call('add_space', { space: { kind: 'room', width: '8 ft', depth: '8 ft', walls: { back: true, left: true } } }); await call('edit_job', { changes: [{ at: 'things', add: { preset: 'vanity', surface: 'room-back-wall' } }] }); const vanity = job().things[0];
  assert.match(await call('choose_fixtures', { finish: 'brass', add: ['faucet'], leave_out: ['basin'] }), /shows a faucet of its own, so this one is on the list and not drawn/);
  const text = await call('choose_fixtures', { finish: 'brass', add: ['basin', 'faucet'], leave_out: [] }); assert.match(text, /Drawn on the cabinet of the vanity that stood there/); const { things } = job(), of = (kind: string) => things.filter(t => t.kind === kind);
  assert.equal(of('vanity').length, 0); assert.equal(of('base-cabinets').length, 1, 'no second cabinet'); assert.deepEqual(of('base-cabinets')[0].at, vanity.at); assert.equal(of('basin').length, 1); assert.equal(of('faucet').length, 1); assert.equal(of('faucet')[0].color, '#c3a46e', 'champagne bronze, not gray');
  const [b] = of('basin'); assert.ok(b.at.x > vanity.at.x && b.at.x + b.size[0] < vanity.at.x + vanity.size[0] && b.at.y < vanity.at.y && b.at.y - b.size[1] > vanity.at.y - vanity.size[1]);
});

test('a hood that hangs over the end of the backsplash says so, with the call that closes the gap', async () => {
  fresh(); await call('add_space', { space: { kind: 'backsplash', width: '96 in' } }); const said = await call('edit_job', { changes: [{ at: 'things', add: { preset: 'hood', surface: 'backsplash-back-wall' } }] }); assert.match(said, /LOOK: the tile of Backsplash back wall ends 12 in below Range hood/);
  const change = JSON.parse(/edit_job with (\{.*\}\}), then/.exec(said)![1]); await call('edit_job', { changes: [change] }); assert.equal(bounds([job().surfaces[0].outline]).y1, 787, 'a little up behind the hood');
  const hood = job().things[0]; assert.doesNotMatch(await call('edit_job', { changes: [{ at: `things/${hood.id}`, set: { color: '#222222' } }] }), /LOOK: the tile/); assert.match(await call('lay_tile', { surfaces: ['backsplash-back-wall'], tile: Z('Gesso') }), /^Laid:/);
});
