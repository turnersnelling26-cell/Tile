// What fresh AI designers met in the tools: grout only by id behind a drift, notes meant for the app in a recipe, a niche whose inside stayed behind, two recipes for one wall, a new design dropped, a niche in the grout of the floor.
import test from 'node:test';
import assert from 'node:assert/strict';
import { compose, recompose } from '../src/core/compose.ts';
import { readInside } from '../src/core/fitted.ts';
import { bounds } from '../src/core/geometry.ts';
import { glassOpenings, withGlass } from '../src/core/glassOrder.ts';
import { readJob, writeJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { startedJob } from '../src/core/starter.ts';
import { newThing } from '../src/core/things.ts';
import { inches } from '../src/core/units.ts';
import type { Client } from '../server/client.ts';
import type { Eyes } from '../server/eyes.ts';
import { glassed } from '../server/say.ts';
import { makeTools } from '../server/tools.ts';

const kept = new Map<string, { text: string; rev: string }>(); let saves = 0;
const client = { read: async (id: string) => kept.get(id)!, write: async (id: string, text: string) => { const rev = String(++saves); kept.set(id, { text, rev }); return { rev }; }, shared: async () => ({ text: null, rev: '' }), list: async () => [] } as unknown as Client;
const tools = makeTools({ client, eyes: {} as Eyes, open: () => {} }), job = () => readJob(kept.get('j')!.text), fresh = () => { kept.set('j', { text: writeJob(startedJob('j', 'J', 'in')), rev: '0' }); };
const call = async (name: string, args: Record<string, unknown>): Promise<string> => { const t = tools.find(t => t.name === name)!; return (await t.run(t.input.parse({ job: 'j', ...args }))).text; };
const fields = (id: string) => job().layers.filter((l): l is FieldLayer => l.type === 'field' && l.surface === id), wall = (name: string) => job().surfaces.find(s => s.id === name)!;
const shower = async () => { fresh(); await call('add_space', { space: { kind: 'shower', width: '60 in', depth: '36 in' } }); };

test('drift_tile takes the grout of the figure, or one by id, product or look', async () => {
  fresh(); await call('add_space', { space: { kind: 'backsplash', width: '48 in', height: '24 in' } }); const id = 'backsplash-back-wall'; await call('lay_tile', { surfaces: [id], tile: 'white-hex-2', pattern: 'hexagon', grout: 'grout-charcoal' });
  const drift = (grout?: unknown) => call('drift_tile', { surfaces: [id], where: 'x < 24', into: { tile: 'white-gloss-3x6', ...grout === undefined ? {} : { grout } } }), groutOf = () => { const [behind, figure] = fields(id); assert.equal(figure.grout, 'grout-charcoal'); return job().materials.find(m => m.id === behind.grout)!; };
  await drift(); assert.equal(groutOf().id, 'grout-charcoal'); await drift('grout-grey'); assert.equal(groutOf().id, 'grout-grey');
  assert.match(await drift({ look: 'blend' }), /Grout: /); assert.ok(groutOf().product); await drift({ product: 'custom-prism', item: 'PG38117T' }); assert.equal(groutOf().sku, 'PG38117T');
  await assert.rejects(drift('white-hex-2'), /not a grout/);
});

test('a recipe is shown without the notes the app keeps in it, and the newest of two is the one that is seen', async () => {
  await shower(); const walls = ['shower-left-wall', 'shower-back-wall', 'shower-right-wall']; await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6' });
  await call('set_material', { set: { type: 'tile', name: 'Dark', color: '#222222', size: ['6 in', '3 in'], thickness: '5/16 in' } }).catch(() => {}); const at = job(), white = at.materials.find(m => m.id === 'white-gloss-3x6')!;
  const two: Job = { ...at, materials: [...at.materials.filter(m => m.name !== 'Dark'), { ...white, id: 'dark', name: 'Dark', color: '#222222' }, { ...white, id: 'mid', name: 'Mid', color: '#888888' }] }; kept.set('j', { text: writeJob(two), rev: '1' });
  await call('compose', { surfaces: walls, paint: [{ tiles: ['dark'], where: 'mod(row, 2)' }] }); assert.ok(Object.keys(job().composed![0].shapes ?? {}).some(k => /^numbers\d+_/.test(k)));
  for (const a of [{}, { item: 'composed' }]) assert.doesNotMatch(await call('read_job', a), /numbers\d+_/); await assert.rejects(call('compose', { surfaces: walls, paint: [{ tiles: ['dark'], where: 'above(hill)' }] }), e => !/numbers\d+_/.test((e as Error).message));
  const seen = (j: Job, id: string) => new Set(layoutSurface(j, id).layers[0].pieces.map(p => p.material.id));
  assert.match(await call('compose', { surfaces: [walls[1]], paint: [{ tiles: ['mid'] }] }), /On shower-back-wall this now lies over .*stays on shower-left-wall, shower-right-wall/); assert.deepEqual(seen(job(), walls[1]), new Set(['mid'])); const both = job();
  assert.match(await call('compose', { surfaces: walls, paint: [{ tiles: ['dark'] }] }), /This replaces what was composed earlier over shower-back-wall/); assert.deepEqual(seen(job(), walls[1]), new Set(['dark'])); assert.equal(job().composed!.length, 1); assert.deepEqual(seen(recompose(job()).job, walls[1]), new Set(['dark']));
  // Worked out again without new paint, each stays where it was; and one that shares only a part is laid over there, also the next time.
  assert.deepEqual(seen(recompose(both).job, walls[1]), new Set(['mid'])); assert.equal(recompose(both).said.filter(t => /replaces|now lies/.test(t)).length, 0);
  const part = compose(compose(two, { surfaces: walls.slice(0, 2), unit: 25.4, paint: [{ tiles: ['mid'] }] }).job, { surfaces: walls.slice(1), unit: 25.4, paint: [{ tiles: ['dark'] }] }).job, anew = recompose(part, { surfaces: walls.slice(0, 2), paint: [{ tiles: ['white-gloss-3x6'] }] }); assert.deepEqual(seen(anew.job, walls[1]), new Set(['white-gloss-3x6'])); assert.deepEqual(seen(recompose(anew.job).job, walls[1]), new Set(['white-gloss-3x6'])); assert.deepEqual(seen(anew.job, walls[2]), new Set(['dark']));
});

test('edit_job takes the inside of a niche along, and names what it left behind', async () => {
  await shower(); await call('lay_tile', { surfaces: 'walls', tile: 'white-gloss-3x6', grout: 'grout-white' }); await call('put_in_wall', { surface: 'shower-back-wall', add: 'niche', left: '20 in', up: '45 in', width: '14 in', height: '14 in' });
  const o = () => wall('shower-back-wall').openings.find(o => o.type === 'niche')!, inside = () => { const j = job(), back = j.surfaces.find(s => s.id === 'shower-back-wall')!, is = readInside(j, back, back.openings.find(o => o.type === 'niche')!); assert.ok(is && is !== 'other'); return is; }; assert.equal(inside().ids.size, 5);
  await call('edit_job', { changes: [{ at: `surfaces/shower-back-wall/openings/${o().id}`, set: { left: '30 in', up: '40 in', width: '18 in', name: 'Shelf' } }] }); const is = inside(), b = bounds([o().outline]); assert.equal(is.ids.size, 5); assert.ok(Math.abs(is.box.x1 - is.box.x0 - inches(18)) < 0.1); assert.ok(Math.abs(b.x0 - inches(30)) < 0.1); assert.equal(o().name, 'Shelf'); for (const id of is.ids.values()) assert.equal(fields(id).length, 1);
  await assert.rejects(call('edit_job', { changes: [{ at: `surfaces/shower-back-wall/openings/${o().id}`, set: { left: '55 in' } }] }));
  // An inside drawn by hand cannot follow another size, and that is said.
  const text = kept.get('j')!.text, sill = is.ids.get('sill')!, made = { at: `surfaces/shower-back-wall/openings/${o().id}`, set: { width: '10 in' } }; kept.set('j', { text: writeJob({ ...job(), surfaces: job().surfaces.filter(s => s.id !== is.ids.get('top')), layers: job().layers.filter(l => l.surface !== is.ids.get('top')) }), rev: '8' }); assert.match(await call('edit_job', { changes: [made] }), new RegExp(`PROBLEM: .*${sill}.* the inside of Shelf`)); kept.set('j', { text, rev: '8' });
  await call('lay_tile', { surfaces: ['shower-floor'], tile: 'white-hex-2', grout: 'grout-charcoal' }).catch(() => {}); const back = is.ids.get('back')!; kept.set('j', { text: writeJob({ ...job(), layers: [...job().layers.filter(l => l.surface !== back && !/floor/.test(l.surface)), { ...fields('shower-back-wall')[0], id: 'last', surface: job().surfaces.find(s => s.type === 'floor')!.id, grout: 'grout-charcoal', material: 'marble-1x2' }] }), rev: '9' });
  await call('lay_tile', { surfaces: [back], tile: 'marble-1x2' }); assert.equal(fields(back)[0].grout, 'grout-white', 'that of the wall round it');
});

test('choices refuses a wrong id with “add”, naming it and what there really is', async () => {
  fresh(); await assert.rejects(call('choices', { add: { name: 'Two' }, change: [{ choice: 'nope', note: 'x' }] }), /“nope”.*one design only.*not added either/s); assert.equal(job().choices, undefined);
  await call('choices', { add: { name: 'Two' }, change: [{ choice: 'choice-2', note: 'x' }] }); await assert.rejects(call('choices', { add: { name: 'Three' }, change: [{ choice: 'choice-9', note: 'x' }] }), /“choice-9”. There are: choice-1, choice-2\./); assert.equal(job().choices!.length, 2);
});

test('shower_glass says which glass is seen: the ordered one, once it has all sizes', async () => {
  await shower(); const start = job(), o = (glassOpenings(start) as Exclude<ReturnType<typeof glassOpenings>, string>)[0], [x, y, z] = o.line.left, door = { ...newThing(start, 'glass-slider'), id: 'ready', part: 'ready-door', at: { x, y, z }, size: [o.all, 50, 1900] } as Job['things'][number];
  const has: Job = { ...start, things: [door] }, order = (j: Job, patch: object): Job => ({ ...j, ...withGlass(j, (glassOpenings(j) as typeof o[])[0], patch as never) }); assert.equal((glassOpenings(has) as typeof o[])[0].there.length, 1);
  assert.match(glassed(order(has, { use: 'fixed' })), /is what is seen there/); const full = glassed(order(has, { use: 'fixed', height: inches(78), pane: inches(30), from: 0 })); assert.match(full, /drawn there, in these sizes, in place of .*\(ready\)/); assert.doesNotMatch(full, /is what is seen there/);
});
