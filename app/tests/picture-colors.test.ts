// Colors read from a picture the client likes, and designs of real tile in these colors.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { readCatalog } from '../src/core/catalog.ts';
import { readJob } from '../src/core/job.ts';
import { colorAt, firstSpots, inNeutral, type Pixels } from '../src/core/pictureColors.ts';
import { joinCatalog } from '../src/core/products.ts';
import { nearPicture, suggest, takeIdea, type Like } from '../src/core/suggest.ts';
import { colorGap } from '../src/core/wear.ts';

const at = (p: string) => new URL(p, import.meta.url), c = joinCatalog(readdirSync(at('../src/catalog')).map(f => readCatalog(JSON.parse(readFileSync(at(`../src/catalog/${f}`), 'utf8')))));
const sample = (name: string) => readJob(readFileSync(at(`../samples/${name}.json`), 'utf8')), bath = sample('marble-bathroom'), kitchen = sample('kitchen-backsplash');
/** A wall of sage brick with pale joints over an oak floor, a white tub between them; `light` colors it all, as a lamp does. */
function room(light = [1, 1, 1]): Pixels {
  const width = 300, height = 240, data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const tub = y > 130 && y < 185 && x > 60, floor = y >= 185, joint = !tub && !floor && (y % 16 === 0 || (x + (y >> 4) % 2 * 16) % 32 === 0), rgb = tub ? [236, 236, 236] : floor ? x % 40 === 0 ? [90, 64, 40] : [176, 138, 92] : joint ? [230, 228, 220] : [143, 159, 138], k = (y * width + x) * 4;
    rgb.forEach((v, i) => { data[k + i] = v * light[i]; }); data[k + 3] = 255;
  }
  return { width, height, data };
}

test('a spot gives the color of the tile and not of its joints, and the light of a lamp is taken out by something white', () => {
  assert.equal(colorAt(room(), { x: 0.3, y: 0.2 }), '#8f9f8a'); assert.equal(colorAt(room(), { x: 0.5, y: 0.95 }), '#b08a5c');
  const warm = room([1, 0.86, 0.62]), seen = colorAt(warm, { x: 0.3, y: 0.2 }), white = colorAt(warm, { x: 0.6, y: 0.65 });
  assert.ok(colorGap(seen, '#8f9f8a') > 15, seen); assert.ok(colorGap(inNeutral(seen, white), '#8f9f8a') < 3, inNeutral(seen, white)); assert.equal(inNeutral(seen, null), seen);
  assert.match(inNeutral('#808080', '#000000'), /^#[0-9a-f]{6}$/); assert.equal(colorAt(room(), { x: 0, y: 0 }).length, 7); // at the very edge, and with something black taken for white
});
test('the first guess lies on the wall and on the floor', () => {
  const p = room(), s = firstSpots(p, ['wall', 'pan', 'floor']); assert.equal(colorAt(p, s.wall!), '#8f9f8a'); assert.equal(colorAt(p, s.floor!), '#b08a5c'); assert.equal(s.white, undefined, 'a bright picture needs none'); const dim = room([0.7, 0.68, 0.66]), w = firstSpots(dim, ['wall', 'floor']); assert.ok(w.white && w.white.y > 0.54 && w.white.y < 0.78, 'the tub'); assert.ok(colorGap(inNeutral(colorAt(dim, w.wall!), colorAt(dim, w.white)), '#8f9f8a') < 4);
  assert.equal(s.pan, undefined, 'a shower floor is left for the user to show');
  assert.deepEqual(Object.keys(firstSpots(p, ['wall'])), ['wall']); assert.deepEqual(Object.keys(firstSpots(p, ['floor'])), ['floor']);
});

const roles: [string, typeof bath, Like][] = [
  ['sage walls and an oak floor', bath, { wall: { color: '#8f9f8a' }, floor: { color: '#b08a5c', made: 'wood' } }],
  ['white marble over a dark floor', bath, { wall: { color: '#e9e7e3', made: 'marble' }, pan: { color: '#3b3c3e' }, floor: { color: '#3b3c3e' } }],
  ['a navy backsplash', kitchen, { wall: { color: '#2f4560', made: 'glaze' } }]];
for (const [name, job, like] of roles) test(`${name}: real tile in these colors, and it says how near`, () => {
  const ideas = [...suggest(job, c, { like })]; assert.ok(ideas.length >= 3, `${ideas.length} designs`); assert.equal(new Set(ideas.map(i => i.chosen.map(x => x.pick).join())).size, ideas.length, 'no design twice');
  for (const i of ideas) for (const x of i.chosen) {
    assert.ok(x.tile.sku); const role = x.place === 'pan' ? 'pan' : x.place === 'floor' ? 'floor' : 'wall', want = like[role], near = nearPicture(like, x, i);
    if (!want || x.place === 'main') continue;
    const gap = colorGap(want.color, x.tile.color); assert.ok(gap <= 24, `${i.id} ${x.place}: ${x.tile.name} is ${gap.toFixed()} off`); assert.equal(near!.words.startsWith('Close'), gap < 7);
  }
  assert.ok(ideas.some(i => i.chosen.filter(x => nearPicture(like, x, i)).every(x => /^(Close|Near)/.test(nearPicture(like, x, i)!.words))), 'one design is near in every place');
  assert.deepEqual([...suggest(job, c, { like })].map(i => i.id), ideas.map(i => i.id)); assert.ok(takeIdea(job, ideas[0], false).layers.length);
});
test('no design says that one stone runs through where the picture asks for two', () => {
  const like: Like = { wall: { color: '#e9e7e3' }, pan: { color: '#3b3c3e' }, floor: { color: '#3b3c3e' } }, said = [0, 1].flatMap(turn => [...suggest(bath, c, { like, turn })]);
  assert.ok(said.length > 4); for (const i of said) assert.doesNotMatch(`${i.name} ${i.why}`, /One stone throughout|same look|Cast in one\b/, i.id);
  assert.ok([...suggest(bath, c)].some(i => i.name === 'One stone throughout'), 'without a picture it still may');
});
