// Grout asked for the way customers say it: “cream” is no pinkish tan, “dusty pink” no gray, and two colors in one are found with the nearest real grout.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { catalog } from '../server/catalog.ts';
import { findGrouts, manyGrouts, sealantsOff, truest } from '../src/core/grouts.ts';
import { lab } from '../src/core/wear.ts';
import { careLines, careOf } from '../src/core/closing.ts';
import { readJob, type Job } from '../src/core/job.ts';
import { forApprovalHtml } from '../src/share/forApproval.ts';

const all = catalog(), ask = (text: string) => truest(text, findGrouts(all, { text }));
const tint = (hex: string) => { const [l, a, b] = lab(hex); return { l, a, b }; };

test('cream is cream and dark green is green, whatever else makers call by these words', () => {
  for (const x of ask('cream')) { const { l, a } = tint(x.i.color); assert.ok(l > 80 && a < 5, `${x.i.name} ${x.i.color}`); }
  for (const x of ask('dark green')) assert.ok(tint(x.i.color).a < -3, `${x.i.name} ${x.i.color}`);
});
test('words that only soften a color do not find another one', () => {
  assert.ok(tint(ask('dusty pink')[0].i.color).a > 4, 'no Dusty Grey'); assert.equal(ask('dusty pink')[0].near, 'pink');
  for (const t of ['soft white', 'creamy white']) assert.ok(tint(ask(t)[0].i.color).l > 90, t);
  assert.ok(ask('dusty').some(x => /dusty/i.test(x.i.name)), 'a maker’s own word still counts');
});
test('two colors with a hyphen, a color of a wood and one as a number are answered with the nearest', () => {
  const epoxy = ask('dark blue-green epoxy'); assert.ok(epoxy.length && epoxy.every(x => x.near === 'dark blue green')); assert.ok(tint(epoxy[0].i.color).b < 0);
  assert.match(ask('forest green')[0].i.name, /Pine/);
  const hex = ask('#e8dcc0, epoxy'); assert.ok(hex.length); assert.equal(hex[0].near, '#e8dcc0'); assert.ok(tint(hex[0].i.color).l > 80);
});
test('a corner in another color and grout from three makers are said, and what goes together is not', () => {
  const read = (name: string) => readJob(readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8')), ids = (j: Job) => j.layers.map(l => l.id);
  const shower = read('deep-water-shower'); assert.deepEqual(sealantsOff(shower, ids(shower)), []); assert.equal(manyGrouts(shower), '');
  const bath = read('marble-bathroom'); assert.deepEqual(sealantsOff(bath, ids(bath)), [], 'a white wall over a dark floor may have the dark corner of the floor');
  const seal = new Set(shower.surfaces.flatMap(s => s.edges.map(e => e.sealant)));
  const odd = { ...shower, materials: shower.materials.map(m => seal.has(m.id) ? { ...m, color: '#a03020' } : m) }; assert.match(sealantsOff(odd, ids(odd)).join(), /will show as a line/);
  const tub = read('white-star-tub'), makers = ['A', 'B', 'C']; let k = 0; const mixed = { ...tub, materials: tub.materials.map(m => m.type === 'grout' && m.product ? { ...m, maker: makers[k++ % 3] } : m) }; assert.match(manyGrouts(mixed), /grouts from 3 makers/);
});
test('the paper for approval: upright tile has columns, pictures keep their shape, and named tile that is open is asked about', () => {
  const tub = readJob(readFileSync(new URL('../samples/white-star-tub.json', import.meta.url), 'utf8')), text = (j: Job) => forApprovalHtml(j, 'today').replace(/<style>.*?<\/style>/gs, '').replace(/<svg.*?<\/svg>/gs, '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
  assert.match(text(tub), /Laid as: set upright, straight joints/); assert.doesNotMatch(text(tub), /Tile you named/);
  const pick = (id: string, said: string, state: 'missing' | 'open'): NonNullable<Job['wishes']>['picks'][number] => ({ id, said, state, tiles: [], note: '' });
  const asked = { ...tub, wishes: { words: 'PRIVATE', likes: [], picks: [pick('a', 'the blue fish from Lisbon', 'missing'), pick('b', 'something green', 'open')] } };
  assert.match(text(asked), /You named “the blue fish from Lisbon”\./); assert.doesNotMatch(text(asked), /something green|PRIVATE/);
  assert.doesNotMatch(forApprovalHtml(tub, 'today'), /\.main \{[^}]*object-fit/, 'an upright picture of a shower is not cut');
});
test('how to clean it can be answered while the tile is chosen', () => {
  const tub = readJob(readFileSync(new URL('../samples/white-star-tub.json', import.meta.url), 'utf8')), said = careLines(careOf(tub, all)).join('\n'); assert.match(said, /^- Tile .*Never: Cleaners with fluorine/m); assert.match(said, /https:\/\//); assert.match(said, /does not need to be sealed/);
});
