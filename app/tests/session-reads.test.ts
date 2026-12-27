// What a customer says in a session, read as it is meant: a height is no length, a shape is no name, “I think” is no yes, and blue-green lies between the two.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { catalog } from '../server/catalog.ts';
import { readJob } from '../src/core/job.ts';
import { wantedColor } from '../src/core/nearColor.ts';
import { readPick } from '../src/core/picks.ts';
import { readSizes, type Spot } from '../src/core/saidSizes.ts';
import { lab } from '../src/core/wear.ts';

const c = catalog(), read = (s: string) => readPick(c, s), ids = (s: string) => read(s).tiles.map(t => t.product);
const inches = (spot: Spot, s: string) => { const r = readSizes(spot, s, 'in'); return ['width', 'depth', 'height'].map(k => Math.round(parseFloat(String(r.space[k])) / 25.4)); };

test('a size said with the ceiling, with walls or with “up to” is the height of the tile, never the length of the tub', () => {
  for (const [said, w, h] of [
    ['a normal tub with tile round it up to the ceiling, eight foot', 60, 96], ['a normal tub, tile up to the ceiling. Eight foot.', 60, 96], ['a normal tub, 8 foot ceiling', 60, 96], ['tile to the ceiling, nine feet', 60, 108], ['standard tub, tiled to eight feet', 60, 96], ['five foot tub, eight foot walls', 60, 96],
    ['tile up to 7 feet, five foot tub', 60, 84], ['tub 60 by 32, tile height 80 inches', 60, 80], ['eight feet to the ceiling, normal tub', 60, 96], ['tile to the ceiling, 5 foot tub', 60, 84], ['the tub is five feet long and the tile goes up eight feet', 60, 96],
  ] as const) { const [width, , height] = inches('tub', said); assert.deepEqual([width, height], [w, h], said); assert.deepEqual(readSizes('tub', said).ask, [], said); }
  assert.deepEqual(inches('shower', '5 by 3, tile to the ceiling, nine feet'), [60, 36, 108]); assert.deepEqual(inches('shower', 'tile to the ceiling, 5 by 3'), [60, 36, 84]); assert.deepEqual(inches('shower', '5 by 3, eight foot walls'), [60, 36, 96]);
});

test('a length no tub has is asked about: left out where nobody called it the length, kept where they did', () => {
  for (const [said, w] of [['tub, eight foot', 60], ['5 by 8 bathroom', 60], ['an 80 inch long tub', 80]] as const) { const r = readSizes('tub', said); assert.equal(inches('tub', said)[0], w, said); assert.match(r.ask.join(), /length of the tub \(.* was said, and tubs are seldom over 72 in/, said); if (w === 60) assert.match(r.unused.join(), /96 in, too long for a tub/, said); }
  assert.deepEqual(readSizes('tub', 'a six foot tub').ask, []);
});

test('a shape is answered with real tile of that shape, small pieces first, and stays open', () => {
  const FISH = /fish-scale|scallop|-fan-/;
  for (const said of ['a small fish scale one', 'fishscale', 'fish-scale tile', 'scallops', 'fan shaped tile', 'the mermaid scale one']) {
    const r = read(said); assert.equal(r.state, 'open', said); assert.ok(r.tiles.length >= 5, said); for (const t of r.tiles) assert.match(t.product, FISH, said); assert.doesNotMatch(r.note, /Shale|is called/, said);
    for (const id of ['daltile-artefino-vintage-glossy-fish-scale-mosaic-2-x-6', 'marazzi-editorial-polished-fish-scale']) assert.ok(r.tiles.some(t => t.product === id), `${said}: ${id}`);
  }
  for (const [said, is] of [['star and cross', /star|cross/], ['a picket', /picket/], ['a small hexagon', /hexagon/], ['white penny round', /penny/], ['lantern', /arabesque|lantern/], ['arabesque', /arabesque|lantern/], ['chevron', /chevron/], ['white herringbone', /herringbone/], ['the beehive one', /bee-hive/]] as const) { const r = read(said); assert.equal(r.state, 'open', said); assert.ok(r.tiles.length > 1, said); for (const t of r.tiles) assert.match(t.product, is, said); }
  assert.match(read('green zellige').note, /names none.*for instance .*zellige/i);
  assert.equal(read('Marazzi Editorial fish scale emerald cavalli').state, 'sure'); assert.deepEqual(ids('Miramo fan aqua'), ['daltile-miramo-glossy-fan-undulated-mosaic-3']);
});

test('“I think” and half of a color leave a pick open; tile of other makers is named as such', () => {
  const r = read('star and cross from Riad Tile, a white one I think'); assert.equal(r.state, 'open'); assert.equal(r.tiles[0].product, 'riad-star-and-cross-black-and-white-deco'); assert.ok(r.tiles.slice(1).length && r.tiles.slice(1).every(t => /^(Marazzi|MSI) /.test(t.name)));
  assert.match(r.note, /Riad Tile has this shape only as .*Black and White: none of them is white alone\. NOT of Riad Tile, but the nearest white ones of other makers: Marazzi Constellaire/);
  assert.match(read('fish scale from Riad').note, /Riad Tile has no fish scale or fan tile.*NOT of Riad Tile/); assert.equal(read('Riad star and cross black and white').state, 'sure');
  for (const said of ['P009 8 1/2 x 10 I think', 'maybe Bee Hive Medley black', 'something like Bee Hive Medley black']) { const r = read(said); assert.equal(r.state, 'open', said); assert.ok(r.tiles.length, said); assert.match(r.note, /was said, so ask whether this is the one/); } assert.equal(read('Bee Hive Medley black').state, 'sure');
});

test('blue-green is one color between blue and green, however it is said', () => {
  const hue = (s: string) => { const [, a, b] = lab(wantedColor(s)!.color); return (Math.atan2(b, a) * 180 / Math.PI + 360) % 360; };
  for (const s of ['blue-green', 'blue green', 'greenish blue', 'bluish green', 'sea green', 'deep blue-green', 'pale blue green']) assert.ok(hue(s) > 172 && hue(s) < 225, `${s}: ${hue(s)}`);
  assert.ok(hue('blue') > 240); assert.ok(hue('green') < 172); assert.equal(wantedColor('blue-green')!.said, 'blue-green'); assert.match(ids('blue-green fish scale').join(), /miramo/);
});

test('grout in a job whose customer wants no gray is not a gray, by its name or to the eye', async () => {
  const { refusesGray, isGray, findGrouts } = await import('../src/core/grouts.ts'), wishes = (words: string, likes: string[] = []) => ({ wishes: { words, likes, picks: [] } });
  for (const w of [wishes('Brass is nice. Please no gray.'), wishes('', ['no grey']), wishes('She hates gray.'), wishes('not too gray'), wishes('No black or gray, please')]) assert.ok(refusesGray(w), JSON.stringify(w));
  for (const w of [wishes('A warm gray floor'), wishes('No green. Gray is fine.'), wishes('')]) assert.ok(!refusesGray(w), JSON.stringify(w));
  assert.ok(findGrouts(c, { text: 'natural gray' }).filter(x => /gr[ae]y/i.test(x.i.name)).every(x => isGray(x.i)));
  const { changeLook } = await import('../server/tools.ts'), start = readJob(readFileSync(new URL('../samples/white-star-tub.json', import.meta.url), 'utf8')), l = start.layers.find(l => l.type === 'field')!;
  const grout = (words: string, said: string) => { const { job, said: notes } = changeLook({ ...start, ...wishes(said) }, { surface: l.surface, layer: l.id, grout: words, everywhere: false }), field = job.layers.find(x => x.id === l.id)!, m = job.materials.find(m => field.type === 'field' && m.id === field.grout)!; return { m, notes: notes.join(' ') }; };
  const gray = (m: { name: string; color: string }) => isGray({ name: m.name, color: m.color } as Parameters<typeof isGray>[0]); let mended = 0;
  for (const words of ['warm sand', 'warm', 'soft', 'light', 'blend', 'medium', 'neutral']) { const r = grout(words, 'Please no gray.'); assert.ok(!gray(r.m) || /wants no gray, and this grout is a gray/.test(r.notes), `${words}: ${r.m.name}`); mended += Number(gray(grout(words, '').m) && !gray(r.m)); }
  assert.ok(mended > 0, 'without the wish some of these are gray'); assert.ok(!gray(grout('warm sand', 'Please no gray.').m)); assert.ok(gray(grout('light gray', 'Please no gray.').m), 'gray asked for by name is given');
});

test('maker, color and size that only one tile answers to need no name of the series', () => {
  const r = readPick(c, 'Riad zellige emerald green 4x4'); assert.equal(r.state, 'sure'); assert.deepEqual(r.tiles.map(t => t.item), ['RD-ZLG-EMG44']);
  assert.equal(readPick(c, 'I think Riad zellige emerald green 4x4').state, 'open'); assert.equal(readPick(c, 'emerald green 4x4 zellige').state, 'open');
});
