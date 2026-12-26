// Suggested designs: real tile that is rated for the place, laid on every surface asked for, in the color asked for, and the same answer to the same question.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { readCatalog } from '../src/core/catalog.ts';
import { designs } from '../src/core/choices.ts';
import { readJob, writeJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { joinCatalog } from '../src/core/products.ts';
import { startedJob } from '../src/core/starter.ts';
import { buildSpace, newShape } from '../src/core/spaces.ts';
import { ideaLines, placesOf, suggest, takeIdea, TONES, type Idea, type Tone, type Wish } from '../src/core/suggest.ts';
import { colorGap } from '../src/core/wear.ts';

const at = (p: string) => new URL(p, import.meta.url), c = joinCatalog(readdirSync(at('../src/catalog')).map(f => readCatalog(JSON.parse(readFileSync(at(`../src/catalog/${f}`), 'utf8')))));
const sample = (name: string): Job => readJob(readFileSync(at(`../samples/${name}.json`), 'utf8')), bath = sample('marble-bathroom'), kitchen = sample('kitchen-backsplash');
const ask = (job: Job, wish: Wish = {}): Idea[] => [...suggest(job, c, wish)], plain = (job: Job) => JSON.parse(writeJob(job));
const of = (job: Job, id: string) => job.materials.find(m => m.id === id)!;

/** What has to hold for every idea, whatever was asked. */
function sound(job: Job, i: Idea): void {
  const asked = Object.values(placesOf(job).places).flat().map(s => s.id), done = i.chosen.flatMap(x => x.surfaces);
  assert.equal(new Set(done).size, done.length); assert.ok(done.every(id => asked.includes(id)));
  for (const id of done) {
    const s = i.job.surfaces.find(s => s.id === id)!, layers = i.job.layers.filter(l => l.surface === id) as FieldLayer[]; assert.equal(layers.length, 1, `${i.id}: one tile on ${id}`);
    for (const m of [layers[0].material, ...layers[0].mix ? [(layers[0].mix as { material: string }).material] : []].map(m => of(i.job, m))) {
      assert.ok(m.product && m.sku, `${i.id}: ${m.name} has an item number`);
      if (s.wet) assert.equal(m.wetAreas, 'yes', `${i.id}: ${m.name} in the wet`);
      if (s.type === 'floor') { assert.equal(m.floors, 'yes'); assert.notEqual(m.finish, 'gloss'); if (s.wet) assert.equal(m.showerFloor, 'yes', `${i.id}: ${m.name} on a shower floor`); }
    }
    const g = of(i.job, layers[0].grout); assert.ok(g.sku && g.joints && layers[0].joint >= g.joints[0] - 0.1 && layers[0].joint <= g.joints[1] + 0.1, `${i.id}: ${g.name} for this joint`);
  }
  assert.equal(ideaLines(i).length, i.chosen.length); assert.deepEqual(plain(readJob(writeJob(i.job))), plain(i.job));
}

test('a bathroom gets four different designs, each tile rated for its place, and the job itself is not touched', () => {
  const was = writeJob(bath), ideas = ask(bath);
  assert.equal(ideas.length, 4); assert.equal(new Set(ideas.map(i => i.name)).size, 4); assert.equal(new Set(ideas.map(i => i.chosen[0].tile.sku)).size, 4);
  for (const i of ideas) { sound(bath, i); assert.deepEqual(new Set(i.chosen.flatMap(x => x.surfaces)), new Set(bath.surfaces.map(s => s.id))); assert.deepEqual(i.job.parts, bath.parts); }
  assert.equal(writeJob(bath), was);
  assert.deepEqual(ask(bath).map(i => plain(i.job)), ideas.map(i => plain(i.job)), 'the same question, the same answer');
  const next = ask(bath, { turn: 1 }); assert.equal(next.length, 4); assert.ok(next.every(i => !ideas.some(x => x.id === i.id)));
  // All schemes come round, and then again with other tile.
  const all = [...ideas, ...next, ...[2, 3].flatMap(turn => ask(bath, { turn }))]; all.forEach(i => sound(bath, i));
  assert.ok(new Set(all.map(i => i.name)).size >= 10); assert.equal(new Set(all.map(i => i.id)).size, all.length);
  const checks = all.find(i => i.name === 'A checkered floor')!.chosen.find(x => x.place === 'floor')!; assert.equal(checks.second!.product, checks.tile.product); assert.deepEqual(checks.second!.size, checks.tile.size); assert.ok(colorGap(checks.second!.color, checks.tile.color) > 20);
  const other = all.find(i => i.chosen.some(x => x.place === 'main' && x.tile.id !== i.chosen[0].tile.id))!, main = other.chosen.find(x => x.place === 'main')!; assert.deepEqual(main.surfaces, ['shower-back-wall']); assert.deepEqual(main.tile.size, other.chosen[0].tile.size);
});

test('the color that is asked for is on the walls, and a floor that stays is left as it is', () => {
  for (const tone of Object.keys(TONES) as Tone[]) { const ideas = [...suggest(bath, c, { tone }, 2)]; assert.equal(ideas.length, 2, tone); for (const i of ideas) { sound(bath, i); assert.ok(colorGap(i.chosen[0].tile.color, TONES[tone][1]) <= 24, `${tone}: ${i.chosen[0].tile.name}`); } }
  const floor = bath.layers.find(l => l.surface === 'bathroom-floor'), ideas = ask(bath, { keep: ['floor'] }); assert.equal(ideas.length, 4);
  for (const i of ideas) { assert.ok(!i.chosen.some(x => x.place === 'floor')); assert.deepEqual(i.job.layers.find(l => l.surface === 'bathroom-floor'), floor); }
});

test('a backsplash gets walls only and words that speak of no floor; painted walls and drawings are left alone', () => {
  const ideas = ask(kitchen); assert.equal(ideas.length, 4);
  for (const i of ideas) { sound(kitchen, i); assert.ok(!/floor|under foot/.test(`${i.name} ${i.why}`), i.name); assert.ok(!i.chosen.some(x => x.place === 'floor' || x.place === 'pan')); }
  const { places, drawn } = placesOf(sample('entryway')); assert.deepEqual(places, {}); assert.equal(drawn.length, 1); assert.deepEqual(ask(sample('entryway')), []);
});

test('the floor of a room, and a patio, whose tile has to say it may lie outdoors', () => {
  const start = startedJob('room', 'Room', 'in'), room: Job = { ...start, surfaces: buildSpace({ name: 'Room', place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: newShape('room', 'in') }).surfaces.filter(s => s.type === 'floor') };
  const ideas = [0, 1].flatMap(turn => ask(room, { turn })); assert.ok(ideas.length >= 5); ideas.forEach(i => sound(room, i)); assert.ok(ideas.some(i => i.chosen[0].tile.name.toLowerCase().includes('wood') || i.name.startsWith('Planks') || i.name.startsWith('Wood')));
  const patio = { ...room, surfaces: room.surfaces.map(s => ({ ...s, outdoors: true })) }; for (const i of ask(patio)) for (const x of i.chosen) assert.equal(x.tile.exterior, 'yes');
});

test('when nothing is sold for one scheme, the next turn goes on after it and shows no design twice', () => {
  // Without tile for wood floors, two of the schemes for a room fall away.
  const none = { ...c, products: c.products.filter(p => !/wood|plank|oak|aspen|merona/i.test(JSON.stringify([p.name, p.about, p.items.map(i => i.name)]))) };
  const turns = [0, 1, 2].map(turn => [...suggest(bath, none, { turn })]), ids = turns.flat().map(i => i.id);
  assert.deepEqual(turns.map(t => t.length), [4, 4, 4]); assert.equal(new Set(ids).size, 12, ids.join(' '));
  assert.ok(turns.flat().every(i => i.name !== 'Wood underfoot'));
});

test('an idea goes in the place of the design, or beside it with its name and what speaks for it', () => {
  const [one, two] = ask(kitchen), laid = takeIdea(kitchen, one, false); assert.equal(laid.choices, undefined); assert.deepEqual(plain(laid), plain(one.job));
  const both = readJob(writeJob(takeIdea(kitchen, two, true))), [a, b] = designs(both); assert.ok(b.open); assert.equal(b.name, two.name); assert.equal(b.note, two.why); assert.deepEqual(a.job.layers, kitchen.layers); assert.deepEqual(b.job.layers, two.job.layers);
});

test('a paver of 2 cm for outdoors is not offered on a floor indoors', () => {
  const thick = (i: Idea) => i.chosen.flatMap(x => x.surfaces).flatMap(id => (i.job.layers.filter(l => l.surface === id) as FieldLayer[]).map(l => of(i.job, l.material))).filter(m => m.thickness >= 19 && m.exterior === 'yes').map(m => m.name);
  for (const tone of [undefined, ...Object.keys(TONES)] as (Tone | undefined)[]) for (const turn of [0, 1]) for (const i of ask(bath, { tone, turn })) assert.deepEqual(thick(i), [], `${tone} ${i.id}`);
});
