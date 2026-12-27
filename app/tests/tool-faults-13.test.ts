// What fresh AIs ran into in design sessions on 2026-12-27, evening: wall tile to sit on, a grab bar far from the seat, a wall that became stars, a design that kept its old size without a word, and answers that say too much.
import test from 'node:test';
import assert from 'node:assert/strict';
import { courseProblems } from '../src/core/courses.ts';
import { bounds } from '../src/core/geometry.ts';
import { describeChanges } from '../src/core/changes.ts';
import { designs } from '../src/core/choices.ts';
import { readJob, writeJob, type FieldLayer } from '../src/core/job.ts';
import { patternLevelProblems } from '../src/core/repeats.ts';
import { seatReach } from '../src/core/seatReach.ts';
import { startedJob } from '../src/core/starter.ts';
import type { Client } from '../server/client.ts';
import type { Eyes } from '../server/eyes.ts';
import { makeTools } from '../server/tools.ts';

const kept = new Map<string, { text: string; rev: string }>(); let saves = 0;
const client = { read: async (id: string) => kept.get(id)!, write: async (id: string, text: string) => { const rev = String(++saves); kept.set(id, { text, rev }); return { rev }; }, shared: async () => ({ text: null, rev: '' }), list: async () => [], versions: async () => [], setPicture: async () => {} } as unknown as Client;
const eyes = { look: async () => ({ jpeg: Buffer.from(''), failed: [] }), sheet: async () => Buffer.from('') } as unknown as Eyes;
const tools = makeTools({ client, eyes, open: () => {} }), job = () => readJob(kept.get('j')!.text), tool = (name: string) => tools.find(t => t.name === name)!;
const call = async (name: string, args: Record<string, unknown> = {}): Promise<string> => { const t = tool(name); return (await t.run(t.input.parse({ job: 'j', ...args }))).text; };
const walls = ['shower-left-wall', 'shower-back-wall', 'shower-right-wall'], [left, back, right] = walls, seat = 'shower-bench-seat';
const wallOnly = { product: 'marazzi-zellige-neo-handcrafted-glossy', item: 'ZL01 3 x 12 Handcrafted' }, star = (n: string) => ({ product: 'marazzi-constellaire-glossy-star-handcrafted', item: `${n} 8 x 8` });
const begin = async (width = '60 in') => { kept.set('j', { text: writeJob(startedJob('j', 'J', 'in')), rev: '0' }); await call('add_space', { space: { kind: 'shower', width, depth: '36 in' } }); };
const fieldOn = (s: string) => job().layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === s && !l.region), tileOn = (s: string) => job().materials.find(m => m.id === fieldOn(s)?.material);

test('a bench does not take tile that is for walls only: it gets the tile of the shower floor', async () => {
  await begin(); await call('lay_tile', { surfaces: walls, tile: wallOnly }); assert.equal(tileOn(left)!.floors, 'no');
  // Nothing in the job may be sat on: the first line says so, with the call.
  const bare = await call('seat_or_shelf', { add: 'bench', surface: right }); assert.match(bare.split('\n')[0], /^NOT YET TILE TO SIT ON: .* is for walls only.*lay_tile with \{"surfaces": \["shower-bench-seat"\]/);
  await call('seat_or_shelf', { remove: seat }); const floor = { product: 'daltile-keystones-matte-hexagon-mosaic-2-x-2', item: 'D109HEX22MT' };
  await call('lay_tile', { surfaces: ['shower-floor'], tile: floor }); assert.equal(tileOn('shower-floor')!.floors, 'yes');
  for (const add of [{ add: 'bench', surface: right }, { add: 'seat', surface: back, corner: 'left', side: '18 in', thickness: '4 in' }]) {
    const said = await call('seat_or_shelf', add), top = add.add === 'bench' ? seat : job().surfaces.find(s => /seat-top$/.test(s.id))!.id;
    assert.match(said.split('\n')[0], /is for walls only, so .* got /); assert.equal(tileOn(top)!.id, tileOn('shower-floor')!.id); assert.doesNotMatch(await call('check_job'), /one steps or sits on/);
  }
  assert.notEqual(tileOn('shower-bench-front')!.id, tileOn(seat)!.id, 'the front goes on like the wall');
});

test('a bench takes the tile of the wall where that may be sat on', async () => {
  await begin(); await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6' }); const said = await call('seat_or_shelf', { add: 'bench', surface: right }); assert.match(said, /^Added Shower bench/); assert.equal(tileOn(seat)!.id, 'white-gloss-3x6');
});

test('the grab bar hangs beside the seat, and what is out of reach is said when a seat comes in', async () => {
  for (const wall of [right, left]) for (const niche of [false, true]) {
    await begin(); await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6' }); await call('seat_or_shelf', { add: 'bench', surface: wall }); if (niche) await call('put_in_wall', { surface: back, add: 'niche', centered: true, up: '44 in', width: '14 in', height: '14 in' });
    const said = await call('choose_fixtures', { finish: 'chrome', add: ['grab-bar'] }), bar = seatReach(job()).find(r => /grab/i.test(r.name))!; assert.ok(bar.ok && bar.aside > 20 && bar.aside < 305, `${wall} ${bar.aside}`);
    assert.match(said, /Drawn .* from Shower bench seat, for getting up from it: Shower .* wall, middle .* from the left/); assert.doesNotMatch(said, /Drawn in the middle/);
  }
  // Where a niche leaves no room beside the seat, the nearest place is taken and said to be too far.
  await begin(); await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6' }); await call('seat_or_shelf', { add: 'bench', surface: right }); await call('put_in_wall', { surface: back, add: 'niche', centered: true, up: '28 in', width: '14 in', height: '14 in' }); assert.match(await call('choose_fixtures', { finish: 'chrome', add: ['grab-bar'] }), /^OUT OF REACH.*Grab bar \(/);
  await begin(); await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6' }); assert.match(await call('choose_fixtures', { finish: 'chrome', add: ['grab-bar'], wall: left }), /Drawn in the middle of Shower back wall/);
  const said = await call('seat_or_shelf', { add: 'bench', surface: right }); assert.match(said, /OUT OF REACH for somebody who sits on Shower bench seat: .*Shower valve trim .*edit_job \(at things\/<id>: .*shower-valve/);
});

test('a star asked for without a layer recolors the stars, and never turns the wall round them into stars', async () => {
  const area = { left: '10 in', up: '30 in', width: '40 in', height: '30 in' };
  await begin(); await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6' }); await call('lay_tile', { surfaces: [back], tile: star('CE65'), area });
  await call('change_look', { surface: back, tile: star('CE59') }); const band = job().layers.find((l): l is FieldLayer => l.type === 'field' && !!l.region)!; assert.match(band.material, /ce59/); assert.deepEqual(walls.map(w => tileOn(w)!.id), walls.map(() => 'white-gloss-3x6'));
  const was = kept.get('j')!.text; await assert.rejects(call('change_look', { surface: left, tile: star('CE65') }), new RegExp(`lie elsewhere.*nothing was changed.*"surface": "${back}", "layer": "${band.id}"`)); assert.equal(kept.get('j')!.text, was);
  await call('lay_tile', { surfaces: [back], tile: star('CE65'), area: { ...area, up: '64 in', height: '16 in' } }); await assert.rejects(call('change_look', { surface: back, tile: star('CE57') }), /Several parts of shower-back-wall have stars.*Say which/);
  // Where no stars lie yet, the wall is meant.
  await begin(); await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6' }); await call('change_look', { surface: back, tile: star('CE65') }); assert.equal(fieldOn(back)!.pattern.type, 'star-cross');
});

test('a design that cannot take the new size is named first, with the reason and the way', async () => {
  await begin(); await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6' }); await call('choices', { add: { name: 'One' } }); await call('choices', { add: { name: 'Wide niche' } });
  await call('put_in_wall', { surface: back, add: 'niche', centered: true, up: '40 in', width: '40 in', height: '14 in' }); await call('choices', { open: 'A' });
  const said = await call('resize_space', { width: '38 in' }); assert.match(said, /^NOT IN EVERY DESIGN: C\. “Wide niche” could not take this size and still has the old one\. .*Niche 1.*choices \{"open": "C"\}/); assert.doesNotMatch(said, /B\. “One”/);
  const wide = designs(job()).map(d => { const b = bounds([d.job.surfaces.find(s => s.id === back)!.outline]); return Math.round((b.x1 - b.x0) / 25.4); }); assert.deepEqual(wide, [38, 38, 60]);
  assert.doesNotMatch(await call('resize_space', { depth: '34 in' }), /NOT IN EVERY/);
});

test('grout asked for as dusty pink is no gray, and dark red brown is found, both at once', async () => {
  await begin(); await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6' });
  const color = () => { const c = job().materials.find(m => m.id === fieldOn(back)!.grout)!.color; return [1, 3, 5].map(k => parseInt(c.slice(k, k + 2), 16)); };
  for (const [words, dark] of [['dusty pink', false], ['dark red brown', true]] as const) for (const way of ['change_look', 'lay_tile']) {
    const at = Date.now(); await call(way, way === 'lay_tile' ? { surfaces: [back], tile: 'white-gloss-3x6', grout: words } : { surface: back, grout: words }); const [r, g, b] = color(); assert.ok(r > g + 12 && r > b, `${words}: ${r} ${g} ${b}`); if (dark) assert.ok(r < 190); assert.ok(Date.now() - at < 8000);
  }
});

test('tiles that the composition paints anew are not called changed by hand', async () => {
  await begin(); await call('lay_tile', { surfaces: walls, tile: { product: 'daltile-color-wheel-classic-glossy', item: '0135 6 x 6' } }); await call('compose', { surfaces: walls, tiles: { a: { product: 'daltile-color-wheel-classic-glossy', item: '0135 6 x 6' }, b: { product: 'daltile-color-wheel-classic-glossy', item: '0109 6 x 6' } }, paint: [{ tiles: ['a', 'b'], tone: 'y / h' }] });
  const was = job(), said = await call('put_in_wall', { surface: back, add: 'niche', centered: true, up: '40 in', width: '14 in', height: '14 in' }) + await call('set_behind_and_edges', { trim: { strip: (await call('use_product', { product: 'schluter-jolly-brass', item: 'J 80 MC' }), job().materials.find(m => m.type === 'strip')!.id) } }) + await call('compose', { paint: [{ tiles: ['b', 'a'], tone: 'y / h' }] });
  assert.doesNotMatch(said, /changed by hand/);
  const list = describeChanges(was, job()).join('\n'); assert.match(list, /tiles colored one by one by the composition \d+ → \d+/); assert.doesNotMatch(list, /changed by hand/);
});

test('a wall that no longer meets its neighbors is said by move_tile, with the call that mends it', async () => {
  const apart = () => job().surfaces.flatMap(s => [...courseProblems(job(), s), ...patternLevelProblems(job(), s)]); let seen = 0;
  for (const tile of [star('CE65'), 'white-gloss-3x6']) for (const ask of [{ center_on: 'best' }, { center_on: 'middle' }]) for (const width of ['60 in', '57 in']) {
    await begin(width); await call('lay_tile', { surfaces: walls, tile }); assert.deepEqual(apart(), []); const said = await call('move_tile', { layer: fieldOn(back)!.id, ...ask }); if (!apart().length) continue;
    seen++; assert.match(said, ask.center_on === 'best' ? /no longer meets? th.*move_tile on “shower-back-wall-tile” with only “round_corners”: true/ : /no longer meets? th.*“round_corners”: true/); await call('move_tile', { layer: fieldOn(back)!.id, ...ask.center_on === 'best' ? {} : ask, round_corners: true }); assert.deepEqual(apart(), [], `${JSON.stringify(tile)} ${JSON.stringify(ask)} ${width}`);
  }
  assert.ok(seen > 0);
});

test('two parts laid one against the other: a joint twice as wide or without grout is said, with the area that mends it', async () => {
  const part = (up: string, height: string) => call('lay_tile', { surfaces: [back], tile: 'sage-gloss-2x8', area: { left: 0, up, width: '60 in', height } });
  for (const under of [false, true]) {
    await begin(); if (under) await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6' }); await part('40 in', '6 1/2 in'); const said = await part('46 1/2 in', '6 1/2 in'), is = under ? /WIDE JOINT between .* and Sage gloss 2 x 8 .*together 1\/4 in/ : /NO GROUT between .* and Sage gloss 2 x 8 .*grouted by neither.*begins 1\/4 in inside the first/;
    assert.match(said, is); assert.match(await call('check_job'), is); await call('edit_job', { changes: [{ at: `layers/${job().layers.at(-1)!.id}`, remove: true }] });
    assert.doesNotMatch(await part('46 1/4 in', '6 1/2 in'), /NO GROUT|WIDE JOINT|NO JOINT/); assert.doesNotMatch(await call('check_job'), /NO GROUT|WIDE JOINT|NO JOINT/);
  }
  await begin(); await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6' }); assert.match(await part('60 in', '2 in'), /At a height of 2 in, this part cuts its tile\. .*whole tile takes 2 1\/4 in \(1 row\)/);
});

test('build_up and choose_fixtures say what is open first and the rest shortly; in full when asked', async () => {
  await begin(); await call('lay_tile', { surfaces: walls, tile: wallOnly }); await call('lay_tile', { surfaces: ['shower-floor'], tile: 'white-hex-2' });
  const full = await call('build_up', { full: true, preview: true }), built = await call('build_up'); assert.ok(built.length < 0.7 * full.length, `${built.length} of ${full.length}`); assert.match(built, /^BUILD-UP with Schluter\nTO SETTLE\n- The curb is not drawn as it is bought.*fit_curb: true/); assert.equal(built.match(/fit_curb/g)!.length, 1);
  // Everything that is bought is there, with its item, and every check.
  const items = (t: string) => new Set(t.match(/item [^(]+\([a-z0-9-]+\)/g)), checks = (t: string) => t.match(/CHECK: /g)?.length ?? 0; assert.deepEqual(items(built), items(full)); assert.equal(checks(built), checks(full));
  const all = await call('choose_fixtures', { finish: 'chrome', add: ['grab-bar'], full: true, preview: true }), said = await call('choose_fixtures', { finish: 'chrome', add: ['grab-bar'] }); assert.ok(said.length < 0.7 * all.length, `${said.length} of ${all.length}`);
  assert.match(said, /^TO SETTLE\n- Grab bar on /); assert.deepEqual(new Set(said.match(/item [^(]+\([a-z0-9-]+\)/g)), new Set(all.match(/item [^(]+\([a-z0-9-]+\)/g))); assert.equal(checks(said), checks(all));
});

test('other names for the same field are taken where they can only mean one thing', async () => {
  await begin(); await call('lay_tile', { surface: walls[1], tile: 'white-gloss-3x6' }); assert.ok(fieldOn(back)); await call('lay_tile', { surfaces: [left, right], ...wallOnly }); assert.match(tileOn(left)!.name, /Zellige/);
  assert.match(await call('move_tile', { surface: back, center_on: 'middle' }), /Shower back wall/); await call('change_look', { surfaces: [back], tile: 'sage-gloss-2x8' }); assert.equal(tileOn(back)!.id, 'sage-gloss-2x8'); await call('change_look', { layer: fieldOn(back)!.id, tile: 'white-gloss-3x6' }); assert.equal(tileOn(back)!.id, 'white-gloss-3x6');
  assert.equal(await call('find_products', { query: 'penny round' }), await tool('find_products').run(tool('find_products').input.parse({ text: 'penny round' })).then(r => r.text));
  // What could mean two things, or nothing, is refused as before.
  const parse = (name: string, a: object) => tool(name).input.safeParse(a); assert.ok(!parse('change_look', { job: 'j', surfaces: walls, tile: 'x' }).success); assert.ok(!parse('lay_tile', { job: 'j', surfaces: walls, surface: back, tile: 'x' }).success); assert.ok(!parse('move_tile', { job: 'j', colour: 'red', layer: 'x' }).success);
});
