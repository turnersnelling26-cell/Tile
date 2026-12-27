// Suggested designs for a patio, for steps and for a fireplace: tile that may lie there, four that differ, one tile changed, and the price of the tile.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { readCatalog } from '../src/core/catalog.ts';
import { readJob, writeJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { joinCatalog } from '../src/core/products.ts';
import { buildSpace, newShape, type Shape } from '../src/core/spaces.ts';
import { startedJob } from '../src/core/starter.ts';
import { fewWords, ideaLines, nearTo, placesOf, suggest, tileCost, withTile, type Idea, type Tone, type Wish } from '../src/core/suggest.ts';
import { colorGap } from '../src/core/wear.ts';

const at = (p: string) => new URL(p, import.meta.url), c = joinCatalog(readdirSync(at('../src/catalog')).map(f => readCatalog(JSON.parse(readFileSync(at(`../src/catalog/${f}`), 'utf8')))));
const space = (name: string, kind: Shape['kind'], more: object = {}): Job => ({ ...startedJob('trial', name, 'in'), surfaces: buildSpace({ name, place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: { ...newShape(kind, 'in'), ...more } as Shape }).surfaces });
const patio = space('Patio', 'room', { outdoors: true, width: 4800, depth: 3600 }), steps = space('Steps', 'steps', { landing: 1200, sides: { left: true, right: false } }), inside = space('Stairs', 'steps', { outdoors: false }), fire = space('Fireplace', 'fireplace');
const raised = space('Fireplace', 'fireplace', { projection: 400, hearth: { width: 1524, depth: 508, height: 200 } });
const ask = (job: Job, wish: Wish = {}): Idea[] => [...suggest(job, c, wish)];
/** Every surface has one tile with an item number, that may lie there. */
function sound(job: Job, i: Idea): void {
  const done = i.chosen.flatMap(x => x.surfaces); assert.equal(new Set(done).size, done.length);
  for (const x of i.chosen) for (const id of x.surfaces) {
    const s = job.surfaces.find(s => s.id === id)!, l = i.job.layers.filter(l => l.surface === id) as FieldLayer[]; assert.equal(l.length, 1);
    for (const m of [x.tile, ...x.second ? [x.second] : []]) {
      assert.ok(m.product && m.sku); if (s.outdoors) assert.equal(m.exterior, 'yes', m.name);
      if (s.type === 'floor' || x.place === 'hearth') { assert.equal(m.floors, 'yes', m.name); assert.notEqual(m.finish, 'gloss', m.name); }
      if (s.type === 'floor' && s.outdoors) { assert.ok(m.dcof === null ? m.surface === 'structured' || m.surface === 'grip' : m.dcof >= job.rules.minDcof, `${m.name}: wet slip`); if (m.dcof === null) assert.ok(i.notes.some(n => /DCOF/.test(n)), 'says that the number is not known'); }
    }
    const g = i.job.materials.find(m => m.id === l[0].grout)!; assert.ok(g.joints && l[0].joint >= g.joints[0] - 0.1 && l[0].joint <= g.joints[1] + 0.1);
  }
  assert.deepEqual(JSON.parse(writeJob(readJob(writeJob(i.job)))), JSON.parse(writeJob(i.job)));
}

test('each space is known for what it is, and all of it gets tile', () => {
  const is = (j: Job) => { const { places, setting } = placesOf(j); return [setting, Object.fromEntries(Object.entries(places).map(([p, s]) => [p, s.length]))]; };
  assert.deepEqual(is(patio), ['patio', { floor: 1 }]); assert.deepEqual(is(steps), ['steps', { riser: 4, tread: 3 }]); assert.deepEqual(is(inside), ['steps', { riser: 3, tread: 2 }]);
  assert.deepEqual(is(fire), ['fire', { face: 1, hearth: 1 }]); assert.deepEqual(is(raised), ['fire', { face: 3, hearth: 4 }]);
  assert.deepEqual(is({ ...steps, surfaces: [...steps.surfaces, ...patio.surfaces] }), ['steps', { riser: 4, tread: 3, floor: 1 }], 'steps with the patio they lead to');
});

for (const [name, job] of Object.entries({ patio, steps, inside, fire, raised })) test(`${name}: four designs that differ, of tile that may lie there, and others after them`, () => {
  const turns = [0, 1].map(turn => ask(job, { turn })), all = turns.flat(); assert.equal(turns[0].length, 4); assert.equal(turns[1].length, 4);
  for (const t of turns) { assert.equal(new Set(t.map(i => i.name)).size, 4); assert.equal(new Set(t.map(i => i.chosen[0].pick)).size, 4, 'four tiles lead'); }
  const tiles = all.map(i => `${i.name} ${i.chosen.map(x => x.pick).join()}`); assert.equal(new Set(tiles).size, tiles.length, 'none is shown twice');
  for (const i of all) { sound(job, i); assert.deepEqual(new Set(i.chosen.flatMap(x => x.surfaces)), new Set(job.surfaces.map(s => s.id)), i.id); }
  assert.deepEqual(ask(job).map(i => writeJob(i.job)), turns[0].map(i => writeJob(i.job)), 'the same question, the same answer');
});

test('what the words of a design say is so: one stone on tread and riser, two colors that take turns', () => {
  const all = [0, 1, 2].flatMap(turn => ask(inside, { turn })), one = all.find(i => i.name === 'One stone, top and front')!; assert.equal(one.chosen[0].tile.name.split(',')[0], one.chosen[1].tile.name.split(',')[0]); assert.equal(one.chosen[0].tile.color, one.chosen[1].tile.color);
  const turns = all.find(i => i.name === 'Two colors, step about')!, second = turns.chosen.find(x => x.place === 'main')!; assert.deepEqual(second.surfaces, ['stairs-riser-2']); assert.equal(ideaLines(turns).find((_, i) => turns.chosen[i] === second)!.place, 'Every second riser');
  assert.ok(ask(fire).every(i => i.notes.some(n => /does not check heat/.test(n))));
});

test('a design named for a color has that color, whatever color is asked for', () => {
  for (const tone of ['green', 'gray', 'clay', 'dark'] as Tone[]) for (const job of [patio, inside, fire]) for (const i of ask(job, { tone })) {
    sound(job, i); const lead = i.chosen[0].tile.color, near = (hex: string) => colorGap(lead, hex) < 30;
    if (/Terracotta in|Clay and/.test(i.name)) assert.ok(near('#b5714f'), `${tone}: ${i.name} of ${i.chosen[0].tile.name}`); if (/^Pale|pale risers|White herringbone|white risers/.test(i.name)) assert.ok(near('#e6dccb'), `${tone}: ${i.name} of ${i.chosen[0].tile.name}`);
  }
});

test('fewer than four are shown when the catalog has no more, with the reason', () => {
  const few = { ...c, products: c.products.filter(p => p.kind !== 'tile' && p.kind !== 'mosaic' || /^(Aspen|Lanesboro)/.test(p.name)) }, ideas = [...suggest(patio, few)]; assert.ok(ideas.length > 0 && ideas.length < 4);
  assert.match(fewWords('patio', ideas.length), /^Only \d designs? here: .*DCOF/); assert.match(fewWords('patio', 0), /^No design here/); assert.equal(fewWords('patio', 4), '');
});

test('one tile is changed for another that suits, the rest stays, and what does not suit is refused in words', () => {
  const i = ask(raised).find(i => i.name === 'Deep hand-made glaze')!, [face, hearth] = i.chosen, near = nearTo(raised, c, i, 0); assert.ok(near.length >= 4 && near.length <= 8); assert.equal(new Set([face.pick, ...near.map(n => n.pick)]).size, near.length + 1);
  assert.ok(near.filter(n => n.why === 'Near in color').every(n => colorGap(n.tile.color, face.tile.color) < 22));
  for (const n of near) { const next = withTile(raised, c, i, 0, n.pick); sound(raised, next); assert.equal(next.id, i.id); assert.equal(next.chosen[0].pick, n.pick); assert.equal(next.chosen[1].pick, hearth.pick); }
  assert.equal(withTile(raised, c, i, 0, near[0].tile.sku!).chosen[0].tile.sku, near[0].tile.sku, 'by item number'); assert.equal(writeJob(withTile(raised, c, withTile(raised, c, i, 0, near[0].pick), 0, face.pick).job), writeJob(i.job), 'and back');
  assert.throws(() => withTile(raised, c, i, 1, face.tile.sku!), /not for this place \(hearth\)/); assert.throws(() => withTile(raised, c, i, 1, 'MM33 3 x 6 Undulated'), /not for this place \(hearth\): its source does not say it suits floors/); assert.throws(() => withTile(raised, c, i, 0, 'XX 999'), /no tile with item number “XX 999”/);
  const p = ask(patio).find(i => i.chosen[0].second)!, other = nearTo(patio, c, p, 0)[0], next = withTile(patio, c, p, 0, other.pick); sound(patio, next); assert.equal(next.chosen[0].second!.product, next.chosen[0].tile.product, 'its second color comes along');
  assert.throws(() => withTile(patio, c, p, 0, face.tile.sku!), /outdoors/);
});

test('the tile cost comes from prices in the job and from nowhere else', () => {
  const i = ask(fire)[1], [face, hearth] = i.chosen; assert.equal(tileCost(i).amount, null); assert.equal(tileCost(i).without.length, 2);
  const job = { ...fire, materials: [...fire.materials, { ...face.tile, price: { amount: 10, per: 'sqft' as const } }] }, half = tileCost(ask(job)[1]); assert.ok(half.amount! > 0); assert.equal(half.without.length, 1);
  const both = tileCost(ask({ ...job, materials: [...job.materials, { ...hearth.tile, price: { amount: 10, per: 'sqft' as const } }] })[1]); assert.ok(both.amount! > half.amount!); assert.deepEqual(both.without, []);
});
